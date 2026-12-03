import { createFileRoute, Link, redirect, useNavigate, useParams } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Field } from "@/components/ui/field";
import { Stat } from "@/components/ui/stat";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ChangeEvent, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Award,
  BadgeCheck,
  Bug,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Globe,
  ImagePlus,
  Link2,
  Pencil,
  QrCode,
  Trash2,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { Goal, getGoalLabel, goalLabels } from "@/types/goals";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { pickLocale, useTranslation } from "@/i18n";
import { User } from "@/types/user";
import {
  createStudent,
  deleteUser,
  getUser,
  getUserDetails,
  updateProfilePictures,
} from "@/services/user.service";
import { useAuthStore } from "@/store/authStore";
import { isAdminUser } from "@/utils/admin";
import { markAccountAsDeleted } from "@/utils/deletedAccount";
import { notify } from "@/components/NotificationCenter";
import { SpinnerOverlay } from "@/components/Spinner";
import { getStudent, updateStudent } from "@/services/student.service";
import { getCoach, getCoachProfile, updateCoach } from "@/services/coach.service";
import { getCoachAverageStreak } from "@/services/streak.service";
import { getQr } from "@/services/general.service";
import { userCoachMapper, userStudentMapper } from "@/mappers/user";
import {
  getFileContentType,
  getPresignedBannerUrl,
  getPresignedProfileUrl,
  getServeUrl,
  uploadFileToPresignedUrl,
} from "@/services/storage.service";
import StorageImage from "@/components/StorageImage";

export const Route = createFileRoute("/perfil/$userId")({
  head: () => ({
    meta: [
      { title: pickLocale("Perfil — PyrosFit", "Profile — PyrosFit") },
      {
        name: "description",
        content: pickLocale(
          "Gestiona tus datos, objetivos y salud.",
          "Manage your profile, goals, and health information.",
        ),
      },
    ],
  }),
  loader: async ({ params }) => {
    try {
      const userId = Number(params.userId);
      let user = await getUserDetails(userId).catch(() => null);

      if (!user) {
        const [baseUser, studentData, coachData] = await Promise.all([
          getUser(userId).catch(() => null),
          getStudent(userId).catch(() => null),
          getCoach(userId).catch(() => null),
        ]);

        if (baseUser) {
          user = {
            student: studentData,
            coach: coachData,
            profilePictureKey: baseUser.profilePictureKey,
            bannerPictureKey: baseUser.bannerPictureKey,
          };
        }
      }

      if (!user) {
        throw new Error("Usuario no encontrado.");
      }

      const { student = null, coach = null, profilePictureKey, bannerPictureKey } = user;

      // El usuario es un Entrenador únicamente si tiene registro de Coach con su propio UserId
      const isCoachUser = Boolean(
        coach && Number(coach.userId) === userId && Number(coach.id) > 0,
      );

      if (!isCoachUser) {
        // Modo Cliente / Estudiante
        let studentData = student;
        if (!studentData) {
          const baseUser = await getUser(userId).catch(() => null);
          try {
            studentData = await createStudent({
              userId,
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
            });
          } catch {
            studentData = {
              id: 0,
              userId,
              firstName: baseUser?.firstName || "",
              lastName: baseUser?.lastName || "",
              userName: baseUser?.userName || "",
              email: baseUser?.email || "",
              phoneNumber: baseUser?.phoneNumber || "",
              birthdate: baseUser?.birthdate || new Date().toISOString(),
              weight: 70,
              height: 0,
              bodyFatPercentage: 0,
              fitnessGoal: "muscle",
              activityLevel: "",
              medicalConditions: "",
              allergies: "",
              fitnessExperience: "",
              generalNotes: "",
              gymId: 1,
            };
          }
        }

        const profileKey = profilePictureKey || studentData?.profilePictureKey;
        const bannerKey = bannerPictureKey || studentData?.bannerPictureKey;
        const profilePictureUrl = profileKey ? getServeUrl(profileKey) : undefined;
        const bannerPictureUrl = bannerKey ? getServeUrl(bannerKey) : undefined;

        const userData: User = userStudentMapper(studentData);
        userData.profilePictureKey = profileKey;
        userData.bannerPictureKey = bannerKey;
        userData.profilePictureUrl = profilePictureUrl;
        userData.bannerPictureUrl = bannerPictureUrl;

        return { userData, base64: null, urlToShare: null };
      } else {
        // Modo Entrenador / Coach
        const coachId = Number(coach.id);
        let base64 = "";
        try {
          const coachQr = await getQr(coachId);
          base64 = coachQr.data?.base64 || "";
        } catch (err) {
          console.warn("No se pudo obtener el QR del coach:", err);
        }

        const BASE_URL = typeof window !== "undefined" ? window.location.origin : "";
        const urlToShare = `${BASE_URL}/register-info?coachId=${coachId}`;

        let coachData = coach;
        try {
          const [profile, avgStreak] = await Promise.all([
            getCoachProfile(coachId).catch((err) => {
              console.warn("No se pudieron cargar las métricas del coach:", err);
              return null;
            }),
            getCoachAverageStreak(coachId).catch((err) => {
              console.warn("No se pudo calcular la racha media del coach:", err);
              return 0;
            }),
          ]);

          if (profile) {
            const activeCount = profile.activeStudents ?? 0;
            const totalCount = profile.totalStudents ?? 0;
            const retention = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 100;

            coachData = {
              ...coach,
              ...profile,
              averageStreak: avgStreak,
              retentionRate: retention,
              sessionsPerWeek: profile.totalRoutinesCreated ?? 0,
            };
          }
        } catch (err) {
          console.warn("No se pudieron cargar las métricas dinámicas del coach en el loader:", err);
        }

        const profileKey = profilePictureKey || coach?.profilePictureKey;
        const bannerKey = bannerPictureKey || coach?.bannerPictureKey;
        const profilePictureUrl = profileKey ? getServeUrl(profileKey) : undefined;
        const bannerPictureUrl = bannerKey ? getServeUrl(bannerKey) : undefined;

        const userData: User = userCoachMapper(coachData || {});
        userData.profilePictureKey = profileKey;
        userData.bannerPictureKey = bannerKey;
        userData.profilePictureUrl = profilePictureUrl;
        userData.bannerPictureUrl = bannerPictureUrl;

        return { userData, base64, urlToShare };
      }
    } catch (error) {
      console.error("Error fetching user:", error);
      throw error;
    }
  },
  pendingComponent: () => <SpinnerOverlay />,
  pendingMs: 0,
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
  component: Perfil,
});

