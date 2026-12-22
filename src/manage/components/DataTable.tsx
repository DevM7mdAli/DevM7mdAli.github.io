import { useMemo, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type FilterFn,
  type Row,
  type RowData,
  type RowSelectionState,
  type SortingState,
  type Table as TanTable,
} from "@tanstack/react-table";
import { useTranslation } from "react-i18next";
import { LuArrowDown, LuArrowUp, LuChevronsUpDown, LuEllipsis, LuSearch, LuX } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";
import { Button } from "@/manage/ui/button";
import { Checkbox } from "@/manage/ui/checkbox";
import { Input } from "@/manage/ui/input";
import { Skeleton } from "@/manage/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/manage/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/manage/ui/table";
import { usePendingDeletes } from "./toastDelete";

declare module "@tanstack/react-table" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Extra classes on every cell of the column (th + td). */
    className?: string;
    /** Right-align numbers (logical: end). */
    align?: "start" | "end";
    /** Accessible name for the sort button when `header` isn't a string. */
    label?: string;
  }
}

export type DataTableProps<TData> = {
  data: TData[] | undefined;
  columns: ColumnDef<TData, any>[];
  /** Stable id per row (used for selection, pending-delete hiding, keys). */
  getRowId: (row: TData) => string;
  isLoading?: boolean;

  /** Opens the editor. Fires on click, Enter or Space on a row. */
  onRowOpen?: (row: TData) => void;
  /** Items for the row's "…" menu (DropdownMenuItem elements). */
  rowActions?: (row: TData) => ReactNode;
  /** Buttons shown in the bulk bar while rows are selected. Enables selection. */
  bulkActions?: (rows: TData[], clearSelection: () => void) => ReactNode;

  /** Show the global search input (default true). */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** Custom matcher; default: case-insensitive substring over every string/number column value. */
  searchFn?: (row: TData, query: string) => boolean;
  /** Content at the end of the toolbar (filters, "New" button…). */
  toolbar?: ReactNode;

  /** Shown when `data` is empty (not when a search has no matches). */
  emptyState?: ReactNode;
  initialSorting?: SortingState;
  /** Hide rows waiting out a toastDelete undo window in this scope. */
  deleteScope?: string;
  /** Accessible name for the table. */
  label: string;
  className?: string;
};

const INTERACTIVE = "a,button,input,textarea,select,label,[role=checkbox],[role=menuitem],[data-row-ignore]";

/**
 * A thin, opinionated wrapper over TanStack Table v8 for CMS lists:
 * sortable headers (aria-sort), global search, row selection with a bulk
 * bar, a per-row actions menu, loading skeleton, empty / no-results states,
 * and rows that open the editor by click, Enter or Space, with ↑/↓ moving
 * between rows. Client-side only: CMS lists are small.
 */
