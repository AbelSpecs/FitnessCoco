import { translate, type AppLocale } from "@/i18n";

export type Goal = "muscle" | "fat-loss" | "strength" | "endurance";

export const goalLabels: Record<Goal, string> = {
  muscle: "Ganancia muscular",
  "fat-loss": "Perder grasa",
  strength: "Ganar fuerza",
  endurance: "Ganar resistencia",
};

export function getGoalLabel(goal?: string | null, locale?: AppLocale): string {
  switch (goal) {
    case "muscle":
      return translate("goals.muscle", undefined, locale);
    case "fat-loss":
      return translate("goals.fat-loss", undefined, locale);
    case "strength":
      return translate("goals.strength", undefined, locale);
    case "endurance":
      return translate("goals.endurance", undefined, locale);
    default:
      return goal || "—";
  }
}
