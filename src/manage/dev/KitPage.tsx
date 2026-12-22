import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { LuPencil, LuPlus, LuTrash2 } from "react-icons/lu";
import { Page, PageHeader, StatusDot, EmptyState, DataTable, ConfirmDialog, toastDelete, useConfirm, toast, type ColumnDef } from "@/manage/components";
import { Form, useForm, zodResolver, z, Field, BilingualField, SlugField, ImageFormField, SaveBar, useUnsavedChangesGuard, cmsSchema } from "@/manage/form";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Badge } from "@/manage/ui/badge";
import { Switch } from "@/manage/ui/switch";
import { Checkbox } from "@/manage/ui/checkbox";
import { Label } from "@/manage/ui/label";
import { Kbd } from "@/manage/ui/kbd";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/manage/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/manage/ui/tabs";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/manage/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/manage/ui/popover";

/*
 * DEV ONLY (route /manage/_kit, compiled out of production). Every shared
 * primitive wired to fake data: nothing here talks to Supabase. Use it to
 * check a component in both themes and both directions.
 */

const schema = z.object({
  title_en: cmsSchema.requiredText(80),
  title_ar: cmsSchema.requiredText(80),
  description_en: cmsSchema.optionalText(400),
  description_ar: cmsSchema.optionalText(400),
  slug: cmsSchema.slug(),
  live_url: cmsSchema.optionalUrl(),
  category: z.string().min(1, "common.validation.required"),
  image_url: cmsSchema.imageUrl(),
  image_alt: z.string(),
  featured: z.boolean(),
});
type Values = z.infer<typeof schema>;

/** Pretends to upload: resolves to a data URL after a short delay. */
const fakeUpload = (file: File) =>
  new Promise<string>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => setTimeout(() => resolve(String(reader.result)), 900);
    reader.readAsDataURL(file);
  });

type Row = { id: string; title: string; category: string; status: "published" | "draft" | "hidden"; updated: string };
const ROWS: Row[] = [
  { id: "1", title: "Fleet telemetry dashboard", category: "Web", status: "published", updated: "2026-11-02" },
  { id: "2", title: "Arabic OCR pipeline", category: "ML", status: "draft", updated: "2026-10-14" },
  { id: "3", title: "Portfolio CMS", category: "Web", status: "published", updated: "2026-12-20" },
  { id: "4", title: "Legacy kiosk app", category: "Mobile", status: "hidden", updated: "2025-04-09" },
  { id: "5", title: "Realtime chess", category: "Games", status: "published", updated: "2026-06-30" },
];

function FormDemo() {
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title_en: "",
      title_ar: "",
      description_en: "",
      description_ar: "",
      slug: "",
      live_url: "",
      category: "",
      image_url: null,
      image_alt: "",
      featured: false,
    },
  });
  const [busy, setBusy] = useState(false);
  const guard = useUnsavedChangesGuard(form.formState.isDirty);

  const save = form.handleSubmit(async (values) => {
    await new Promise((r) => setTimeout(r, 900));
    form.reset(values);
    toast.success("Saved (fake)");
  });

  return (
    <Form {...form}>
      <form onSubmit={save} noValidate className="flex flex-col gap-6 rounded-panel border border-border bg-card p-5 shadow-panel">
        <BilingualField label="Title" names={{ en: "title_en", ar: "title_ar" }} required maxLength={80} />
        <BilingualField label="Description" names={{ en: "description_en", ar: "description_ar" }} multiline rows={3} description="Shown on the project page." />
        <SlugField name="slug" source="title_en" label="Slug" prefix="/projects/" required />
        <div className="grid gap-6 sm:grid-cols-2">
          <Field name="live_url" label="Live URL" optional>
            <Input dir="ltr" placeholder="https://" {...form.register("live_url")} />
          </Field>
          <Field name="category" label="Category" required>
            {(control) => (
              <Select value={form.watch("category")} onValueChange={(v) => form.setValue("category", v, { shouldDirty: true, shouldValidate: true })}>
                <SelectTrigger {...control}>
                  <SelectValue placeholder="Choose…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="web">Web</SelectItem>
                  <SelectItem value="ml">Machine learning</SelectItem>
                  <SelectItem value="mobile">Mobile</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
        </div>
        <ImageFormField name="image_url" altName="image_alt" label="Cover image" upload={fakeUpload} onBusyChange={setBusy} className="max-w-md" />
        <div className="flex items-center gap-3">
          <Switch id="kit-featured" checked={form.watch("featured")} onCheckedChange={(v) => form.setValue("featured", v, { shouldDirty: true })} />
          <Label htmlFor="kit-featured">Featured on the homepage</Label>
        </div>
        <SaveBar dirty={form.formState.isDirty} pending={form.formState.isSubmitting} disabled={busy} onSave={save} onDiscard={() => form.reset()} />
        {guard.dialog}
      </form>
    </Form>
  );
}

function TableDemo() {
  const { t } = useTranslation("cms");
  const confirm = useConfirm();
  const [loading, setLoading] = useState(false);
  const columns = useMemo<ColumnDef<Row>[]>(
    () => [
      { accessorKey: "title", header: "Title", cell: ({ row }) => <span className="font-medium">{row.original.title}</span> },
      { accessorKey: "category", header: "Category", cell: ({ getValue }) => <Badge variant="outline">{String(getValue())}</Badge> },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => (
          <StatusDot
            variant={row.original.status === "published" ? "filled" : row.original.status === "draft" ? "ring" : "muted"}
            label={t(`common.status.${row.original.status}`)}
          />
        ),
      },
      { accessorKey: "updated", header: "Updated", meta: { align: "end", className: "font-mono text-xs text-muted-foreground" } },
    ],
    [t],
  );
  const remove = (rows: Row[]) =>
    toastDelete({
      scope: "kit",
      ids: rows.map((r) => r.id),
      message: rows.length === 1 ? t("common.delete.deleted", { name: rows[0].title }) : t("common.delete.deletedMany", { count: rows.length }),
      commit: () => new Promise((r) => setTimeout(r, 300)), // fake
      onCommitted: () => toast("Committed (fake): rows return because the data is static."),
    });

  return (
    <DataTable
      label="Demo projects"
      data={ROWS}
      columns={columns}
      getRowId={(r) => r.id}
      isLoading={loading}
      deleteScope="kit"
      initialSorting={[{ id: "updated", desc: true }]}
      onRowOpen={(r) => toast(`Open editor for “${r.title}”`)}
      toolbar={
        <>
          <Button variant="outline" size="sm" onClick={() => setLoading((l) => !l)}>
            Toggle loading
          </Button>
          <Button size="sm">
            <LuPlus />
            New
          </Button>
        </>
      }
      rowActions={(r) => (
        <>
          <DropdownMenuItem onSelect={() => toast(`Edit ${r.title}`)}>
            <LuPencil />
            {t("common.actions.edit")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => remove([r])}>
            <LuTrash2 />
            {t("common.actions.delete")}
          </DropdownMenuItem>
        </>
      )}
      bulkActions={(rows, clear) => (
        <Button
          variant="destructive"
          size="sm"
          onClick={async () => {
            if (!(await confirm({ title: t("common.delete.deletedMany", { count: rows.length }), destructive: true }))) return;
            remove(rows);
            clear();
          }}
        >
          <LuTrash2 />
          {t("common.actions.delete")}
        </Button>
      )}
    />
  );
}

