import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  Trophy,
  Flame,
  Search,
  Crown,
  Medal,
  Dumbbell,
  ArrowUp,
  ArrowDown,
  Minus,
  Globe2,
  Users,
  Sparkles,
} from "lucide-react";
import { getCoachStreakLeaderboard, getGlobalStreakLeaderboard } from "@/services/streak.service";
import { getStudents } from "@/services/student.service";
import { StorageImage } from "@/components/StorageImage";
import { StreakLeaderboardItemDto } from "@/dtos/streakDto";
import { useAuthStore } from "@/store/authStore";
import { isUserIndependent } from "@/utils/exerciseFilter";
import { pickLocale, useTranslation, type AppLocale } from "@/i18n";

export const Route = createFileRoute("/ranking")({
  head: () => ({
    meta: [
      { title: pickLocale("Ranking PyrosFit — Tabla de líderes", "PyrosFit Ranking — Leaderboard") },
      {
        name: "description",
        content: pickLocale(
          "Ranking de alumnos PyrosFit: compite en tu equipo con tu coach o en la clasificación global por racha y puntos de consistencia.",
          "PyrosFit athlete leaderboard: compete with your coach's team or climb the global streak and consistency rankings.",
        ),
      },
    ],
  }),
  beforeLoad: ({ location }) => {
    const auth = localStorage.getItem("pyrosfit_user");
    if (!auth) {
      throw redirect({
        to: "/login",
        search: {
          redirect: location.href,
        },
      });
    }
  },
  loader: async () => {
    const auth = JSON.parse(localStorage.getItem("pyrosfit_user") || "{}");
    const currentStudentId = Number(auth.studentId) || 0;
    const coachId = Number(auth.myCoachId) || Number(auth.coachId) || 1;

    try {
      const [globalLeaderboard, coachLeaderboard, allStudents] = await Promise.all([
        getGlobalStreakLeaderboard(50).catch((err) => {
          console.warn("Error al cargar ranking global:", err);
          return [] as StreakLeaderboardItemDto[];
        }),
        coachId
          ? getCoachStreakLeaderboard(coachId, 50).catch((err) => {
              console.warn("Error al cargar ranking de coach:", err);
              return [] as StreakLeaderboardItemDto[];
            })
          : Promise.resolve([] as StreakLeaderboardItemDto[]),
        getStudents().catch((err) => {
          console.warn("Error al cargar lista de estudiantes:", err);
          return [];
        }),
      ]);

      const userIdMap: Record<number, number> = {};
      if (Array.isArray(allStudents)) {
        for (const s of allStudents) {
          if (s?.id && s?.userId) {
            userIdMap[Number(s.id)] = Number(s.userId);
          }
        }
      }

      return {
        globalLeaderboard,
        coachLeaderboard,
        currentStudentId,
        coachId,
        role: auth.role || "student",
        userIdMap,
      };
    } catch (error) {
      console.error("Error en loader de ranking:", error);
      return {
        globalLeaderboard: [] as StreakLeaderboardItemDto[],
        coachLeaderboard: [] as StreakLeaderboardItemDto[],
        currentStudentId,
        coachId,
        role: auth.role || "student",
        userIdMap: {},
      };
    }
  },
  component: RankingPage,
});

type Athlete = {
  id: string;
  name: string;
  initials: string;
  coach: string;
  points: number;
  streak: number;
  longestStreak: number;
  volume: number;
  sessions: number;
  delta: number;
  title: string;
  me?: boolean;
  userId?: number;
  avatarUrl?: string | null;
};

const FIRE_TIERS = [
  { min: 30, titleEs: "Fuego de los Titanes", titleEn: "Fire of the Titans" },
  { min: 14, titleEs: "Furia del Fénix", titleEn: "Fury of the Phoenix" },
  { min: 7, titleEs: "Forja de Hefesto", titleEn: "Forge of Hephaestus" },
  { min: 3, titleEs: "Llama Olímpica", titleEn: "Olympic Flame" },
  { min: 0, titleEs: "Chispa de Esparta", titleEn: "Spark of Sparta" },
];

function getTitleForStreak(streak: number, locale: AppLocale): string {
  const tier = FIRE_TIERS.find((t) => streak >= t.min) ?? FIRE_TIERS[FIRE_TIERS.length - 1];
  return locale === "en" ? tier.titleEn : tier.titleEs;
}

