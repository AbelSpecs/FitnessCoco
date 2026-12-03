import { CompleteDate } from "@/types/exercises";
import { useLocaleStore } from "@/store/localeStore";

function getIntlLocale(): string {
  return useLocaleStore.getState().locale === "en" ? "en-US" : "es-ES";
}

export const determineDate = (date: string): CompleteDate => {
  const newFecha = new Date(date);
  const intlLocale = getIntlLocale();

  const completeName = newFecha.toLocaleDateString(intlLocale, {
    weekday: "long",
    timeZone: "UTC",
  });

  const initial = newFecha.toLocaleDateString(intlLocale, {
    weekday: "narrow",
    timeZone: "UTC",
  });

  return {
    day: completeName,
    short: initial,
    original: date,
  };
};

export const determineDates = (dates: string[]): CompleteDate[] => {
  return dates.map((date) => determineDate(date));
};
