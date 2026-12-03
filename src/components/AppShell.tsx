import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Calendar,
  User,
  Dumbbell,
  Bell,
  Menu,
  X,
  Users,
  Trophy,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";
import { useAuthStore } from "@/store/authStore";
import { useLocaleStore } from "@/store/localeStore";
import { ProfileMenu } from "@/components/ProfileMenu";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { Role } from "@/types/auth";
import { PyrosLogo } from "@/components/brand/PyrosLogo";
import { isUserIndependent } from "@/utils/exerciseFilter";
import { canEditGeneralExercises, isAdminUser, isSupervisorUser } from "@/utils/admin";
import { getUser } from "@/services/user.service";
import { useTranslation, type TranslationKey } from "@/i18n";

const nav = [
  {
    to: "/",
    labelKey: "nav.dashboard" as TranslationKey,
    icon: LayoutDashboard,
    roles: ["coach", "student"] as Role[],
    condition: false,
  },
  {
    to: "/routine/$studentId",
    labelKey: "nav.routine" as TranslationKey,
    icon: Calendar,
    roles: ["student"] as Role[],
    condition: false,
  },
  {
    to: "/ranking",
    labelKey: "nav.ranking" as TranslationKey,
    icon: Trophy,
    roles: ["coach", "student"] as Role[],
    condition: false,
  },
  {
    to: "/exercises",
    labelKey: "nav.exercises" as TranslationKey,
    icon: Dumbbell,
    roles: ["coach"] as Role[],
    condition: false,
  },
  {
    to: "/clients",
    labelKey: "nav.clients" as TranslationKey,
    icon: Users,
    roles: ["coach"] as Role[],
    condition: false,
  },
  {
    to: "/perfil/$userId",
    labelKey: "nav.profile" as TranslationKey,
    icon: User,
    roles: ["coach", "student"] as Role[],
    condition: false,
  },
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user } = useAuthStore();
  const { t } = useTranslation();

  // Rol efectivo: si no tiene un coachId real (> 0), es un cliente/estudiante
  const effectiveRole: Role =
    user?.role === "coach" && Number(user?.coachId) > 0 ? "coach" : "student";

  // Auto-sanitizar sesión guardada desactualizada y sincronizar isAdmin, isSupervisor y preferredLanguage
  useEffect(() => {
    if (user && user.role === "coach" && (!user.coachId || Number(user.coachId) === 0)) {
      const correctedUser = {
        ...user,
        role: "student" as Role,
      };
      useAuthStore.getState().setAuth(correctedUser, useAuthStore.getState().token || "");
      return;
    }

    if (user?.id) {
      getUser(Number(user.id))
        .then((userData) => {
          if (!userData) return;
          const current = useAuthStore.getState().user;
          if (!current || Number(current.id) !== Number(user.id)) return;

          const nextIsAdmin =
            typeof userData.isAdmin === "boolean" ? userData.isAdmin : current.isAdmin;
          const nextIsSupervisor =
            typeof userData.isSupervisor === "boolean"
              ? userData.isSupervisor
              : current.isSupervisor;
          const nextLang =
            typeof userData.preferredLanguage === "string" && userData.preferredLanguage.trim()
              ? userData.preferredLanguage.trim()
              : current.preferredLanguage;

          if (
            current.isAdmin !== nextIsAdmin ||
            current.isSupervisor !== nextIsSupervisor ||
            current.preferredLanguage !== nextLang
          ) {
            useAuthStore.getState().setAuth(
              {
                ...current,
                isAdmin: nextIsAdmin,
                isSupervisor: nextIsSupervisor,
                preferredLanguage: nextLang,
              },
              useAuthStore.getState().token || "",
            );
          }

          if (userData.preferredLanguage) {
            useLocaleStore.getState().syncFromBackend(userData.preferredLanguage);
          }
        })
        .catch(() => {
          // Silencioso si no se puede sincronizar
        });
    }
  }, [user?.id]);

  const canManageBaseLibrary = canEditGeneralExercises(user);
  const adminUser = isAdminUser(user);
  const supervisorUser = isSupervisorUser(user);

  const visibleItems = nav.filter((item) => {
    if (!item.roles) return true;
    if (!user?.role) return false;

    if (item.to === "/exercises" && canManageBaseLibrary) {
      return true;
    }

    if (item.condition) {
      return isUserIndependent(user);
    }

    return item.roles.includes(effectiveRole);
  });

  const getDynamicParams = (to: string): Record<string, string> => {
    if (to === "/routine/$studentId") {
      return { studentId: user?.studentId?.toString() ?? "" };
    }
    if (to === "/perfil/$userId") {
      return { userId: user?.id?.toString() ?? "" };
    }
    return {};
  };

  const roleSubtitle = adminUser
    ? t("common.admin")
    : supervisorUser
      ? t("common.supervisor")
      : effectiveRole === "coach"
        ? t("common.coach")
        : t("common.clientPro");

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (mobileOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileOpen]);

  const isActive = (to: string) => {
    const firstSection = "/" + to.split("/")[1] || to;
    return to === "/" ? location.pathname === "/" : location.pathname.startsWith(firstSection);
  };

  return (
    <div className="min-h-screen flex w-full">
      {/* Sidebar — desktop */}
      <aside
        className={cn(
          "hidden lg:flex flex-col bg-gradient-card border-r border-sidebar-border sticky top-0 h-screen transition-[width] duration-300",
          collapsed ? "w-20" : "w-64",
        )}
      >
        <div className={cn("p-4 flex items-center gap-2", collapsed && "justify-center px-2")}>
          <PyrosLogo variant={collapsed ? "icon" : "full"} size="md" iconClassName="h-10 w-10" />
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            const label = t(item.labelKey);

            return (
              <Link
                key={item.to}
                to={item.to}
                params={getDynamicParams(item.to)}
                title={collapsed ? label : undefined}
                className={cn(
                  "flex items-center gap-3 rounded-lg text-sm transition-all",
                  collapsed ? "justify-center p-2.5" : "px-3 py-2.5",
                  active
                    ? "bg-gradient-primary text-primary-foreground shadow-glow"
                    : "text-sidebar-foreground hover:bg-sidebar-accent",
                )}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed && <span className="font-medium">{label}</span>}
              </Link>
            );
          })}
        </nav>

        <div className="px-3 pb-2">
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className={cn(
              "w-full flex items-center gap-2 rounded-lg p-2.5 text-xs text-muted-foreground hover:bg-sidebar-accent transition-colors",
              collapsed && "justify-center",
            )}
            aria-label={collapsed ? t("nav.expandSidebar") : t("nav.collapseSidebar")}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4" />
                <span>{t("nav.collapse")}</span>
              </>
            )}
          </button>
        </div>

        {!collapsed && (
          <div className="p-4 m-3 rounded-xl bg-gradient-card border border-sidebar-border">
            <div className="flex items-center gap-3">
              <ProfileMenu initial={user?.firstName?.charAt(0) || "U"} align="left" />
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">
                  {user?.firstName || t("common.user")}
                </p>
                <p className="text-xs text-muted-foreground">{roleSubtitle}</p>
              </div>
            </div>
          </div>
        )}
        {collapsed && (
          <div className="p-3 flex justify-center">
            <ProfileMenu initial={user?.firstName?.charAt(0) || "U"} align="left" />
          </div>
        )}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div
            className="absolute inset-0 bg-black/70 backdrop-blur-sm animate-in fade-in"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="absolute left-0 top-0 bottom-0 w-72 max-w-[85vw] bg-gradient-card border-r border-sidebar-border flex flex-col animate-in slide-in-from-left duration-200">
            <div className="p-4 flex items-center justify-between">
              <PyrosLogo variant="full" size="md" />
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(false)}
                aria-label={t("nav.closeMenu")}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = isActive(item.to);
                const label = t(item.labelKey);

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    params={getDynamicParams(item.to)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-3 rounded-lg text-sm transition-all",
                      active
                        ? "bg-gradient-primary text-primary-foreground shadow-glow"
                        : "text-sidebar-foreground hover:bg-sidebar-accent",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="font-medium">{label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="p-4 m-3 rounded-xl bg-gradient-card border border-sidebar-border">
              <div className="flex items-center gap-3">
                <ProfileMenu initial={user?.firstName?.charAt(0) || "U"} align="left" />
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {user?.firstName || t("common.user")}
                  </p>
                  <p className="text-xs text-muted-foreground">{roleSubtitle}</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 backdrop-blur-xl bg-gradient-card border-b border-border">
          <div className="flex items-center justify-between gap-2 px-3 sm:px-4 lg:px-8 h-16">
            <div className="flex items-center gap-2 lg:hidden min-w-0">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setMobileOpen(true)}
                aria-label={t("nav.openMenu")}
              >
                <Menu className="h-5 w-5" />
              </Button>
              <PyrosLogo variant="icon" size="sm" iconClassName="h-8 w-8" />
              <p className="font-display text-xl sm:text-2xl tracking-wider truncate">PYROSFIT</p>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 ml-auto">
              <Button variant="ghost" size="icon" aria-label={t("nav.notifications")}>
                <Bell className="h-4 w-4" />
              </Button>
              <LanguageSwitcher variant="compact" />
              <ProfileMenu initial={user?.firstName?.charAt(0) || "U"} size="sm" align="right" />
            </div>
          </div>
        </header>

        <main className="flex-1 px-3 sm:px-4 lg:px-8 py-5 sm:py-6 lg:py-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 backdrop-blur-xl bg-sidebar/90 border-t border-sidebar-border safe-bottom">
        <div
          className="grid"
          style={{ gridTemplateColumns: `repeat(${visibleItems.length}, minmax(0, 1fr))` }}
        >
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.to);
            const label = t(item.labelKey);

            return (
              <Link
                key={item.to}
                to={item.to}
                params={getDynamicParams(item.to)}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium uppercase tracking-wider",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("h-5 w-5", active && "drop-shadow-[0_0_8px_currentColor]")} />
                <span className="truncate max-w-full px-1">{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
