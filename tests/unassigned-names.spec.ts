import { expect, test } from "@playwright/test";

const tableName = "Unassigned scientific names";

// The server sends every row; the table pages them once it hydrates, which
// is when its page controls appear.
async function waitForTable(page: import("@playwright/test").Page) {
  await expect(
    page.getByRole("navigation", { name: `${tableName} pages` }),
  ).toBeVisible();
}

test("unassigned names have linked IDs, adjacent family and genus, and both statuses", async ({ page }) => {
  await page.goto("/explore/synonyms/");
  await waitForTable(page);
  const table = page.getByRole("table", { name: tableName });
  await expect(table.getByRole("columnheader")).toHaveText([
    "Name ID", "Hesperomys ID", "Family", "Genus", "Root name",
    "Author", "Year", "Validity", "Nomenclatural status",
  ].map((label) => new RegExp(`^${label}`)));
  const rows = table.locator("tbody tr");
  await expect(rows).toHaveCount(50);
  const cells = rows.first().getByRole("cell");
  const link = cells.nth(1).getByRole("link");
  const id = await link.innerText();
  expect(id).toMatch(/^[1-9]\d*$/);
  await expect(link).toHaveAttribute("href", `https://hesperomys.com/n/${id}`);
  // Sorted by name ID, the first row may have no genus; some row has one.
  await expect(rows.locator("td:nth-child(4) i").first()).toHaveText(/\w+/);
  for (const index of [7, 8]) {
    await expect(cells.nth(index)).toHaveText(/\S/);
    await expect(cells.nth(index)).not.toContainText("_");
  }
});

test("unassigned family and genus use plain em dashes", async ({ page }) => {
  await page.goto("/explore/synonyms/#names-size=100&names-page=5");
  await waitForTable(page);
  const rows = page.getByRole("table", { name: tableName }).locator("tbody tr");
  await expect(rows).toHaveCount(100);
  for (const column of [3, 4]) {
    const cells = rows.locator(`td:nth-child(${column})`);
    await expect(cells.filter({ hasText: /^—$/ }).first()).toBeVisible();
    await expect(cells.filter({ hasText: /incertae[_ ]sedis/ })).toHaveCount(0);
    await expect(cells.locator("i").filter({ hasText: "—" })).toHaveCount(0);
  }
});

test("unassigned names page, sort and keep their state in the URL", async ({ page }) => {
  await page.goto("/explore/synonyms/");
  await waitForTable(page);
  const table = page.getByRole("table", { name: tableName });
  const nav = page.getByRole("navigation", { name: `${tableName} pages` });
  const ids = table.locator("tbody tr td:first-child");
  const firstPage = await ids.allTextContents();

  await nav.getByRole("button", { name: "Next page" }).click();
  await expect(page).toHaveURL(/#names-page=2$/);
  await expect(ids).toHaveCount(50);
  expect(await ids.allTextContents()).not.toEqual(firstPage);
  await nav.getByRole("button", { name: "Previous page" }).click();
  await expect(ids).toHaveText(firstPage);

  const yearHeader = table.getByRole("columnheader", { name: /^Year/ });
  await yearHeader.getByRole("button").click();
  await expect(yearHeader).toHaveAttribute("aria-sort", "ascending");
  await yearHeader.getByRole("button").click();
  await expect(yearHeader).toHaveAttribute("aria-sort", "descending");
  const years = (await table.locator("tbody tr td:nth-child(7)").allTextContents())
    .filter((year) => year !== "—")
    .map(Number);
  expect(years).toEqual([...years].sort((a, b) => b - a));

  await expect(page).toHaveURL(/#names-sort=year&names-dir=desc$/);
  await page.reload();
  await expect(table.getByRole("columnheader", { name: /^Year/ })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
});

test("old paged unassigned name links open the same rows", async ({ page }) => {
  await page.goto("/explore/synonyms/2/");
  await expect(page).toHaveURL(/\/explore\/synonyms\/#names-page=2$/);
  await expect(
    page.getByRole("table", { name: tableName }).locator("tbody tr"),
  ).toHaveCount(50);
  await expect(page.getByText(/^51–100 of /)).toBeVisible();
});
