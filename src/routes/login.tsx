import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChangeEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { login } from "@/services/auth.service";
import { useAuthStore } from "@/store/authStore";
import { useLocaleStore } from "@/store/localeStore";
import { LoginCredentials, UserAuth } from "@/types/auth";
import { createStudent, getUser, getUserDetails } from "@/services/user.service";
import { notify } from "@/components/NotificationCenter";
import { SpinnerOverlay } from "@/components/Spinner";
import { getStudent } from "@/services/student.service";
import { getCoach } from "@/services/coach.service";
import { PyrosLogo } from "@/components/brand/PyrosLogo";
import { Checkbox } from "@/components/ui/checkbox";
import { TermsDialog } from "@/components/legal/TermsDialog";
import { isUserDeactivated } from "@/utils/deletedAccount";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { translate, useTranslation } from "@/i18n";

export const Route = createFileRoute("/login")({
  head: () => ({
    meta: [
      { title: translate("auth.loginMetaTitle") },
      { name: "description", content: translate("auth.loginMetaDesc") },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [isLoading, setLoading] = useState(false);
  const setAuth = useAuthStore((state) => state.setAuth);
  const [loginForm, setLoginForm] = useState({
    userName: "",
    password: "",
  });
  const [acceptedTerms, setAcceptedTerms] = useState<boolean>(false);
  const [termsDialogOpen, setTermsDialogOpen] = useState<boolean>(false);
  const [initialTermsTab, setInitialTermsTab] = useState<"terms" | "privacy">("terms");

  const openTerms = (tab: "terms" | "privacy" = "terms") => {
    setInitialTermsTab(tab);
    setTermsDialogOpen(true);
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement, HTMLInputElement>) => {
    const { name, value } = e.target;

    setLoginForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!loginForm.userName.trim()) {
      notify.error(t("common.error"), t("auth.usernameRequired"));
      return;
    }

    if (!loginForm.password.trim()) {
      notify.error(t("common.error"), t("auth.passwordRequired"));
      return;
    }

    if (!acceptedTerms) {
      notify.error(t("auth.acceptanceRequiredTitle"), t("auth.acceptanceRequiredDesc"));
      return;
    }

    setLoading(true);

    const loginData: LoginCredentials = {
      userName: loginForm.userName,
      password: loginForm.password,
    };

    try {
      const data = await login(loginData);
      const { id, token } = data;

      if (isUserDeactivated(data, null, { id: Number(id), userName: loginForm.userName })) {
        notify.error(t("auth.accountDeletedTitle"), t("auth.accountDeletedDesc"));
        return;
      }

      const [userData, studentData, coachData] = await Promise.all([
        getUser(id).catch(() => null),
        getStudent(id).catch(() => null),
        getCoach(id).catch(() => null),
      ]);

      if (isUserDeactivated(data, userData, { id: Number(id), userName: loginForm.userName })) {
        notify.error(t("auth.accountDeletedTitle"), t("auth.accountDeletedDesc"));
        return;
      }

      const isRealCoach = coachData !== null && Number(coachData?.id) > 0;
      let currentStudent = studentData;
      let myCoachId = 0;
      let detailsData: any = null;

      if (!isRealCoach) {
        try {
          detailsData = await getUserDetails(id).catch(() => null);
          if (detailsData?.student) {
            currentStudent = detailsData.student;
          } else if (!currentStudent && userData) {
            const created = await createStudent({
              userId: Number(id),
              weight: 70,
              height: 0,
              bodyFatPercentage: 0,
              fitnessGoal: "muscle" as any,
              activityLevel: "",
              medicalConditions: "",
              allergies: "",
              fitnessExperience: "",
              generalNotes: "",
              gymId: 1,
            }).catch(() => null);
            if (created) currentStudent = created;
          }

          if (detailsData?.coach?.id) {
            myCoachId = detailsData.coach.id;
          }
        } catch {
          myCoachId = 0;
        }
      }

      const firstName = userData?.firstName || t("common.user");
      const preferredLanguage =
        userData?.preferredLanguage ||
        detailsData?.preferredLanguage ||
        data?.preferredLanguage ||
        useLocaleStore.getState().locale;

      const user: UserAuth = {
        id,
        firstName,
        studentId: currentStudent?.id ?? (currentStudent ? Number(currentStudent) : 0),
        myCoachId: isRealCoach ? 0 : myCoachId,
        coachId: isRealCoach ? Number(coachData.id) : 0,
        isAdmin: Boolean(data?.isAdmin || userData?.isAdmin || detailsData?.isAdmin),
        isSupervisor: Boolean(
          data?.isSupervisor || userData?.isSupervisor || detailsData?.isSupervisor,
        ),
        preferredLanguage,
        role: isRealCoach ? "coach" : "student",
      };

      if (token) {
        setAuth(user, token);
      }
      if (userData?.preferredLanguage || detailsData?.preferredLanguage) {
        useLocaleStore
          .getState()
          .syncFromBackend(userData?.preferredLanguage || detailsData?.preferredLanguage);
      }

      notify.success(t("auth.loginSuccess"));
      navigate({ to: "/perfil/$userId", params: { userId: id } });
    } catch (error: any) {
      console.error("error al iniciar sesion", error);
      const backendMessage =
        error?.response?.data?.message ||
        error?.response?.data?.title ||
        t("auth.loginError");
      notify.error(t("common.error"), backendMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen flex items-center justify-center bg-background px-4"
      style={{ backgroundImage: "var(--gradient-mesh)", backgroundAttachment: "fixed" }}
    >
      <div className="fixed top-4 right-4 z-20">
        <LanguageSwitcher variant="pill" />
      </div>

      <div className="w-full max-w-md space-y-8 py-12">
        {/* Logo */}
        <div className="flex flex-col items-center gap-3">
          <PyrosLogo variant="icon" size="xl" iconClassName="h-16 w-16" />
          <div className="text-center">
            <h1 className="font-display text-5xl tracking-wider">{t("common.appName")}</h1>
            <a
              href="https://geek-solutions-landing-page-front.vercel.app/#inicio"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-block text-xs text-muted-foreground uppercase tracking-[0.25em] mt-1 hover:text-primary transition-colors cursor-pointer"
            >
              {t("common.byGeekSolutions")}
            </a>
          </div>
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-md p-8 shadow-elevated space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-semibold">{t("auth.loginTitle")}</h2>
            <p className="text-sm text-muted-foreground mt-1">{t("auth.loginSubtitle")}</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="userName">{t("auth.usernameLabel")}</Label>
              <Input
                id="userName"
                name="userName"
                type="text"
                placeholder={t("auth.usernamePlaceholder")}
                value={loginForm.userName}
                onChange={(e) => handleInputChange(e)}
                required
                autoComplete="username"
                className="bg-input/60"
              />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
                <Link
                  to="/forgot-password"
                  className="text-xs text-primary hover:underline transition-colors font-medium"
                >
                  {t("auth.forgotPasswordLink")}
                </Link>
              </div>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                value={loginForm.password}
                onChange={(e) => handleInputChange(e)}
                required
                autoComplete="current-password"
                className="bg-input/60"
              />
            </div>

            {/* Checkbox Términos y Condiciones */}
            <div className="flex items-start space-x-2.5 pt-1">
              <Checkbox
                id="terms"
                checked={acceptedTerms}
                onCheckedChange={(checked) => setAcceptedTerms(checked === true)}
                className="mt-0.5"
              />
              <label
                htmlFor="terms"
                className="text-xs text-muted-foreground leading-snug cursor-pointer select-none"
              >
                {t("auth.acceptTermsPrefix")}{" "}
                <button
                  type="button"
                  onClick={() => openTerms("terms")}
                  className="text-primary hover:underline font-medium focus:outline-none inline"
                >
                  {t("auth.termsLink")}
                </button>{" "}
                {t("auth.andThe")}{" "}
                <button
                  type="button"
                  onClick={() => openTerms("privacy")}
                  className="text-primary hover:underline font-medium focus:outline-none inline"
                >
                  {t("auth.privacyLink")}
                </button>
                .
              </label>
            </div>

            <Button
              type="submit"
              variant="hero"
              size="lg"
              className="w-full"
              disabled={isLoading || !acceptedTerms}
            >
              {isLoading ? t("auth.loggingInButton") : t("auth.loginButton")}
            </Button>
          </form>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.areYouCoach")}{" "}
            <Link to="/register" className="text-primary font-medium hover:underline">
              {t("auth.registerHere")}
            </Link>
          </p>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.wantToTrain")}{" "}
            <Link to="/register-info" className="text-primary font-medium hover:underline">
              {t("auth.createAccountHere")}
            </Link>
          </p>
          <div className="pt-2 border-t border-border/40 text-center space-y-1.5">
            <p className="text-xs text-muted-foreground/75 leading-relaxed">
              {t("auth.clientRegistrationHint")}
            </p>
            <div>
              <Link
                to="/terms"
                className="text-[11px] text-muted-foreground/80 hover:text-primary transition-colors underline-offset-4 hover:underline"
              >
                {t("auth.viewFullTerms")}
              </Link>
            </div>
            <div className="pt-0.5">
              <Link
                to="/support"
                className="text-[10px] text-muted-foreground/60 hover:text-destructive transition-colors underline-offset-4 hover:underline"
              >
                {t("auth.sendSuggestionOrDelete")}
              </Link>
            </div>
          </div>
          {isLoading && <SpinnerOverlay label={t("auth.loggingInOverlay")} />}
        </div>
      </div>

      {/* Modal interactivo de lectura in situ */}
      <TermsDialog
        open={termsDialogOpen}
        onOpenChange={setTermsDialogOpen}
        initialTab={initialTermsTab}
        onAccept={() => setAcceptedTerms(true)}
      />
    </div>
  );
}
