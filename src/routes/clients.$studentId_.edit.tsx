import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Save, UserCog, Flame, Trophy, Shield, FileText } from "lucide-react";
import { notify } from "@/components/NotificationCenter";
import { getStudent } from "@/services/student.service";
import { adjustStudentStreak, getStudentStreak } from "@/services/streak.service";
import { getGoalLabel } from "@/types/goals";
import { StudentStreakDto } from "@/dtos/streakDto";
import { pickLocale, useTranslation } from "@/i18n";

export const Route = createFileRoute("/clients/$studentId_/edit")({
  head: () => ({
    meta: [
      { title: pickLocale("Editar Alumno — PYROSFIT", "Edit Client — PYROSFIT") },
      {
        name: "description",
        content: pickLocale(
          "Edición y ajuste de métricas del alumno.",
          "Edit and adjust client metrics.",
        ),
      },
    ],
  }),
  beforeLoad: ({ location }) => {
    const auth = localStorage.getItem("pyrosfit_user");
    if (!auth) {
      throw redirect({
        to: "/login",
        search: { redirect: location.href },
      });
    }
    const role = JSON.parse(auth)?.role;
    if (role === "student") {
      throw redirect({ to: "/" });
    }
  },
  loader: async ({ params }) => {
    const studentId = Number(params.studentId);
    try {
      const [studentData, studentStreakData] = await Promise.all([
        getStudent(studentId).catch((err) => {
          console.warn("Error al cargar estudiante:", err);
          return null;
        }),
        getStudentStreak(studentId).catch((err) => {
          console.warn("Error al cargar racha de estudiante:", err);
          return null as StudentStreakDto | null;
        }),
      ]);

      return {
        studentId,
        studentData,
        studentStreakData,
      };
    } catch (error) {
      console.error("Error en loader de edición de cliente:", error);
      return {
        studentId,
        studentData: null,
        studentStreakData: null as StudentStreakDto | null,
      };
    }
  },
  component: ClientEditPanelPage,
});

type ClientMetrics = {
  currentStreak: number;
  longestStreak: number;
  shields: number;
  reason: string;
};

