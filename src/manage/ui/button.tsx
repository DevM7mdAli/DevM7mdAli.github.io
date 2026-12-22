import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { LuLoaderCircle } from "react-icons/lu";
import { cn } from "@/manage/lib/cn";

export const buttonVariants = cva(
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-control text-13 font-medium " +
    "transition-[color,background-color,border-color,box-shadow,filter] duration-150 " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
    "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 " +
    "[&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        /** Brushed-chrome primary. One per view. */
        default: "cms-btn-primary",
        /** Hairline on surface: the everyday secondary action. */
        outline:
          "border border-input bg-surface text-foreground hover:border-border-strong hover:bg-accent",
        /** Quiet filled secondary. */
        secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        /** No chrome until hovered: toolbars, icon buttons. */
        ghost: "text-muted-foreground hover:bg-accent hover:text-foreground",
        /** The one red: destructive confirmations only. */
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90 focus-visible:ring-destructive",
        /** Destructive but quiet (row actions, "Remove"). */
        "destructive-ghost": "text-destructive hover:bg-destructive/10",
        link: "h-auto px-0 text-foreground underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-8 px-3",
        default: "h-9 px-3.5",
        lg: "h-10 px-5 text-sm",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-xs": "size-7 [&_svg]:size-3.5",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (e.g. a router <Link>) with button styling. */
    asChild?: boolean;
    /** Shows a spinner, disables the button and sets aria-busy. */
    pending?: boolean;
  };

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, pending = false, disabled, children, ...props }, ref) => {
    if (asChild) {
      return (
        <Slot ref={ref} className={cn(buttonVariants({ variant, size, className }))} {...props}>
          {children}
        </Slot>
      );
    }
    return (
      <button
        ref={ref}
        type={props.type ?? "button"}
        className={cn(buttonVariants({ variant, size, className }))}
        disabled={disabled || pending}
        aria-busy={pending || undefined}
        {...props}
      >
        {pending && <LuLoaderCircle className="animate-spin" aria-hidden />}
        {children}
      </button>
    );
  },
);
Button.displayName = "Button";
