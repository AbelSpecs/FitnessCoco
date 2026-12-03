import { useMemo, useRef, useEffect } from "react";
import {
  addDays,
  addWeeks,
  startOfWeek,
  format,
  isSameDay,
  getWeek,
  differenceInCalendarWeeks,
  startOfMonth,
} from "date-fns";
import { getSixDaysLater } from "@/helpers/generics";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
interface WeekSliderProps {
  value?: Date;
  onChange?: (date: Date) => void;
  weeksBefore?: number;
  weeksAfter?: number;
  className?: string;
}
const DAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];
/**
 * Returns which week of the month a given date belongs to (1-based),
 * using Monday as the first day of the week.
 */
function getWeekOfMonth(date: Date) {
  const firstDay = startOfMonth(date);
  const firstWeekStart = startOfWeek(firstDay, { weekStartsOn: 0 });
  const currentWeekStart = startOfWeek(date, { weekStartsOn: 0 });
  return differenceInCalendarWeeks(currentWeekStart, firstWeekStart, { weekStartsOn: 0 }) + 1;
}
export function WeekSlider({
  value,
  onChange,
  weeksBefore = 8,
  weeksAfter = 8,
  className,
}: WeekSliderProps) {
  const { pick, dateLocale } = useTranslation();
  const today = useMemo(() => new Date(), []);
  const selected = value ?? today;
  const selectedWeekStart = useMemo(() => startOfWeek(selected, { weekStartsOn: 0 }), [selected]);
  const weeks = useMemo(() => {
    const baseWeekStart = startOfWeek(today, { weekStartsOn: 0 });

    const list: Date[] = [];
    for (let i = -weeksBefore; i <= weeksAfter; i++) {
      list.push(addWeeks(baseWeekStart, i));
    }
    return list;
  }, [today, weeksBefore, weeksAfter]);
  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(selectedWeekStart, i)),
    [selectedWeekStart],
  );
  const scrollerRef = useRef<HTMLDivElement>(null);
  const selectedBadgeRef = useRef<HTMLButtonElement>(null);
  // Center the selected badge on mount / when week changes.
  useEffect(() => {
    const node = selectedBadgeRef.current;
    const scroller = scrollerRef.current;
    if (!node || !scroller) return;
    const left = node.offsetLeft - scroller.clientWidth / 2 + node.clientWidth / 2;
    scroller.scrollTo({ left, behavior: "smooth" });
  }, [selectedWeekStart]);
  const scrollBy = (delta: number) => {
    scrollerRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };
  const selectWeek = (weekStart: Date) => {
    // Preserve the same weekday offset when changing weeks.
    const offset = (selected.getDay() + 6) % 7; // 0 = Monday
    const targetDate = addDays(weekStart, offset);

    onChange?.(targetDate);
  };
  const monthLabel = format(selected, "LLLL yyyy", { locale: dateLocale });
  const weekOfMonth = getWeekOfMonth(selected);
  void monthLabel;
  void weekOfMonth;
  void days;
  void scrollBy;
  return (
    <Card className={cn("bg-gradient-card border-border p-4 sm:p-5", className)}>
      <div
        ref={scrollerRef}
        className="flex justify-center gap-2 overflow-x-auto pb-2 -mx-1 px-1 scroll-smooth snap-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {weeks.map((weekStart) => {
          const isSelected = isSameDay(weekStart, selectedWeekStart);
          const isCurrent = isSameDay(weekStart, startOfWeek(today, { weekStartsOn: 0 }));
          const weekEnd = getSixDaysLater(weekStart);
          const sameMonth = weekStart.getMonth() === weekEnd.getMonth();
          const monthShort = sameMonth
            ? format(weekStart, "LLL", { locale: dateLocale })
            : `${format(weekStart, "LLL", { locale: dateLocale })}/${format(weekEnd, "LLL", { locale: dateLocale })}`;
          const wom = getWeekOfMonth(weekStart);
          return (
            <button
              key={weekStart.toISOString()}
              ref={isSelected ? selectedBadgeRef : undefined}
              type="button"
              onClick={() => selectWeek(weekStart)}
              className={cn(
                "snap-center shrink-0 flex flex-col items-center justify-center rounded-full h-16 w-16 border transition-all",
                "text-[10px] font-medium",
                isSelected
                  ? "bg-gradient-primary border-primary text-primary-foreground shadow-glow scale-105"
                  : "bg-background/40 border-border/60 text-muted-foreground hover:border-primary/60 hover:text-foreground",
                !isSelected && isCurrent && "border-primary/60 text-primary-glow",
              )}
              aria-pressed={isSelected}
              aria-label={pick(`Semana ${wom} de ${monthShort}`, `Week ${wom} of ${monthShort}`)}
            >
              <span className="uppercase tracking-wider leading-none">{monthShort}</span>
              <span className="text-base font-display leading-tight mt-0.5">
                {pick(`S${wom}`, `W${wom}`)}
              </span>
              <span className="leading-none opacity-70">
                {format(weekStart, "d")}–{format(weekEnd, "d")}
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
export default WeekSlider;
