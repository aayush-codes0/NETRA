import { expect, test } from "@playwright/test";
import path from "path";

test("NETRA Full Academic E2E Workflow", async ({ page }) => {
  const caseTitle = `E2E Browser Test Case ${Date.now()}`;
  // 1. Login
  await page.goto("/login");
  await page.getByLabel("Username").fill("investigator");
  await page.getByLabel("Password").fill("investigator123");
  await page.getByRole("button", { name: /Sign in/i }).click();
  await expect(page).toHaveURL(/\/dashboard/);

  // 2. Verify Dashboard KPIs
  await expect(page.getByText("Cases").first()).toBeVisible();
  await expect(page.getByText("Uploaded Documents")).toBeVisible();
  await expect(page.getByText("Entity Category Distribution")).toBeVisible();

  // 3. Create a fictional case
  await page.getByRole("link", { name: "Case Management" }).click();
  await expect(page).toHaveURL(/\/cases/);
  await page.getByRole("button", { name: /New Case/i }).click();
  await page.getByPlaceholder("e.g., Missing Spectrometer — Chemistry Lab").fill(caseTitle);
  await page.getByPlaceholder("Describe the synthetic academic scenario...").fill("Synthetic browser E2E test.");
  await page.getByRole("button", { name: "Create Case" }).click();
  await expect(page.getByText(caseTitle)).toBeVisible();

  // 4. Upload a synthetic TXT document
  await page.getByRole("link", { name: "Document Ingestion" }).click();
  await expect(page).toHaveURL(/\/documents/);
  const caseSelect = page.locator("select").first();
  await expect(caseSelect.locator("option", { hasText: caseTitle })).toHaveCount(1);
  const targetVal = await caseSelect.locator("option", { hasText: caseTitle }).getAttribute("value");
  if (targetVal) await caseSelect.selectOption(targetVal);
  const sampleFile = path.resolve(process.cwd(), "../sample_datasets/missing_lab_equipment.txt");
  await page.locator('input[type="file"]').setInputFiles(sampleFile);
  await page.getByRole("button", { name: "Upload Document" }).click();
  await expect(page.getByText(/Uploaded "missing_lab_equipment.txt"/i)).toBeVisible();

  // 5. Process the uploaded document
  await page.getByRole("button", { name: "Process" }).first().click();
  await expect(page.getByText(/Processed document in/i)).toBeVisible();

  // 6. Review & approve extracted entities, then save to graph
  await page.getByRole("link", { name: "Extraction Review", exact: true }).click();
  await expect(page).toHaveURL(/\/review/);
  const approveButtons = page.locator('button[title="Approve"]');
  await expect(approveButtons.first()).toBeVisible();
  const count = await approveButtons.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < Math.min(3, count); i++) {
    const btn = approveButtons.nth(i);
    if (await btn.isEnabled()) {
      await btn.click();
    }
  }
  const saveBtn = page.getByRole("button", { name: /Save Approved to Graph/i });
  await expect(saveBtn).toBeEnabled();
  await saveBtn.click();
  await expect(page.getByText(/Saved .* entities/i)).toBeVisible();

  // 7. Open Network Graph & test controls
  await page.getByRole("link", { name: "Network Graph" }).click();
  await expect(page).toHaveURL(/\/graph/);
  await expect(page.locator("#cy")).toBeVisible();
  await page.getByRole("button", { name: /Labels On/i }).click();
  await expect(page.getByRole("button", { name: /Labels Off/i })).toBeVisible();
  await page.getByLabel("Graph layout").selectOption("circle");
  await page.getByRole("button", { name: "Fullscreen" }).click();
  await expect(page.getByRole("button", { name: "Close" })).toBeVisible();
  await page.getByRole("button", { name: "Close" }).click();

  // 8. Check NLP Extraction workspace
  await page.getByRole("link", { name: "NLP Extraction" }).click();
  await expect(page).toHaveURL(/\/nlp/);
  await page.getByRole("button", { name: "Run NLP Pipeline" }).click();
  await expect(page.getByText("rule-based-ner").first()).toBeVisible();

  // 9. Check Reports & Evaluation metrics
  await page.getByRole("link", { name: "Reports" }).click();
  await expect(page).toHaveURL(/\/reports/);
  await expect(page.getByText("PRECISION", { exact: true })).toBeVisible();
  await expect(page.getByText("RECALL", { exact: true })).toBeVisible();
  await expect(page.getByText("F1-SCORE", { exact: true })).toBeVisible();

  // 10. Refresh browser & verify persistence
  await page.reload();
  await expect(page.getByText("Reports & Result Analysis")).toBeVisible();
  await page.getByRole("link", { name: "Case Management" }).click();
  await expect(page.getByText(caseTitle)).toBeVisible();
});
