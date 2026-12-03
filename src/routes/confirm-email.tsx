import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CheckCircle2, AlertTriangle, ArrowRight, RefreshCw, Flame, Sparkles } from "lucide-react";
import { confirmEmail } from "@/services/auth.service";
import { notify } from "@/components/NotificationCenter";
import { PyrosLogo } from "@/components/brand/PyrosLogo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { translate, useTranslation } from "@/i18n";

interface ConfirmEmailSearch {
  userId?: string;
  token?: string;
  code?: string;
}

export const Route = createFileRoute("/confirm-email")({
  validateSearch: (search: Record<string, unknown>): ConfirmEmailSearch => {
    return {
      userId: typeof search.userId === "string" ? search.userId : undefined,
      token: typeof search.token === "string" ? search.token : undefined,
      code: typeof search.code === "string" ? search.code : undefined,
    };
  },
  head: () => ({
    meta: [
      { title: translate("auth.confirmMetaTitle") },
      { name: "description", content: translate("auth.confirmMetaDesc") },
    ],
  }),
  component: ConfirmEmailPage,
});

type StatusState = "validating" | "success" | "error";

function ConfirmEmailPage() {
  const { userId, token, code } = Route.useSearch();
  const { t, pick } = useTranslation();
  const [status, setStatus] = useState<StatusState>("validating");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const activeToken = token || code || "";

  useEffect(() => {
    let isMounted = true;

    const executeConfirmation = async () => {
      if (!activeToken) {
        if (isMounted) {
          setStatus("error");
          setErrorMessage(translate("auth.confirmMissingToken"));
        }
        return;
      }

      try {
        setStatus("validating");
        await confirmEmail({
          userId: userId ? Number(userId) : undefined,
          token: activeToken,
          code: activeToken,
        });

        if (isMounted) {
          setStatus("success");
          notify.success(translate("auth.confirmSuccessTitle"), translate("auth.confirmSuccessDesc"));
        }
      } catch (error: any) {
        if (isMounted) {
          setStatus("error");
          const apiMessage =
            error.response?.data?.message ||
            error.response?.data?.title ||
            translate("auth.confirmErrorDesc");
          setErrorMessage(apiMessage);
        }
      }
    };

    executeConfirmation();

    return () => {
      isMounted = false;
    };
  }, [userId, activeToken]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-center items-center px-4 sm:px-6 relative overflow-hidden">
      <div className="fixed top-4 right-4 z-20">
        <LanguageSwitcher variant="pill" />
      </div>

      <div className="absolute inset-0 bg-gradient-mesh opacity-60 pointer-events-none" />

      <div className="relative w-full max-w-md my-8">
        <div className="text-center mb-6 sm:mb-8">
          <Link to="/" className="inline-flex items-center gap-2 mb-3 group">
            <PyrosLogo variant="full" size="md" />
          </Link>
          <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow font-medium">
            {pick("Activación de Cuenta", "Account Activation")}
          </p>
        </div>

        <Card className="p-6 sm:p-8 bg-gradient-card border-border shadow-elevated relative overflow-hidden">
          {status === "validating" && (
            <div className="flex flex-col items-center text-center py-4 sm:py-6 animate-in fade-in duration-300">
              <div className="relative mb-6">
                <div className="h-20 w-20 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center">
                  <Flame className="h-10 w-10 text-primary-glow animate-pulse" />
                </div>
                <div className="absolute -inset-1 rounded-2xl border border-primary/20 animate-spin pointer-events-none" />
              </div>

              <h1 className="font-display text-2xl sm:text-3xl mb-2 text-foreground">
                {t("auth.confirmVerifying")}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground max-w-xs leading-relaxed">
                {t("auth.confirmVerifyingDesc")}
              </p>

              <div className="mt-8 flex items-center gap-2 text-xs text-muted-foreground/80">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary-glow" />
                <span>{pick("Procesando confirmación segura", "Processing secure verification")}</span>
              </div>
            </div>
          )}

          {status === "success" && (
            <div className="flex flex-col items-center text-center py-2 animate-in zoom-in-95 duration-400">
              <div className="relative mb-6">
                <div className="h-20 w-20 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.25)]">
                  <CheckCircle2 className="h-10 w-10 text-emerald-400" />
                </div>
                <Sparkles className="absolute -top-1.5 -right-1.5 h-6 w-6 text-primary-glow animate-bounce" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium mb-3">
                <span>{pick("Cuenta Verificada", "Account Verified")}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl mb-2 text-foreground">
                {t("auth.confirmSuccessTitle")}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-8 max-w-xs">
                {t("auth.confirmSuccessDesc")}
              </p>

              <Link to="/login" className="w-full">
                <Button
                  size="lg"
                  className="w-full bg-gradient-primary hover:opacity-90 shadow-glow font-medium text-sm sm:text-base py-5 cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>{t("auth.loginTitle")}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          )}

          {status === "error" && (
            <div className="flex flex-col items-center text-center py-2 animate-in zoom-in-95 duration-400">
              <div className="h-20 w-20 rounded-2xl bg-destructive/10 border border-destructive/30 flex items-center justify-center mb-6 shadow-[0_0_25px_rgba(239,68,68,0.2)]">
                <AlertTriangle className="h-10 w-10 text-destructive" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-destructive/15 border border-destructive/30 text-destructive text-xs font-medium mb-3">
                <span>{pick("Enlace No Válido", "Invalid Link")}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl mb-2 text-foreground">
                {t("auth.confirmErrorTitle")}
              </h1>
              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed mb-8 max-w-xs">
                {errorMessage || t("auth.confirmErrorDesc")}
              </p>

              <div className="w-full space-y-3">
                <Link to="/login" className="w-full block">
                  <Button
                    size="lg"
                    className="w-full bg-gradient-primary hover:opacity-90 shadow-glow font-medium cursor-pointer"
                  >
                    {t("auth.resetGoToLogin")}
                  </Button>
                </Link>
                <Link to="/register" className="w-full block">
                  <Button
                    variant="outline"
                    size="lg"
                    className="w-full border-border hover:bg-sidebar-accent cursor-pointer text-xs"
                  >
                    {pick("Crear una nueva cuenta", "Create a new account")}
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </Card>

        <p className="text-center text-[11px] text-muted-foreground/70 mt-6">
          © {new Date().getFullYear()} PyrosFit.{" "}
          {pick("Todos los derechos reservados.", "All rights reserved.")}
        </p>
      </div>
    </div>
  );
}
