import { createFileRoute } from "@tanstack/react-router";
import { associateCoach, register } from "@/services/auth.service";
import { RegisterCredentials } from "@/types/auth";
import { PhoneCode } from "@/types/general";
import { getCountries } from "@/services/general.service";
import { notify } from "@/components/NotificationCenter";
import { Student } from "@/types/user";
import { createStudent } from "@/services/user.service";
import { SpinnerOverlay } from "@/components/Spinner";
import { CountryDto } from "@/dtos/countryDto";
import { RegistrationForm } from "@/components/forms/RegistrationForm";
import { pickLocale, useTranslation } from "@/i18n";

type RegisterSearch = {
  coachId?: string;
};

export const Route = createFileRoute("/register-info")({
  head: () => ({
    meta: [
      { title: pickLocale("Información Personal — PYROSFIT", "Personal Information — PYROSFIT") },
      {
        name: "description",
        content: pickLocale(
          "Completa tu información personal en PYROSFIT",
          "Complete your personal information on PYROSFIT",
        ),
      },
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
  component: RegisterInfoPage,
  validateSearch: (search: Record<string, unknown>): RegisterSearch => {
    return {
      coachId: search.coachId as string | undefined,
    };
  },
});

function RegisterInfoPage() {
  const { countries, phoneCodes } = Route.useLoaderData();
  const { coachId } = Route.useSearch();
  const { pick } = useTranslation();

  const handleRegisterStudent = async (formData: RegisterCredentials) => {
    try {
      const data = await register(formData);

      const studentData: Student = {
        userId: Number(data.id),
        weight: formData.weight,
        height: 0,
        bodyFatPercentage: 0,
        fitnessGoal: formData.fitnessGoal,
        activityLevel: "",
        medicalConditions: "",
        allergies: "",
        fitnessExperience: "",
        generalNotes: "",
        gymId: 1,
      };

      const clientData = await createStudent(studentData);

      const numericCoachId = coachId ? Number(coachId) : null;
      if (numericCoachId && !isNaN(numericCoachId) && numericCoachId !== 0) {
        await associateCoach({
          coachId: numericCoachId,
          studentId: Number(clientData.id),
          status: true,
        });
      }

      notify.created(pick("¡Usuario registrado!", "User registered!"));
    } catch (error) {
      console.error("Error al registrar", error);
      notify.error(
        pick("Error al registrar", "Registration error"),
        pick("Intenta de nuevo", "Please try again"),
      );
      throw error;
    }
  };

  return (
    <RegistrationForm
      type="student"
      countries={countries}
      phoneCodes={phoneCodes}
      title={pick("Información Personal", "Personal Information")}
      subtitle={pick(
        "Cuéntanos sobre ti para personalizar tu entrenamiento",
        "Tell us about yourself to personalize your training",
      )}
      successTitle={pick("¡Información guardada!", "Information saved!")}
      successMessage={(form) => (
        <>
          {pick("Hemos enviado un enlace de confirmación a ", "We sent a confirmation link to ")}
          <span className="text-foreground font-medium">{form.email}</span>
          {pick(". Confirma para empezar.", ". Confirm it to get started.")}
        </>
      )}
      onSubmit={handleRegisterStudent}
    />
  );
}
