import { pickLocale, type AppLocale } from "@/i18n";
import { useLocaleStore } from "@/store/localeStore";

/**
 * Utilidades puras para el formateo defensivo y cálculo de métricas antropométricas y clínicas
 * para la entidad Student (PyrosFit - Actividad T-19 / SCRUM-14).
 */

export interface MetricFormatResult {
  formatted: string;
  hasValue: boolean;
  value?: number;
}

export interface ClinicalTextResult {
  text: string;
  hasValue: boolean;
  items: string[];
}

export interface BMIResult {
  bmi: number;
  category: string;
  variant: "default" | "success" | "warning" | "destructive";
}

export function formatMetric(
  value: number | null | undefined,
  unit: string,
  fallback?: string,
  locale?: AppLocale,
): MetricFormatResult {
  const effectiveLocale = locale ?? useLocaleStore.getState().locale;
  const effectiveFallback =
    fallback ?? pickLocale("No registrado", "Not recorded", effectiveLocale);

  if (value === null || value === undefined || isNaN(value) || value <= 0) {
    return {
      formatted: effectiveFallback,
      hasValue: false,
    };
  }

  const formattedNumber = value.toLocaleString(effectiveLocale === "en" ? "en-US" : "es-ES", {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  });

  return {
    formatted: `${formattedNumber} ${unit}`.trim(),
    hasValue: true,
    value,
  };
}

export function calculateBMI(
  weightKg?: number | null,
  heightCm?: number | null,
  locale?: AppLocale,
): BMIResult | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    isNaN(weightKg) ||
    weightKg <= 0 ||
    heightCm === null ||
    heightCm === undefined ||
    isNaN(heightCm) ||
    heightCm <= 0
  ) {
    return null;
  }

  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);

  if (!isFinite(rawBmi) || rawBmi <= 0 || rawBmi > 100) {
    return null;
  }

  const bmi = Number(rawBmi.toFixed(1));

  if (bmi < 18.5) {
    return { bmi, category: pickLocale("Bajo peso", "Underweight", locale), variant: "warning" };
  } else if (bmi < 25) {
    return { bmi, category: pickLocale("Normal", "Normal", locale), variant: "success" };
  } else if (bmi < 30) {
    return { bmi, category: pickLocale("Sobrepeso", "Overweight", locale), variant: "warning" };
  } else {
    return { bmi, category: pickLocale("Obesidad", "Obese", locale), variant: "destructive" };
  }
}

export function formatClinicalText(
  text: string | null | undefined,
  fallback?: string,
  locale?: AppLocale,
): ClinicalTextResult {
  const effectiveFallback = fallback ?? pickLocale("Ninguna", "None", locale);

  if (!text || typeof text !== "string") {
    return {
      text: effectiveFallback,
      hasValue: false,
      items: [],
    };
  }

  const clean = text.trim();
  const lower = clean.toLowerCase();

  if (
    clean === "" ||
    clean === "-" ||
    clean === "—" ||
    lower === "ninguna" ||
    lower === "ninguno" ||
    lower === "sin registros" ||
    lower === "no registrado" ||
    lower === "no registra" ||
    lower === "n/a" ||
    lower === "none"
  ) {
    return {
      text: effectiveFallback,
      hasValue: false,
      items: [],
    };
  }

  const items = clean
    .split(/[,;\n]+/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return {
    text: clean,
    hasValue: true,
    items: items.length > 0 ? items : [clean],
  };
}

const activityLabels: Record<
  string,
  { labelEs: string; labelEn: string; badgeEs: string; badgeEn: string }
> = {
  sedentary: {
    labelEs: "Sedentario",
    labelEn: "Sedentary",
    badgeEs: "Poco o ningún ejercicio",
    badgeEn: "Little or no exercise",
  },
  light: {
    labelEs: "Ligero",
    labelEn: "Light",
    badgeEs: "1-3 días por semana",
    badgeEn: "1-3 days per week",
  },
  moderate: {
    labelEs: "Moderado",
    labelEn: "Moderate",
    badgeEs: "3-5 días por semana",
    badgeEn: "3-5 days per week",
  },
  very_active: {
    labelEs: "Muy activo",
    labelEn: "Very active",
    badgeEs: "6-7 días por semana",
    badgeEn: "6-7 days per week",
  },
  extra_active: {
    labelEs: "Atleta / Intenso",
    labelEn: "Athlete / Intense",
    badgeEs: "Doble sesión diaria",
    badgeEn: "Twice-daily training",
  },
};

export function formatActivityLevel(
  level?: string | null,
  locale?: AppLocale,
): { label: string; detail?: string; hasValue: boolean } {
  if (!level || typeof level !== "string" || !level.trim()) {
    return { label: pickLocale("No especificado", "Not specified", locale), hasValue: false };
  }

  const clean = level.trim();
  const key = clean.toLowerCase().replace(/\s+/g, "_");

  if (activityLabels[key]) {
    const entry = activityLabels[key];
    return {
      label: pickLocale(entry.labelEs, entry.labelEn, locale),
      detail: pickLocale(entry.badgeEs, entry.badgeEn, locale),
      hasValue: true,
    };
  }

  return {
    label: clean,
    hasValue: true,
  };
}

const experienceLabels: Record<
  string,
  { labelEs: string; labelEn: string; detailEs?: string; detailEn?: string }
> = {
  beginner: {
    labelEs: "Principiante",
    labelEn: "Beginner",
    detailEs: "< 6 meses",
    detailEn: "< 6 months",
  },
  novice: {
    labelEs: "Novato",
    labelEn: "Novice",
    detailEs: "6 meses - 1 año",
    detailEn: "6 months - 1 year",
  },
  intermediate: {
    labelEs: "Intermedio",
    labelEn: "Intermediate",
    detailEs: "1 - 3 años",
    detailEn: "1 - 3 years",
  },
  advanced: {
    labelEs: "Avanzado",
    labelEn: "Advanced",
    detailEs: "> 3 años",
    detailEn: "> 3 years",
  },
  expert: {
    labelEs: "Experto / Competidor",
    labelEn: "Expert / Competitor",
    detailEs: "Nivel competitivo",
    detailEn: "Competitive level",
  },
};

export function formatFitnessExperience(
  experience?: string | null,
  locale?: AppLocale,
): {
  label: string;
  detail?: string;
  hasValue: boolean;
} {
  if (!experience || typeof experience !== "string" || !experience.trim()) {
    return { label: pickLocale("No especificado", "Not specified", locale), hasValue: false };
  }

  const clean = experience.trim();
  const key = clean.toLowerCase().replace(/\s+/g, "_");

  if (experienceLabels[key]) {
    const entry = experienceLabels[key];
    return {
      label: pickLocale(entry.labelEs, entry.labelEn, locale),
      detail: entry.detailEs
        ? pickLocale(entry.detailEs, entry.detailEn || entry.detailEs, locale)
        : undefined,
      hasValue: true,
    };
  }

  return {
    label: clean,
    hasValue: true,
  };
}
