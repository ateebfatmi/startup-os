import { expect, test } from "@playwright/test";

test("schedules a persistent workspace meeting", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Meetings" }).click();
  await page.getByRole("button", { name: "Schedule meeting" }).click();
  await page.getByLabel("Title").fill("Investor readiness review");
  await page.getByLabel("Agenda").fill("Review metrics, narrative, and open diligence items.");
  await page.getByLabel("Starts").fill("2026-11-03T10:00");
  await page.getByRole("dialog").getByRole("button", { name: "Schedule meeting" }).click();
  await expect(page.getByText("Investor readiness review")).toBeVisible();
});

test("persists shared meeting notes and linked resources", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Meetings" }).click();
  await page.getByRole("button", { name: "Notes & resources" }).first().click();
  const dialog = page.getByRole("dialog", { name: /workspace$/ });
  await dialog.getByLabel("Shared meeting notes").fill("Decision: ship the guided beta on Friday.");
  await dialog.getByRole("button", { name: "Save notes" }).click();
  await expect(dialog.getByText("Meeting notes saved")).toBeVisible();
  await dialog.getByLabel("Resource title").fill("Launch brief");
  await dialog.getByLabel("Resource URL").fill("https://example.com/launch-brief");
  await dialog.getByLabel("Resource description").fill("Final launch narrative and owners");
  await dialog.getByRole("button", { name: "Link resource" }).click();
  await expect(dialog.getByRole("link", { name: /Launch brief/ })).toBeVisible();
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Notes & resources" }).first().click();
  await expect(page.getByRole("dialog", { name: /workspace$/ }).getByLabel("Shared meeting notes")).toHaveValue("Decision: ship the guided beta on Friday.");
});

test("creates a measurable company objective", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Goals" }).click();
  await page.getByRole("button", { name: "New objective" }).click();
  const dialog = page.getByRole("dialog", { name: "Create an objective" });
  await dialog.getByRole("textbox", { name: "Objective", exact: true }).fill("Reach repeatable activation");
  await dialog.getByRole("textbox", { name: "Description" }).fill("Turn onboarding into a repeatable growth loop.");
  await dialog.getByRole("textbox", { name: "First key result" }).fill("Activate 50 qualified teams");
  await dialog.getByLabel("Target value").fill("50");
  await dialog.getByRole("button", { name: "Create objective" }).click();
  await expect(page.getByText("Reach repeatable activation")).toBeVisible();
  await expect(page.getByText("Activate 50 qualified teams")).toBeVisible();
});

test("opens and reads workspace notifications", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Notifications" }).click();
  await expect(page.getByText("Welcome to CrewVilla")).toBeVisible();
  await page.getByText("Welcome to CrewVilla").click();
  await expect(page.getByText("0 unread")).toBeVisible();
});

test("keeps commercial billing inert in local demo mode", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Billing" }).click();
  await expect(page.getByText("Billing checkout is disabled in local/preview mode.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose Pro" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Choose Business" })).toBeDisabled();
});

test("navigates with the command search and renders executive analytics", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Search workspace" }).click();
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await search.getByRole("textbox", { name: "Search destinations" }).fill("Analytics");
  await search.getByRole("button", { name: "Analytics Plan & ship" }).click();
  await expect(page.getByRole("heading", { name: "Operating pulse" })).toBeVisible();
  await expect(page.getByText("Task completion")).toBeVisible();
});

test("shows secure integration setup without exposing connect actions in demo mode", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Integrations" }).click();
  await expect(page.getByRole("heading", { name: "Connect your operating stack" })).toBeVisible();
  await expect(page.getByText("GitHub", { exact: true })).toBeVisible();
  await expect(page.getByText("VS Code", { exact: true })).toBeVisible();
  await expect(page.getByText("Spotify", { exact: true })).toBeVisible();
  await expect(page.getByText("Google Calendar", { exact: true })).toBeVisible();
  await expect(page.getByText("Slack", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Linear", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Setup guide" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /^Connect / })).toHaveCount(0);
});

