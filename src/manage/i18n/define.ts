/** A string tree. Arabic must mirror the English shape exactly. */
export type Messages = { [key: string]: string | Messages };
export type SameShape<T> = { [K in keyof T]: T[K] extends string ? string : SameShape<T[K]> } & Messages;

/**
 * Declare one area's strings. TypeScript fails the build if the Arabic tree
 * is missing a key the English tree has. Arabic may add keys English lacks:
 * it has six plural forms (key_zero, _one, _two, _few, _many, _other) where
 * English has two, and i18next picks the right one from {{count}}.
 *
 *   export default defineMessages({ en: { title: "Projects" }, ar: { title: "المشاريع" } });
 */
export function defineMessages<T extends Messages>(m: { en: T; ar: SameShape<T> }) {
  return m;
}