function mapLeaderboardToAthletes(
  items: StreakLeaderboardItemDto[] = [],
  currentStudentId: number,
  coachLabel: string = "PyrosFit",
  userIdMap: Record<number, number> = {},
  locale: AppLocale = "es",
): Athlete[] {
  return items.map((item) => {
    const studentName =
      item.studentName || pickLocale(`Alumno #${item.studentId}`, `Athlete #${item.studentId}`, locale);
    const nameParts = studentName.trim().split(/\s+/);
    const initials =
      nameParts.length >= 2
        ? `${nameParts[0][0]}${nameParts[1][0]}`.toUpperCase()
        : studentName.slice(0, 2).toUpperCase();

    const streak = item.currentStreak ?? 0;
    const longestStreak = item.longestStreak ?? 0;
    const points = streak * 100 + longestStreak * 25 + (item.freezeShieldsAvailable ?? 0) * 10;
    const title = getTitleForStreak(streak, locale);
    const resolvedUserId = (item as any).userId || userIdMap[item.studentId];
    const avatarUrl =
      (item as any).avatarUrl ||
      (resolvedUserId
        ? `https://api.pyrosfit.com/api/Storage/users/${resolvedUserId}/profile`
        : null);

    return {
      id: item.studentId.toString(),
      name: studentName,
      initials,
      coach: coachLabel,
      points,
      streak,
      longestStreak,
      volume: streak * 1250,
      sessions: streak,
      delta: 0,
      title,
      me: item.studentId === currentStudentId,
      userId: resolvedUserId,
      avatarUrl,
    };
  });
}

type Metric = "streak" | "points" | "longestStreak";
type PeriodKey = "week" | "month" | "season";

function getMetrics(locale: AppLocale): { key: Metric; label: string; icon: typeof Trophy; unit: string }[] {
  return [
    {
      key: "streak",
      label: pickLocale("Racha actual", "Current streak", locale),
      icon: Flame,
      unit: pickLocale("días", "days", locale),
    },
    {
      key: "points",
      label: pickLocale("Puntos", "Points", locale),
      icon: Sparkles,
      unit: "pts",
    },
    {
      key: "longestStreak",
      label: pickLocale("Récord histórico", "All-time record", locale),
      icon: Medal,
      unit: pickLocale("días", "days", locale),
    },
  ];
}

const PERIOD_KEYS: PeriodKey[] = ["week", "month", "season"];

function getPeriodLabel(p: PeriodKey, locale: AppLocale): string {
  switch (p) {
    case "week":
      return pickLocale("Semana", "Week", locale);
    case "month":
      return pickLocale("Mes", "Month", locale);
    case "season":
      return pickLocale("Temporada", "Season", locale);
  }
}

function fmt(value: number, metric: Metric, locale: AppLocale) {
  if (metric === "points") return value.toLocaleString(locale === "en" ? "en-US" : "es-ES");
  return value.toString();
}

function Avatar({
  initials,
  src,
  storageKey,
  alt,
  size = "md",
}: {
  initials: string;
  src?: string | null;
  storageKey?: string | null;
  alt?: string;
  size?: "md" | "lg";
}) {
  const sizeClasses = size === "lg" ? "h-16 w-16 text-lg" : "h-10 w-10 text-sm";

  const fallback = (
    <div
      className={cn(
        "rounded-full bg-gradient-primary flex items-center justify-center font-semibold text-primary-foreground shrink-0 select-none",
        sizeClasses,
        size === "lg" && "shadow-glow",
      )}
    >
      {initials}
    </div>
  );

  if (!src && !storageKey) {
    return fallback;
  }

  return (
    <StorageImage
      src={src}
      storageKey={storageKey}
      alt={alt || initials}
      className={cn("rounded-full object-cover shrink-0", sizeClasses)}
      containerClassName={cn("rounded-full shrink-0", sizeClasses)}
      fallback={fallback}
    />
  );
}

function DeltaBadge({ delta }: { delta: number }) {
  if (delta === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-[11px] text-muted-foreground">
        <Minus className="h-3 w-3" />0
      </span>
    );
  const up = delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[11px] font-medium",
        up ? "text-primary" : "text-destructive",
      )}
    >
      {up ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(delta)}
    </span>
  );
}