function Perfil() {
  const { userData: userInfo, base64: QrBase64, urlToShare: url } = Route.useLoaderData();
  const { userId } = useParams({ from: "/perfil/$userId" });
  const navigate = useNavigate();
  const { t, pick, locale } = useTranslation();
  const authUser = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const { isStudent } = userInfo;
  const [goal, setGoal] = useState<Goal | null>(null);
  const [edition, setEdition] = useState(true);
  const [userData, setUserData] = useState<User | null>(userInfo);
  const [userCompleteData, setUserCompleteData] = useState<User | null>(userInfo);
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const currentUserId = Number(userId) || userData?.id || 1;
  const isOwnProfile = Number(authUser?.id) === currentUserId;

  const handleConfirmDeleteAccount = async () => {
    setIsDeleteDialogOpen(false);
    setIsDeletingAccount(true);

    try {
      const response = await deleteUser(currentUserId);
      if (response?.isSuccess === false || response?.succeeded === false) {
        notify.error(
          t("common.error"),
          response?.message ||
            pick(
              "No se pudo dar de baja la cuenta. Intenta de nuevo.",
              "Could not delete the account. Please try again.",
            ),
        );
        return;
      }

      markAccountAsDeleted({
        id: currentUserId,
      });

      logout();
      notify.success(
        t("auth.accountDeletedTitle"),
        pick(
          "Tu cuenta y todos tus datos han sido dados de baja.",
          "Your account and all associated data have been removed.",
        ),
      );
      navigate({ to: "/login" });
    } catch (error: any) {
      console.error("Error al dar de baja la cuenta:", error);
      const apiMessage =
        error?.response?.data?.message ||
        error?.response?.data?.title ||
        pick(
          "No se pudo completar la baja de la cuenta. Intenta más tarde.",
          "Could not complete account deletion. Please try again later.",
        );
      notify.error(t("common.error"), apiMessage);
    } finally {
      setIsDeletingAccount(false);
    }
  };

  useEffect(() => {
    // Si el usuario es entrenador, invocar asíncronamente las estadísticas del endpoint de Swagger
    const coachId = userData?.coach?.id || userInfo?.coach?.id;
    if (!isStudent && coachId) {
      Promise.all([
        getCoachProfile(coachId).catch(() => null),
        getCoachAverageStreak(coachId).catch(() => 0),
      ])
        .then(([profile, avgStreak]) => {
          if (profile) {
            const activeCount = profile.activeStudents ?? 0;
            const totalCount = profile.totalStudents ?? 0;
            const retention = totalCount > 0 ? Math.round((activeCount / totalCount) * 100) : 100;

            setUserData((prev) => {
              if (!prev || !prev.coach) return prev;
              return {
                ...prev,
                coach: {
                  ...prev.coach,
                  activeStudents: profile.activeStudents,
                  totalStudents: profile.totalStudents,
                  totalRoutinesCreated: profile.totalRoutinesCreated,
                  averageRating: profile.averageRating,
                  totalRatingsCount: profile.totalRatingsCount,
                  experienceYears: profile.yearsOfExperience ?? prev.coach.experienceYears ?? 0,
                  bio: profile.bio || prev.coach.bio,
                  certifications: profile.certifications || prev.coach.certifications,
                  averageStreak: avgStreak,
                  retentionRate: retention,
                  sessionsPerWeek: profile.totalRoutinesCreated ?? prev.coach.sessionsPerWeek ?? 0,
                },
              };
            });
          }
        })
        .catch((err) => {
          console.warn("Error al cargar estadísticas asíncronas del entrenador:", err);
        });
    }
  }, [isStudent]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { value, name } = e.target;

    if (isStudent) {
      setUserData((prev) =>
        prev ? { ...prev, student: { ...prev.student, [name]: value } } : prev,
      );
    } else {
      setUserData((prev) => (prev ? { ...prev, coach: { ...prev.coach, [name]: value } } : prev));
    }
  };

  const handleRadioOnChange = (e: Goal) => {
    setUserData((prev) =>
      prev ? { ...prev, student: { ...prev.student, fitnessGoal: e } } : prev,
    );
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.error(
        pick(
          "Por favor selecciona un archivo de imagen válido (JPG, PNG, WEBP)",
          "Please select a valid image file (JPG, PNG, WEBP)",
        ),
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      notify.error(
        pick("La imagen no debe superar los 5MB", "Image must not exceed 5MB"),
      );
      return;
    }

    setIsLoading(true);

    try {
      notify.info(pick("Subiendo foto de perfil…", "Uploading profile photo…"));
      const contentType = getFileContentType(file);
      // 1. Obtener URL presignada
      const presign = await getPresignedProfileUrl({
        userId: currentUserId,
        fileName: file.name,
        contentType,
        expiresInSeconds: 300,
      });

      // 2. Subida binaria directa a Cloudflare R2 / S3
      await uploadFileToPresignedUrl(presign.uploadUrl, file, contentType);

      // 3. Persistir key en base de datos
      await updateProfilePictures(currentUserId, {
        profilePicture: presign.key,
        bannerPicture: userData?.bannerPictureKey || userData?.coach?.bannerPicture || null,
      });

      // 4. Actualizar estado local
      const newProfileUrl = getServeUrl(presign.key);
      setUserData((prev) =>
        prev
          ? {
              ...prev,
              profilePictureKey: presign.key,
              profilePictureUrl: newProfileUrl,
              coach: prev.coach
                ? {
                    ...prev.coach,
                    profilePictureKey: presign.key,
                    profilePictureUrl: newProfileUrl,
                  }
                : undefined,
            }
          : prev,
      );

      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("pyrosfit_avatar_updated", {
            detail: { key: presign.key, url: newProfileUrl },
          }),
        );
      }

      notify.success(
        pick("¡Foto de perfil actualizada con éxito!", "Profile photo updated!"),
      );
    } catch (error: any) {
      console.error("Error al actualizar foto de perfil:", error);
      notify.error(
        pick(
          "No se pudo actualizar la foto de perfil. Intenta nuevamente.",
          "Could not update profile photo. Please try again.",
        ),
      );
    } finally {
      setIsLoading(false);
      e.target.value = "";
    }
  };

  const handleBannerUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify.error(
        pick("Por favor selecciona un archivo de imagen válido", "Please select a valid image file"),
      );
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      notify.error(pick("La imagen no debe superar los 5MB", "Image must not exceed 5MB"));
      return;
    }

    const trainerId = userData?.coach?.id || 1;
    setIsLoading(true);

    try {
      notify.info(pick("Subiendo imagen de portada…", "Uploading cover banner…"));
      const contentType = getFileContentType(file);
      // 1. Obtener URL presignada para banner
      const presign = await getPresignedBannerUrl({
        trainerId,
        fileName: file.name,
        contentType,
        expiresInSeconds: 300,
      });

      // 2. Subida binaria directa a Cloudflare R2 / S3
      await uploadFileToPresignedUrl(presign.uploadUrl, file, contentType);

      // 3. Persistir key en base de datos
      await updateProfilePictures(currentUserId, {
        profilePicture: userData?.profilePictureKey || null,
        bannerPicture: presign.key,
      });

      // 4. Actualizar estado local
      const newBannerUrl = getServeUrl(presign.key);
      setUserData((prev) =>
        prev
          ? {
              ...prev,
              bannerPictureKey: presign.key,
              bannerPictureUrl: newBannerUrl,
              coach: prev.coach
                ? {
                    ...prev.coach,
                    bannerPictureKey: presign.key,
                    bannerPictureUrl: newBannerUrl,
                  }
                : undefined,
            }
          : prev,
      );

      notify.success(pick("¡Banner actualizado con éxito!", "Banner updated!"));
    } catch (error: any) {
      console.error("Error al subir el banner:", error);
      notify.error(
        pick(
          "No se pudo actualizar el banner. Intenta nuevamente.",
          "Could not update banner. Please try again.",
        ),
      );
    } finally {
      setIsLoading(false);
      e.target.value = "";
    }
  };

  const handleRemoveBanner = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsLoading(true);

    try {
      await updateProfilePictures(currentUserId, {
        profilePicture: userData?.profilePictureKey || null,
        bannerPicture: null,
      });

      setUserData((prev) =>
        prev
          ? {
              ...prev,
              bannerPictureKey: undefined,
              bannerPictureUrl: undefined,
              coach: prev.coach
                ? {
                    ...prev.coach,
                    bannerPictureKey: undefined,
                    bannerPictureUrl: undefined,
                    bannerPicture: undefined,
                    bannerUrl: undefined,
                  }
                : undefined,
            }
          : prev,
      );
      notify.info(pick("Banner eliminado", "Banner removed"));
    } catch (err) {
      console.error("Error al eliminar banner:", err);
      notify.error(pick("No se pudo eliminar el banner", "Could not remove banner"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveUser = async () => {
    setIsLoading(true);
    try {
      if (isStudent) {
        if (userData) {
          await updateStudent(userData);
          setUserCompleteData(userData);
          notify.success(pick("Cambios guardados", "Changes saved"));
        }
      } else {
        if (userData?.coach) {
          await updateCoach({
            ...userData.coach,
            profilePicture: userData.profilePictureKey || userData.coach.profilePicture,
            bannerPicture:
              userData.bannerPictureKey || userData.coach.bannerPicture || userData.coach.bannerUrl,
          });
          setUserCompleteData(userData);
          notify.success(pick("Perfil de entrenador guardado", "Coach profile saved"));
        }
      }
      setEdition(true);
    } catch (error) {
      console.error("Error saving data:", error);
      notify.error(pick("Error guardando los datos", "Error saving profile data"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    setUserData(userCompleteData);
    setEdition(true);
  };

  const [isCopied, setIsCopied] = useState(false);

  const handleShareLink = async () => {
    const coachId = userData?.coach?.id || userInfo?.coach?.id;
    const fallbackUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/register-info?coachId=${coachId || ""}`
        : "";
    const targetUrl = url || fallbackUrl;

    if (!targetUrl) {
      notify.error(
        pick("No se pudo obtener el enlace de registro", "Could not retrieve invite link"),
      );
      return;
    }

    try {
      await navigator.clipboard.writeText(targetUrl);
      setIsCopied(true);
      notify.success(pick("Enlace copiado al portapapeles", "Link copied to clipboard"));
      setTimeout(() => {
        setIsCopied(false);
      }, 2500);
    } catch (err) {
      console.error("Error al copiar enlace:", err);
      notify.error(
        pick("No se pudo copiar el enlace automáticamente", "Could not copy link automatically"),
      );
    }
  };

  const currentBannerKey =
    userData?.bannerPictureKey ||
    userData?.coach?.bannerPictureKey ||
    userData?.coach?.bannerPicture ||
    userData?.coach?.bannerUrl;
  const currentBannerUrl =
    userData?.bannerPictureUrl || (currentBannerKey ? getServeUrl(currentBannerKey) : undefined);

  const currentProfileKey =
    userData?.profilePictureKey ||
    userData?.coach?.profilePictureKey ||
    userData?.coach?.profilePicture;
  const currentProfileUrl =
    userData?.profilePictureUrl || (currentProfileKey ? getServeUrl(currentProfileKey) : undefined);

  return (
    <AppShell>
      {/* Hidden file input for Avatar */}
      <input
        type="file"
        ref={avatarInputRef}
        accept="image/*"
        className="hidden"
        onChange={handleAvatarUpload}
      />

      <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow mb-2">
            {pick("Tu cuenta", "Your account")}
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl">{t("nav.profile")}</h1>
        </div>

        {isOwnProfile && (
          <Link to="/payments" className="w-full sm:w-auto">
            <div className="group flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/15 hover:border-emerald-400/60 transition-all shadow-sm">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Wallet className="h-5 w-5 text-emerald-400" />
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold text-foreground leading-tight">
                    {isAdminUser(authUser)
                      ? pick("Gestión de Pagos", "Payment Management")
                      : pick("Mis Pagos", "My Payments")}
                  </p>
                  <p className="text-[11px] text-emerald-400/90">
                    {isAdminUser(authUser)
                      ? pick("Confirmar y revisar pagos", "Review and confirm payments")
                      : pick("Historial y registro de pagos", "Payment history and reporting")}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-emerald-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
            </div>
          </Link>
        )}
      </div>

      {!isStudent && (
        <Card className="mb-6 sm:mb-8 border-border relative overflow-hidden bg-card shadow-elevated">
          <div className="relative h-44 sm:h-56 md:h-64 w-full overflow-hidden bg-gradient-hero group">
            {currentBannerUrl || currentBannerKey ? (
              <StorageImage
                src={currentBannerUrl}
                storageKey={currentBannerKey}
                alt={pick("Banner del entrenador", "Coach banner")}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                containerClassName="w-full h-full"
                fallback={
                  <div className="w-full h-full bg-gradient-to-r from-primary/20 via-background to-primary/10 flex items-center justify-center relative">
                    <div className="absolute inset-0 bg-gradient-mesh opacity-60" />
                    <div className="relative flex flex-col items-center gap-1.5 text-muted-foreground/70">
                      <ImagePlus className="h-8 w-8 text-primary/60" />
                      <span className="text-xs font-medium uppercase tracking-wider">
                        {pick("Sin imagen de banner", "No banner image")}
                      </span>
                    </div>
                  </div>
                }
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-r from-primary/20 via-background to-primary/10 flex items-center justify-center relative">
                <div className="absolute inset-0 bg-gradient-mesh opacity-60" />
                <div className="absolute -top-12 -right-12 h-48 w-48 rounded-full bg-gradient-primary opacity-20 blur-2xl" />
                <div className="relative flex flex-col items-center gap-1.5 text-muted-foreground/70">
                  <ImagePlus className="h-8 w-8 text-primary/60" />
                  <span className="text-xs font-medium uppercase tracking-wider">
                    {pick("Sin imagen de banner", "No banner image")}
                  </span>
                </div>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-background/95 via-background/40 to-transparent pointer-events-none" />

            <input
              type="file"
              ref={bannerInputRef}
              accept="image/*"
              className="hidden"
              onChange={handleBannerUpload}
            />

            <div className="absolute top-4 right-4 flex items-center gap-2 z-10">
              {currentBannerKey && (
                <Button
                  type="button"
                  variant="glass"
                  size="sm"
                  onClick={handleRemoveBanner}
                  className="h-8 px-2.5 bg-black/60 hover:bg-destructive/80 hover:text-destructive-foreground backdrop-blur-md border-white/10 text-xs gap-1.5 text-muted-foreground cursor-pointer"
                  title={pick("Eliminar banner", "Remove banner")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{pick("Quitar", "Remove")}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="glass"
                size="sm"
                onClick={() => bannerInputRef.current?.click()}
                className="h-8 px-3 bg-black/60 hover:bg-black/80 backdrop-blur-md border-white/10 text-xs gap-1.5 shadow-glow cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5 text-primary-glow" />
                <span>
                  {currentBannerKey
                    ? pick("Cambiar banner", "Change banner")
                    : pick("Subir banner", "Upload banner")}
                </span>
              </Button>
            </div>
          </div>

          <div className="relative px-6 pb-6 sm:px-10 sm:pb-8">
            <div className="flex flex-col sm:flex-row sm:items-end gap-5 sm:gap-8 -mt-14 sm:-mt-16">
              <div
                className="relative group/avatar cursor-pointer"
                onClick={() => avatarInputRef.current?.click()}
                title={pick("Cambiar foto de perfil", "Change profile photo")}
              >
                <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl bg-card/80 backdrop-blur-md border border-border/60 flex items-center justify-center font-display text-5xl shadow-elevated ring-4 ring-background shrink-0 overflow-hidden relative">
                  <StorageImage
                    src={currentProfileUrl}
                    storageKey={currentProfileKey}
                    alt={userData?.firstName || "Coach"}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full flex items-center justify-center bg-transparent"
                    fallback={
                      <div className="w-full h-full bg-gradient-primary flex items-center justify-center shadow-glow">
                        <span className="text-primary-foreground font-display text-4xl sm:text-5xl">
                          {userData?.firstName?.charAt(0) || "C"}
                        </span>
                      </div>
                    }
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-white z-10">
                    <Camera className="h-6 w-6 text-primary-glow" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold">
                      {pick("Cambiar", "Change")}
                    </span>
                  </div>
                </div>
                <div className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-xl bg-card border border-border flex items-center justify-center shadow-md group-hover/avatar:scale-110 transition-transform z-20">
                  <Camera className="h-3.5 w-3.5 text-primary-glow" />
                </div>
              </div>

              <div className="min-w-0 flex-1 pt-2 sm:pt-0">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-[10px] uppercase tracking-[0.3em] text-primary-glow font-medium">
                    {pick("Entrenador certificado", "Certified coach")}
                  </span>
                  {userData?.coach?.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-success/15 text-success border border-success/30 px-2 py-0.5 text-[10px] font-medium">
                      <BadgeCheck className="h-3 w-3" /> {pick("Verificado", "Verified")}
                    </span>
                  )}
                </div>
                <h2 className="font-display text-3xl sm:text-5xl leading-none truncate">
                  {userData?.firstName} {userData?.lastName}
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-muted-foreground italic max-w-2xl">
                  “
                  {userData?.coach?.bio ||
                    pick(
                      "Entrena con propósito. Progresa sin excusas.",
                      "Train with purpose. Progress without excuses.",
                    )}
                  ”
                </p>
              </div>

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                {edition ? (
                  <Button variant="glass" onClick={() => setEdition(false)}>
                    <Pencil className="h-4 w-4 text-primary-glow" />{" "}
                    {pick("Editar marca", "Edit brand")}
                  </Button>
                ) : (
                  <Button variant="outline" onClick={handleCancel}>
                    <X className="h-4 w-4" /> {t("common.cancel")}
                  </Button>
                )}
                <Button variant="hero" asChild>
                  <Link to="/clients">
                    <Users className="h-4 w-4" /> {pick("Mis alumnos", "My clients")}
                  </Link>
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-3 mt-8">
              <Stat
                label={pick("Alumnos", "Clients")}
                value={`${userData?.coach?.activeStudents ?? userData?.coach?.totalStudents ?? userData?.coach?.studentsCount ?? 0}`}
              />
              <Stat
                label={pick("Rutinas", "Routines")}
                value={`${userData?.coach?.totalRoutinesCreated ?? userData?.coach?.routinesCount ?? 0}`}
              />
              <Stat
                label={pick("Valoración", "Rating")}
                value={
                  typeof userData?.coach?.averageRating === "number" &&
                  userData.coach.averageRating > 0
                    ? userData.coach.averageRating.toFixed(1)
                    : typeof userData?.coach?.rating === "number" && userData.coach.rating > 0
                      ? userData.coach.rating.toFixed(1)
                      : "N/A"
                }
              />
              <Stat
                label={pick("Experiencia", "Experience")}
                value={`${userData?.coach?.experienceYears ?? 0} ${
                  (userData?.coach?.experienceYears ?? 0) === 1
                    ? pick("año", "year")
                    : pick("años", "years")
                }`}
              />
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        {isStudent && (
          <Card className="lg:col-span-1 bg-gradient-hero border-border p-6 text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-mesh opacity-50" />
            <div className="relative">
              <div
                className="relative group/avatar cursor-pointer mx-auto w-28 h-28"
                onClick={() => avatarInputRef.current?.click()}
                title={pick("Cambiar foto de perfil", "Change profile photo")}
              >
                <div className="h-28 w-28 rounded-full bg-card/80 backdrop-blur-md border border-border/60 mx-auto flex items-center justify-center font-display text-5xl shadow-elevated overflow-hidden relative ring-4 ring-background">
                  <StorageImage
                    src={currentProfileUrl}
                    storageKey={currentProfileKey}
                    alt={userData?.firstName || t("common.user")}
                    className="w-full h-full object-cover"
                    containerClassName="w-full h-full flex items-center justify-center bg-transparent"
                    fallback={
                      <div className="w-full h-full bg-gradient-primary flex items-center justify-center shadow-glow">
                        <span className="text-primary-foreground font-display text-5xl">
                          {userData?.firstName?.charAt(0) || "U"}
                        </span>
                      </div>
                    }
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/avatar:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 text-white z-10">
                    <Camera className="h-6 w-6 text-primary-glow" />
                    <span className="text-[10px] uppercase tracking-wider font-semibold">
                      {pick("Cambiar", "Change")}
                    </span>
                  </div>
                </div>
                <div className="absolute bottom-0 right-0 h-8 w-8 rounded-full bg-card border border-border flex items-center justify-center shadow-md group-hover/avatar:scale-110 transition-transform z-20">
                  <Camera className="h-4 w-4 text-primary-glow" />
                </div>
              </div>

              <h2 className="font-display text-3xl mt-4">{userData?.firstName}</h2>

              <div className="grid grid-cols-2 gap-2 mt-6 text-center">
                <Stat label={pick("Edad", "Age")} value={`${userData?.age ?? "-"}`} />
                <Stat label={pick("Peso", "Weight")} value={`${userData?.student?.weight ?? "-"} kg`} />
              </div>
              {edition && (
                <Button variant="glass" className="mt-6 w-full" onClick={() => setEdition(false)}>
                  <Pencil className="h-4 w-4" /> {t("common.edit")}
                </Button>
              )}
            </div>
          </Card>
        )}

        {isStudent && (
          <Card className="lg:col-span-2 bg-gradient-card border-border p-6">
            <h3 className="font-display text-2xl mb-5">{pick("Datos básicos", "Basic info")}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field
                name="weight"
                key="f-weight"
                label={pick("Peso (kg)", "Weight (kg)")}
                onChange={handleInputChange}
                value={`${userData?.student?.weight ?? ""}`}
                disabled={edition}
                type="number"
              />
              <Field
                name="height"
                key="f-height"
                label={pick("Altura (cm)", "Height (cm)")}
                onChange={handleInputChange}
                value={`${userData?.student?.height ?? ""}`}
                disabled={edition}
                type="number"
              />
              <Field
                key="f-fatPercentage"
                label={pick("% de grasa", "Body fat %")}
                name="bodyFatPercentage"
                onChange={handleInputChange}
                value={`${userData?.student?.bodyFatPercentage ?? ""}`}
                disabled={edition}
                type="number"
              />
              <Field
                name="activityLevel"
                key="f-activityLevel"
                label={pick("Nivel de actividad", "Activity level")}
                onChange={handleInputChange}
                value={userData?.student?.activityLevel ?? ""}
                disabled={edition}
              />
              <Field
                name="medicalConditions"
                key="f-medicalConditions"
                label={pick("Condiciones médicas", "Medical conditions")}
                onChange={handleInputChange}
                value={userData?.student?.medicalConditions ?? ""}
                disabled={edition}
              />
              <Field
                name="allergies"
                key="f-allergies"
                label={pick("Alergias", "Allergies")}
                onChange={handleInputChange}
                value={userData?.student?.allergies ?? ""}
                disabled={edition}
              />
              <Field
                name="fitnessExperience"
                key="f-fitnessExperience"
                label={pick("Experiencia", "Experience")}
                onChange={handleInputChange}
                value={userData?.student?.fitnessExperience ?? ""}
                disabled={true}
              />
              <Field
                name="generalNotes"
                key="f-generalNotes"
                label={pick("Notas", "Notes")}
                onChange={handleInputChange}
                value={userData?.student?.generalNotes ?? ""}
                disabled={true}
              />
            </div>
          </Card>
        )}

        {isStudent && (
          <Card className="lg:col-span-2 bg-gradient-card border-border p-6">
            <h3 className="font-display text-2xl mb-5">{pick("Objetivos", "Goals")}</h3>
            <RadioGroup
              value={userData?.student?.fitnessGoal as Goal}
              onValueChange={(v) => {
                setGoal(v as Goal);
                handleRadioOnChange(v as Goal);
              }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {(Object.keys(goalLabels) as Goal[]).map((g) => {
                return (
                  <div
                    key={g}
                    className={`flex items-center gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                      (userData?.student?.fitnessGoal || goal) === g
                        ? "bg-gradient-primary border-primary-glow shadow-glow text-primary-foreground"
                        : "bg-background/40 border-border hover:border-primary/50"
                    }`}
                  >
                    <RadioGroupItem
                      value={g}
                      id={g}
                      className="border-current"
                      disabled={edition}
                    />
                    <span className="font-medium">{getGoalLabel(g, locale)}</span>
                  </div>
                );
              })}
            </RadioGroup>
          </Card>
        )}

        {!isStudent && (
          <Card className="lg:col-span-2 bg-gradient-card border-border p-6 relative">
            <div className="flex items-center justify-between mb-5">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-primary-glow" />
                <h3 className="font-display text-2xl">{pick("Sobre mi marca", "About my brand")}</h3>
              </div>
              {!edition && (
                <span className="text-xs text-primary-glow font-medium bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-full">
                  {pick("Editando información", "Editing info")}
                </span>
              )}
            </div>

            {edition ? (
              <div className="space-y-5">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-1 font-semibold">
                    {pick("Eslogan / Biografía", "Tagline / Bio")}
                  </p>
                  <p className="text-lg font-display text-foreground/90">
                    {userData?.coach?.bio ? (
                      `“${userData.coach.bio}”`
                    ) : (
                      <span className="text-muted-foreground italic text-sm">
                        {pick("Sin eslogan o biografía registrada.", "No tagline or bio added yet.")}
                      </span>
                    )}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground mb-2 font-semibold">
                    {pick("Certificaciones", "Certifications")}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(() => {
                      const certs = userData?.coach?.certifications
                        ? userData.coach.certifications
                            .split(",")
                            .map((c) => c.trim())
                            .filter((c) => c.length > 0)
                        : [];

                      if (certs.length === 0) {
                        return (
                          <span className="text-xs text-muted-foreground italic">
                            {pick("Sin certificaciones registradas.", "No certifications added yet.")}
                          </span>
                        );
                      }

                      return certs.map((c, idx) => (
                        <span
                          key={`${c}-${idx}`}
                          className="rounded-full border border-border bg-background/50 px-3.5 py-1 text-xs text-foreground/80 shadow-sm"
                        >
                          {c}
                        </span>
                      ));
                    })()}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <Stat
                    label={pick("Sesiones/semana", "Sessions/week")}
                    value={`${userData?.coach?.sessionsPerWeek ?? userData?.coach?.totalRoutinesCreated ?? 0}`}
                  />
                  <Stat
                    label={pick("Retención", "Retention")}
                    value={`${
                      typeof userData?.coach?.retentionRate === "number"
                        ? userData.coach.retentionRate
                        : userData?.coach?.totalStudents && userData.coach.totalStudents > 0
                          ? Math.round(
                              ((userData.coach.activeStudents ?? userData.coach.totalStudents) /
                                userData.coach.totalStudents) *
                                100,
                            )
                          : 100
                    }%`}
                  />
                  <Stat
                    label={pick("Racha media", "Avg. streak")}
                    value={`${userData?.coach?.averageStreak ?? 0}d`}
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-xs uppercase tracking-widest text-muted-foreground font-semibold block mb-1.5">
                    {pick("Eslogan / Biografía", "Tagline / Bio")}
                  </label>
                  <Textarea
                    name="bio"
                    value={userData?.coach?.bio || ""}
                    onChange={handleInputChange}
                    placeholder={pick(
                      "Ej: Entrena con propósito. Progresa sin excusas.",
                      "e.g. Train with purpose. Progress without excuses.",
                    )}
                    rows={3}
                    className="bg-background/50 border-border focus:border-primary resize-none"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {pick(
                      "Describe tu filosofía o presentación profesional brevemente.",
                      "Briefly describe your coaching philosophy or bio.",
                    )}
                  </p>
                </div>

                <div>
                  <label className="text-xs uppercase tracking-widest text-muted-foreground font-semibold block mb-1.5">
                    {pick("Certificaciones", "Certifications")}
                  </label>
                  <Input
                    name="certifications"
                    value={userData?.coach?.certifications || ""}
                    onChange={handleInputChange}
                    placeholder={pick(
                      "Personal Trainer, Nutrición deportiva, Crossfit L1",
                      "Personal Trainer, Sports Nutrition, CrossFit L1",
                    )}
                    className="bg-background/50 border-border focus:border-primary"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {pick(
                      "Ingresa tus títulos o acreditaciones separados por comas.",
                      "Enter your credentials separated by commas.",
                    )}
                  </p>

                  {userData?.coach?.certifications && (
                    <div className="mt-2.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground block mb-1.5">
                        {pick("Vista previa de etiquetas:", "Tags preview:")}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {userData.coach.certifications
                          .split(",")
                          .filter((c) => c.trim().length > 0)
                          .map((c, i) => (
                            <span
                              key={i}
                              className="rounded-full border border-primary/30 bg-primary/10 text-primary-glow px-2.5 py-0.5 text-xs font-medium"
                            >
                              {c.trim()}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs uppercase tracking-widest text-muted-foreground font-semibold block mb-1.5">
                    {pick("Años de experiencia", "Years of experience")}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    max="60"
                    name="experienceYears"
                    value={userData?.coach?.experienceYears ?? 0}
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      setUserData((prev) =>
                        prev
                          ? {
                              ...prev,
                              coach: {
                                ...prev.coach,
                                experienceYears: isNaN(val) ? 0 : val,
                              },
                            }
                          : prev,
                      );
                    }}
                    placeholder={pick("Ej: 5", "e.g. 5")}
                    className="bg-background/50 border-border focus:border-primary w-full sm:w-36"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">
                    {pick(
                      "Años de trayectoria ejerciendo como entrenador.",
                      "Years of experience working as a coach.",
                    )}
                  </p>
                </div>
              </div>
            )}
          </Card>
        )}

        {!isStudent && (
          <Card className="lg:col-span-1 bg-gradient-hero border-border p-6 flex flex-col items-center text-center relative overflow-hidden">
            <div className="absolute inset-0 bg-gradient-mesh opacity-40" />
            <div className="relative flex flex-col items-center w-full">
              <div className="flex items-center gap-2 mb-4">
                <QrCode className="h-5 w-5 text-primary-glow" />
                <h3 className="font-display text-2xl">{pick("Código de acceso", "Access code")}</h3>
              </div>
              {QrBase64 ? (
                <img
                  src={`data:image/png;base64,${QrBase64}`}
                  alt={pick("Código QR del entrenador", "Coach QR code")}
                  className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl border border-border bg-background p-2 shadow-elevated transition-transform hover:scale-105"
                />
              ) : (
                <div className="w-48 h-48 sm:w-52 sm:h-52 rounded-xl bg-background/40 border border-border animate-pulse flex items-center justify-center text-sm text-muted-foreground">
                  {pick("Generando QR…", "Generating QR…")}
                </div>
              )}
              <p className="mt-3 text-xs sm:text-sm text-muted-foreground max-w-xs">
                {pick(
                  "Muéstrale el QR a tus alumnos o comparte el enlace directo para que se unan a tu equipo.",
                  "Show this QR code to your clients or share the direct invite link so they can join your team.",
                )}
              </p>

              <div className="w-full mt-4 pt-4 border-t border-border/60">
                <Button
                  type="button"
                  variant={isCopied ? "default" : "glass"}
                  className={`w-full gap-2 transition-all duration-300 ${
                    isCopied
                      ? "bg-success hover:bg-success text-white border-success/50"
                      : "hover:border-primary/50"
                  }`}
                  onClick={handleShareLink}
                >
                  {isCopied ? (
                    <>
                      <Check className="h-4 w-4 text-white" />
                      <span>{pick("¡Enlace copiado!", "Link copied!")}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4 text-primary-glow" />
                      <span>{pick("Copiar enlace de registro", "Copy invite link")}</span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {!edition && (
          <div className="lg:col-span-3 flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-2">
            <Button
              variant="ghost"
              className="w-full sm:w-auto"
              onClick={handleCancel}
              disabled={isLoading}
            >
              {t("common.cancel")}
            </Button>
            <Button
              variant="hero"
              size="lg"
              className="w-full sm:w-auto gap-2"
              onClick={handleSaveUser}
              disabled={isLoading}
            >
              <CheckCircle2 className="h-4 w-4" /> {t("common.saveChanges")}
            </Button>
          </div>
        )}

        {/* Language Preference Card */}
        {isOwnProfile && (
          <Card className="lg:col-span-3 border-border bg-card/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <Globe className="h-4 w-4 shrink-0" />
                <span>{pick("Idioma de la aplicación", "Application language")}</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {pick(
                  "Elige tu idioma preferido. Se sincronizará automáticamente con tu cuenta y notificaciones.",
                  "Choose your preferred language. It syncs automatically with your account and notifications.",
                )}
              </p>
            </div>
            <LanguageSwitcher
              variant="pill"
              onChange={(next) => {
                const langName = next === "en" ? t("common.languageEnglish") : t("common.languageSpanish");
                notify.success(
                  t("common.languageUpdated"),
                  t("common.languageUpdatedDesc", { language: langName }),
                );
              }}
            />
          </Card>
        )}

        {/* Support / Bug & Suggestion Section */}
        {isOwnProfile && (
          <Card className="lg:col-span-3 border-primary/30 bg-card/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-primary font-semibold text-sm">
                <Bug className="h-4 w-4 shrink-0" />
                <span>{pick("Soporte, bugs y sugerencias", "Support, bugs & feedback")}</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {pick(
                  "¿Encontraste un problema o tienes una idea para mejorar PyrosFit? Envíanos un ticket directamente desde tu cuenta.",
                  "Found an issue or have an idea to improve PyrosFit? Send us a ticket directly from your account.",
                )}
              </p>
            </div>
            <Link
              to="/support"
              search={{ mode: "ticket" }}
              className="w-full sm:w-auto shrink-0"
            >
              <Button
                type="button"
                variant="hero"
                disabled={isLoading || isDeletingAccount}
                className="w-full sm:w-auto gap-2 cursor-pointer"
              >
                <Bug className="h-4 w-4" />
                <span>{pick("Reportar bug o sugerencia", "Report bug or suggestion")}</span>
              </Button>
            </Link>
          </Card>
        )}

        {/* Account Deletion Section */}
        {isOwnProfile && (
          <Card className="lg:col-span-3 border-destructive/30 bg-card/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-destructive font-semibold text-sm">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{pick("Zona de peligro", "Danger zone")}</span>
              </div>
              <p className="text-xs sm:text-sm text-muted-foreground">
                {pick(
                  "Si das de baja tu cuenta, todos tus datos, entrenamientos y progreso serán eliminados de forma permanente.",
                  "If you delete your account, all your data, workouts, and progress will be permanently removed.",
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setIsDeleteDialogOpen(true)}
              disabled={isLoading || isDeletingAccount}
              className="w-full sm:w-auto gap-2 shrink-0 cursor-pointer"
            >
              <Trash2 className="h-4 w-4" />
              <span>{pick("Dar de baja mi cuenta", "Delete my account")}</span>
            </Button>
          </Card>
        )}
      </div>

      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent className="border-border bg-card">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangle className="h-5 w-5" />
              <span>
                {pick(
                  "¿Estás seguro de que deseas darte de baja?",
                  "Are you sure you want to delete your account?",
                )}
              </span>
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pick(
                "Esta acción es irreversible. Si confirmas, tu cuenta y todos tus datos personales, rutinas e historial serán borrados permanentemente y no podrás volver a ingresar.",
                "This action is irreversible. If you confirm, your account and all personal data, routines, and history will be permanently deleted and you will not be able to sign in again.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="cursor-pointer">{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDeleteAccount}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 cursor-pointer"
            >
              {pick("Sí, dar de baja", "Yes, delete account")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {(isLoading || isDeletingAccount) && (
        <SpinnerOverlay
          label={isDeletingAccount ? pick("Dando de baja…", "Deleting account…") : t("common.saving")}
        />
      )}
    </AppShell>
  );
}
