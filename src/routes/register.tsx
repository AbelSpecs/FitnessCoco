import { createFileRoute } from "@tanstack/react-router";
import { register } from "@/services/auth.service";
import { getCountries } from "@/services/general.service";
import { PhoneCode } from "@/types/general";
import { RegisterCredentials } from "@/types/auth";
import { notify } from "@/components/NotificationCenter";
import { Coach } from "@/types/user";
import { createCoach } from "@/services/coach.service";
import { SpinnerOverlay } from "@/components/Spinner";
import { CountryDto } from "@/dtos/countryDto";
import { RegistrationForm } from "@/components/forms/RegistrationForm";
import { translate, useTranslation } from "@/i18n";

export const Route = createFileRoute("/register")({
  head: () => ({
    meta: [
      { title: translate("auth.registerMetaTitle") },
      { name: "description", content: translate("auth.registerMetaDesc") },
    ],
  }),
  loader: async () => {
    try {
      const countries: CountryDto[] = await getCountries();
      const phoneCodes: PhoneCode[] = countries.map((c) => {
        return { id: c.id, code: c.phoneCode };
      });

      return { countries, phoneCodes };
    } catch (error) {
      console.error("Error al obtener los países:", error);
      throw error;
    }
  },
  pendingComponent: () => <SpinnerOverlay />,
  component: RegisterPage,
});

function RegisterPage() {
  const { countries, phoneCodes } = Route.useLoaderData();
  const { t, pick } = useTranslation();

  const handleRegisterCoach = async (formData: RegisterCredentials) => {
    try {
      const data = await register(formData);
      const userId = Number(data?.id || data?.userId);

      if (!userId || isNaN(userId)) {
        throw new Error(
          pick(
            "No se pudo obtener el identificador del usuario registrado.",
            "Could not retrieve the registered user identifier.",
          ),
        );
      }

      const coachToCreate: Coach = {
        userId,
        bio: "",
        certifications: "",
      };

      await createCoach(coachToCreate);
      notify.created(pick("¡Coach registrado!", "Coach registered!"));
    } catch (error) {
      console.error("Error al registrar. Intenta nuevamente.", error);
      notify.error(
        t("common.error"),
        pick("Error al registrar. Intenta nuevamente.", "Registration failed. Please try again."),
      );
      throw error;
    }
  };

  return (
    <RegistrationForm
      type="coach"
      countries={countries}
      phoneCodes={phoneCodes}
      title={t("auth.registerTitle")}
      subtitle={t("auth.registerCoachSubtitle")}
      successTitle={pick("¡Revisa tu email!", "Check your email!")}
      successMessage={(form) => (
        <>
          {pick("Hemos enviado un enlace de confirmación a ", "We sent a confirmation link to ")}
          <span className="text-foreground font-medium">{form.email}</span>
          {pick(". Confirma para empezar.", ". Confirm it to get started.")}
        </>
      )}
      onSubmit={handleRegisterCoach}
    />
  );
}
