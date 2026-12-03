import { Globe } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation, type AppLocale } from "@/i18n";

interface LanguageSwitcherProps {
  variant?: "pill" | "compact" | "menu";
  className?: string;
  onChange?: (locale: AppLocale) => void;
}

export function LanguageSwitcher({
  variant = "pill",
  className,
  onChange,
}: LanguageSwitcherProps) {
  const { locale, setLocale, t } = useTranslation();

  const handleSelect = (next: AppLocale) => {
    if (next === locale) return;
    void setLocale(next);
    onChange?.(next);
  };

  if (variant === "menu") {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg",
          className,
        )}
      >
        <span className="flex items-center gap-2 text-foreground font-medium">
          <Globe className="h-4 w-4 text-muted-foreground" />
          {t("common.language")}
        </span>
        <div className="inline-flex items-center rounded-md border border-border bg-card/70 p-0.5 text-xs">
          {(["es", "en"] as AppLocale[]).map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => handleSelect(code)}
              className={cn(
                "px-2 py-0.5 rounded font-semibold uppercase tracking-wide transition-all cursor-pointer",
                locale === code
                  ? "bg-gradient-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {code}
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-border bg-card/70 backdrop-blur-md p-1 text-xs",
        variant === "compact" && "p-0.5 rounded-lg",
        className,
      )}
      role="group"
      aria-label={t("common.language")}
    >
      <Globe className="h-3.5 w-3.5 text-muted-foreground ml-1.5 mr-0.5 shrink-0" />
      {(["es", "en"] as AppLocale[]).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => handleSelect(code)}
          className={cn(
            "px-2.5 py-1 rounded-full font-semibold uppercase tracking-wide transition-all cursor-pointer",
            variant === "compact" && "px-2 py-0.5 rounded-md text-[11px]",
            locale === code
              ? "bg-gradient-primary text-primary-foreground shadow-glow"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {code}
        </button>
      ))}
    </div>
  );
}