export default function KitPage() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  return (
    <Page>
      <PageHeader label="Dev" title="CMS kit" description="Every shared primitive with fake data. Dev builds only." meta="/manage/_kit" actions={<Button variant="outline">Secondary</Button>} />
      <Tabs defaultValue="form">
        <TabsList>
          <TabsTrigger value="form">Form</TabsTrigger>
          <TabsTrigger value="table">Table</TabsTrigger>
          <TabsTrigger value="atoms">Atoms</TabsTrigger>
        </TabsList>
        <TabsContent value="form">
          <FormDemo />
        </TabsContent>
        <TabsContent value="table">
          <TableDemo />
        </TabsContent>
        <TabsContent value="atoms" className="flex flex-col gap-8">
          <div className="flex flex-wrap items-center gap-2">
            <Button>Primary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button variant="destructive-ghost">Remove</Button>
            <Button pending>Saving</Button>
            <Button variant="link">Link</Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge>Default</Badge>
            <Badge variant="outline">Outline</Badge>
            <Badge variant="solid">Featured</Badge>
            <Badge variant="mono">en</Badge>
            <Badge variant="destructive">Error</Badge>
            <StatusDot variant="filled" label="Published" />
            <StatusDot variant="ring" label="Draft" />
            <StatusDot variant="muted" label="Hidden" />
            <StatusDot variant="danger" label="Failed" />
            <span className="flex gap-1"><Kbd>⌘</Kbd><Kbd>K</Kbd></span>
            <label className="flex items-center gap-2 text-13"><Checkbox defaultChecked /> Checkbox</label>
            <Switch defaultChecked aria-label="Switch" />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setConfirmOpen(true)}>Confirm dialog</Button>
            <Button variant="outline" onClick={() => toast("Plain toast", { description: "With a description." })}>Toast</Button>
            <Button variant="outline" onClick={() => toast.error("Couldn't save", { description: "Storage denied the write." })}>Error toast</Button>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline">Popover</Button>
              </PopoverTrigger>
              <PopoverContent className="text-13">Popover content on the control radius.</PopoverContent>
            </Popover>
          </div>
          <EmptyState title="No projects yet" description="Projects you add appear on the homepage, newest first." action={<Button><LuPlus />New project</Button>} />
          <ConfirmDialog
            open={confirmOpen}
            onOpenChange={setConfirmOpen}
            title="Delete “Portfolio CMS”?"
            description="This removes it from the site."
            destructive
            onConfirm={() => new Promise((r) => setTimeout(r, 800))}
          />
        </TabsContent>
      </Tabs>
    </Page>
  );
}
