import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mail, ArrowLeft, MailCheck, RefreshCw, Sparkles, Send } from "lucide-react";
import { forgotPassword } from "@/services/auth.service";
import { notify } from "@/components/NotificationCenter";
import { SpinnerOverlay } from "@/components/Spinner";
import { PyrosLogo } from "@/components/brand/PyrosLogo";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { translate, useTranslation } from "@/i18n";

export const Route = createFileRoute("/forgot-password")({
  head: () => ({
    meta: [
      { title: translate("auth.forgotMetaTitle") },
      { name: "description", content: translate("auth.forgotMetaDesc") },
    ],
  }),
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t, pick } = useTranslation();
  const [email, setEmail] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [submittedEmail, setSubmittedEmail] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      notify.error(pick("Por favor ingresa tu correo electrónico", "Please enter your email address"));
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail)) {
      notify.error(t("auth.forgotInvalidEmail"));
      return;
    }

    setIsLoading(true);

    try {
      await forgotPassword({ email: trimmedEmail });
      setSubmittedEmail(trimmedEmail);
      setIsSubmitted(true);
      notify.success(t("auth.forgotSuccessTitle"), t("auth.forgotSuccessDesc"));
      startCooldown();
    } catch (error: any) {
      console.error("Error al solicitar recuperación de contraseña:", error);
      const apiMessage =
        error.response?.data?.message ||
        error.response?.data?.title ||
        t("auth.forgotError");
      notify.error(t("common.error"), apiMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendCooldown > 0 || !submittedEmail) return;

    setIsLoading(true);
    try {
      await forgotPassword({ email: submittedEmail });
      notify.success(
        pick("¡Correo reenviado!", "Email resent!"),
        pick(
          `Hemos vuelto a enviar el enlace a ${submittedEmail}`,
          `We sent the link again to ${submittedEmail}`,
        ),
      );
      startCooldown();
    } catch (error: any) {
      console.error("Error al reenviar correo:", error);
      notify.error(
        t("common.error"),
        pick(
          "No se pudo reenviar el correo. Intenta de nuevo en unos momentos.",
          "Could not resend the email. Please try again in a moment.",
        ),
      );
    } finally {
      setIsLoading(false);
    }
  };

  const startCooldown = () => {
    setResendCooldown(30);
    const interval = setInterval(() => {
      setResendCooldown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center bg-background px-4 py-8 relative overflow-hidden"
      style={{ backgroundImage: "var(--gradient-mesh)", backgroundAttachment: "fixed" }}
    >
      <div className="fixed top-4 right-4 z-20">
        <LanguageSwitcher variant="pill" />
      </div>

      {/* Background glow orb */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 rounded-full bg-gradient-primary opacity-15 blur-3xl pointer-events-none" />

      <div className="w-full max-w-md space-y-6 relative z-10">
        {/* Brand Header */}
        <div className="flex flex-col items-center gap-3">
          <Link to="/" className="flex flex-col items-center gap-3 group">
            <PyrosLogo
              variant="icon"
              size="xl"
              iconClassName="h-16 w-16 group-hover:scale-105 transition-transform"
            />
            <div className="text-center">
              <h1 className="font-display text-4xl sm:text-5xl tracking-wider text-foreground">
                PyrosFit
              </h1>
              <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow font-medium mt-1">
                {pick("Recuperación de Contraseña", "Password Recovery")}
              </p>
            </div>
          </Link>
        </div>

        {/* Card */}
        <Card className="rounded-2xl border border-border bg-card/85 backdrop-blur-md p-6 sm:p-8 shadow-elevated">
          {!isSubmitted ? (
            <div className="space-y-6">
              <div className="text-center">
                <h2 className="text-xl font-semibold text-foreground">{t("auth.forgotTitle")}</h2>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1.5 leading-relaxed">
                  {t("auth.forgotSubtitle")}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label
                    htmlFor="email"
                    className="text-xs uppercase tracking-wider text-muted-foreground font-semibold"
                  >
                    {t("auth.forgotEmailLabel")}
                  </Label>
                  <div className="relative">
                    <Input
                      id="email"
                      name="email"
                      type="email"
                      placeholder={t("auth.forgotEmailPlaceholder")}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoFocus
                      autoComplete="email"
                      className="bg-input/60 pl-10 focus:border-primary"
                    />
                    <Mail className="h-4 w-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="hero"
                  size="lg"
                  className="w-full gap-2 font-medium cursor-pointer shadow-glow py-5"
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <RefreshCw className="h-4 w-4 animate-spin" />
                      <span>{t("auth.forgotSubmitting")}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      <span>{t("auth.forgotSubmit")}</span>
                    </>
                  )}
                </Button>
              </form>

              <div className="pt-2 text-center border-t border-border/40">
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors font-medium"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t("auth.forgotBackToLogin")}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-2 animate-in zoom-in-95 duration-400 space-y-4">
              <div className="relative">
                <div className="h-20 w-20 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shadow-[0_0_25px_rgba(16,185,129,0.25)]">
                  <MailCheck className="h-10 w-10 text-emerald-400" />
                </div>
                <Sparkles className="absolute -top-1.5 -right-1.5 h-6 w-6 text-primary-glow animate-bounce" />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-medium">
                <span>{pick("Correo de Recuperación Enviado", "Recovery Email Sent")}</span>
              </div>

              <h2 className="font-display text-2xl sm:text-3xl text-foreground">
                {pick("¡Revisa tu bandeja de entrada!", "Check your inbox!")}
              </h2>

              <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm">
                {pick("Hemos enviado un mensaje a ", "We sent a message to ")}
                <strong className="text-foreground">{submittedEmail}</strong>
                {pick(
                  " con el botón seguro para establecer tu nueva clave.",
                  " with the secure link to set your new password.",
                )}
              </p>

              <div className="w-full text-left p-3.5 rounded-xl border border-border/80 bg-background/50 text-xs text-muted-foreground leading-relaxed space-y-1">
                <div className="flex items-center gap-1.5 text-primary-glow font-medium">
                  <span>{pick("⏱️ Vigencia del enlace:", "⏱️ Link expiration:")}</span>
                </div>
                <p>
                  {pick(
                    "Por motivos de seguridad, el enlace expirará en 2 horas. Si no lo encuentras en tu bandeja principal, revisa tu carpeta de Spam o Correo no deseado.",
                    "For security reasons, the link expires in 2 hours. If you don't see it in your inbox, check your Spam or Junk folder.",
                  )}
                </p>
              </div>

              <div className="w-full space-y-2.5 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  size="default"
                  onClick={handleResend}
                  disabled={isLoading || resendCooldown > 0}
                  className="w-full border-border hover:bg-sidebar-accent cursor-pointer text-xs gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
                  <span>
                    {resendCooldown > 0
                      ? pick(
                          `Reenviar correo en (${resendCooldown}s)`,
                          `Resend email in (${resendCooldown}s)`,
                        )
                      : pick("¿No recibiste el correo? Reenviar", "Didn't receive it? Resend")}
                  </span>
                </Button>

                <Link to="/login" className="w-full block">
                  <Button
                    variant="hero"
                    size="lg"
                    className="w-full shadow-glow font-medium cursor-pointer"
                  >
                    {t("auth.forgotBackToLogin")}
                  </Button>
                </Link>
              </div>
            </div>
          )}
        </Card>

        <p className="text-center text-[11px] text-muted-foreground/70">
          © {new Date().getFullYear()} PyrosFit.{" "}
          {pick("Todos los derechos reservados.", "All rights reserved.")}
        </p>
      </div>

      {isLoading && <SpinnerOverlay label={pick("Enviando correo…", "Sending email…")} />}
    </div>
  );
}
