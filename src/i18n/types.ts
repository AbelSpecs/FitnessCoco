export type AppLocale = "es" | "en";

export const DEFAULT_LOCALE: AppLocale = "es";
export const LOCALE_STORAGE_KEY = "pyrosfit_locale";

export function normalizeLocale(value?: string | null): AppLocale {
  if (!value) return DEFAULT_LOCALE;
  const clean = value.trim().toLowerCase();
  if (clean.startsWith("en")) return "en";
  return "es";
}

