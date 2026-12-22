/**
 * Dev-only preview of the authenticated CMS, so the UI can be checked
 * without credentials:
 *
 *   localStorage.setItem("manage-preview", "1")   // then open /manage
 *
 * The shell then treats the session as a fake admin. Reads still work with
 * the public anon key; every write is rejected by Supabase RLS, which is the
 * real protection. `import.meta.env.DEV` is replaced with `false` in
 * production builds, so this whole branch (including the key string) is
 * eliminated; `pnpm build && grep -r manage-preview dist` must find nothing.
 */
export function isManagePreview(): boolean {
  if (!import.meta.env.DEV) return false;
  try {
    return window.localStorage.getItem("manage-preview") === "1";
  } catch {
    return false;
  }
}

export function exitManagePreview() {
  if (!import.meta.env.DEV) return;
  window.localStorage.removeItem("manage-preview");
}
