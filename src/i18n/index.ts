import { useCallback, useMemo } from "react";
import { es as dateFnsEs, enUS as dateFnsEnUS } from "date-fns/locale";
import type { Locale as DateFnsLocale } from "date-fns";
import { es, type TranslationKey } from "./locales/es";
import { en } from "./locales/en";
import type { AppLocale } from "./types";
import { useLocaleStore } from "@/store/localeStore";

export type { AppLocale } from "./types";
export type { TranslationKey } from "./locales/es";

const dictionaries: Record<AppLocale, Record<TranslationKey, string>> = {
  es,
  en,
};

function interpolate(
  template: string,
  params?: Record<string, string | number | null | undefined>,
): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => {
    const value = params[key];
    return value === undefined || value === null ? "" : String(value);
  });
}

export function getDateFnsLocale(locale?: AppLocale): DateFnsLocale {
  const effective = locale ?? useLocaleStore.getState().locale;
  return effective === "en" ? dateFnsEnUS : dateFnsEs;
}

/**
 * Traduce una clave fuera de componentes React (loaders, helpers, route head, notificaciones).
 */
export function translate(
  key: TranslationKey,
  params?: Record<string, string | number | null | undefined>,
  explicitLocale?: AppLocale,
): string {
  const locale = explicitLocale ?? useLocaleStore.getState().locale;
  const template = dictionaries[locale]?.[key] ?? dictionaries.es[key] ?? key;
  return interpolate(template, params);
}

/**
 * Helper bilingüe directo para textos inline rápidos sin crear clave o para contenidos estructurados.
 */
export function pickLocale<T>(esValue: T, enValue: T, explicitLocale?: AppLocale): T {
  const locale = explicitLocale ?? useLocaleStore.getState().locale;
  return locale === "en" ? enValue : esValue;
}

/**
 * Hook principal de internacionalización para componentes React.
 */
export function useTranslation() {
  const locale = useLocaleStore((s) => s.locale);
  const setLocale = useLocaleStore((s) => s.setLocale);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number | null | undefined>) =>
      translate(key, params, locale),
    [locale],
  );

  const pick = useCallback(
    <T,>(esValue: T, enValue: T): T => (locale === "en" ? enValue : esValue),
    [locale],
  );

  const dateLocale = useMemo(() => getDateFnsLocale(locale), [locale]);

  return {
    t,
    pick,
    locale,
    setLocale,
    dateLocale,
    isEnglish: locale === "en",
  };
}

