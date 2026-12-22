import { z } from "zod";

/**
 * Reusable zod pieces whose messages are `cms` i18n keys, so <Field> shows
 * them translated. Use plain zod for everything else; to translate your own
 * message pass a key ("projects.errors.x") or "key|{\"max\":80}" for options.
 */
export const cmsSchema = {
  /** Non-empty after trimming. */
  requiredText: (max?: number) => {
    const s = z.string().trim().min(1, "common.validation.required");
    return max ? s.max(max, `common.validation.tooLong|${JSON.stringify({ max })}`) : s;
  },
  /** Empty, or text up to `max`. */
  optionalText: (max?: number) =>
    max ? z.string().trim().max(max, `common.validation.tooLong|${JSON.stringify({ max })}`) : z.string().trim(),
  slug: () =>
    z
      .string()
      .trim()
      .min(1, "common.validation.required")
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "common.validation.slug"),
  /** Empty string or an absolute http(s) URL. */
  optionalUrl: () =>
    z
      .string()
      .trim()
      .refine((v) => v === "" || /^https?:\/\/\S+\.\S+/.test(v), "common.validation.url"),
  email: () => z.string().trim().min(1, "common.validation.required").email("common.validation.email"),
  /** Uploaded asset URL; null/"" when cleared. */
  imageUrl: () => z.string().nullable(),
};
