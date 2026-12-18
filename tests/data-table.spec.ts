import { expect, test } from "@playwright/test";

test("country table sorts by living species and searches by column", async ({ page }) => {
  await page.goto("/country/");
  await expect(page.getByRole("navigation", { name: "Countries and regions pages" })).toBeVisible();
  const table = page.getByRole("table", { name: "Countries and regions" });
  const living = table.getByRole("columnheader", { name: /^Living Species/ });
  await living.getByRole("button").click();
  await living.getByRole("button").click();
  await expect(living).toHaveAttribute("aria-sort", "descending");
  const counts = (await table.locator("tbody tr td:nth-child(5)").allTextContents())
    .map((count) => Number(count.replaceAll(",", "")));
  expect(counts).toEqual([...counts].sort((a, b) => b - a));
  await expect(page).toHaveURL(/#countries-sort=living&countries-dir=desc/);

  await page.getByRole("combobox", { name: "Search in column" }).selectOption("name");
  await page.getByRole("searchbox", { name: "Search countries" }).fill("guinea");
  // The search is debounced; wait for the filtered count in the title.
  await expect(page.getByRole("heading", { name: /\(\d+ of [\d,]+\)/ })).toBeVisible();
  for (const name of await table.locator("tbody tr td:first-child").allTextContents()) {
    expect(name.toLowerCase()).toContain("guinea");
  }
});

test("country table downloads the visible rows as CSV", async ({ page }) => {
  await page.goto("/country/");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /CSV/ }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("mdd-country-diversity.csv");
});

test("taxonomy table sorts within each level and resets", async ({ page }) => {
  await page.goto("/explore/taxonomy-table/");
  // All levels share one flat body; order rows are the ones without a parent.
  const orders = page.locator(
    "#taxonomy-table > table > tbody > tr[data-sort-row]:not([data-parent])",
  );
  const rodentFamilies = page.locator(
    '#taxonomy-table tr[data-sort-row][data-parent="order-Rodentia"]',
  );
  const phylogenetic = await orders.evaluateAll((rows) =>
    rows.map((row) => (row as HTMLElement).dataset.name),
  );
  // Look up controls in the header and toolbar only: a page-wide role query
  // walks all ~8,000 table rows and can exceed the timeout in Firefox.
  const header = page
    .locator("#taxonomy-table thead")
    .getByRole("columnheader", { name: /^Living species/ });
  await header.getByRole("button").click();
  await header.getByRole("button").click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  const living = await orders.evaluateAll((rows) =>
    rows.map((row) => Number((row as HTMLElement).dataset.living)),
  );
  expect(living).toEqual([...living].sort((a, b) => b - a));
  expect(await orders.first().getAttribute("data-name")).toBe("Rodentia");

  // Families are sorted within their order, and every row still follows
  // its parent, so a subtree moves with it.
  const familyLiving = await rodentFamilies.evaluateAll((rows) =>
    rows.map((row) => Number((row as HTMLElement).dataset.living)),
  );
  expect(familyLiving.length).toBeGreaterThan(1);
  expect(familyLiving).toEqual([...familyLiving].sort((a, b) => b - a));
  const childBeforeParent = await page
    .locator("#taxonomy-table > table > tbody")
    .evaluate((tbody) => {
      const rows = Array.from(tbody.children) as HTMLElement[];
      const position = new Map(rows.map((row, i) => [row.dataset.key, i]));
      return rows.filter(
        (row, i) =>
          row.dataset.parent !== undefined &&
          !((position.get(row.dataset.parent) ?? Infinity) < i),
      ).length;
    });
  expect(childBeforeParent).toBe(0);

  await page
    .locator("[data-taxon-table] > header")
    .getByRole("button", { name: "Reset to phylogenetic order" })
    .click();
  expect(
    await orders.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.name)),
  ).toEqual(phylogenetic);
});
