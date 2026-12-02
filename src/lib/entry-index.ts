import { isValidLanguageCode } from "@/lib/languages";
import { normalizeUnicode } from "@/lib/text-normalize";
import { cleanDictionaryText } from "@/lib/world-definitions";
import type { LanguageCode } from "@/types/lexicon";

/** The browse page and sitemap intentionally expose only a bounded selection. */
export const ENTRY_INDEX_LIMIT = 500;

// Curated discovery priorities from observed Search Console demand (2026-12-02).
// These are selectors only: never create or advertise a missing entry.
export const SEO_PRIORITY_WORDS = [
  { language: "ms", headword: "pengajaran" },
  { language: "ms", headword: "sehelai" },
  { language: "ms", headword: "ilmu" },
  { language: "ms", headword: "ulat buku" },
  { language: "en", headword: "water" },
  { language: "ms", headword: "menulis" },
  { language: "ms", headword: "makan" },
  { language: "th", headword: "อาหาร" },
  { language: "en", headword: "book" },
  { language: "ja", headword: "食べる" },
  { language: "ms", headword: "bahasa" },
] as const satisfies readonly { language: LanguageCode; headword: string }[];

export interface EntryIndexItem {
  language: LanguageCode;
  headword: string;
  definition: string;
}

export function wordPath(language: LanguageCode, headword: string): string {
  return `/word/${language}/${encodeURIComponent(headword)}`;
}

/** Only advertise a canonical URL when its detail route has real content. */
export function toIndexableEntry(candidate: {
  language: string;
  headword: string;
  definition: unknown;
}): EntryIndexItem | null {
  const { language, headword } = candidate;
  if (
    !isValidLanguageCode(language) ||
    !headword || headword.length > 120 ||
    headword !== normalizeUnicode(headword) ||
    headword === "." || headword === ".." ||
    headword.includes("/") || headword.includes("\\") ||
    Array.from(headword).some((character) => { const code = character.codePointAt(0)!; return code < 32 || (code >= 127 && code <= 159); }) ||
    typeof candidate.definition !== "string"
  ) return null;

  // Bad UTF-16 cannot be encoded into a URL. Postgres text cannot normally
  // contain it, but this also protects starter data or other callers.
  try { encodeURIComponent(headword); } catch { return null; }
  const definition = cleanDictionaryText(candidate.definition);
  return definition ? { language, headword, definition } : null;
}

/** Promote existing, validated canonical entries without increasing the crawl budget. */
export function prioritizeIndexEntries(entries: readonly EntryIndexItem[]): EntryIndexItem[] {
  const key = (entry: Pick<EntryIndexItem, "language" | "headword">) => `${entry.language}\0${entry.headword}`;
  const remaining = new Map<string, EntryIndexItem>();
  for (const entry of entries) if (!remaining.has(key(entry))) remaining.set(key(entry), entry);
  const selected: EntryIndexItem[] = [];
  for (const priority of SEO_PRIORITY_WORDS) {
    const id = key(priority);
    const entry = remaining.get(id);
    if (entry) { selected.push(entry); remaining.delete(id); }
  }
  return [...selected, ...remaining.values()].slice(0, ENTRY_INDEX_LIMIT);
}
