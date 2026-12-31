import { expect, test } from "@playwright/test";

test("creates a personalized local workspace and exits the demo", async ({ page }) => {
  await page.goto("/onboarding");
  await page.getByLabel("Your display name").fill("Maya Chen");
  await page.getByLabel("Organization name").fill("Arc Studio");
  await page.getByRole("button", { name: "Avatar color #6c86d9" }).click();
  await page.getByRole("button", { name: "Client lab" }).click();
  await page.getByRole("button", { name: "Create organization office" }).click();
  await expect(page.getByRole("button", { name: /Arc Studio/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Maya Chen profile" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.localStorage.getItem("crewvilla-avatar-color"))).toBe("#6c86d9");
  await page.getByRole("button", { name: "Exit demo" }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("opens the interactive 2D office", async ({ page }) => {
  await page.goto("/office");
  await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible();
  await expect(page.getByText("Move with WASD or arrow keys")).toBeVisible();
  await expect(page.getByRole("button", { name: "Start huddle" })).toBeVisible();
  await expect(page.getByRole("application", { name: /CrewVilla office floor plan/ })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Office destinations" })).toBeVisible();
  await expect(page.getByText("CONFERENCE", { exact: true })).toBeVisible();
  await expect(page.getByText("WORKSTATIONS", { exact: true })).toBeVisible();
  const ice = await page.request.get("/api/realtime/ice");
  expect(ice.ok()).toBe(true);
  expect((await ice.json()).iceServers.length).toBeGreaterThan(0);
});

test("navigates the office with a live room map", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Expand office map" }).click();
  await expect(page.getByRole("button", { name: "Collapse office map" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Walk to Meeting / Conference Room" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Walk to Waiting Area" })).toBeVisible();
  await page.getByRole("button", { name: "Walk to Waiting Area" }).click();
  await expect(page.getByRole("button", { name: "Collapse office map" })).toBeVisible();
});

test("helps users discover controls and jump to a workspace destination", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Help and keyboard shortcuts" }).click();
  const help = page.getByRole("dialog", { name: "Make yourself at home" });
  await expect(help.getByText("Explore the office")).toBeVisible();
  await expect(help.getByText("Huddles and proximity audio are opt-in.")).toBeVisible();
  await help.getByRole("button", { name: "Close dialog" }).click();

  await page.keyboard.press("Control+K");
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await search.getByRole("textbox", { name: "Search destinations" }).fill("team");
  await search.getByRole("button", { name: "Team Manage" }).dispatchEvent("click");
  await expect(page.getByRole("heading", { name: "Team", exact: true })).toBeVisible();
});

test("generates a grounded professional PRD and requires task review", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "AI Copilot" }).click();
  const copilot = page.getByRole("dialog", { name: "AI Startup Copilot" });
  await copilot.getByRole("button", { name: /PRD Implementation-ready spec/ }).click();
  await copilot.getByLabel("What outcome do you need?").fill("Guided onboarding");
  await copilot.getByRole("button", { name: "Generate" }).click();

  await expect(copilot.getByText("Professional local mode")).toBeVisible();
  await expect(copilot.getByText("## 5. Non-goals")).toBeVisible();
  await expect(copilot.getByText("Context used")).toBeVisible();
  await expect(copilot.getByRole("button", { name: "Add 3 selected tasks" })).toBeVisible();
  await copilot.getByLabel("Select Prototype and test Guided onboarding").uncheck();
  await copilot.getByRole("button", { name: "Add 2 selected tasks" }).click();
  await expect(copilot.getByText("Added 2 reviewed tasks to My tasks.")).toBeVisible();
});

test("moves the avatar with keyboard controls", async ({ page }) => {
  await page.goto("/office");
  const position = page.getByLabel("Player position");
  await expect(position).toBeVisible();
  const before = Number(await position.getAttribute("data-x"));
  await page.keyboard.down("d");
  await page.waitForTimeout(600);
  await page.keyboard.up("d");
  await expect.poll(async () => Number(await position.getAttribute("data-x"))).toBeGreaterThan(before + 0.1);
});

test("supports office zoom controls", async ({ page }) => {
  await page.goto("/office");
  await expect(page.getByText("100%", { exact: true })).toBeVisible();
  await page.getByTitle("Zoom In").click();
  await expect(page.getByText("115%", { exact: true })).toBeVisible();
});

test("creates a local task", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "My tasks" }).click();
  await page.getByRole("button", { name: "Add Task" }).click();
  await page.getByPlaceholder("e.g. Implement WebRTC signaling candidate buffer").fill("Verify beta access");
  await page.getByRole("button", { name: "Create Task" }).click();
  await expect(page.getByText("Verify beta access")).toBeVisible();
});

