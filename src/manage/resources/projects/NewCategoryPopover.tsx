import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { LuPlus } from "react-icons/lu";
import { toast } from "@/manage/components";
import { Button } from "@/manage/ui/button";
import { Input } from "@/manage/ui/input";
import { Label } from "@/manage/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/manage/ui/popover";
import { useCreateCategory } from "./api";

/**
 * Inline "New category" from the project editor (the legacy manager had
 * it too), so picking a category never means leaving an unsaved form.
 * Full category management lives on the Categories screen.
 */
export function NewCategoryPopover({ onCreated }: { onCreated: (id: string) => void }) {
  const { t } = useTranslation("cms");
  const base = `nc${useId().replace(/:/g, "")}`;
  const [open, setOpen] = useState(false);
  const [en, setEn] = useState("");
  const [ar, setAr] = useState("");
  const [touched, setTouched] = useState(false);
  const create = useCreateCategory();
  const missing = touched && !en.trim();

  // A real <form> can't nest inside the editor's form, so the popover
  // (portalled to <body>) hosts its own.
  const submit = (e: FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setTouched(true);
    const name = en.trim();
    if (!name) return;
    create.mutate(
      { en: name, ar: ar.trim() || name },
      {
        onSuccess: (cat) => {
          toast.success(t("projects.editor.category.created", { name }));
          onCreated(String(cat.id));
          setOpen(false);
          setEn("");
          setAr("");
          setTouched(false);
        },
        onError: (err) => toast.error(t("projects.editor.category.failed"), { description: err.message }),
      },
    );
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="link" size="sm" className="h-5 gap-1 text-xs">
          <LuPlus className="!size-3.5" />
          {t("projects.editor.category.new")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80">
        <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
          <p className="cms-label">{t("projects.editor.category.title")}</p>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${base}-en`}>
              {t("projects.editor.category.nameEn")}
              <span aria-hidden className="ms-0.5 text-muted-foreground">*</span>
            </Label>
            <Input
              id={`${base}-en`}
              dir="ltr"
              lang="en"
              value={en}
              onChange={(e) => setEn(e.target.value)}
              aria-required
              aria-invalid={missing || undefined}
              aria-describedby={missing ? `${base}-err` : undefined}
              autoFocus
            />
            {missing && (
              <p id={`${base}-err`} className="text-xs text-destructive">
                {t("common.validation.required")}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${base}-ar`}>{t("projects.editor.category.nameAr")}</Label>
            <Input id={`${base}-ar`} dir="rtl" lang="ar" value={ar} onChange={(e) => setAr(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" size="sm" pending={create.isPending}>
              {t("projects.editor.category.create")}
            </Button>
          </div>
        </form>
      </PopoverContent>
    </Popover>
  );
}
