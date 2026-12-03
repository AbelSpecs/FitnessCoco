import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PyrosLogo } from "@/components/brand/PyrosLogo";
import { City, PhoneCode } from "@/types/general";
import { getCities } from "@/services/general.service";
import { RegisterCredentials } from "@/types/auth";
import { age } from "@/utils/age";
import { notify } from "@/components/NotificationCenter";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Goal, getGoalLabel, goalLabels } from "@/types/goals";
import DatePicker from "@/components/DatePicker";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { CountryDto } from "@/dtos/countryDto";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useTranslation } from "@/i18n";
import {
  cleanPhoneNumber,
  formatPhoneNumber,
  getPhoneConfig,
  validatePhoneNumber,
} from "@/utils/registerUtils";

export interface RegistrationFormProps {
  type: "coach" | "student";
  countries: CountryDto[];
  phoneCodes: PhoneCode[];
  title: string;
  subtitle: string;
  successTitle: string;
  successMessage: (form: RegisterCredentials) => React.ReactNode;
  onSubmit: (formData: RegisterCredentials) => Promise<void>;
}

export function RegistrationForm({
  type,
  countries,
  phoneCodes,
  title,
  subtitle,
  successTitle,
  successMessage,
  onSubmit,
}: RegistrationFormProps) {
  const { t, pick, locale } = useTranslation();
  const [step, setStep] = useState(1);
  const [cities, setCities] = useState<City[]>([]);
  const [goal, setGoal] = useState<Goal | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const [registerForm, setRegisterForm] = useState<RegisterCredentials>({
    firstName: "",
    lastName: "",
    email: "",
    userName: "",
    password: "",
    confirmPassword: "",
    phoneCode: "",
    phonePlaceHolder: "",
    partialPhoneNumber: "",
    phoneNumber: "",
    countryId: 0,
    cityId: 0,
    address: "",
    birthdate: new Date(),
    weight: 0,
    fitnessGoal: "muscle",
  });

  const totalSteps = type === "student" ? 3 : 2;

  const handleNextStep = () => setStep((prev) => prev + 1);
  const handlePreviousStep = () => setStep((prev) => prev - 1);

  const handleRadioOnChange = (e: Goal) => {
    setRegisterForm({ ...registerForm, fitnessGoal: e });
  };

  const selectedCountry = countries.find((c) => c.id === registerForm.countryId);
  const currentPhoneConfig = getPhoneConfig({
    countryName: selectedCountry?.name,
    phoneCode: registerForm.phoneCode,
  });

  const handleCities = async (value: number) => {
    const chosenCountry = countries.find((c) => c.id === value);
    const chosenPhoneCode =
      phoneCodes.find((p) => p.id === value)?.code || chosenCountry?.phoneCode || "";
    const phoneConfig = getPhoneConfig({
      countryName: chosenCountry?.name,
      phoneCode: chosenPhoneCode,
    });

    setRegisterForm((prev) => {
      const currentDigits = cleanPhoneNumber(prev.partialPhoneNumber);
      const trimmedDigits = currentDigits.slice(0, phoneConfig.digits);
      const formatted = formatPhoneNumber(trimmedDigits, phoneConfig);
      return {
        ...prev,
        countryId: value,
        phoneCode: chosenPhoneCode,
        phonePlaceHolder: phoneConfig.placeholder,
        partialPhoneNumber: formatted,
        phoneNumber: chosenPhoneCode ? `${chosenPhoneCode}${trimmedDigits}` : trimmedDigits,
      };
    });

    try {
      const fetchedCities = await getCities(value);
      setCities(Array.isArray(fetchedCities) ? fetchedCities : fetchedCities ? [fetchedCities] : []);
    } catch (error) {
      console.error("Error al obtener las ciudades del pais:", error);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!registerForm.firstName!.trim()) {
      notify.error(t("common.error"), pick("El nombre es obligatorio", "First name is required"));
      return;
    }
    if (!registerForm.lastName!.trim()) {
      notify.error(t("common.error"), pick("El apellido es obligatorio", "Last name is required"));
      return;
    }
    if (!registerForm.email!.trim()) {
      notify.error(t("common.error"), pick("El email es obligatorio", "Email is required"));
      return;
    }
    if (!emailRegex.test(registerForm.email!)) {
      notify.error(t("common.error"), t("auth.forgotInvalidEmail"));
      return;
    }
    if (!registerForm.userName!.trim()) {
      notify.error(t("common.error"), t("auth.usernameRequired"));
      return;
    }
    if (registerForm.password !== registerForm.confirmPassword) {
      notify.error(t("common.error"), t("auth.resetPasswordMismatch"));
      return;
    }
    if (registerForm.password!.length < 8) {
      notify.error(t("common.error"), t("auth.resetPasswordMin"));
      return;
    }

    if (!registerForm.countryId) {
      notify.error(t("common.error"), pick("Selecciona un país", "Select a country"));
      setStep(2);
      return;
    }
    if (!registerForm.phoneCode!.trim()) {
      notify.error(
        t("common.error"),
        pick("El código de teléfono es obligatorio", "Phone country code is required"),
      );
      setStep(2);
      return;
    }
    const phoneValidation = validatePhoneNumber(
      registerForm.partialPhoneNumber,
      currentPhoneConfig,
    );
    if (!phoneValidation.isValid) {
      notify.error(
        t("common.error"),
        phoneValidation.message || pick("El teléfono es obligatorio", "Phone number is required"),
      );
      setStep(2);
      return;
    }
    if (!registerForm.cityId) {
      notify.error(t("common.error"), pick("Selecciona una ciudad", "Select a city"));
      return;
    }
    if (!registerForm.address!.trim()) {
      notify.error(t("common.error"), pick("La dirección es obligatoria", "Address is required"));
      return;
    }
    const ageNum = age(registerForm.birthdate);
    if (!ageNum || ageNum < 10 || ageNum > 120) {
      notify.error(
        t("common.error"),
        pick("Ingresa una fecha de nacimiento válida", "Enter a valid date of birth"),
      );
      return;
    }

    if (type === "student") {
      const weightValue = registerForm.weight ? Number(registerForm.weight) : NaN;
      if (isNaN(weightValue)) {
        notify.error(t("common.error"), pick("El peso es obligatorio", "Weight is required"));
        return;
      }
      const MIN_WEIGHT = 30;
      const MAX_WEIGHT = 300;
      if (weightValue < MIN_WEIGHT || weightValue > MAX_WEIGHT) {
        notify.error(
          t("common.error"),
          pick(
            `El peso debe estar entre ${MIN_WEIGHT} y ${MAX_WEIGHT} kg`,
            `Weight must be between ${MIN_WEIGHT} and ${MAX_WEIGHT} kg`,
          ),
        );
        return;
      }
      const selectedGoal = registerForm.fitnessGoal || goal;
      if (!selectedGoal || !selectedGoal.toString().trim()) {
        notify.error(
          t("common.error"),
          pick(
            "Debes seleccionar al menos un objetivo para continuar",
            "Please select a fitness goal to continue",
          ),
        );
        return;
      }
    }

    setLoading(true);

    try {
      const formDataToSubmit: RegisterCredentials = {
        ...registerForm,
        preferredLanguage: locale,
      };
      const cleanDigits = cleanPhoneNumber(formDataToSubmit.partialPhoneNumber);
      formDataToSubmit.partialPhoneNumber = cleanDigits;
      formDataToSubmit.phoneNumber = formDataToSubmit.phoneCode
        ? `${formDataToSubmit.phoneCode}${cleanDigits}`
        : cleanDigits;

      await onSubmit(formDataToSubmit);
      setSuccess(true);
    } catch (error) {
      console.error("Error capturado en el formulario:", error);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div
        className="relative min-h-screen flex items-center justify-center bg-background px-4"
        style={{ backgroundImage: "var(--gradient-mesh)", backgroundAttachment: "fixed" }}
      >
        <div className="fixed top-4 right-4 z-20">
          <LanguageSwitcher variant="pill" />
        </div>
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-md p-8 shadow-elevated text-center space-y-4">
            <PyrosLogo variant="icon" size="xl" iconClassName="h-16 w-16 mx-auto" />
            <h2 className="text-xl font-semibold">{successTitle}</h2>
            <p className="text-sm text-muted-foreground">{successMessage(registerForm)}</p>
            <Link to="/login" className="text-primary font-medium hover:underline text-sm">
              {t("auth.forgotBackToLogin")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative min-h-screen flex items-center justify-center bg-background px-4 py-10"
      style={{ backgroundImage: "var(--gradient-mesh)", backgroundAttachment: "fixed" }}
    >
      <div className="fixed top-4 right-4 z-20">
        <LanguageSwitcher variant="pill" />
      </div>

      <div className="w-full max-w-md space-y-8">
        <div className="flex flex-col items-center gap-3">
          <PyrosLogo variant="icon" size="xl" iconClassName="h-16 w-16" />
          <div className="text-center">
            <h1 className="font-display text-5xl tracking-wider">PYROSFIT</h1>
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

        <div className="rounded-2xl border border-border bg-card/80 backdrop-blur-md p-8 shadow-elevated space-y-6">
          <div className="text-center">
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
          </div>

          <form onSubmit={handleRegister} className="space-y-4">
            {step === 1 && (
              <>
                <p className="text-sm text-center text-muted-foreground mt-1">
                  {pick(
                    `Paso 1 de ${totalSteps}: Información básica`,
                    `Step 1 of ${totalSteps}: Basic information`,
                  )}
                </p>
                <div className="space-y-2">
                  <div>
                    <Label htmlFor="firstName">{pick("Nombre", "First name")}</Label>
                    <Input
                      id="firstName"
                      type="text"
                      placeholder={pick("Nombre", "First name")}
                      value={registerForm.firstName}
                      onChange={(e) =>
                        setRegisterForm({ ...registerForm, firstName: e.target.value })
                      }
                      required
                      className="bg-input/60"
                    />
                  </div>
                  <div>
                    <Label htmlFor="lastName">{pick("Apellido", "Last name")}</Label>
                    <Input
                      id="lastName"
                      type="text"
                      placeholder={pick("Apellido", "Last name")}
                      value={registerForm.lastName}
                      onChange={(e) =>
                        setRegisterForm({ ...registerForm, lastName: e.target.value })
                      }
                      required
                      className="bg-input/60"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">{pick("Email", "Email")}</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder={t("auth.forgotEmailPlaceholder")}
                    value={registerForm.email}
                    onChange={(e) => setRegisterForm({ ...registerForm, email: e.target.value })}
                    required
                    className="bg-input/60"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="userName">{t("auth.usernameLabel")}</Label>
                  <Input
                    id="userName"
                    type="text"
                    placeholder={pick("Nombre de usuario", "Username")}
                    value={registerForm.userName}
                    onChange={(e) => setRegisterForm({ ...registerForm, userName: e.target.value })}
                    required
                    className="bg-input/60"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder="••••••••"
                    value={registerForm.password}
                    onChange={(e) => setRegisterForm({ ...registerForm, password: e.target.value })}
                    required
                    autoComplete="new-password"
                    className="bg-input/60"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">
                    {pick("Confirmar contraseña", "Confirm password")}
                  </Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    placeholder="••••••••"
                    value={registerForm.confirmPassword}
                    onChange={(e) =>
                      setRegisterForm({ ...registerForm, confirmPassword: e.target.value })
                    }
                    required
                    autoComplete="new-password"
                    className="bg-input/60"
                  />
                </div>
                <Button
                  type="button"
                  variant="hero"
                  size="lg"
                  className="w-full"
                  onClick={handleNextStep}
                  disabled={loading}
                >
                  {t("common.next")}
                </Button>
              </>
            )}
            {step === 2 && (
              <>
                <p className="text-sm text-center text-muted-foreground mt-1">
                  {pick(
                    `Paso 2 de ${totalSteps}: Información adicional`,
                    `Step 2 of ${totalSteps}: Additional information`,
                  )}
                </p>
                <div className="space-y-2">
                  <Label htmlFor="birthdate">
                    {pick("Fecha de Nacimiento", "Date of Birth")}
                  </Label>
                  <DatePicker
                    value={registerForm.birthdate}
                    onChange={(e) => setRegisterForm({ ...registerForm, birthdate: e! })}
                    placeholder={pick("Fecha de Nacimiento", "Date of Birth")}
                    startMonth={new Date(1950, 0)}
                    endMonth={new Date()}
                    disabled={{ after: new Date() }}
                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">{pick("País", "Country")}</Label>
                  <SearchableSelect
                    value={registerForm.countryId ? String(registerForm.countryId) : ""}
                    placeholder={pick("Selecciona tu país", "Select your country")}
                    options={countries.map((c) => ({ value: c.id.toString(), label: c.name }))}
                    onValueChange={(value) => {
                      handleCities(Number(value));
                    }}
                    className="mt-1.5 bg-background/60 border-border focus:ring-primary/40 hover:text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="city">{pick("Ciudad", "City")}</Label>
                  <SearchableSelect
                    value={registerForm.cityId ? String(registerForm.cityId) : ""}
                    placeholder={pick("Selecciona la ciudad", "Select your city")}
                    options={cities.map((c) => ({ value: c.id.toString(), label: c.name }))}
                    onValueChange={(value) => {
                      setRegisterForm({ ...registerForm, cityId: Number(value) });
                    }}
                    className="mt-1.5 bg-background/60 border-border focus:ring-primary/40 hover:text-white"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phoneNumber">{pick("Teléfono", "Phone")}</Label>
                  <div className="flex">
                    <Input
                      id="phoneCode"
                      type="text"
                      placeholder="+58"
                      value={registerForm.phoneCode}
                      disabled
                      required
                      className="w-25 mt-1.5 bg-input/60 disabled:opacity-100 disabled:text-white-400"
                    />
                    <Input
                      id="phoneNumber"
                      type="tel"
                      inputMode="numeric"
                      placeholder={
                        registerForm.phonePlaceHolder ||
                        (registerForm.countryId
                          ? currentPhoneConfig.placeholder
                          : pick("Selecciona tu país", "Select your country"))
                      }
                      value={registerForm.partialPhoneNumber}
                      maxLength={
                        currentPhoneConfig.placeholder.length || currentPhoneConfig.digits + 4
                      }
                      disabled={!registerForm.countryId && !registerForm.phoneCode}
                      onChange={(e) => {
                        const formatted = formatPhoneNumber(e.target.value, currentPhoneConfig);
                        const cleanDigits = cleanPhoneNumber(formatted);
                        setRegisterForm({
                          ...registerForm,
                          partialPhoneNumber: formatted,
                          phoneNumber: registerForm.phoneCode
                            ? `${registerForm.phoneCode}${cleanDigits}`
                            : cleanDigits,
                        });
                      }}
                      required
                      className="mt-1.5 bg-input/60 disabled:opacity-60"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">{pick("Dirección", "Address")}</Label>
                  <Input
                    id="address"
                    type="text"
                    placeholder={pick("Dirección", "Address")}
                    value={registerForm.address}
                    onChange={(e) => setRegisterForm({ ...registerForm, address: e.target.value })}
                    required
                    className="bg-input/60"
                  />
                </div>
                <div className="flex gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="flex-1"
                    onClick={handlePreviousStep}
                    disabled={loading}
                  >
                    {t("common.previous")}
                  </Button>
                  {type === "student" ? (
                    <Button
                      type="button"
                      variant="hero"
                      size="lg"
                      className="w-full"
                      onClick={handleNextStep}
                      disabled={loading}
                    >
                      {t("common.next")}
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="hero"
                      size="lg"
                      className="flex-1"
                      disabled={loading}
                    >
                      {loading ? pick("Registrando…", "Registering…") : pick("Registrar", "Sign up")}
                    </Button>
                  )}
                </div>
              </>
            )}
            {step === 3 && type === "student" && (
              <>
                <p className="text-sm text-center text-muted-foreground mt-1">
                  {pick(
                    "Paso 3 de 3: Información sobre el entrenamiento",
                    "Step 3 of 3: Training information",
                  )}
                </p>
                <div className="space-y-2">
                  <Label htmlFor="weight">{pick("Peso", "Weight")}</Label>
                  <Input
                    id="weight"
                    type="number"
                    step="any"
                    min="0"
                    placeholder={pick("Peso (kg)", "Weight (kg)")}
                    value={registerForm.weight ? registerForm.weight : ""}
                    onChange={(e) =>
                      setRegisterForm({
                        ...registerForm,
                        weight: e.target.value === "" ? 0 : Number(e.target.value),
                      })
                    }
                    required
                    className="bg-input/60"
                  />
                </div>
                <Label>{pick("Objetivos", "Goals")}</Label>
                <RadioGroup
                  value={registerForm?.fitnessGoal as Goal}
                  onValueChange={(v) => {
                    setGoal(v as Goal);
                    handleRadioOnChange(v as Goal);
                  }}
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                >
                  {(Object.keys(goalLabels) as Goal[]).map((g) => {
                    return (
                      <div
                        key={g}
                        className={`flex items-center gap-2.5 py-2 px-3.5 rounded-lg border cursor-pointer transition-all ${
                          goal === g
                            ? "bg-gradient-primary border-primary-glow shadow-glow text-primary-foreground"
                            : "bg-background/40 border-border hover:border-primary/50"
                        }`}
                      >
                        <RadioGroupItem value={g} id={g} className="h-4 w-4 border-current" />
                        <span className="text-sm font-medium leading-none">
                          {getGoalLabel(g, locale)}
                        </span>
                      </div>
                    );
                  })}
                </RadioGroup>
                <div className="flex gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="lg"
                    className="flex-1"
                    onClick={handlePreviousStep}
                    disabled={loading}
                  >
                    {t("common.previous")}
                  </Button>
                  <Button
                    type="submit"
                    variant="hero"
                    size="lg"
                    className="flex-1"
                    disabled={loading}
                  >
                    {loading ? pick("Registrando…", "Registering…") : pick("Registrar", "Sign up")}
                  </Button>
                </div>
              </>
            )}
          </form>

          <p className="text-center text-xs text-muted-foreground/80 px-2">
            {pick("Al registrarte aceptas nuestros ", "By signing up you agree to our ")}
            <Link to="/terms" target="_blank" className="text-primary hover:underline font-medium">
              {t("auth.termsLink")}
            </Link>{" "}
            {pick("y ", "and ")}
            <Link to="/terms" target="_blank" className="text-primary hover:underline font-medium">
              {t("auth.privacyLink")}
            </Link>
            .
          </p>

          <p className="text-center text-sm text-muted-foreground">
            {t("auth.registerHaveAccount")}{" "}
            <Link to="/login" className="text-primary font-medium hover:underline">
              {t("auth.registerSignIn")}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
