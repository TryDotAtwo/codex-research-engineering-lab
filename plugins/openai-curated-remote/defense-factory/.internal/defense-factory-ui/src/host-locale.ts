export function normalizeHostLocale(locale?: string): string {
  // Native hosts use ICU identifiers such as en_US@calendar=gregorian;
  // JavaScript Intl requires BCP 47 tags and throws on those identifiers.
  const base = locale?.trim().split(/[.@]/, 1)[0] ?? "";
  try {
    return Intl.getCanonicalLocales(base.replaceAll("_", "-"))[0] ?? "en";
  } catch {
    return "en";
  }
}
