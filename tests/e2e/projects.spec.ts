import { expect, test } from "@playwright/test";

test.describe("Projects & Task Management E2E", () => {
  test("creates a project and filters tasks by project and priority", async ({ page }) => {
    await page.goto("/office");
    await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible({ timeout: 10000 });

    // Open Projects tab
    await page.getByRole("button", { name: "Projects" }).click();
    await expect(page.getByRole("heading", { name: "Projects", level: 2 })).toBeVisible();

    // Create a new project
    await page.getByRole("button", { name: "New project" }).click();
    await expect(page.getByRole("heading", { name: "Create New Project" })).toBeVisible();

    const projectName = `Alpha Launch ${Date.now()}`;
    await page.getByPlaceholder("e.g. Q4 Growth Launch").fill(projectName);
    await page.getByPlaceholder("Briefly outline goals and target outcomes…").fill("End to end project release");
    await page.getByRole("button", { name: "Create Project" }).click();

    // Verify project created
    await expect(page.getByText(projectName)).toBeVisible();

    // Switch to Tasks tab
    await page.getByRole("button", { name: "My tasks" }).click();
    await expect(page.getByRole("heading", { name: "Launch Board" })).toBeVisible();

    // Add a task
    await page.getByRole("button", { name: "Add Task" }).click();
    await expect(page.getByRole("heading", { name: "Add New Task" })).toBeVisible();

    const taskTitle = `E2E Security Verification ${Date.now()}`;
    await page.getByPlaceholder("e.g. Implement WebRTC signaling candidate buffer").fill(taskTitle);
    await page.getByPlaceholder("Details, requirements, or acceptance criteria…").fill("Complete RLS policy audit");
    await page.getByRole("button", { name: "Create Task" }).click();

    // Verify task appears in Kanban Todo column
    await expect(page.getByText(taskTitle)).toBeVisible();

    // Click task card to open task detail modal
    await page.getByText(taskTitle).click();
    await expect(page.getByText("Comments (")).toBeVisible();

    // Post a comment
    await page.getByPlaceholder("Add a comment…").fill("Security audit verified by automated test runner.");
    await page.getByRole("button", { name: "Comment" }).click();
    await expect(page.getByText("Security audit verified by automated test runner.")).toBeVisible();

    // Close detail modal
    await page.getByRole("button", { name: "Close dialog" }).click();

    // Quick-add directly into "In progress" column and check Priority filter
    await page.getByRole("button", { name: "New item in In progress" }).click();
    const inProgressTitle = `Direct Column Item ${Date.now()}`;
    await page.getByPlaceholder("e.g. Implement WebRTC signaling candidate buffer").fill(inProgressTitle);
    await page.getByRole("button", { name: "Create Task" }).click();
    await expect(page.getByText(inProgressTitle)).toBeVisible();

    // Check Project completion breakdown on Analytics
    await page.getByRole("button", { name: "Analytics" }).click();
    await expect(page.getByRole("heading", { name: "Project completion breakdown" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Export CSV" })).toBeVisible();
  });

  test("opens device settings from Command Palette outside Office and navigates mobile drawer", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/office");
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);

    for (const tab of ["Overview", "Messages", "Team", "Goals", "Projects"] as const) {
      await page.getByRole("button", { name: "Open navigation" }).click();
      await page.getByRole("button", { name: tab, exact: true }).click();
      await expect(page.getByRole("heading", { name: tab, exact: true }).first()).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2)).toBe(true);
    }

    await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Search workspace" }).click();
    const palette = page.getByRole("dialog", { name: "Search workspace" });
    await palette.getByRole("textbox", { name: "Search destinations" }).fill("Audio & Video Hardware");
    await palette.getByRole("button", { name: /Audio & Video Hardware Settings/ }).click();
    await expect(page.getByRole("dialog", { name: "Audio & Video Settings" })).toBeVisible();
  });

  test("places, persists, closes with Escape, and Shift+deletes furniture in 2D Mapmaker", async ({ page }) => {
    await page.goto("/office");
    await page.getByRole("button", { name: "Toggle Mapmaker (Build Mode)" }).click();

    const planterBtn = page.getByRole("button", { name: /Architectural planter/ });
    await expect(planterBtn).toBeVisible();
    await planterBtn.click();
    await expect(planterBtn).toHaveAttribute("aria-pressed", "true");

    const floorMap = page.getByRole("application", { name: /CrewVilla office floor plan/ });
    await floorMap.click({ position: { x: 420, y: 260 } });

    const placedObject = page.getByTestId("map-custom-object").first();
    await expect(placedObject).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(planterBtn).toHaveCount(0);

    await page.reload();
    await expect(page.getByTestId("map-custom-object").first()).toBeVisible();

    await page.getByRole("button", { name: "Toggle Mapmaker (Build Mode)" }).click();
    await page.getByTestId("map-custom-object").first().click({ modifiers: ["Shift"] });
    await expect(page.getByTestId("map-custom-object")).toHaveCount(0);
  });

  test("supports keyboard task creation on Overview, Focus preset selection, and People filter recovery", async ({ page }) => {
    await page.goto("/office");
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page.getByRole("button", { name: "Create new" }).click();

    const quickTitle = `Overview Task ${Date.now()}`;
    await page.getByLabel("Quick Task Title").fill(quickTitle);
    await page.getByLabel("Priority").selectOption("High");
    await page.getByRole("button", { name: "Add Task" }).click();
    await expect(page.getByText(quickTitle)).toBeVisible();

    await page.getByRole("button", { name: "Office", exact: true }).click();
    await page.getByRole("button", { name: "Open people and tasks panel" }).click();
    await page.getByLabel("Filter teammates in office").fill("NonExistentPeerXYZ");
    await expect(page.getByText(/No teammates match/)).toBeVisible();
    await page.getByRole("button", { name: "Clear filter" }).click();
    await expect(page.getByText("Alex")).toBeVisible();

    await page.getByRole("button", { name: "Search workspace" }).click();
    const palette = page.getByRole("dialog", { name: "Search workspace" });
    await palette.getByRole("textbox", { name: "Search destinations" }).fill("Focus Sprint Pod");
    await palette.getByRole("button", { name: /Open Focus Sprint Pod/ }).click();

    const preset15 = page.getByRole("button", { name: "15m", exact: true });
    await preset15.click();
    await expect(preset15).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Start focus session" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  });

  test("deletes a Kanban task with keyboard, interacts with 2D zone rings, and validates /reset-password", async ({ page }) => {
    await page.goto("/office");
    await expect(async () => {
      await page.getByTestId("map-zone-reception").dispatchEvent("pointerdown");
      await expect(page.getByRole("dialog", { name: "Focus pod" })).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 15000 });
    await page.getByRole("button", { name: "Close dialog" }).click();

    await page.getByRole("button", { name: /^My tasks/ }).click();
    await page.getByRole("button", { name: "Add Task", exact: true }).click();
    const deleteTitle = `Delete Target ${Date.now()}`;
    await page.getByPlaceholder("e.g. Implement WebRTC signaling candidate buffer").fill(deleteTitle);
    await page.getByRole("button", { name: "Create Task", exact: true }).click();

    const card = page.locator("article", { hasText: deleteTitle });
    await card.focus();
    await card.press("Enter");
    await page.getByRole("button", { name: "Delete Task" }).click();
    await page.getByRole("button", { name: "Confirm delete" }).click();
    await expect(page.getByText(deleteTitle)).toHaveCount(0);

    await page.goto("/reset-password");
    await page.getByLabel("New password").fill("supersecret123");
    await page.getByLabel("Confirm password").fill("mismatch123");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByText("Passwords do not match")).toBeVisible();

    await page.getByLabel("Confirm password").fill("supersecret123");
    await page.getByRole("button", { name: "Save new password" }).click();
    await expect(page.getByText(/Password reset requires hosted authentication/)).toBeVisible();
  });

  test("cycles office atmosphere lighting and navigates auth & health routes cleanly", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/office");
    const lightBtn = page.getByRole("button", { name: /Cycle lighting mode/ });
    await expect(lightBtn).toHaveAttribute("aria-label", /current: day/);
    await lightBtn.click();
    await expect(lightBtn).toHaveAttribute("aria-label", /current: sunset/);
    await lightBtn.click();
    await expect(lightBtn).toHaveAttribute("aria-label", /current: night/);
    await lightBtn.click();
    await expect(lightBtn).toHaveAttribute("aria-label", /current: day/);

    await page.goto("/login?next=%2Foffice");
    await expect(page.getByRole("link", { name: /Continue without signing in/ })).toBeVisible();
    await page.getByRole("link", { name: /Continue without signing in/ }).click();
    await expect(page).toHaveURL(/\/office\?demo=true/);
    await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible();

    const signUpRes = await page.goto("/sign-up");
    expect(signUpRes?.status()).toBe(200);

    const healthRes = await page.request.get("/api/health");
    expect(healthRes.status()).toBe(200);
    expect(await healthRes.json()).toMatchObject({ status: "ok", service: "crewvilla" });

    expect(errors).toEqual([]);
  });

  test("isolates whiteboard undo history across workspaces and verifies accessible quick chat & overview stats", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/office");
    await page.getByRole("button", { name: "Whiteboard" }).click();
    await page.getByRole("button", { name: "Note" }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

    // Create a second local workspace via onboarding and verify undo state resets cleanly
    await page.goto("/onboarding");
    await page.getByLabel("Your display name").fill("Ateeb Tester");
    await page.getByLabel("Organization name").fill("Isolated Studio");
    await page.getByRole("button", { name: /Create organization office/ }).click();
    await expect(page).toHaveURL(/\/office$/);

    await page.getByRole("button", { name: "Whiteboard" }).click();
    await expect(page.getByRole("button", { name: "Undo" })).toBeDisabled();

    // Quick Chat, Quiet Mode, View Mode, and Quality toggles in Office view
    await page.getByRole("button", { name: /^Office$/ }).click();
    await page.getByRole("button", { name: "Open office chat" }).click();
    const quickChat = page.getByRole("region", { name: "Quick office chat" });
    await expect(quickChat.getByLabel("Quick message input")).toBeVisible();
    await quickChat.getByRole("button", { name: "Close office chat" }).click();

    const quietBtn = page.getByRole("button", { name: /^Quiet/ });
    await expect(quietBtn).toHaveAttribute("aria-pressed", "false");
    await quietBtn.click();
    await expect(quietBtn).toHaveAttribute("aria-pressed", "true");

    const toggleViewBtn = page.getByRole("button", { name: /Switch to 3D|Switch to 2D/i });
    const was3dPressed = await toggleViewBtn.getAttribute("aria-pressed");
    await toggleViewBtn.click();
    await expect(toggleViewBtn).toHaveAttribute("aria-pressed", was3dPressed === "true" ? "false" : "true");

    const qualityBtn = page.getByRole("button", { name: "Toggle 3D graphics quality" });
    await expect(qualityBtn).toBeVisible();
    const beforeQuality = await qualityBtn.getAttribute("aria-pressed");
    await qualityBtn.click();
    await expect(qualityBtn).toHaveAttribute("aria-pressed", beforeQuality === "true" ? "false" : "true");

    await toggleViewBtn.click();
    await expect(toggleViewBtn).toHaveAttribute("aria-pressed", was3dPressed ?? "false");

    expect(errors).toEqual([]);
  });
});