test("stores private file metadata and shows the workspace audit trail", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Files" }).click();
  await page.locator('input[type="file"]').setInputFiles({
    name: "launch-brief.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("CrewVilla launch brief"),
  });
  await expect(page.getByText("launch-brief.txt")).toBeVisible();
  await page.getByRole("button", { name: "Activity" }).click();
  await expect(page.getByRole("heading", { name: "Workspace activity" })).toBeVisible();
  await expect(page.getByText(/updated task/).first()).toBeVisible();
});

test("customizes and persists the office design", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Office design" }).click();
  await page.getByRole("button", { name: /Midnight Lab/ }).click();
  await page.getByLabel("Penthouse terrace").uncheck();
  await page.getByRole("button", { name: "Save design" }).click();
  await expect(page.getByText("Office design saved for this workspace.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Office design" }).click();
  await expect(page.getByRole("button", { name: /Midnight Lab/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Penthouse terrace")).not.toBeChecked();
});

test("places persistent collision-aware office furniture", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Office design" }).click();
  await page.getByLabel("Office object").selectOption("whiteboard");
  await page.getByLabel("X position").fill("2");
  await page.getByLabel("Z position").fill("8");
  await page.getByLabel("Rotation").fill("90");
  await page.getByRole("button", { name: "Place" }).click();
  await expect(page.getByText("Object placed and saved to the shared office.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Collaboration whiteboard" })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Office design" }).click();
  await expect(page.getByRole("button", { name: "Remove Collaboration whiteboard" })).toBeVisible();
  await page.getByRole("button", { name: "Remove Collaboration whiteboard" }).click();
  await expect(page.getByText("Object removed from the shared office.")).toBeVisible();
});

test("synchronizes presence across two office tabs", async ({ context }) => {
  const first = await context.newPage();
  await first.goto("/office");
  await expect(first.getByText("1 online", { exact: true }).first()).toBeVisible();
  const second = await context.newPage();
  await second.goto("/office");
  await expect(first.getByText("2 online", { exact: true }).first()).toBeVisible();
  await expect(second.getByText("2 online", { exact: true }).first()).toBeVisible();
  await first.getByLabel("Availability").selectOption("focus");
  await expect(second.getByText("focus", { exact: true })).toBeVisible();
  await second.close();
  await expect(first.getByText("1 online", { exact: true }).first()).toBeVisible();
});

test("forms an opt-in proximity audio group across nearby tabs", async ({ context }) => {
  test.setTimeout(90_000);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto("/office"), second.goto("/office")]);
  await expect(first.getByText("2 online", { exact: true }).first()).toBeVisible();
  await expect(second.getByText("2 online", { exact: true }).first()).toBeVisible();
  await Promise.all([
    first.getByRole("button", { name: "Enable proximity audio" }).click(),
    second.getByRole("button", { name: "Enable proximity audio" }).click(),
  ]);
  await expect(first.getByText("Proximity audio active")).toBeVisible();
  await expect(second.getByText("Proximity audio active")).toBeVisible();
  await expect(first.getByText(/Teammate nearby/)).toBeVisible();
  await Promise.all([
    first.getByRole("button", { name: "Disable proximity audio" }).click(),
    second.getByRole("button", { name: "Disable proximity audio" }).click(),
  ]);
  await expect(first.getByText("Proximity audio off")).toBeVisible();
});

