import { test, expect } from "@playwright/test";

test("Debug Dashboard Load", async ({ page }) => {
  page.on("console", (msg) => console.log(`BROWSER CONSOLE [${msg.type()}]:`, msg.text()));
  page.on("pageerror", (err) => console.log("BROWSER ERROR:", err.message));
  page.on("response", (res) => console.log(`HTTP ${res.status()} ${res.url()}`));

  await page.goto("/login");
  await page.fill("#username", "investigator");
  await page.fill("#password", "investigator123");
  await page.click("button:has-text('Sign in to workspace')");

  await page.waitForTimeout(3000);
  console.log("CURRENT URL:", page.url());
  const bodyText = await page.innerText("body");
  console.log("PAGE BODY SNIPPET:", bodyText.slice(0, 300));
  await page.screenshot({ path: "test-results/screenshots/debug_dashboard.png" });
});