export function DataTable<TData>({
  data,
  columns,
  getRowId,
  isLoading = false,
  onRowOpen,
  rowActions,
  bulkActions,
  searchable = true,
  searchPlaceholder,
  searchFn,
  toolbar,
  emptyState,
  initialSorting = [],
  deleteScope,
  label,
  className,
}: DataTableProps<TData>) {
  const { t } = useTranslation("cms");
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [globalFilter, setGlobalFilter] = useState("");
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const pendingIds = usePendingDeletes(deleteScope);
  const selectable = Boolean(bulkActions);

  const rows = useMemo(
    () => (data ?? []).filter((r) => !pendingIds.has(getRowId(r))),
    [data, pendingIds, getRowId],
  );

  const allColumns = useMemo<ColumnDef<TData, any>[]>(() => {
    const cols: ColumnDef<TData, any>[] = [];
    if (selectable) {
      cols.push({
        id: "__select",
        enableSorting: false,
        enableGlobalFilter: false,
        meta: { className: "w-10" },
        header: ({ table }) => (
          <Checkbox
            aria-label={t("common.table.selectAll")}
            checked={table.getIsAllRowsSelected() ? true : table.getIsSomeRowsSelected() ? "indeterminate" : false}
            onCheckedChange={(v) => table.toggleAllRowsSelected(v === true)}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={t("common.table.selectRow")}
            checked={row.getIsSelected()}
            onCheckedChange={(v) => row.toggleSelected(v === true)}
          />
        ),
      });
    }
    cols.push(...columns);
    if (rowActions) {
      cols.push({
        id: "__actions",
        enableSorting: false,
        enableGlobalFilter: false,
        meta: { className: "w-12", align: "end" },
        header: () => <span className="sr-only">{t("common.table.rowActions")}</span>,
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-xs" aria-label={t("common.table.rowActions")}>
                <LuEllipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[10rem]">
              {rowActions(row.original)}
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      });
    }
    return cols;
  }, [columns, selectable, rowActions, t]);

  const globalFilterFn = useMemo<FilterFn<TData>>(() => {
    if (searchFn) return (row, _id, value) => searchFn(row.original, String(value));
    return (row, columnId, value) => {
      const v = row.getValue(columnId);
      if (typeof v !== "string" && typeof v !== "number") return false;
      return String(v).toLocaleLowerCase().includes(String(value).toLocaleLowerCase().trim());
    };
  }, [searchFn]);

  const table = useReactTable({
    data: rows,
    columns: allColumns,
    getRowId: (r) => getRowId(r),
    state: { sorting, globalFilter, rowSelection },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onRowSelectionChange: setRowSelection,
    enableRowSelection: selectable,
    globalFilterFn,
    getColumnCanGlobalFilter: () => true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });

  const visibleRows = table.getRowModel().rows;
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const clearSelection = () => table.resetRowSelection();
  const query = globalFilter.trim();
  const colCount = allColumns.length;

  const onRowKeyDown = (e: KeyboardEvent<HTMLTableRowElement>, row: Row<TData>) => {
    if (e.target !== e.currentTarget) return;
    if ((e.key === "Enter" || e.key === " ") && onRowOpen) {
      e.preventDefault();
      onRowOpen(row.original);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const sibling = (e.key === "ArrowDown"
        ? e.currentTarget.nextElementSibling
        : e.currentTarget.previousElementSibling) as HTMLElement | null;
      sibling?.focus();
    } else if (e.key === "x" && selectable) {
      row.toggleSelected();
    }
  };

  const onRowClick = (e: MouseEvent<HTMLTableRowElement>, row: Row<TData>) => {
    if (!onRowOpen) return;
    if ((e.target as HTMLElement).closest(INTERACTIVE)) return;
    // Don't hijack text selection.
    if (window.getSelection()?.toString()) return;
    onRowOpen(row.original);
  };

  const showEmpty = !isLoading && rows.length === 0;
  const showNoResults = !isLoading && rows.length > 0 && visibleRows.length === 0;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {(searchable || toolbar) && (
        <div className="flex flex-wrap items-center gap-2">
          {searchable && (
            <div className="relative w-full sm:w-72">
              <LuSearch className="pointer-events-none absolute start-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                type="search"
                value={globalFilter}
                onChange={(e) => setGlobalFilter(e.target.value)}
                placeholder={searchPlaceholder ?? t("common.table.search")}
                aria-label={t("common.table.searchLabel")}
                className="h-8 ps-8 pe-8 [&::-webkit-search-cancel-button]:hidden"
                disabled={isLoading}
              />
              {globalFilter && (
                <button
                  type="button"
                  onClick={() => setGlobalFilter("")}
                  aria-label={t("common.table.clearSearch")}
                  className="absolute end-1.5 top-1/2 grid size-5 -translate-y-1/2 place-items-center rounded-chip text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <LuX className="size-3.5" />
                </button>
              )}
            </div>
          )}
          {toolbar && <div className="ms-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
        </div>
      )}

      {showEmpty && emptyState ? (
        emptyState
      ) : (
        <div className="overflow-hidden rounded-panel border border-border bg-card shadow-panel">
          <Table aria-label={label} aria-busy={isLoading || undefined} aria-rowcount={isLoading ? undefined : visibleRows.length}>
            <TableHeader className="bg-surface-2/30">
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id} className="hover:bg-transparent">
                  {hg.headers.map((header) => {
                    const meta = header.column.columnDef.meta;
                    const sorted = header.column.getIsSorted();
                    const canSort = header.column.getCanSort();
                    const content = header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext());
                    const name = meta?.label ?? (typeof header.column.columnDef.header === "string" ? header.column.columnDef.header : header.column.id);
                    return (
                      <TableHead
                        key={header.id}
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : canSort ? "none" : undefined}
                        className={cn(meta?.align === "end" && "text-end", meta?.className)}
                      >
                        {canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            aria-label={t("common.table.sortBy", { column: name })}
                            className={cn(
                              "-mx-1.5 inline-flex h-7 items-center gap-1 rounded-chip px-1.5 outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                              sorted && "text-foreground",
                              meta?.align === "end" && "flex-row-reverse",
                            )}
                          >
                            {content}
                            {sorted === "asc" ? (
                              <LuArrowUp className="size-3" aria-hidden />
                            ) : sorted === "desc" ? (
                              <LuArrowDown className="size-3" aria-hidden />
                            ) : (
                              <LuChevronsUpDown className="size-3 opacity-50" aria-hidden />
                            )}
                          </button>
                        ) : (
                          content
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i} aria-hidden>
                    {allColumns.map((c, j) => (
                      <TableCell key={j} className={c.meta?.className}>
                        <Skeleton className={cn("h-4", j === (selectable ? 1 : 0) ? "w-40" : "w-20", c.id?.startsWith("__") && "w-4")} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : showNoResults || showEmpty ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={colCount} className="h-32 text-center text-13 text-muted-foreground">
                    {query ? (
                      <span className="inline-flex items-center gap-2">
                        {t("common.table.noResultsFor", { query })}
                        <Button variant="link" size="sm" onClick={() => setGlobalFilter("")}>
                          {t("common.table.clearSearch")}
                        </Button>
                      </span>
                    ) : (
                      t("common.table.noResults")
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                visibleRows.map((row) => (
                  <TableRow
                    key={row.id}
                    tabIndex={onRowOpen ? 0 : undefined}
                    data-interactive={onRowOpen ? "" : undefined}
                    data-state={row.getIsSelected() ? "selected" : undefined}
                    aria-selected={selectable ? row.getIsSelected() : undefined}
                    onClick={(e) => onRowClick(e, row)}
                    onKeyDown={(e) => onRowKeyDown(e, row)}
                  >
                    {row.getVisibleCells().map((cell) => {
                      const meta = cell.column.columnDef.meta;
                      return (
                        <TableCell key={cell.id} className={cn(meta?.align === "end" && "text-end", meta?.className)}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {!isLoading && rows.length > 0 && (
            <div className="flex items-center justify-between border-t border-border px-3 py-2 text-xs text-muted-foreground">
              <span>{t("common.table.count", { count: visibleRows.length })}</span>
            </div>
          )}
        </div>
      )}

      {selectable && selectedRows.length > 0 && (
        <BulkBar count={selectedRows.length} onClear={clearSelection}>
          {bulkActions!(selectedRows, clearSelection)}
        </BulkBar>
      )}
    </div>
  );
}

function BulkBar({ count, onClear, children }: { count: number; onClear: () => void; children: ReactNode }) {
  const { t } = useTranslation("cms");
  return (
    <div
      role="region"
      aria-label={t("common.table.selected", { count })}
      className="sticky bottom-4 z-sticky mx-auto flex w-fit max-w-full items-center gap-2 rounded-control border border-border bg-popover py-1.5 pe-1.5 ps-3 shadow-popover animate-in fade-in-0 slide-in-from-bottom-2"
    >
      <span className="whitespace-nowrap text-13 font-medium" aria-live="polite">
        {t("common.table.selected", { count })}
      </span>
      <Button variant="ghost" size="sm" onClick={onClear}>
        {t("common.table.clearSelection")}
      </Button>
      <span aria-hidden className="h-5 w-px bg-border" />
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}

export type { ColumnDef, SortingState, TanTable };
