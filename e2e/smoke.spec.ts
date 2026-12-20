import { test, expect } from "@playwright/test";

test("landing page is public", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("main")).toContainText(/Services & Products|Layanan & Produk/);
  await expect(page.getByRole("link", { name: /Staff login|Login staf/ })).toBeVisible();
});

test("admin can log in, create a record and see it listed", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="username"]', "e2e");
  await page.fill('input[name="password"]', "e2e-password-123");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard");

  await page.goto("/vehicles");
  await page.getByRole("button", { name: /New Record/ }).click();

  const stamp = String(Date.now()).slice(-4);
  const plate = `AB${stamp}CD`;
  await page.fill('input[name="plate"]', plate);
  await page.fill('input[name="ownerName"]', "E2E Tester");
  await page.getByRole("button", { name: /Create Record/ }).click();

  const shown = `${plate.slice(0, 2)}-${plate.slice(2, 6)}-${plate.slice(6)}`;
  await expect(page.getByText(shown).first()).toBeVisible();
});

test("owner edit stays open until saved", async ({ page }) => {
  await page.goto("/login");
  await page.fill('input[name="username"]', "e2e");
  await page.fill('input[name="password"]', "e2e-password-123");
  await page.click('button[type="submit"]');
  await page.waitForURL("**/dashboard");

  // Open the first record from the list.
  await page.goto("/vehicles");
  await page.getByRole("link", { name: /Open/ }).first().click();
  await page.waitForURL("**/vehicles/**");

  await page.getByRole("link", { name: /^Edit$/ }).click();
  const nameInput = page.locator('input[name="ownerName"]');
  await expect(nameInput).toBeVisible();
  await nameInput.click();
  await nameInput.fill("Still Editing");
  await page.locator('input[name="brand"]').click();
  await expect(nameInput).toBeVisible();
  await expect(nameInput).toHaveValue("Still Editing");
});
