import { useCallback, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { LuFolder, LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import type { ProjectCategory } from "@/lib/supabase";
import { DataTable, EmptyState, Page, PageHeader, StatusDot, toastDelete, type ColumnDef } from "@/manage/components";
import { useUnsavedChangesGuard } from "@/manage/form";
import { Badge } from "@/manage/ui/badge";
import { Button } from "@/manage/ui/button";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/manage/ui/dropdown-menu";
import { invalidateCategories, removeCategory } from "./api";
import { CategoryDialog, type CategoryTarget } from "./CategoryDialog";
import { useCategoriesData } from "./data";

const SCOPE = "categories";

type Row = ProjectCategory & { uses: number; complete: number };

export default function CategoriesPage() {
  const { t, i18n } = useTranslation("cms");
  const lang = i18n.language === "ar" ? "ar" : "en";
  const qc = useQueryClient();
  const { categories, usage, usageReady, isLoading } = useCategoriesData();
  const [target, setTarget] = useState<CategoryTarget | null>(null);
  const [dirty, setDirty] = useState(false);
  const guard = useUnsavedChangesGuard(dirty);
  const onDirtyChange = useCallback((d: boolean) => setDirty(d), []);

  const rows = useMemo<Row[] | undefined>(
    () =>
      categories?.map((c) => ({
        ...c,
        uses: usage.get(c.id)?.length ?? 0,
        complete: Number(Boolean(c.name_en?.trim())) + Number(Boolean(c.name_ar?.trim())),
      })),
    [categories, usage],
  );

  const remove = useCallback(
    (c: Row) => {
      const name = c.name_en || c.name_ar || c.slug;
      toastDelete({
        scope: SCOPE,
        ids: [c.id],
        message: t("common.delete.deleted", { name }),
        errorMessage: t("common.delete.failed", { name }),
        commit: () => removeCategory(c.id),
        onCommitted: () => invalidateCategories(qc),
      });
    },
    [qc, t],
  );

  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      {
        id: "name",
        // Primary line in the UI language, the other language under it.
        accessorFn: (r) => (lang === "ar" ? r.name_ar : r.name_en) ?? "",
        header: t("skills.categories.columns.name"),
        cell: ({ row }) => {
          const other = lang === "ar" ? "en" : "ar";
          const primary = row.original[`name_${lang}`];
          const secondary = row.original[`name_${other}`];
          return (
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium text-foreground">
                {primary ? <bdi lang={lang}>{primary}</bdi> : <span className="text-muted-foreground">{t("skills.categories.missing")}</span>}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                {secondary ? <bdi lang={other}>{secondary}</bdi> : t("skills.categories.missing")}
              </span>
            </div>
          );
        },
      },
      {
        id: "complete",
        accessorKey: "complete",
        header: t("skills.categories.columns.languages"),
        meta: { className: "hidden sm:table-cell", label: t("skills.categories.columns.languages") },
        enableGlobalFilter: false,
        cell: ({ row }) => (
          <span className="flex items-center gap-3">
            {(["en", "ar"] as const).map((l) => {
              const filled = Boolean(row.original[`name_${l}`]?.trim());
              const langName = t(`common.form.bilingual.${l}`);
              return (
                <span key={l} className="inline-flex items-center gap-1.5">
                  <StatusDot
                    variant={filled ? "filled" : "ring"}
                    size={7}
                    showLabel={false}
                    label={t("common.form.bilingual.status", { lang: langName, state: t(`common.form.bilingual.${filled ? "complete" : "missing"}`) })}
                  />
                  <span aria-hidden className="font-mono text-2xs uppercase text-muted-foreground">
                    {l}
                  </span>
                </span>
              );
            })}
          </span>
        ),
      },
      {
        accessorKey: "slug",
        header: t("skills.categories.columns.slug"),
        meta: { className: "hidden md:table-cell" },
        cell: ({ getValue }) => (
          <Badge variant="outline" className="font-mono" dir="ltr">
            {String(getValue())}
          </Badge>
        ),
      },
      {
        id: "uses",
        accessorKey: "uses",
        header: t("skills.categories.columns.projects"),
        enableGlobalFilter: false,
        meta: { align: "end", className: "w-28 tabular-nums", label: t("skills.categories.columns.projects") },
        cell: ({ row }) =>
          usageReady ? (
            <span className={row.original.uses ? "text-foreground" : "text-muted-foreground"}>{row.original.uses}</span>
          ) : (
            <span className="text-muted-foreground">–</span>
          ),
      },
    ],
    [t, usageReady, lang],
  );

  return (
    <Page>
      <PageHeader
        label={t("common.nav.groupContent")}
        title={t("skills.categories.title")}
        description={t("skills.categories.description")}
        meta={rows ? t("common.table.count", { count: rows.length }) : undefined}
        actions={
          <Button onClick={() => setTarget({ mode: "new" })}>
            <LuPlus />
            {t("skills.categories.new")}
          </Button>
        }
      />

      <DataTable
        label={t("skills.categories.tableLabel")}
        data={rows}
        columns={columns}
        getRowId={(r) => String(r.id)}
        isLoading={isLoading}
        deleteScope={SCOPE}
        initialSorting={[{ id: "uses", desc: true }]}
        searchPlaceholder={t("skills.categories.search")}
        searchFn={(r, q) => {
          const s = q.trim().toLowerCase();
          return [r.name_en, r.name_ar, r.slug].some((v) => v?.toLowerCase().includes(s));
        }}
        onRowOpen={(r) => setTarget({ mode: "edit", category: r })}
        emptyState={
          <EmptyState
            icon={LuFolder}
            title={t("skills.categories.emptyTitle")}
            description={t("skills.categories.emptyDescription")}
            action={
              <Button onClick={() => setTarget({ mode: "new" })}>
                <LuPlus />
                {t("skills.categories.new")}
              </Button>
            }
          />
        }
        rowActions={(r) => (
          <>
            <DropdownMenuItem onSelect={() => setTarget({ mode: "edit", category: r })}>
              <LuPencil />
              {t("common.actions.edit")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {r.uses > 0 || !usageReady ? (
              <>
                <DropdownMenuItem disabled>
                  <LuTrash2 />
                  {t("common.actions.delete")}
                </DropdownMenuItem>
                <p className="max-w-[15rem] px-2 pb-1.5 text-2xs leading-4 text-muted-foreground">
                  {usageReady ? t("skills.categories.inUse", { count: r.uses }) : t("common.shell.loading")}
                </p>
              </>
            ) : (
              <DropdownMenuItem destructive onSelect={() => remove(r)}>
                <LuTrash2 />
                {t("common.actions.delete")}
              </DropdownMenuItem>
            )}
          </>
        )}
      />

      <CategoryDialog
        target={target}
        onClose={() => setTarget(null)}
        categories={categories ?? []}
        usage={usage}
        usageReady={usageReady}
        onDelete={(c) => {
          setTarget(null);
          remove({ ...c, uses: 0, complete: 0 });
        }}
        onDirtyChange={onDirtyChange}
      />
      {guard.dialog}
    </Page>
  );
}