function Podium({ top, metric }: { top: Athlete[]; metric: Metric }) {
  const { locale } = useTranslation();
  const metrics = getMetrics(locale);
  const order = [1, 0, 2]; // 2º, 1º, 3º
  const heights = ["h-20", "h-28", "h-16"];
  const meta = [
    { label: "2", ring: "ring-muted-foreground/40" },
    { label: "1", ring: "ring-primary" },
    { label: "3", ring: "ring-primary/40" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-4 items-end">
      {order.map((idx, i) => {
        const a = top[idx];
        if (!a) return <div key={i} />;
        const isFirst = idx === 0;
        return (
          <div key={a.id} className="flex flex-col items-center gap-2 min-w-0">
            {isFirst && (
              <Crown className="h-5 w-5 text-primary drop-shadow-[0_0_10px_currentColor]" />
            )}
            <div
              className={cn(
                "rounded-full ring-2 ring-offset-2 ring-offset-background",
                meta[i].ring,
              )}
            >
              <Avatar
                initials={a.initials}
                src={a.avatarUrl}
                alt={a.name}
                size={isFirst ? "lg" : "md"}
              />
            </div>
            <p className="text-xs sm:text-sm font-medium text-center truncate max-w-full px-1">
              {a.name.split(" ")[0]}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {fmt(a[metric], metric, locale)} {metrics.find((m) => m.key === metric)!.unit}
            </p>
            <div
              className={cn(
                "w-full rounded-t-xl border border-b-0 border-border flex items-start justify-center pt-2",
                heights[i],
                isFirst ? "bg-gradient-primary/20 shadow-glow" : "bg-gradient-card",
              )}
            >
              <span className="font-display text-2xl sm:text-3xl text-primary">
                {meta[i].label}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

function RankRow({
  athlete,
  position,
  metric,
  max,
}: {
  athlete: Athlete;
  position: number;
  metric: Metric;
  max: number;
}) {
  const { pick, locale } = useTranslation();
  const metrics = getMetrics(locale);
  const pct = max > 0 ? Math.round((athlete[metric] / max) * 100) : 0;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border px-3 py-2.5 flex items-center gap-3 transition-colors",
        athlete.me
          ? "border-primary/60 bg-primary/10 shadow-glow"
          : "border-border bg-gradient-card hover:bg-sidebar-accent/40",
      )}
    >
      <div
        className="absolute inset-y-0 left-0 bg-primary/10 pointer-events-none"
        style={{ width: `${pct}%` }}
        aria-hidden
      />
      <span className="relative w-6 text-center font-display text-lg text-muted-foreground">
        {position}
      </span>
      <div className="relative">
        <Avatar initials={athlete.initials} src={athlete.avatarUrl} alt={athlete.name} />
      </div>
      <div className="relative min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          <p className="text-sm font-medium truncate">{athlete.name}</p>
          {athlete.me && (
            <Badge className="h-4 px-1.5 text-[10px] uppercase tracking-wider">
              {pick("Tú", "You")}
            </Badge>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground truncate">
          {athlete.title} • {athlete.coach}
        </p>
      </div>
      <div className="relative text-right">
        <p className="text-sm font-semibold tabular-nums">
          {fmt(athlete[metric], metric, locale)}
          <span className="ml-1 text-[10px] text-muted-foreground">
            {metrics.find((m) => m.key === metric)!.unit}
          </span>
        </p>
        <DeltaBadge delta={athlete.delta} />
      </div>
    </div>
  );
}

function RankingPage() {
  const { globalLeaderboard, coachLeaderboard, currentStudentId, userIdMap } =
    Route.useLoaderData();
  const { user } = useAuthStore();
  const { pick, locale } = useTranslation();
  const metrics = useMemo(() => getMetrics(locale), [locale]);
  const isIndependent = isUserIndependent(user);
  const [scope, setScope] = useState<"coach" | "global">(isIndependent ? "global" : "coach");
  const [metric, setMetric] = useState<Metric>("streak");
  const [period, setPeriod] = useState<PeriodKey>("month");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (isIndependent && scope !== "global") {
      setScope("global");
    }
  }, [isIndependent, scope]);

  const athletesData = useMemo(() => {
    const activeScope = isIndependent ? "global" : scope;
    const rawList = activeScope === "coach" ? coachLeaderboard : globalLeaderboard;
    const coachLabel =
      activeScope === "coach" ? pick("Tu Equipo", "Your Team") : "Global";

    if (!rawList || rawList.length === 0) {
      return [];
    }

    return mapLeaderboardToAthletes(rawList, currentStudentId, coachLabel, userIdMap, locale);
  }, [scope, isIndependent, coachLeaderboard, globalLeaderboard, currentStudentId, userIdMap, locale, pick]);

  const ranked = useMemo(() => {
    return [...athletesData].sort((a, b) => b[metric] - a[metric]);
  }, [athletesData, metric]);

  const filtered = useMemo(
    () => ranked.filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase())),
    [ranked, query],
  );

  const max = ranked.length ? ranked[0][metric] : 0;
  const myIndex = ranked.findIndex((a) => a.me);
  const me = myIndex >= 0 ? ranked[myIndex] : null;
  const aboveMe = myIndex > 0 ? ranked[myIndex - 1] : null;
  const gap = me && aboveMe ? aboveMe[metric] - me[metric] : 0;

  return (
    <AppShell>
      <div className="space-y-5 max-w-3xl mx-auto">
        <header className="space-y-1">
          <div className="flex items-center gap-2">
            <Trophy className="h-5 w-5 text-primary drop-shadow-[0_0_10px_currentColor]" />
            <h1 className="font-display text-3xl tracking-wider">
              {pick("PODIO & RANKING", "PODIUM & RANKING")}
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            {isIndependent
              ? pick(
                  "Escala posiciones en la clasificación global de atletas PyrosFit.",
                  "Climb the global PyrosFit athletes leaderboard.",
                )
              : pick(
                  "Compite con tu equipo y escala en la clasificación global de PyrosFit.",
                  "Compete with your team and climb the global PyrosFit leaderboard.",
                )}
          </p>
        </header>

        <div
          className={cn(
            "grid gap-2 p-1 rounded-xl bg-gradient-card border border-border",
            isIndependent ? "grid-cols-1" : "grid-cols-2",
          )}
        >
          {!isIndependent && (
            <button
              type="button"
              onClick={() => setScope("coach")}
              className={cn(
                "flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all cursor-pointer",
                scope === "coach"
                  ? "bg-gradient-primary text-primary-foreground shadow-glow"
                  : "text-muted-foreground hover:bg-sidebar-accent",
              )}
            >
              <Users className="h-4 w-4" />
              <span className="truncate">{pick("Tu Coach / Equipo", "Your Coach / Team")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setScope("global")}
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-medium transition-all cursor-pointer",
              scope === "global" || isIndependent
                ? "bg-gradient-primary text-primary-foreground shadow-glow"
                : "text-muted-foreground hover:bg-sidebar-accent",
            )}
          >
            <Globe2 className="h-4 w-4" />
            <span className="truncate">Global PyrosFit</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {metrics.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              onClick={() => setMetric(key)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                metric === key
                  ? "border-primary bg-primary/15 text-primary"
                  : "border-border text-muted-foreground hover:bg-sidebar-accent",
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
          <div className="ml-auto flex items-center gap-1 rounded-full border border-border p-0.5">
            {PERIOD_KEYS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[11px] transition-colors cursor-pointer",
                  period === p
                    ? "bg-primary/20 text-primary"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {getPeriodLabel(p, locale)}
              </button>
            ))}
          </div>
        </div>

        {ranked.length >= 3 && (
          <Card className="p-4 sm:p-6 bg-gradient-card border-border">
            <div className="flex items-center gap-2 mb-4">
              <Medal className="h-4 w-4 text-primary" />
              <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
                {pick("Podio", "Podium")} · {getPeriodLabel(period, locale)}
              </p>
            </div>
            <Podium top={ranked.slice(0, 3)} metric={metric} />
          </Card>
        )}

        {me && (
          <Card className="p-4 bg-gradient-card border-primary/40">
            <div className="flex items-center gap-3">
              <div className="text-center">
                <p className="font-display text-3xl text-primary leading-none">#{myIndex + 1}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {pick("tu puesto", "your rank")}
                </p>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium truncate">{me.name}</p>
                  <Badge variant="outline" className="text-[10px] border-primary/40 text-primary">
                    {me.title}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {aboveMe
                    ? pick(
                        `${fmt(gap, metric, locale)} ${metrics.find((m) => m.key === metric)!.unit} para alcanzar a ${aboveMe.name.split(" ")[0]}`,
                        `${fmt(gap, metric, locale)} ${metrics.find((m) => m.key === metric)!.unit} to catch ${aboveMe.name.split(" ")[0]}`,
                      )
                    : pick(
                        "¡Estás en la cima! Defiende tu puesto.",
                        "You're at the top! Defend your spot.",
                      )}
                </p>
                <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
                  <div
                    className="h-full bg-gradient-primary"
                    style={{
                      width: `${aboveMe && aboveMe[metric] > 0 ? Math.round((me[metric] / aboveMe[metric]) * 100) : 100}%`,
                    }}
                  />
                </div>
              </div>
              <Flame className="h-6 w-6 text-primary drop-shadow-[0_0_10px_currentColor]" />
            </div>
          </Card>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={pick("Buscar alumno…", "Search athlete…")}
            className="pl-9"
          />
        </div>

        <div className="space-y-2">
          {filtered.map((a) => (
            <RankRow
              key={a.id}
              athlete={a}
              position={ranked.indexOf(a) + 1}
              metric={metric}
              max={max}
            />
          ))}
          {filtered.length === 0 && (
            <Card className="p-8 text-center bg-gradient-card border-border">
              <p className="text-sm text-muted-foreground">
                {pick(
                  "No se encontraron alumnos en esta clasificación.",
                  "No athletes found in this leaderboard.",
                )}
              </p>
            </Card>
          )}
        </div>
      </div>
    </AppShell>
  );
}
