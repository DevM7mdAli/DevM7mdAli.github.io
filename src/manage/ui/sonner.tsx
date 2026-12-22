import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useUIStore } from "@/stores/uiStore";

/**
 * Mounted once by the shell. Themed with the site tokens; follows the CMS
 * theme and sits on the reading-end corner (bottom-right in English,
 * bottom-left in Arabic).
 */
export function Toaster(props: ToasterProps) {
  const theme = useUIStore((s) => s.theme);
  const lang = useUIStore((s) => s.lang);
  const rtl = lang === "ar";
  return (
    <Sonner
      theme={theme}
      dir={rtl ? "rtl" : "ltr"}
      position={rtl ? "bottom-left" : "bottom-right"}
      gap={8}
      offset={16}
      visibleToasts={4}
      className="toaster"
      style={
        {
          "--normal-bg": "var(--cms-popover)",
          "--normal-text": "var(--color-text)",
          "--normal-border": "var(--color-border)",
          "--border-radius": "10px",
          fontFamily: "var(--font-body)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "!shadow-popover !gap-3 !py-3 !text-13",
          title: "!font-medium",
          description: "!text-muted-foreground !text-xs",
          actionButton:
            "!h-7 !rounded-chip !bg-foreground !px-2.5 !text-xs !font-medium !text-background",
          cancelButton: "!h-7 !rounded-chip !bg-accent !px-2.5 !text-xs !text-foreground",
          error: "[&_[data-icon]]:!text-destructive",
        },
      }}
      {...props}
    />
  );
}

export { toast } from "sonner";
