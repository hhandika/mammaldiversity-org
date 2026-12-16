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
  const orders = page.locator("#taxonomy-table > table > tbody > tr[data-sort-row]");
  const phylogenetic = await orders.evaluateAll((rows) =>
    rows.map((row) => (row as HTMLElement).dataset.name),
  );
  const header = page.getByRole("columnheader", { name: /^Living species/ });
  await header.getByRole("button").click();
  await header.getByRole("button").click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  const living = await orders.evaluateAll((rows) =>
    rows.map((row) => Number((row as HTMLElement).dataset.living)),
  );
  expect(living).toEqual([...living].sort((a, b) => b - a));
  expect(await orders.first().getAttribute("data-name")).toBe("Rodentia");

  await page.getByRole("button", { name: "Reset to phylogenetic order" }).click();
  expect(
    await orders.evaluateAll((rows) => rows.map((row) => (row as HTMLElement).dataset.name)),
  ).toEqual(phylogenetic);
});
