import { create } from "zustand";
import {
  AppLocale,
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  normalizeLocale,
} from "@/i18n/types";
import { setApiLanguage } from "@/services/api";
import { updatePreferredLanguage } from "@/services/user.service";
import { useAuthStore } from "@/store/authStore";

function detectInitialLocale(): AppLocale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === "es" || stored === "en") return stored;
    const browserLang = window.navigator?.language || DEFAULT_LOCALE;
    return normalizeLocale(browserLang);
  } catch {
    return DEFAULT_LOCALE;
  }
}

function applyLocaleSideEffects(locale: AppLocale) {
  setApiLanguage(locale);
  if (typeof document !== "undefined") {
    document.documentElement.lang = locale;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    } catch {
      // Ignore storage errors (e.g. private browsing)
    }
  }
}

interface LocaleState {
  locale: AppLocale;
  setLocale: (locale: AppLocale, options?: { syncBackend?: boolean }) => Promise<void>;
  syncFromBackend: (preferredLanguage?: string | null) => void;
}

const initialLocale = detectInitialLocale();
applyLocaleSideEffects(initialLocale);

export const useLocaleStore = create<LocaleState>((set, get) => ({
  locale: initialLocale,

  setLocale: async (nextLocale: AppLocale, options?: { syncBackend?: boolean }) => {
    const normalized = normalizeLocale(nextLocale);
    const shouldSync = options?.syncBackend ?? true;

    applyLocaleSideEffects(normalized);
    set({ locale: normalized });

    const auth = useAuthStore.getState();
    if (auth.user) {
      const updatedUser = { ...auth.user, preferredLanguage: normalized };
      auth.setAuth(updatedUser, auth.token || "");
    }

    if (shouldSync && auth.user?.id) {
      try {
        await updatePreferredLanguage(Number(auth.user.id), normalized);
      } catch (err) {
        console.warn("No se pudo sincronizar el idioma preferido en el backend:", err);
      }
    }
  },

  syncFromBackend: (preferredLanguage?: string | null) => {
    if (!preferredLanguage) return;
    const normalized = normalizeLocale(preferredLanguage);
    if (normalized === get().locale) {
      setApiLanguage(normalized);
      return;
    }
    applyLocaleSideEffects(normalized);
    set({ locale: normalized });
  },
}));