test("merges and persists whiteboard changes across two tabs", async ({ context }) => {
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto("/office"), second.goto("/office")]);
  await Promise.all([
    first.getByRole("button", { name: "Whiteboard" }).click(),
    second.getByRole("button", { name: "Whiteboard" }).click(),
  ]);
  await expect(first.getByText(/Live · saved|Local sync · saved/)).toBeVisible();
  await expect(second.getByText(/Live · saved|Local sync · saved/)).toBeVisible();
  await first.getByRole("button", { name: "Note" }).click();
  await expect(second.getByLabel("Sticky note")).toBeVisible();
  await first.getByLabel("Sticky note").fill("Interview five design partners");
  await first.getByLabel("Sticky note").blur();
  await expect(second.getByLabel("Sticky note")).toHaveValue("Interview five design partners");
  await expect(first.getByText(/Live · saved|Local sync · saved/)).toBeVisible();
  await first.getByRole("button", { name: "Overview" }).click();
  await first.getByRole("button", { name: "Whiteboard" }).first().click();
  await expect(first.getByLabel("Sticky note")).toHaveValue("Interview five design partners");
});

test("joins a real permission-gated huddle across two tabs", async ({ context }) => {
  test.setTimeout(90_000);
  const first = await context.newPage();
  const second = await context.newPage();
  await Promise.all([first.goto("/office"), second.goto("/office")]);
  await first.getByRole("button", { name: "Start huddle" }).click();
  await second.getByRole("button", { name: "Start huddle" }).click();
  await Promise.all([
    first.getByRole("button", { name: "Audio only" }).click(),
    second.getByRole("button", { name: "Audio only" }).click(),
  ]);
  const firstDialog = first.getByRole("dialog");
  const secondDialog = second.getByRole("dialog");
  await expect(firstDialog.getByText("Teammate", { exact: true })).toBeVisible();
  await expect(secondDialog.getByText("Teammate", { exact: true })).toBeVisible();
  await expect(firstDialog.getByRole("button", { name: "Leave huddle" })).toBeVisible();
  await firstDialog.getByRole("button", { name: "Mute microphone" }).click();
  await expect(firstDialog.getByRole("button", { name: "Unmute microphone" })).toBeVisible();
  await Promise.all([
    firstDialog.getByRole("button", { name: "Leave huddle" }).click(),
    secondDialog.getByRole("button", { name: "Leave huddle" }).click(),
  ]);
});

test("persists avatar nameplate customization, discards canceled status edits, and filters teammates in People rail", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Customize Avatar" }).click();
  const dialog = page.getByRole("dialog", { name: "Customize Your 3D Avatar" });
  await dialog.getByRole("button", { name: "do not disturb" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByLabel("Availability")).toHaveValue("available");

  await page.getByRole("button", { name: "Customize Avatar" }).click();
  const reopened = page.getByRole("dialog", { name: "Customize Your 3D Avatar" });
  await reopened.locator("#avatar-display-name").fill("Ava Product");
  await reopened.getByRole("button", { name: "focus" }).click();
  await reopened.getByRole("button", { name: "Save Changes" }).click();
  await expect(reopened).toHaveCount(0);
  await expect(page.getByLabel("Availability")).toHaveValue("focus");

  await page.reload();
  await page.getByRole("button", { name: "Open people and tasks panel" }).click();
  await expect(page.getByText("Ava Product (You)")).toBeVisible();
  await page.getByLabel("Filter teammates in office").fill("Architect");
  await expect(page.getByText("Alex", { exact: true })).toBeVisible();
  await expect(page.getByText("Maya", { exact: true })).toHaveCount(0);
});
