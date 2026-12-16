import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { ICONS, OUTLINE_CONTROL, type IconName } from "./icons";

/**
 * A sortable, searchable, paged table styled after the MDD app's statistics
 * tables. The server renders every row in the default order, so the table
 * is complete without JavaScript; once hydrated it pages the rows and shows
 * the search, sort and page controls.
 */

export type CellValue = string | number;

export interface DataTableColumn {
  key: string;
  label: string;
  numeric?: boolean;
  /** For numeric IDs and years: sort as numbers, show without separators. */
  plainNumber?: boolean;
  italic?: boolean;
}

export interface DataTableRow {
  values: Record<string, CellValue>;
  /** Link targets by column key. External links open in a new tab. */
  links?: Record<string, string>;
}

interface DataTableProps {
  /** Short unique id, used to prefix the URL hash keys. */
  id: string;
  title: string;
  /** Plural noun for the count, e.g. "countries". */
  itemLabel: string;
  columns: DataTableColumn[];
  rows: DataTableRow[];
  defaultSort?: { key: string; ascending: boolean };
  csvFileName: string;
  /** Accessible name of the table. Defaults to the title. */
  ariaLabel?: string;
}

/** Shown for an empty value; always sorted last. */
export const MISSING = "—";

const ROWS_PER_PAGE_OPTIONS = [10, 25, 50, 100];
const DEFAULT_ROWS_PER_PAGE = 50;

interface TableState {
  sortKey: string | null;
  ascending: boolean;
  query: string;
  searchKey: string;
  page: number;
  rowsPerPage: number;
}

function isMissing(value: CellValue | undefined): boolean {
  return value === undefined || value === "" || value === MISSING;
}

function compareCells(a: CellValue, b: CellValue, numeric: boolean): number {
  if (numeric) return Number(a) - Number(b);
  return String(a).localeCompare(String(b), "en", { numeric: true });
}

function formatCell(value: CellValue, column: DataTableColumn): string {
  if (isMissing(value)) return MISSING;
  return column.numeric && !column.plainNumber && typeof value === "number"
    ? value.toLocaleString("en-US")
    : String(value);
}

function readHash(id: string, columns: DataTableColumn[]): Partial<TableState> {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const get = (name: string) => params.get(`${id}-${name}`);
  const state: Partial<TableState> = {};
  const sort = get("sort");
  if (sort && columns.some((c) => c.key === sort)) {
    state.sortKey = sort;
    state.ascending = get("dir") !== "desc";
  }
  const query = get("q");
  if (query) state.query = query;
  const searchKey = get("in");
  if (searchKey && columns.some((c) => c.key === searchKey)) {
    state.searchKey = searchKey;
  }
  const size = Number(get("size"));
  if (ROWS_PER_PAGE_OPTIONS.includes(size)) state.rowsPerPage = size;
  const page = Number(get("page"));
  if (Number.isInteger(page) && page > 1) state.page = page;
  return state;
}

function writeHash(id: string, state: TableState, initial: TableState) {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const set = (name: string, value: string | null) => {
    if (value === null) params.delete(`${id}-${name}`);
    else params.set(`${id}-${name}`, value);
  };
  const sortChanged =
    state.sortKey !== initial.sortKey || state.ascending !== initial.ascending;
  set("sort", sortChanged ? state.sortKey : null);
  set("dir", sortChanged && state.sortKey && !state.ascending ? "desc" : null);
  set("q", state.query || null);
  set("in", state.query && state.searchKey ? state.searchKey : null);
  set(
    "size",
    state.rowsPerPage !== DEFAULT_ROWS_PER_PAGE
      ? String(state.rowsPerPage)
      : null,
  );
  set("page", state.page > 1 ? String(state.page) : null);
  const hash = params.toString();
  const url = `${window.location.pathname}${window.location.search}${hash ? `#${hash}` : ""}`;
  history.replaceState(history.state, "", url);
}

