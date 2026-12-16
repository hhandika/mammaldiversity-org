/**
 * Stroke icons (24×24, round caps) shared by the sortable tables. Each icon
 * is a list of SVG path `d` strings, drawn with `currentColor`.
 */
export const ICONS = {
  search: ["M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15Z", "m21 21-5.2-5.2"],
  download: ["M12 3v12", "m7 10 5 5 5-5", "M5 21h14"],
  sortNone: ["m7 9 5-5 5 5", "m7 15 5 5 5-5"],
  sortAsc: ["m6 15 6-6 6 6"],
  sortDesc: ["m6 9 6 6 6-6"],
  first: ["m17 18-6-6 6-6", "M7 6v12"],
  previous: ["m15 18-6-6 6-6"],
  next: ["m9 18 6-6-6-6"],
  last: ["m7 18 6-6-6-6", "M17 6v12"],
  reset: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5"],
} as const;

export type IconName = keyof typeof ICONS;

/** Shared outline style for the table's small buttons, selects and fields. */
export const OUTLINE_CONTROL =
  "rounded-lg border border-spectra-300 bg-white text-spectra-900 shadow-sm transition-colors hover:border-spectra-400 hover:bg-spectra-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spectra-400/60 dark:border-spectra-700 dark:bg-spectra-950 dark:text-spectra-100 dark:hover:border-spectra-500 dark:hover:bg-spectra-900";
