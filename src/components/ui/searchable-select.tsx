"use client";
import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTranslation } from "@/i18n";

export type SearchableSelectOption = {
  value: string;
  label: string;
  badge?: string;
  badgeVariant?: "base" | "variant";
};

type SearchableSelectProps = {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  options: SearchableSelectOption[];
  className?: string;
};

function OptionBadge({
  badge,
  variant = "base",
}: {
  badge: string;
  variant?: "base" | "variant";
}) {
  return (
    <span
      className={cn(
        "shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide leading-none",
        variant === "variant"
          ? "bg-primary/15 text-primary-glow border-primary/40"
          : "bg-muted/50 text-muted-foreground border-border/70",
      )}
    >
      {badge}
    </span>
  );
}

export function SearchableSelect({
  value,
  onValueChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  options,
  className,
}: SearchableSelectProps) {
  const { t } = useTranslation();
  const [open, setOpen] = React.useState(false);
  const selected = options.find((o) => o.value === value);

  const effectivePlaceholder = placeholder ?? t("common.select");
  const effectiveSearchPlaceholder = searchPlaceholder ?? t("common.search");
  const effectiveEmptyText = emptyText ?? t("common.noResults");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "flex h-9 w-full items-center justify-between gap-2 whitespace-nowrap rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm ring-offset-background hover:bg-transparent focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
        >
          <span className={cn("truncate flex-1 text-left", !selected && "text-muted-foreground")}>
            {selected?.label ?? effectivePlaceholder}
          </span>
          {selected?.badge && (
            <OptionBadge badge={selected.badge} variant={selected.badgeVariant} />
          )}
          <ChevronDown className="h-4 w-4 opacity-50 shrink-0" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
        <Command>
          <div className="flex items-center border-b px-3">
            <CommandInput
              placeholder={effectiveSearchPlaceholder}
              className="flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <CommandList>
            <CommandEmpty>{effectiveEmptyText}</CommandEmpty>
            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={option.label}
                  onSelect={() => {
                    onValueChange?.(option.value);
                    setOpen(false);
                  }}
                  className="cursor-pointer flex items-center gap-2"
                >
                  <span className="flex-1 truncate">{option.label}</span>
                  {option.badge && (
                    <OptionBadge badge={option.badge} variant={option.badgeVariant} />
                  )}
                  {value === option.value && <Check className="h-4 w-4 shrink-0" />}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