function ClientEditPanelPage() {
  const { studentId, studentData, studentStreakData } = Route.useLoaderData();
  const navigate = useNavigate();
  const { t, pick, locale } = useTranslation();

  const clientName = useMemo(() => {
    if (studentData?.user?.firstName) {
      return `${studentData.user.firstName} ${studentData.user.lastName || ""}`.trim();
    }
    return studentStreakData?.studentName || pick(`Alumno #${studentId}`, `Client #${studentId}`);
  }, [studentData, studentStreakData, studentId, pick]);

  const clientGoal = useMemo(() => {
    if (studentData?.fitnessGoal) {
      return getGoalLabel(studentData.fitnessGoal, locale);
    }
    return pick("Entrenamiento personalizado", "Personalized training");
  }, [studentData, locale, pick]);

  const [metrics, setMetrics] = useState<ClientMetrics>(() => ({
    currentStreak: studentStreakData?.currentStreak ?? 0,
    longestStreak: studentStreakData?.longestStreak ?? 0,
    shields: studentStreakData?.freezeShieldsAvailable ?? 0,
    reason: "",
  }));

  useEffect(() => {
    if (studentStreakData) {
      setMetrics((prev) => ({
        ...prev,
        currentStreak: studentStreakData.currentStreak ?? prev.currentStreak,
        longestStreak: studentStreakData.longestStreak ?? prev.longestStreak,
        shields: studentStreakData.freezeShieldsAvailable ?? prev.shields,
      }));
    }
  }, [studentStreakData]);

  const [saving, setSaving] = useState(false);

  const update = <K extends keyof ClientMetrics>(key: K, value: ClientMetrics[K]) => {
    setMetrics((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (!metrics.reason.trim()) {
      notify.warning(
        pick("Razón requerida", "Reason required"),
        pick(
          "Debes ingresar el motivo o justificación del ajuste.",
          "Please enter a reason or justification for this adjustment.",
        ),
      );
      return;
    }

    try {
      setSaving(true);
      await adjustStudentStreak(studentId, {
        currentStreak: metrics.currentStreak,
        longestStreak: metrics.longestStreak,
        freezeShields: metrics.shields,
        reason: metrics.reason.trim(),
      });

      notify.success(
        pick("Cliente actualizado", "Client updated"),
        pick(`Se guardaron los cambios de ${clientName}`, `Saved changes for ${clientName}`),
      );
      navigate({ to: "/clients/$studentId", params: { studentId: studentId.toString() } });
    } catch (error) {
      console.error("Error al guardar ajuste de racha:", error);
      notify.error(
        pick("Error al guardar", "Error saving"),
        pick(
          "No se pudo guardar el ajuste de racha del alumno. Intenta nuevamente.",
          "Could not save client streak adjustment. Please try again.",
        ),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-mesh opacity-60 pointer-events-none" />

      <div className="relative max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
        <Link
          to="/clients/$studentId"
          params={{ studentId: studentId.toString() }}
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> {pick("Volver a rutinas", "Back to routines")}
        </Link>

        <div className="flex items-start justify-between gap-4 flex-wrap mb-8">
          <div className="flex items-center gap-4">
            <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-gradient-primary flex items-center justify-center font-display text-2xl text-primary-foreground shrink-0 shadow-glow">
              {clientName.charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow mb-1">
                {pick("Panel de edición", "Edit panel")}
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl leading-tight">
                {clientName}
              </h1>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <Badge variant="secondary" className="uppercase text-[10px] tracking-widest">
                  {pick("Plan Activo", "Active Plan")}
                </Badge>
                <span className="text-xs sm:text-sm text-muted-foreground">{clientGoal}</span>
              </div>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 px-3 py-2 rounded-xl bg-gradient-card border border-border">
            <UserCog className="h-4 w-4 text-primary-glow" />
            <span className="text-xs font-medium">Coach / Admin</span>
          </div>
        </div>

        <Card className="bg-gradient-card border-border shadow-elevated p-5 sm:p-7">
          <div className="flex items-center gap-2 mb-6">
            <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
              <UserCog className="h-4 w-4 text-primary-glow" />
            </div>
            <div>
              <h2 className="font-display text-xl sm:text-2xl leading-none">
                {pick("Métricas del alumno", "Client metrics")}
              </h2>
              <p className="text-xs text-muted-foreground mt-1">
                {pick(
                  "Ajusta rachas y escudos para gamificación.",
                  "Adjust streaks and shields for gamification.",
                )}
              </p>
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 sm:gap-5 mb-5">
            <div className="rounded-xl border border-border bg-background/40 p-4">
              <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Flame className="h-3.5 w-3.5 text-primary-glow" />
                {pick("Racha actual", "Current streak")}
              </Label>
              <Input
                type="number"
                min={0}
                value={metrics.currentStreak}
                onChange={(e) =>
                  update("currentStreak", Math.max(0, parseInt(e.target.value, 10) || 0))
                }
                className="mt-2.5 bg-background/60 border-border focus-visible:ring-primary/40 text-lg font-display"
              />
              <p className="text-[10px] text-muted-foreground mt-1.5">
                {pick("Días consecutivos activos", "Consecutive active days")}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background/40 p-4">
              <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-primary-glow" />
                {pick("Racha máxima", "Best streak")}
              </Label>
              <Input
                type="number"
                min={0}
                value={metrics.longestStreak}
                onChange={(e) =>
                  update("longestStreak", Math.max(0, parseInt(e.target.value, 10) || 0))
                }
                className="mt-2.5 bg-background/60 border-border focus-visible:ring-primary/40 text-lg font-display"
              />
              <p className="text-[10px] text-muted-foreground mt-1.5">
                {pick("Mejor racha histórica", "All-time best streak")}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-background/40 p-4">
              <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Shield className="h-3.5 w-3.5 text-primary-glow" />
                {pick("Escudos", "Shields")}
              </Label>
              <Input
                type="number"
                min={0}
                value={metrics.shields}
                onChange={(e) => update("shields", Math.max(0, parseInt(e.target.value, 10) || 0))}
                className="mt-2.5 bg-background/60 border-border focus-visible:ring-primary/40 text-lg font-display"
              />
              <p className="text-[10px] text-muted-foreground mt-1.5">
                {pick("Escudos de hielo disponibles", "Available freeze shields")}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-background/40 p-4 mb-6">
            <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-primary-glow" />
              {pick("Razón de ajuste", "Adjustment reason")}{" "}
              <span className="text-destructive font-bold">*</span>
            </Label>
            <Textarea
              value={metrics.reason}
              onChange={(e) => update("reason", e.target.value)}
              placeholder={pick(
                "Escribe el motivo o justificación del ajuste…",
                "Write the reason or justification for this adjustment…",
              )}
              rows={4}
              className="mt-2.5 bg-background/60 border-border focus-visible:ring-primary/40 resize-none"
            />
            <p className="text-[10px] text-muted-foreground mt-1.5">
              {pick(
                "Obligatorio. Quedará registrado en la auditoría de cambios del alumno.",
                "Required. This will be recorded in the client's audit log.",
              )}
            </p>
          </div>

          <div className="flex items-center justify-end gap-3">
            <Button
              variant="outline"
              className="border-border cursor-pointer"
              onClick={() =>
                navigate({ to: "/clients/$studentId", params: { studentId: studentId.toString() } })
              }
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || !metrics.reason.trim()}
              className="bg-gradient-primary hover:opacity-90 shadow-glow cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? (
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                  {t("common.saving")}
                </span>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-1" /> {t("common.saveChanges")}
                </>
              )}
            </Button>
          </div>
        </Card>

        <Card className="mt-5 bg-gradient-card border-border p-5">
          <h3 className="font-display text-lg mb-4 flex items-center gap-2">
            <Flame className="h-4 w-4 text-primary-glow" />
            {pick("Vista previa", "Preview")}
          </h3>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl bg-background/40 border border-border p-3 text-center">
              <p className="font-display text-2xl text-primary">{metrics.currentStreak}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {pick("Racha actual", "Current streak")}
              </p>
            </div>
            <div className="rounded-xl bg-background/40 border border-border p-3 text-center">
              <p className="font-display text-2xl text-primary">{metrics.longestStreak}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {pick("Racha máxima", "Best streak")}
              </p>
            </div>
            <div className="rounded-xl bg-background/40 border border-border p-3 text-center">
              <p className="font-display text-2xl text-primary">{metrics.shields}</p>
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                {pick("Escudos", "Shields")}
              </p>
            </div>
          </div>
          {metrics.reason && (
            <div className="mt-4 rounded-lg bg-background/40 border border-border p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">
                {pick("Razón", "Reason")}
              </p>
              <p className="text-sm text-foreground leading-relaxed">{metrics.reason}</p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}