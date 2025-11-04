// src/lib/utils.ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Merge Tailwind classes safely (shadcn helper) */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Clamp a number to [0, 1] */
export function clamp01(n: number): number {
  if (Number.isNaN(n as number)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Basic HTML escape */
export function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Returns true if a string is an http(s) URL */
export function isHttpUrl(value: string): boolean {
  try {
    const u = new URL((value ?? "").trim());
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

/** Variants you might map to Tailwind classes */
export type BadgeVariant =
  | "default"
  | "secondary"
  | "success"
  | "warning"
  | "destructive"
  | "info"
  // app-specific tones used in Top5Mini
  | "very"        // very likely
  | "likely"      // likely
  | "fair"        // fairly likely
  | string;

/**
 * Map a semantic variant (or score 0..1) to Tailwind classes.
 * NOTE: This returns CLASS NAMES, not inline styles. Use it in `className`.
 * Example:
 *   <span className={cn("rounded px-2 py-1", badgeStyle("very"))}>Very likely</span>
 */
export function badgeStyle(variant: BadgeVariant | number): string {
  if (typeof variant === "number") {
    const v = clamp01(variant);
    if (v >= 0.66) return "bg-green-600 text-white";
    if (v >= 0.33) return "bg-yellow-500 text-black";
    return "bg-red-600 text-white";
  }

  switch (variant) {
    // App-specific tones used by Top5Mini rankLikelihoodByIndex
    case "very":
      // strong/positive
      return "bg-emerald-600 text-white";
    case "likely":
      // moderate/positive
      return "bg-sky-600 text-white";
    case "fair":
      // neutral/mid
      return "bg-amber-400 text-black";

    // Generic variants
    case "secondary":
      return "bg-gray-200 text-gray-900";
    case "success":
      return "bg-green-600 text-white";
    case "warning":
      return "bg-yellow-500 text-black";
    case "destructive":
      return "bg-red-600 text-white";
    case "info":
      return "bg-blue-600 text-white";
    case "default":
    default:
      return "bg-neutral-800 text-white";
  }
}

/** Absolute likelihood from a "fit" value (placeholder — adjust as needed) */
export function absLikelihoodFromFit(fit: number): number {
  return Math.abs(fit ?? 0);
}

/** Try to extract a country from a free-form explanation string */
export function countryFromExplain(text: string): string | null {
  if (!text) return null;

  // e.g., "country: Kenya" or "Country=United States"
  const byLabel = text.match(/country\s*[:=]\s*([A-Za-z\s]{2,})/i);
  if (byLabel) return byLabel[1].trim();

  // e.g., "(Kenya)"
  const inParens = text.match(/\(([A-Za-z\s]{2,})\)/);
  if (inParens) return inParens[1].trim();

  // e.g., "[US]" or "[Kenya]"
  const inBrackets = text.match(/\[([A-Za-z]{2,})\]/);
  if (inBrackets) return inBrackets[1].trim();

  return null;
}

/** Identity mapper — customize to transform your data row for the UI */
export function rowToUI<T>(row: T): T {
  return row;
}

/** Build a simple "knowledge base" context string from items */
export function buildKbContext(items: Array<string | Record<string, unknown>>): string {
  return items
    .map((it, i) =>
      typeof it === "string" ? `• ${it}` : `• ${i + 1}. ${JSON.stringify(it)}`
    )
    .join("\n");
}