function csvEscape(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

function downloadCsv(
  fileName: string,
  columns: DataTableColumn[],
  rows: DataTableRow[],
) {
  const lines = [
    columns.map((c) => csvEscape(c.label)).join(","),
    ...rows.map((row) =>
      columns
        .map((c) => {
          const value = row.values[c.key];
          return csvEscape(isMissing(value) ? "" : String(value));
        })
        .join(","),
    ),
  ];
  const blob = new Blob([`${lines.join("\n")}\n`], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

function Icon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {ICONS[name].map((d) => (
        <path d={d} />
      ))}
    </svg>
  );
}

function SortIcon({ active, ascending }: { active: boolean; ascending: boolean }) {
  const name: IconName = active ? (ascending ? "sortAsc" : "sortDesc") : "sortNone";
  return (
    <Icon
      name={name}
      className={`h-3.5 w-3.5 ${active ? "text-spectra-900 dark:text-spectra-50" : "text-spectra-500 group-hover:text-spectra-700 dark:text-spectra-400 dark:group-hover:text-spectra-200"}`}
    />
  );
}

function Cell({
  column,
  row,
}: {
  column: DataTableColumn;
  row: DataTableRow;
}) {
  const value = row.values[column.key];
  const text = formatCell(value, column);
  const missing = text === MISSING;
  const content =
    column.italic && !missing ? <i>{text}</i> : <>{text}</>;
  const href = missing ? undefined : row.links?.[column.key];
  if (!href) return content;
  const external = /^https?:\/\//.test(href);
  return (
    <a
      href={href}
      className="text-spectra-800 underline decoration-spectra-400 underline-offset-2 hover:text-spectra-600 dark:text-spectra-200 dark:hover:text-spectra-100"
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {content}
    </a>
  );
}

const pagerButton = `${OUTLINE_CONTROL} inline-flex h-8 w-8 items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-spectra-300 disabled:hover:bg-white dark:disabled:hover:border-spectra-700 dark:disabled:hover:bg-spectra-950`;

export default function DataTable({
  id,
  title,
  itemLabel,
  columns,
  rows,
  defaultSort,
  csvFileName,
  ariaLabel,
}: DataTableProps) {
  const initial: TableState = useMemo(
    () => ({
      sortKey: defaultSort?.key ?? null,
      ascending: defaultSort?.ascending ?? true,
      query: "",
      searchKey: "",
      page: 1,
      rowsPerPage: DEFAULT_ROWS_PER_PAGE,
    }),
    [defaultSort?.key, defaultSort?.ascending],
  );
  const [hydrated, setHydrated] = useState(false);
  const [state, setState] = useState<TableState>(initial);
  const [queryInput, setQueryInput] = useState("");
  const tableRef = useRef<HTMLDivElement>(null);
  const searchTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const fromHash = readHash(id, columns);
    setState((s) => ({ ...s, ...fromHash }));
    setQueryInput(fromHash.query ?? "");
    setHydrated(true);
    // A link to the same page with other settings only changes the hash.
    // (The table's own updates use replaceState, which fires no event.)
    const onHashChange = () => {
      const next = readHash(id, columns);
      setState({ ...initial, ...next });
      setQueryInput(next.query ?? "");
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (hydrated) writeHash(id, state, initial);
  }, [hydrated, state]);

  const filtered = useMemo(() => {
    const query = state.query.trim().toLowerCase();
    if (!query) return rows;
    const keys = state.searchKey ? [state.searchKey] : columns.map((c) => c.key);
    return rows.filter((row) =>
      keys.some((key) =>
        String(row.values[key] ?? "").toLowerCase().includes(query),
      ),
    );
  }, [rows, columns, state.query, state.searchKey]);

  const sorted = useMemo(() => {
    const column = columns.find((c) => c.key === state.sortKey);
    if (!column) return filtered;
    const direction = state.ascending ? 1 : -1;
    return [...filtered].sort((a, b) => {
      const x = a.values[column.key];
      const y = b.values[column.key];
      // Missing values stay at the bottom in either direction.
      if (isMissing(x) || isMissing(y)) {
        return Number(isMissing(x)) - Number(isMissing(y));
      }
      return compareCells(x, y, !!column.numeric) * direction;
    });
  }, [filtered, columns, state.sortKey, state.ascending]);

  const total = sorted.length;
  const lastPage = Math.max(1, Math.ceil(total / state.rowsPerPage));
  const page = Math.min(state.page, lastPage);
  const start = (page - 1) * state.rowsPerPage;
  const end = Math.min(start + state.rowsPerPage, total);
  const visible = hydrated ? sorted.slice(start, end) : sorted;

  const update = (patch: Partial<TableState>, keepPage = false) =>
    setState((s) => ({ ...s, ...patch, page: keepPage ? (patch.page ?? s.page) : 1 }));

  const goToPage = (target: number) => {
    const next = Math.min(Math.max(1, target), lastPage);
    if (next === page) return;
    update({ page: next }, true);
    tableRef.current?.scrollTo({ top: 0 });
    tableRef.current?.focus({ preventScroll: true });
  };

  const onSort = (key: string) => {
    if (state.sortKey === key) update({ ascending: !state.ascending });
    else update({ sortKey: key, ascending: true });
  };

  const onQuery = (value: string) => {
    setQueryInput(value);
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => update({ query: value }), 200);
  };

  // Typed structurally: the JSX types come from React, the runtime from Preact.
  const onKeyDown = (event: {
    key: string;
    target: EventTarget | null;
    currentTarget: EventTarget | null;
    preventDefault: () => void;
  }) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") {
      event.preventDefault();
      goToPage(page + 1);
    } else if (event.key === "ArrowLeft" || event.key === "PageUp") {
      event.preventDefault();
      goToPage(page - 1);
    }
  };

  const countText =
    total === rows.length
      ? `${rows.length.toLocaleString("en-US")}`
      : `${total.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")}`;

  return (
    <section
      className="mx-auto my-6 flex max-w-6xl flex-col overflow-hidden rounded-2xl border border-spectra-200/60 bg-gradient-to-br from-spectra-50 to-spectra-100/50 shadow-sm dark:border-spectra-700/60 dark:from-spectra-900 dark:to-spectra-800/30"
      data-table-id={id}
    >
      <header className="flex flex-wrap items-center gap-3 px-4 py-3">
        <h2 className="mr-auto text-lg font-semibold">
          {title}{" "}
          <span className="font-normal text-spectra-600 dark:text-spectra-300">
            ({countText})
          </span>
        </h2>
        {hydrated && (
          <button
            type="button"
            className={`${OUTLINE_CONTROL} inline-flex h-9 items-center gap-2 px-3 text-sm font-medium`}
            onClick={() => downloadCsv(csvFileName, columns, sorted)}
            title={`Download ${total.toLocaleString("en-US")} ${itemLabel} as CSV`}
          >
            <Icon name="download" />
            CSV
          </button>
        )}
      </header>

      {hydrated && (
        <div className="flex flex-wrap items-center gap-2 border-t border-spectra-200/60 px-4 py-3 dark:border-spectra-700/60">
          <label className={`${OUTLINE_CONTROL} flex h-9 min-w-0 flex-1 cursor-text items-center gap-2 px-3 focus-within:border-spectra-500 focus-within:ring-2 focus-within:ring-spectra-400/60 hover:bg-white dark:hover:bg-spectra-950`}>
            <Icon name="search" className="h-4 w-4 text-spectra-500 dark:text-spectra-400" />
            <span className="sr-only">Search {itemLabel}</span>
            <input
              type="search"
              value={queryInput}
              onInput={(e) => onQuery((e.target as HTMLInputElement).value)}
              placeholder={`Search ${itemLabel}…`}
              className="h-full w-full min-w-0 border-0 bg-transparent p-0 text-sm outline-none placeholder:text-spectra-500 focus:ring-0"
            />
          </label>
          <label className="text-sm">
            <span className="sr-only">Search in column</span>
            <select
              value={state.searchKey}
              onChange={(e) =>
                update({ searchKey: (e.target as HTMLSelectElement).value })
              }
              className={`${OUTLINE_CONTROL} h-9 cursor-pointer px-3 text-sm`}
            >
              <option value="">All columns</option>
              {columns.map((c) => (
                <option value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
        </div>
      )}

      <div
        ref={tableRef}
        tabIndex={hydrated ? 0 : undefined}
        onKeyDown={onKeyDown}
        className="max-h-[140vh] overflow-auto border-t border-spectra-200/60 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spectra-400 dark:border-spectra-700/60"
      >
        <table
          className="w-full border-collapse text-left text-sm"
          aria-label={ariaLabel ?? title}
        >
          <thead className="sticky top-0 z-10 bg-spectra-100 dark:bg-spectra-900">
            <tr>
              {columns.map((column) => {
                const active = state.sortKey === column.key;
                return (
                  <th
                    scope="col"
                    aria-sort={
                      active ? (state.ascending ? "ascending" : "descending") : undefined
                    }
                    className={`whitespace-nowrap border-b border-spectra-200 px-3 py-2 font-semibold dark:border-spectra-700 ${column.numeric ? "text-right" : ""} ${active ? "bg-spectra-200/70 dark:bg-spectra-800" : ""}`}
                  >
                    {hydrated ? (
                      <button
                        type="button"
                        onClick={() => onSort(column.key)}
                        className={`group inline-flex items-center gap-1.5 rounded-md py-0.5 pl-1.5 pr-2 hover:bg-spectra-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spectra-400/60 dark:hover:bg-spectra-800/70`}
                        title={`Sort by ${column.label}`}
                      >
                        <span>{column.label}</span>
                        <SortIcon active={active} ascending={state.ascending} />
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-spectra-200/70 dark:divide-spectra-800">
            {visible.map((row) => (
              <tr className="transition-colors hover:bg-spectra-100/60 dark:hover:bg-spectra-800/40">
                {columns.map((column) => (
                  <td
                    className={`px-3 py-2 ${column.numeric ? "text-right tabular-nums" : ""} ${state.sortKey === column.key ? "bg-spectra-100/40 dark:bg-spectra-800/20" : ""}`}
                  >
                    <Cell column={column} row={row} />
                  </td>
                ))}
              </tr>
            ))}
            {visible.length === 0 && (
              <tr>
                <td colSpan={columns.length} className="px-3 py-8 text-center">
                  No {itemLabel} match “{state.query}”.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {hydrated && (
        <nav
          aria-label={`${title} pages`}
          className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2 border-t border-spectra-200/60 px-4 py-2 text-sm dark:border-spectra-700/60"
        >
          <label className="flex items-center gap-2">
            Rows per page
            <select
              value={state.rowsPerPage}
              onChange={(e) =>
                update({ rowsPerPage: Number((e.target as HTMLSelectElement).value) })
              }
              className={`${OUTLINE_CONTROL} h-8 cursor-pointer px-2 text-sm`}
            >
              {ROWS_PER_PAGE_OPTIONS.map((n) => (
                <option value={n}>{n}</option>
              ))}
            </select>
          </label>
          <span aria-live="polite">
            {total === 0
              ? "0 of 0"
              : `${(start + 1).toLocaleString("en-US")}–${end.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}`}
          </span>
          <span className="flex items-center gap-1">
            <button type="button" className={pagerButton} onClick={() => goToPage(1)} disabled={page === 1} aria-label="First page"><Icon name="first" /></button>
            <button type="button" className={pagerButton} onClick={() => goToPage(page - 1)} disabled={page === 1} aria-label="Previous page"><Icon name="previous" /></button>
            <button type="button" className={pagerButton} onClick={() => goToPage(page + 1)} disabled={page === lastPage} aria-label="Next page"><Icon name="next" /></button>
            <button type="button" className={pagerButton} onClick={() => goToPage(lastPage)} disabled={page === lastPage} aria-label="Last page"><Icon name="last" /></button>
          </span>
        </nav>
      )}
    </section>
  );
}
