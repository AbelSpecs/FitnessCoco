import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ChevronRight, Dumbbell, Video, Link2 } from "lucide-react";
import { useState } from "react";
import { CompleteDate, DailyExerciseSets, DayRoutine, Exercise } from "@/types/exercises";
import { determineDate } from "@/utils/determineDate";
import { getDailyStudentExercisesByStudentIdAndDates } from "@/services/routine.service";
import { GetDailyStudentExerciseDto } from "@/dtos/exerciseDto";
import { getMuscleGroupsTitle } from "@/utils/exerciseFilter";
import WeekSlider from "@/components/ui/weekSlider";
import { addDays, startOfWeek, format } from "date-fns";
import { getSixDaysLater } from "@/helpers/generics";
import { notify } from "@/components/NotificationCenter";
import { getDateFnsLocale, pickLocale, useTranslation } from "@/i18n";

export const Route = createFileRoute("/routine/$studentId/")({
  head: () => ({
    meta: [
      { title: pickLocale("Rutina semanal — PYROSFIT", "Weekly Routine — PYROSFIT") },
      {
        name: "description",
        content: pickLocale(
          "Tu calendario de entrenamiento de la semana.",
          "Your weekly workout schedule.",
        ),
      },
    ],
  }),
  component: RutinaPage,
  loader: async ({ params }) => {
    try {
      const startOfThisWeek = startOfWeek(new Date(), { weekStartsOn: 0 });
      const endOfThisWeek = getSixDaysLater(startOfThisWeek);
      const dateStringStart = format(startOfThisWeek, "yyyy-MM-dd");
      const dateStringEnd = format(endOfThisWeek, "yyyy-MM-dd");

      const exercisesData: GetDailyStudentExerciseDto[] =
        await getDailyStudentExercisesByStudentIdAndDates(
          Number(params.studentId),
          dateStringStart,
          dateStringEnd,
        ).catch((err) => {
          console.warn("No se pudieron obtener ejercicios de la semana:", err);
          return [];
        });

      const mappedExercises: Exercise[] = (exercisesData || []).map((e) => {
        const completeDate: CompleteDate = determineDate(e.scheduledDate);
        return {
          dailyExerciseId: e.id,
          coachId: e.coachId,
          exerciseId: e.exerciseId,
          studentId: e.studentId,
          exerciseName: e.exerciseName,
          muscleGroupName: e.muscleGroupName,
          coachNotes: e.coachNotes,
          studentNotes: e.studentNotes,
          isCompleted: e.isCompleted,
          scheduledDate: e.scheduledDate ? e.scheduledDate.split("T")[0] : "",
          day: completeDate.day,
          short: completeDate.short,
          dailyExerciseSets: (e.dailyExerciseSets as DailyExerciseSets[]) || [],
          videoKey: e.videoKey || e.exercise?.videoKey || null,
          videoUrl: e.videoUrl || e.exercise?.videoUrl || null,
          superSetTag: e.superSetTag ?? null,
          superSetOrder: e.superSetOrder ?? null,
        };
      });

      const activeDateLocale = getDateFnsLocale();
      const weekRoutineDays: DayRoutine[] = Array.from({ length: 7 }, (_, i) => {
        const currentDayDate = addDays(startOfThisWeek, i);
        const dateString = format(currentDayDate, "yyyy-MM-dd");
        const dayName = format(currentDayDate, "EEEE", { locale: activeDateLocale });
        const dayShort = format(currentDayDate, "eeeeee", { locale: activeDateLocale });

        const dayExercises = mappedExercises.filter((ex) => ex.scheduledDate === dateString);

        const day: DayRoutine = {
          id: i,
          scheduledDate: dateString,
          name: dayName.charAt(0).toUpperCase() + dayName.slice(1),
          short: dayShort.charAt(0).toUpperCase(),
          estimated: "",
          rest: dayExercises.length === 0,
          muscleGroupName:
            dayExercises.length > 0
              ? getMuscleGroupsTitle(dayExercises)
              : pickLocale("Descanso", "Rest"),
          exercises: dayExercises,
        };

        return day;
      });
      return { weekRoutineDays, studentId: params.studentId };
    } catch (error) {
      console.error("Error al cargar la rutina:", error);
      return { weekRoutineDays: [], studentId: params.studentId };
    }
  },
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
    const parsed = JSON.parse(auth);
    if (parsed.role !== "student") {
      throw redirect({
        to: "/",
      });
    }
  },
});

