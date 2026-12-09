import { expect, test } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const SCREENSHOT_DIR = path.resolve("./test-results/screenshots");

test.beforeAll(async () => {
  if (!fs.existsSync(SCREENSHOT_DIR)) {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  }
});

// Helper for authenticating before tests
async function performLogin(page: any) {
  await page.goto("/login");
  await page.fill("#username", "investigator");
  await page.fill("#password", "investigator123");
  await page.click("button:has-text('Sign in to workspace')");
  await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });
  await expect(page.locator("#hero-cy")).toBeVisible({ timeout: 12000 });
}

test.describe("NETRA Criminal Network Investigation Flow", () => {
  test("01 - Investigator Login & Authentication", async ({ page }) => {
    await page.goto("/login");

    // Verify Login page elements
    await expect(page.locator(".login-hero-badge")).toBeVisible();
    await expect(page.locator(".login-form-panel")).toBeVisible();

    // Fill credentials
    await page.fill("#username", "investigator");
    await page.fill("#password", "investigator123");

    await page.screenshot({ path: `${SCREENSHOT_DIR}/01_login_page.png` });

    // Submit
    await page.click("button:has-text('Sign in to workspace')");

    // Verify redirection to /dashboard
    await expect(page).toHaveURL(/.*dashboard/, { timeout: 10000 });
    await expect(page.locator("#hero-cy")).toBeVisible({ timeout: 12000 });
  });

  test("02 - Investigation Workspace & Hero Network Graph", async ({ page }) => {
    await performLogin(page);

    // Verify Hero Network Graph canvas exists
    const cyCanvas = page.locator("#hero-cy");
    await expect(cyCanvas).toBeVisible();

    // Verify Action Bar and Scope
    await expect(page.locator("text=NETWORK SNAPSHOT")).toBeVisible();
    await expect(page.locator("text=KEY DISCOVERIES")).toBeVisible();
    await expect(page.locator("text=RECENT EVIDENCE")).toBeVisible();

    // Verify entity legend
    await expect(page.locator(".graph-key")).toBeVisible();

    // Take screenshot of the flagship workspace
    await page.screenshot({ path: `${SCREENSHOT_DIR}/02_investigation_workspace.png` });
  });

  test("03 - Connection Discovery Engine (A -> Z Path Discovery)", async ({ page }) => {
    await performLogin(page);

    // Wait for graph to load
    await page.waitForSelector("#hero-cy", { timeout: 10000 });

    // Select Source and Target in Connection Discovery Tool
    const sourceSelect = page.getByRole("combobox", { name: "FROM" });
    const targetSelect = page.getByRole("combobox", { name: "TO" });

    await sourceSelect.selectOption("ent-arjun");
    await targetSelect.selectOption("ent-kavita");

    // Click FIND PATH
    const findPathBtn = page.locator("button:has-text('FIND PATH')");
    await findPathBtn.click();

    // Verify CONNECTION DISCOVERED banner appears
    await expect(page.locator("text=CONNECTION FOUND")).toBeVisible({ timeout: 10000 });
    await expect(page.locator(".path-chain")).toBeVisible();

    // Verify Evidence Ledger bound records updated
    await expect(page.locator(".evidence-preview a").first()).toBeVisible();

    // Take screenshot of discovered path
    await page.screenshot({ path: `${SCREENSHOT_DIR}/03_connection_discovered_path.png` });
  });

  test("04 - Cryptographic Evidence Verification & Tamper Drill", async ({ page }) => {
    await performLogin(page);

    // Navigate to Evidence Ledger
    await page.goto("/evidence");
    await expect(page.getByRole("heading", { name: "Evidence Records" })).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/04_evidence_ledger.png` });

    // Go to standard record (ev-harbor-kyc)
    await page.goto("/evidence/ev-harbor-kyc");
    await expect(page.locator("text=KYC extract — Arjun Malhotra")).toBeVisible();

    // Click Verify Evidence
    const verifyBtn = page.locator("button:has-text('Verify evidence')");
    await verifyBtn.click();

    // Verify Integrity Verified badge
    await expect(page.locator("text=Integrity verified")).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/05_evidence_integrity_verified.png` });

    // Navigate to the intentional Integrity Drill record
    await page.goto("/evidence/ev-integrity-drill");
    await expect(page.locator("text=Integrity drill record").first()).toBeVisible();

    // Click Verify Evidence on drill record
    await page.click("button:has-text('Verify evidence')");

    // Verify Integrity Mismatch is correctly identified
    await expect(page.locator("text=Integrity mismatch")).toBeVisible({ timeout: 8000 });
    await page.screenshot({ path: `${SCREENSHOT_DIR}/06_evidence_tamper_drill_mismatch.png` });
  });

  test("05 - Investigation Reasoning Copilot (Grounded 3-Part Synthesis)", async ({ page }) => {
    await performLogin(page);

    // Navigate to Copilot
    await page.goto("/copilot");
    await expect(page.locator("text=NETRA Investigation Copilot")).toBeVisible();

    // Formulate Query
    await page.fill("textarea", "How is Arjun Malhotra connected to Kavita Sen?");
    await page.click("button:has-text('Run Investigation Query')");

    // Verify 3-part structured synthesis
    await expect(page.locator("text=1. Grounded Analytical Synthesis")).toBeVisible({ timeout: 15000 });
    await expect(page.locator("text=2. Discovered Network Path")).toBeVisible();
    await expect(page.locator("text=3. Supporting Evidence Records")).toBeVisible();

    await page.screenshot({ path: `${SCREENSHOT_DIR}/07_copilot_investigation_reasoning.png` });
  });
});