test("supports multi-KR goals, objective completion, and meeting deletion", async ({ page }) => {
  await page.goto("/office");
  await page.getByRole("button", { name: "Goals" }).click();
  await page.getByRole("button", { name: "Add key result" }).first().click();
  await page.getByPlaceholder("Key result metric (e.g. Reach 95% retention)").fill("Ship 98% uptime");
  await page.getByLabel("Target value").fill("98");
  await page.getByRole("button", { name: "Add KR" }).click();
  await expect(page.getByText("Ship 98% uptime")).toBeVisible();

  await page.getByRole("button", { name: "Meetings" }).click();
  await page.getByRole("button", { name: "Delete meeting Weekly product pulse" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Weekly product pulse")).toHaveCount(0);
});

test("persists Focus sprint timer HUD countdown and Spatial Quick Chat room pings", async ({ page }) => {
  await page.goto("/office");
  // Quick Chat drawer room ping & send
  await page.getByRole("button", { name: "Open office chat" }).click();
  const drawer = page.getByRole("region", { name: "Quick office chat" });
  await expect(drawer).toBeVisible();
  await drawer.getByRole("button", { name: "Ping current room location" }).click();
  await drawer.getByRole("button", { name: "Send quick message" }).click();
  await expect(drawer.getByText(/Join me in/)).toBeVisible();
  await drawer.getByRole("button", { name: "Close office chat" }).click();

  // Persistent Focus sprint timer continues ticking in HUD after closing Focus dialog
  await page.getByRole("button", { name: "Search workspace" }).click();
  const search = page.getByRole("dialog", { name: "Search workspace" });
  await search.getByRole("textbox", { name: "Search destinations" }).fill("Focus Sprint Pod");
  await search.getByRole("button", { name: /Open Focus Sprint Pod/ }).click();

  const focusDialog = page.getByRole("dialog", { name: "Focus pod" });
  await focusDialog.getByRole("button", { name: "Do Not Disturb (Mute Audio)" }).click();
  await focusDialog.getByRole("button", { name: "Start focus session" }).click();
  await focusDialog.getByRole("button", { name: "Close dialog" }).click();

  await expect(page.getByText("Do Not Disturb", { exact: true })).toBeVisible();
  await expect(page.getByTitle(/Focus timer running/)).toBeVisible();
});

test("handles notification mark-all-read, chat search empty state, and whiteboard erase", async ({ page }) => {
  await page.goto("/office");

  await page.getByRole("button", { name: "Notifications" }).click();
  await page.getByRole("button", { name: "Mark all read" }).click();
  await expect(page.getByText("0 unread")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: "Messages" }).click();
  await page.getByLabel("Search messages").fill("zzz-nonexistent-query");
  await expect(page.getByText("No matching messages")).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(page.getByText("No matching messages")).toHaveCount(0);

  await page.getByRole("button", { name: "Whiteboard" }).click();
  await page.getByRole("button", { name: "Note" }).click();
  await expect(page.getByLabel("Sticky note")).toBeVisible();
  await page.getByRole("button", { name: "Erase" }).click();
  await page.getByLabel("Sticky note").click();
  await expect(page.getByLabel("Sticky note")).toHaveCount(0);
});

test("creates a custom channel in Messages and interacts with Breakroom Arcade", async ({ page }) => {
  await page.goto("/office");

  await page.getByRole("button", { name: "Messages" }).click();
  await page.getByRole("button", { name: "New channel" }).click();
  const channelModal = page.getByRole("dialog", { name: "Create a team channel" });
  await channelModal.getByPlaceholder("e.g. launch-ops").fill("Growth Ops");
  await channelModal.getByRole("button", { name: "Create Channel" }).click();
  await expect(page.getByRole("button", { name: "growth-ops" })).toBeVisible();

  await page.getByLabel(/Message #growth-ops/).fill("Launch checklist complete");
  await page.getByLabel(/Message #growth-ops/).press("Enter");
  await expect(page.getByText("Launch checklist complete")).toBeVisible();

  // Open Breakroom Arcade via Command Palette and verify 2048 & Snake accessible controls
  await page.getByRole("button", { name: "Search workspace" }).click();
  const palette = page.getByRole("dialog", { name: "Search workspace" });
  await palette.getByRole("textbox", { name: "Search destinations" }).fill("Breakroom Arcade");
  await palette.getByRole("button", { name: /Open Breakroom Arcade/ }).click();

  const arcadeDialog = page.getByRole("dialog", { name: "Breakroom Arcade Station" });
  await expect(arcadeDialog.getByRole("button", { name: "Slide tiles up" })).toBeVisible();
  await arcadeDialog.getByRole("button", { name: "Slide tiles up" }).click();
  await arcadeDialog.getByRole("button", { name: /Retro Snake/i }).click();
  await expect(arcadeDialog.getByRole("button", { name: "Steer snake right" })).toBeVisible();
  await arcadeDialog.getByRole("button", { name: "Close dialog" }).click();
});
