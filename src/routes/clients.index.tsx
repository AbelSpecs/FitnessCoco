import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, ChevronRight, Search, Users } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StudentInfo } from "@/types/user";
import { getCoachStudents } from "@/services/coach.service";
import { getStudents } from "@/services/student.service";
import { StorageImage } from "@/components/StorageImage";
import { SpinnerOverlay } from "@/components/Spinner";
import { getGoalLabel } from "@/types/goals";
import { pickLocale, useTranslation } from "@/i18n";

export const Route = createFileRoute("/clients/")({
  head: () => ({
    meta: [
      { title: pickLocale("Clientes — PyrosFit", "Clients — PyrosFit") },
      {
        name: "description",
        content: pickLocale("Lista de clientes del entrenador.", "Coach client list."),
      },
    ],
  }),
  loader: async () => {
    let user = null;

    if (typeof window !== "undefined") {
      user = JSON.parse(localStorage.getItem("pyrosfit_user") || "null");
    }
    try {
      const coachId = Number(user?.coachId);
      const [studentsData, allStudents] = await Promise.all([
        coachId
          ? getCoachStudents(coachId).catch((err) => {
              console.warn("No se pudieron cargar los alumnos del coach:", err);
              return [];
            })
          : Promise.resolve([]),
        getStudents().catch((err) => {
          console.warn("No se pudieron cargar detalles de estudiantes:", err);
          return [];
        }),
      ]);

      const userIdMap = new Map<number, number>();
      if (Array.isArray(allStudents)) {
        for (const s of allStudents) {
          if (s?.id && s?.userId) {
            userIdMap.set(Number(s.id), Number(s.userId));
          }
        }
      }

      const studentListMapped: StudentInfo[] = (studentsData || []).map((item: any) => {
        const sId = Number(item.studentId);
        const resolvedUserId = item.userId || userIdMap.get(sId);
        const avatarUrl =
          item.avatarUrl ||
          item.profilePicture ||
          (resolvedUserId ? `https://api.pyrosfit.com/api/Storage/users/${resolvedUserId}/profile` : null);

        const clientList: StudentInfo = {
          studentId: item.studentId,
          name: item.name!,
          fitnessGoal: item.fitnessGoal!,
          plan: "basic",
          streak: 2,
          userId: resolvedUserId,
          avatarUrl,
        };

        return clientList;
      });

      return {
        user,
        studentListMapped,
      };
    } catch (error) {
      console.error("Error fetching students:", error);
      return {
        user,
        studentListMapped: [],
      };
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
  },
  pendingComponent: () => <SpinnerOverlay />,
  pendingMs: 0,
  component: ClientesPage,
});

function ClientesPage() {
  const { user, studentListMapped: students } = Route.useLoaderData();
  const { t, pick, locale } = useTranslation();
  const [query, setQuery] = useState("");

  const visibleClients = useMemo(() => {
    const newQuery = query.trim().toLowerCase();
    if (!newQuery) return students || [];
    return (students || []).filter(
      (c) =>
        c.name.toLowerCase().includes(newQuery) ||
        (c.fitnessGoal?.toLowerCase().includes(newQuery) ?? false) ||
        getGoalLabel(c.fitnessGoal, locale).toLowerCase().includes(newQuery),
    );
  }, [query, students, locale]);

  return (
    <AppShell>
      <div className="min-h-screen bg-gradient-card text-foreground relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-mesh opacity-60 pointer-events-none" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          <Link
            to="/perfil/$userId"
            params={{ userId: user?.id?.toString() ?? "" }}
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> {t("common.back")}
          </Link>
          <div className="mb-6 sm:mb-8">
            <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow mb-2">
              {t("common.coach")}
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl flex items-center gap-3">
              <Users className="h-8 w-8 sm:h-10 sm:w-10 text-primary-glow" />
              {t("nav.clients")}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground mt-2">
              {pick(
                "Busca un cliente y entra a su rutina para revisarla o ajustarla.",
                "Search for a client and open their routine to review or adjust it.",
              )}
            </p>
          </div>
          <div className="relative mb-5 sm:mb-6">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={pick("Buscar por nombre u objetivo…", "Search by name or goal…")}
              className="pl-10 h-12 bg-card/60 backdrop-blur-xl border-border focus-visible:ring-primary"
            />
          </div>
          {visibleClients.length === 0 ? (
            <Card className="bg-gradient-card border-border p-10 text-center">
              <p className="text-muted-foreground">
                {pick("No se encontraron clientes.", "No clients found.")}
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {visibleClients.map((client) => (
                <Link
                  key={client.studentId}
                  to="/clients/$studentId"
                  params={{ studentId: client.studentId.toString() ?? "" }}
                  className="group block"
                >
                  <Card className="bg-gradient-card border-border p-4 sm:p-5 hover:border-primary/50 hover:shadow-card transition-all duration-300 hover:-translate-y-0.5">
                    <div className="flex items-center gap-4">
                      <StorageImage
                        src={client.avatarUrl}
                        alt={client.name}
                        className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl object-cover"
                        containerClassName="h-12 w-12 sm:h-14 sm:w-14 rounded-xl shrink-0"
                        fallback={
                          <div className="h-12 w-12 sm:h-14 sm:w-14 rounded-xl bg-gradient-primary flex items-center justify-center font-display text-xl text-primary-foreground shrink-0 shadow-glow">
                            {client.name.charAt(0)}
                          </div>
                        }
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-display text-xl sm:text-2xl leading-tight truncate">
                            {client.name}
                          </h3>
                        </div>
                        <Badge
                          variant="secondary"
                          className="uppercase text-[10px] tracking-widest"
                        >
                          {getGoalLabel(client.fitnessGoal, locale)}
                        </Badge>
                      </div>
                      <ChevronRight className="h-5 w-5 text-muted-foreground group-hover:text-primary-glow group-hover:translate-x-1 transition-all shrink-0" />
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}