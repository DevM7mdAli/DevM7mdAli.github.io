import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

/** tailwind-merge v2 (Tailwind 3), taught the CMS radius scale. */
const twMerge = extendTailwindMerge({
  extend: {
    theme: { borderRadius: ["chip", "control", "panel"] },
    classGroups: { "font-size": [{ text: ["2xs", "13"] }] },
  },
});

/** Merge class names; later Tailwind utilities win over earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
