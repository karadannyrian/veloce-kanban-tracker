import { RESERVED_SLUGS } from "@/lib/constants";

export function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return base || "workspace";
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED_SLUGS.has(slug);
}

export function randomSuffix(length = 5): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}

/** Base slug, or `base-xxxxx` when reserved. Callers retry on unique violations. */
export function candidateSlug(name: string, attempt = 0): string {
  const base = slugify(name);
  if (attempt === 0 && !isReservedSlug(base)) return base;
  return `${base}-${randomSuffix()}`;
}