function RutinaPage() {
  const { weekRoutineDays: routine, studentId } = Route.useLoaderData();
  const { pick, dateLocale } = useTranslation();
  const [weekRoutineDays, setWeekRoutineDays] = useState(routine || []);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(
    startOfWeek(new Date(), { weekStartsOn: 0 }),
  );

  const handleWeekDate = async (date: Date | undefined) => {
    if (!date) return;

    try {
      const startOfWeekDate = startOfWeek(date, { weekStartsOn: 0 });
      const endOfThisWeek = getSixDaysLater(startOfWeekDate);
      const dateStringStart = format(startOfWeekDate, "yyyy-MM-dd");
      const dateStringEnd = format(endOfThisWeek, "yyyy-MM-dd");
      const exercisesData: GetDailyStudentExerciseDto[] =
        await getDailyStudentExercisesByStudentIdAndDates(
          Number(studentId),
          dateStringStart,
          dateStringEnd,
        ).catch((err) => {
          console.warn("Error al obtener ejercicios:", err);
          return [];
        });

      const mappedExercises: Exercise[] = (exercisesData || []).map((e) => {
        const completeDate: CompleteDate = determineDate(e.scheduledDate);
        return {
          dailyExerciseId: e.id,
          coachId: e.coachId,
          exerciseId: e.exerciseId,
          studentId: e.studentId,
          exerciseName: e.exerciseName,
          muscleGroupName: e.muscleGroupName,
          coachNotes: e.coachNotes,
          studentNotes: e.studentNotes,
          isCompleted: e.isCompleted,
          scheduledDate: e.scheduledDate ? e.scheduledDate.split("T")[0] : "",
          day: completeDate.day,
          short: completeDate.short,
          dailyExerciseSets: (e.dailyExerciseSets as DailyExerciseSets[]) || [],
          videoKey: e.videoKey || e.exercise?.videoKey || null,
          videoUrl: e.videoUrl || e.exercise?.videoUrl || null,
          superSetTag: e.superSetTag ?? null,
          superSetOrder: e.superSetOrder ?? null,
        };
      });

      const nextWeekDays: DayRoutine[] = Array.from({ length: 7 }, (_, i) => {
        const currentDayDate = addDays(startOfWeekDate, i);
        const dateString = format(currentDayDate, "yyyy-MM-dd");
        const dayName = format(currentDayDate, "EEEE", { locale: dateLocale });
        const dayShort = format(currentDayDate, "eeeeee", { locale: dateLocale });

        const dayExercises = mappedExercises.filter((ex) => ex.scheduledDate === dateString);

        const day: DayRoutine = {
          id: i,
          scheduledDate: dateString,
          name: dayName.charAt(0).toUpperCase() + dayName.slice(1),
          short: dayShort.charAt(0).toUpperCase(),
          estimated: "",
          rest: dayExercises.length === 0,
          muscleGroupName:
            dayExercises.length > 0 ? getMuscleGroupsTitle(dayExercises) : pick("Descanso", "Rest"),
          exercises: dayExercises,
        };

        return day;
      });

      setWeekRoutineDays(nextWeekDays);
    } catch (error) {
      console.error("Error al actualizar rutina:", error);
      notify.error(pick("Error al actualizar", "Error updating"), pick("Intenta de nuevo.", "Please try again."));
    } finally {
      setSelectedDate(date);
    }
  };

  const todayDateStr = format(new Date(), "yyyy-MM-dd");

  return (
    <AppShell>
      <WeekSlider
        value={selectedDate}
        onChange={handleWeekDate}
        weeksAfter={4}
        weeksBefore={4}
        className="mb-4"
      />
      <div className="mb-6 sm:mb-8">
        <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow mb-2">
          {pick("Tu programa", "Your program")}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl">
          {pick("Rutina semanal", "Weekly routine")}
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-2">
          {pick(
            "Pulsa cualquier día para ver los ejercicios, registrar tu sesión y consultar el historial.",
            "Click any day to view exercises, log your session, and check history.",
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
        {weekRoutineDays.map((day) => {
          const isToday = day.scheduledDate === todayDateStr;
          const dayParam = day.scheduledDate ? day.scheduledDate.split("T")[0] : "";
          const localizedDayObj = dayParam ? new Date(`${dayParam}T12:00:00`) : null;
          const displayDayName = localizedDayObj
            ? (() => {
                const raw = format(localizedDayObj, "EEEE", { locale: dateLocale });
                return raw.charAt(0).toUpperCase() + raw.slice(1);
              })()
            : day.name;
          const displayDayShort = localizedDayObj
            ? format(localizedDayObj, "eeeeee", { locale: dateLocale }).charAt(0).toUpperCase()
            : day.short;
          return (
            <Link
              key={day.id}
              to="/routine/$studentId/$dayId"
              params={{ studentId: studentId!, dayId: dayParam }}
              className="group"
            >
              <Card
                className={`relative overflow-hidden p-6 h-full transition-all duration-300 hover:-translate-y-1 ${
                  isToday
                    ? "bg-gradient-primary border-primary-glow shadow-glow"
                    : day.short
                      ? "bg-card/40 border-border"
                      : "bg-gradient-card border-border hover:border-primary/50 hover:shadow-card"
                }`}
              >
                <div className="flex items-start justify-between mb-6">
                  <div>
                    <p className="text-xs uppercase tracking-widest opacity-70">
                      {isToday ? pick("Hoy", "Today") : displayDayName}
                    </p>
                    <p className="font-display text-5xl leading-none mt-1">{displayDayShort}</p>
                  </div>
                  <ChevronRight className="h-5 w-5 opacity-40 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
                </div>

                <h3 className="font-display text-2xl mb-3">
                  {day.rest ? pick("Descanso", "Rest") : day.muscleGroupName}
                </h3>

                {day.rest ? (
                  <Badge variant="secondary" className="bg-muted/50">
                    {pick("Descanso", "Rest")}
                  </Badge>
                ) : (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3 text-xs opacity-80">
                      <span className="flex items-center gap-1">
                        <Dumbbell className="h-3 w-3" />
                        {day.exercises?.length || 0} {pick("ej.", "ex.")}
                      </span>
                      {day.exercises?.some((ex) => !!(ex.videoKey || ex.videoUrl)) && (
                        <span
                          className="flex items-center gap-1 text-primary-glow font-medium"
                          title={pick("Videos demostrativos disponibles", "Demo videos available")}
                        >
                          <Video className="h-3 w-3 text-primary" /> Videos
                        </span>
                      )}
                      {day.exercises?.some((ex) => Boolean(ex.superSetTag)) && (
                        <span
                          className="flex items-center gap-1 text-amber-400 font-medium"
                          title={pick("Contiene series combinadas", "Includes supersets")}
                        >
                          <Link2 className="h-3 w-3 text-amber-400" />{" "}
                          {pick("Combinada", "Superset")}
                        </span>
                      )}
                    </div>
                    {day.exercises &&
                      day.exercises.length > 0 &&
                      day.exercises.every((ex) => ex.isCompleted) && (
                        <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-[10px] gap-1">
                          <CheckCircle2 className="h-3 w-3" /> {pick("Hecho", "Done")}
                        </Badge>
                      )}
                  </div>
                )}
              </Card>
            </Link>
          );
        })}
      </div>
    </AppShell>
  );
}
