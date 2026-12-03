import { createFileRoute, Link, redirect, useParams } from "@tanstack/react-router";
import { useState, useMemo, useRef } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchableSelect } from "@/components/ui/searchable-select";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  Plus,
  Trash2,
  Eye,
  Dumbbell,
  Calendar,
  ChevronRight,
  X,
  Save,
  Layers,
  Repeat,
  RefreshCw,
  Sparkles,
  CheckCircle2,
  UserCog,
  Loader2,
  Copy,
  CopyPlus,
  ClipboardPaste,
  Link2,
  Pencil,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { notify } from "@/components/NotificationCenter";
import { AppShell } from "@/components/AppShell";
import { getStudentById } from "@/services/student.service";
import { getUser } from "@/services/user.service";
import { StorageImage } from "@/components/StorageImage";
import { StudentClinicalOverview } from "@/components/students/StudentClinicalOverview";
import { ExerciseVideoSelector } from "@/components/exercises/ExerciseVideoSelector";
import { RestTimeInput } from "@/components/exercises/RestTimeInput";
import { WeightInput } from "@/components/exercises/WeightInput";
import { formatWeightWithEquivalent } from "@/utils/weightFormat";
import {
  getPresignedVideoUrl,
  uploadFileToPresignedUrl,
  getFileContentType,
} from "@/services/storage.service";
import { Student } from "@/types/user";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  deleteDailyStudentExercises,
  deleteDailyExercisesSets,
  deleteExercise,
  getDailyStudentExercisesByStudentIdAndDate,
  getExercise,
  getExerciseByMuscleGroupId,
  getMuscleGroups,
  postDailyExercisesSets,
  postDailyStudentExercises,
  postExercise,
  updateDailyStudentsExercises,
} from "@/services/routine.service";
import { useAuthStore } from "@/store/authStore";
import {
  DailyExerciseSetsDto,
  DailyStudentExerciseDto,
  ExerciseDto,
  GetDailyExerciseSetsDto,
  GetDailyStudentExerciseDto,
  GetMuscleGroupDto,
  UpdateDailyStudentExerciseDto,
} from "@/dtos/exerciseDto";
import {
  DailyExerciseSets,
  DailyExerciseSetsForm,
  Exercise,
  ExerciseForm,
  ExerciseSelect,
  MuscleGroupSelect,
  NewExercise,
} from "@/types/exercises";
import { determineDate } from "@/utils/determineDate";
import DatePicker from "@/components/DatePicker";
import { SpinnerOverlay } from "@/components/Spinner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { exercisesMapper } from "@/mappers/exercises";
import { getGoalLabel } from "@/types/goals";
import { addDays, format, isAfter, isEqual } from "date-fns";
import {
  filterExercisesForUser,
  formatExerciseDescriptionWithStudentId,
  getNextAvailableSuperSetTag,
  isUserIndependent,
  isVariantExercise,
  resolveCoachIdForExerciseQuery,
} from "@/utils/exerciseFilter";
import { pickLocale, useTranslation } from "@/i18n";

const emptySet = (): DailyExerciseSetsForm => ({
  id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  setNumber: "",
  targetReps: "",
  targetWeight: "",
  restTime: "",
  isAchieved: false,
});

export const Route = createFileRoute("/clients/$studentId/")({
  head: () => ({
    meta: [
      { title: pickLocale("Rutinas del cliente — PyrosFit", "Client Routines — PyrosFit") },
      {
        name: "description",
        content: pickLocale("Gestiona las rutinas del cliente.", "Manage client routines."),
      },
    ],
  }),
  loader: async ({ params }) => {
    try {
      const studentResponse = await getStudentById(Number(params.studentId));
      const [userResponse, dailyExercises, muscleGroups] = await Promise.all([
        getUser(studentResponse.userId),
        getDailyStudentExercisesByStudentIdAndDate(
          Number(params.studentId),
          format(new Date(), "yyyy-MM-dd"),
        ),
        getMuscleGroups(),
      ]);

      const client = {
        name: `${userResponse.firstName} ${userResponse.lastName}`,
        goal: studentResponse.fitnessGoal || "—",
        plan: userResponse.planType || "basic",
        userId: studentResponse.userId,
        profilePictureKey: userResponse.profilePictureKey || null,
        avatarUrl:
          userResponse.profilePictureUrl ||
          (studentResponse.userId
            ? `https://api.pyrosfit.com/api/Storage/users/${studentResponse.userId}/profile`
            : null),
      };

      const muscleGroupsMapped: MuscleGroupSelect[] = muscleGroups.map((m: GetMuscleGroupDto) => ({
        id: m.id,
        name: m.name,
      }));

      const completeExercisesMapped: Exercise[] = exercisesMapper(
        dailyExercises,
        muscleGroupsMapped,
      );

      return {
        studentId: params.studentId,
        client,
        student: studentResponse as Student,
        completeExercisesMapped,
        muscleGroupsMapped,
      };
    } catch (error) {
      console.error("Error fetching client data:", error);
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
  component: ClientRoutinesPage,
});

function ClientRoutinesPage() {
  const { user } = useAuthStore();
  const { t, pick, locale } = useTranslation();
  const {
    studentId,
    client,
    student,
    completeExercisesMapped,
    muscleGroupsMapped: muscleGroups,
  } = Route.useLoaderData();

  // Get States
  const [routines, setRoutines] = useState<Exercise[]>(completeExercisesMapped);
  const [exercises, setExercises] = useState<ExerciseSelect[]>([]);
  const [pendingDelete, setPendingDelete] = useState<Exercise | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(new Date());
  const [selectedDateSearch, setSelectedDateSearch] = useState<Date | undefined>(new Date());
  const [getExerciseSetForm, setGetExerciseSetRoutineForm] = useState<DailyExerciseSets[]>([]);
  // const [isLoading, setIsLoading] = useState(false);

  // new exercise
  const [pendingExercises, setPendingExercises] = useState<NewExercise[]>([]);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [saved, setSaved] = useState<boolean>(false);
  const [showNewExerciseDialog, setShowNewExerciseDialog] = useState<boolean>(false);
  const [newExerciseForm, setNewExerciseForm] = useState<NewExercise & { description?: string }>({
    name: "",
    muscleGroupId: 0,
    videoUrl: "",
    description: "",
  });
  const [newExerciseVideoMode, setNewExerciseVideoMode] = useState<"url" | "upload">("url");
  const [selectedExerciseVideoFile, setSelectedExerciseVideoFile] = useState<File | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);

  // show form states
  const [showForm, setShowForm] = useState<boolean>(false);
  const [getShowForm, setGetShowForm] = useState<number | string>("");
  // Post state
  const [savedRoutine, setSavedRoutine] = useState<boolean>(false);
  const isSavingRoutineRef = useRef<boolean>(false);
  const newRoutineDraftRef = useRef<{
    routineForm: ExerciseForm;
    isSuperSet: boolean;
    selectedSuperSetTag: string;
    combinedRestTime: string;
    selectedDate: Date | undefined;
  } | null>(null);
  const [routineForm, setRoutineForm] = useState<ExerciseForm>({
    dailyStudentExerciseId: 0,
    exerciseId: 0,
    exerciseName: "",
    muscleGroupId: 0,
    muscleGroupName: "",
    description: "",
    coachNotes: "",
    scheduledDate: format(new Date(), "yyyy-MM-dd"),
    dailyExerciseSets: [emptySet()],
  });
  // update state
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [setsLength, setSetsLength] = useState<number>(0);
  const [copiedSet, setCopiedSet] = useState<DailyExerciseSetsForm | null>(null);

  // Serie Combinada (Superserie)
  const [isSuperSet, setIsSuperSet] = useState<boolean>(false);
  const [selectedSuperSetTag, setSelectedSuperSetTag] = useState<string>("A");
  const [combinedRestTime, setCombinedRestTime] = useState<string>("90");

  const selectedDateStr = format(selectedDate || new Date(), "yyyy-MM-dd");

  // Ejercicios combinados en la fecha seleccionada (excluyendo el ejercicio actual si estamos editando)
  const supersetExercisesOnDate = useMemo(() => {
    return routines.filter((r) => {
      const rDate = r.scheduledDate?.includes("T")
        ? r.scheduledDate.split("T")[0]
        : r.scheduledDate;
      if (isUpdating && r.dailyExerciseId === routineForm.dailyStudentExerciseId) return false;
      return !!r.superSetTag && rDate === selectedDateStr;
    });
  }, [routines, selectedDateStr, isUpdating, routineForm.dailyStudentExerciseId]);

  // Agrupados por superSetTag (ej. "A", "B")
  const existingSuperSetsByTag = useMemo(() => {
    const map: Record<string, Exercise[]> = {};
    for (const r of supersetExercisesOnDate) {
      const tag = (r.superSetTag || "").trim().toUpperCase();
      if (!tag) continue;
      if (!map[tag]) map[tag] = [];
      map[tag].push(r);
    }
    Object.keys(map).forEach((tag) => {
      map[tag].sort((a, b) => (Number(a.superSetOrder) || 1) - (Number(b.superSetOrder) || 1));
    });
    return map;
  }, [supersetExercisesOnDate]);

  const existingTags = useMemo(() => {
    return Object.keys(existingSuperSetsByTag).sort();
  }, [existingSuperSetsByTag]);

  const nextAvailableTag = useMemo(() => {
    return getNextAvailableSuperSetTag(existingTags);
  }, [existingTags]);

  const effectiveTag = useMemo(() => {
    if (!isSuperSet) return "";
    return (selectedSuperSetTag || existingTags[0] || "A").trim().toUpperCase();
  }, [isSuperSet, selectedSuperSetTag, existingTags]);

  const currentTagExercises = useMemo(() => {
    return existingSuperSetsByTag[effectiveTag] || [];
  }, [existingSuperSetsByTag, effectiveTag]);

  const hasExistingInSelectedTag = currentTagExercises.length > 0;
  const firstExerciseInSelectedTag = hasExistingInSelectedTag ? currentTagExercises[0] : null;
  const establishedRestInSelectedTag =
    firstExerciseInSelectedTag?.dailyExerciseSets?.[0]?.restTime || "90";

  const effectiveOrder = hasExistingInSelectedTag ? currentTagExercises.length + 1 : 1;
  const effectiveRestTime = hasExistingInSelectedTag
    ? establishedRestInSelectedTag
    : combinedRestTime;

  const handleToggleSuperSet = () => {
    const nextState = !isSuperSet;
    setIsSuperSet(nextState);
    if (nextState) {
      const targetTag = selectedSuperSetTag || existingTags[0] || "A";
      setSelectedSuperSetTag(targetTag);
      const tagExercises = existingSuperSetsByTag[targetTag] || [];
      const restToApply =
        tagExercises.length > 0
          ? tagExercises[0]?.dailyExerciseSets?.[0]?.restTime || "90"
          : combinedRestTime;
      setRoutineForm((prev) => ({
        ...prev,
        dailyExerciseSets: prev.dailyExerciseSets.map((s) => ({
          ...s,
          restTime: restToApply,
        })),
      }));
    }
  };

  const handleSelectSuperSetTag = (tag: string) => {
    const cleanTag = tag.trim().toUpperCase();
    setSelectedSuperSetTag(cleanTag);
    const tagExercises = existingSuperSetsByTag[cleanTag] || [];
    const restToApply =
      tagExercises.length > 0
        ? tagExercises[0]?.dailyExerciseSets?.[0]?.restTime || "90"
        : combinedRestTime;
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: prev.dailyExerciseSets.map((s) => ({
        ...s,
        restTime: restToApply,
      })),
    }));
  };

  const handleCombinedRestTimeChange = (newRest: string) => {
    setCombinedRestTime(newRest);
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: prev.dailyExerciseSets.map((s) => ({
        ...s,
        restTime: newRest,
      })),
    }));
  };

  const resetForm = () => {
    setRoutineForm({
      dailyStudentExerciseId: 0,
      exerciseId: 0,
      exerciseName: "",
      muscleGroupId: 0,
      muscleGroupName: "",
      description: "",
      coachNotes: "",
      scheduledDate: format(new Date(), "yyyy-MM-dd"),
      dailyExerciseSets: [emptySet()],
    });
    setSelectedDate(new Date());
    setCopiedSet(null);
    setIsSuperSet(false);
    setSelectedSuperSetTag("A");
    setCombinedRestTime("90");
    setIsUpdating(false);
  };

  const newExerciseFormReset = () => {
    setNewExerciseForm({
      name: "",
      muscleGroupId: 0,
      videoUrl: "",
      description: "",
    });
    setSelectedExerciseVideoFile(null);
    setNewExerciseVideoMode("url");
    setVideoUploadProgress(0);
    setIsUploadingVideo(false);
  };

  const updateSet = (id: string, patch: Partial<DailyExerciseSets | DailyExerciseSetsForm>) => {
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: prev.dailyExerciseSets.map((item) =>
        String(item.id) === String(id) ? { ...item, ...patch } : item,
      ),
    }));
  };

  const addSet = () => {
    const defaultRest = isSuperSet ? effectiveRestTime : "90";
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: [{ ...emptySet() }, ...prev.dailyExerciseSets],
    }));
  };

  const copySet = (set: DailyExerciseSetsForm | DailyExerciseSets) => {
    setCopiedSet({
      id: `copy-${Date.now()}`,
      setNumber: "",
      targetReps: String(set.targetReps || ""),
      targetWeight: String(set.targetWeight || ""),
      restTime: String(set.restTime || ""),
      isAchieved: false,
    });
    notify.success(
      pick("Serie copiada", "Set copied"),
      `${set.targetReps || "0"} reps • ${formatWeightWithEquivalent(set.targetWeight)}`,
    );
  };

  const duplicateSet = (set: DailyExerciseSetsForm | DailyExerciseSets) => {
    const newSet: DailyExerciseSetsForm = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      setNumber: "",
      targetReps: String(set.targetReps || ""),
      targetWeight: String(set.targetWeight || ""),
      restTime: String(set.restTime || ""),
      isAchieved: false,
    };
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: [newSet, ...prev.dailyExerciseSets],
    }));
    notify.created(
      pick("Serie duplicada", "Set duplicated"),
      pick("Se añadió una copia arriba", "Added a copy at the top"),
    );
  };

  const pasteSet = () => {
    if (!copiedSet) return;
    const newSet: DailyExerciseSetsForm = {
      id: `ex-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      setNumber: "",
      targetReps: copiedSet.targetReps,
      targetWeight: copiedSet.targetWeight,
      restTime: copiedSet.restTime,
      isAchieved: false,
    };
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets: [newSet, ...prev.dailyExerciseSets],
    }));
    notify.created(
      pick("Serie pegada", "Set pasted"),
      pick("Se añadió la serie copiada arriba", "Added copied set at the top"),
    );
  };

  const removeSet = (id: string) =>
    setRoutineForm((prev) => ({
      ...prev,
      dailyExerciseSets:
        prev.dailyExerciseSets.length > 1
          ? prev.dailyExerciseSets.filter((s) => s.id !== id)
          : prev.dailyExerciseSets,
    }));

  const confirmDelete = async () => {
    if (!pendingDelete) return;

    try {
      await deleteDailyStudentExercises(Number(pendingDelete.dailyExerciseId));
      setRoutines((prev) =>
        prev.filter((r) => r.dailyExerciseId !== pendingDelete.dailyExerciseId),
      );
      notify.deleted(
        pick("Rutina eliminada", "Routine deleted"),
        pick(
          `${pendingDelete.exerciseName} se quitó de ${client.name}`,
          `${pendingDelete.exerciseName} was removed from ${client.name}`,
        ),
      );
    } catch (error) {
      console.error("Error al eliminar la rutina:", error);
      notify.error(
        t("common.error"),
        pick("Error al eliminar la rutina", "Error deleting routine"),
      );
    } finally {
      setPendingDelete(null);
    }
  };

  const handleInputChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement, HTMLTextAreaElement>,
    isNew: boolean = false,
  ) => {
    const { name, value } = e.target;

    if (isNew) {
      setNewExerciseForm((prev) => ({ ...prev, [name]: value }));
      return;
    }

    setRoutineForm((prev) => ({ ...prev, [name]: value }));
  };

  const fetchExercisesForMuscleGroup = async (muscleGroupId: number) => {
    try {
      const queryCoachId = resolveCoachIdForExerciseQuery(user);
      const rawExercises = await getExerciseByMuscleGroupId(muscleGroupId, queryCoachId);
      const visibleExercises = filterExercisesForUser(rawExercises, user, Number(studentId));
      setExercises(visibleExercises);
    } catch (error) {
      console.error("Error al obtener los ejercicios:", error);
      notify.error(
        t("common.error"),
        pick("Error al obtener los ejercicios", "Error loading exercises"),
      );
    }
  };

  const handleExercises = async (muscleGroupId: number, isNew: boolean = false) => {
    if (isNew) {
      setNewExerciseForm((prev) => ({ ...prev, muscleGroupId: muscleGroupId }));
      return;
    }

    setRoutineForm((prev) => ({ ...prev, muscleGroupId: muscleGroupId }));
    await fetchExercisesForMuscleGroup(muscleGroupId);
  };

  const hasDraftContent = useMemo(() => {
    return (
      routineForm.muscleGroupId !== 0 ||
      routineForm.exerciseId !== 0 ||
      Boolean(routineForm.coachNotes?.trim()) ||
      routineForm.dailyExerciseSets.length > 1 ||
      routineForm.dailyExerciseSets.some(
        (s) => Boolean(s.targetReps) || Boolean(s.targetWeight) || Boolean(s.restTime),
      )
    );
  }, [routineForm]);

  const restoreCreateDraftOrReset = () => {
    setIsUpdating(false);
    if (newRoutineDraftRef.current) {
      const draft = newRoutineDraftRef.current;
      setRoutineForm(draft.routineForm);
      setIsSuperSet(draft.isSuperSet);
      setSelectedSuperSetTag(draft.selectedSuperSetTag);
      setCombinedRestTime(draft.combinedRestTime);
      if (draft.selectedDate) {
        setSelectedDate(draft.selectedDate);
      }
      if (draft.routineForm.muscleGroupId) {
        fetchExercisesForMuscleGroup(draft.routineForm.muscleGroupId);
      }
      newRoutineDraftRef.current = null;
    } else {
      resetForm();
    }
  };

  const cancelOrCloseForm = () => {
    setShowForm(false);
    if (isUpdating) {
      restoreCreateDraftOrReset();
    }
  };

  const handleAdd = () => {
    if (isUpdating) {
      restoreCreateDraftOrReset();
      setShowForm(true);
      return;
    }
    setShowForm((s) => !s);
  };

  const handleSearchDatePickerDate = async (date: Date | undefined) => {
    if (!date) return;

    setSelectedDateSearch(date);

    try {
      const dateString = format(date, "yyyy-MM-dd");
      const updatedRoutines: GetDailyStudentExerciseDto[] =
        await getDailyStudentExercisesByStudentIdAndDate(Number(studentId), dateString);

      const completeExercisesMapped: Exercise[] = exercisesMapper(updatedRoutines, muscleGroups);
      setRoutines(completeExercisesMapped);
    } catch (error) {
      console.error("Error fetching routines by date:", error);
      notify.error(
        t("common.error"),
        pick(
          "Error al obtener las rutinas, intenta nuevamente",
          "Error loading routines, please try again",
        ),
      );
    }
  };

  const handleSaveNewExercise = async () => {
    setSaved(true);
    const name = newExerciseForm.name.trim();
    if (!name) {
      notify.error(t("exercises.missingNameTitle"), t("exercises.missingNameDesc"));
      setSaved(false);
      return;
    }
    if (!newExerciseForm.muscleGroupId) {
      notify.error(
        pick("Falta el grupo muscular", "Muscle group required"),
        pick(
          "Selecciona el grupo muscular para el ejercicio",
          "Select the muscle group for this exercise",
        ),
      );
      setSaved(false);
      return;
    }
    if (exercises.some((e) => e.name.toLowerCase() === name.toLowerCase())) {
      notify.error(
        pick("Ya existe", "Already exists"),
        pick("Ese ejercicio ya está en la lista", "This exercise is already in the list"),
      );
      setSaved(false);
      return;
    }

    try {
      let finalVideoKey = "";

      // 1. Si se seleccionó subir un archivo a Cloudflare R2
      if (newExerciseVideoMode === "upload" && selectedExerciseVideoFile) {
        setIsUploadingVideo(true);
        setVideoUploadProgress(0);

        const tempExerciseId = Math.floor(Date.now() % 100000000);
        const contentType = getFileContentType(selectedExerciseVideoFile);
        const presign = await getPresignedVideoUrl({
          trainerId: user?.coachId || 0,
          exerciseId: tempExerciseId,
          fileName: selectedExerciseVideoFile.name,
          contentType,
          expiresInSeconds: 600,
        });

        await uploadFileToPresignedUrl(
          presign.uploadUrl,
          selectedExerciseVideoFile,
          contentType,
          (percent) => setVideoUploadProgress(percent),
        );

        finalVideoKey = presign.key;
      } else if (newExerciseVideoMode === "url") {
        finalVideoKey = newExerciseForm.videoUrl?.trim() || "";
      }

      // 2. Persistir en backend
      const independent = isUserIndependent(user);
      const effectiveStudentId = user?.studentId ? Number(user.studentId) : Number(studentId);

      const userDesc = newExerciseForm.description?.trim() || "";
      let finalDescription = userDesc;
      if (independent && effectiveStudentId) {
        finalDescription = formatExerciseDescriptionWithStudentId(userDesc, effectiveStudentId);
      }

      const newExercise: ExerciseDto = {
        exercise: {
          coachId: independent ? null : user?.coachId || null,
          name: name,
          description: finalDescription,
          muscleGroupId: newExerciseForm.muscleGroupId!,
          videoKey: finalVideoKey || null,
          videoUrl: finalVideoKey || null,
          isCustom: true,
        },
      };

      await postExercise(newExercise);
      setPendingExercises([
        ...pendingExercises,
        {
          name: name,
          muscleGroupId: newExerciseForm.muscleGroupId!,
          videoUrl: finalVideoKey,
          videoKey: finalVideoKey,
        } as NewExercise,
      ]);

      newExerciseFormReset();
      notify.created(
        pick("Ejercicio guardado", "Exercise saved"),
        pick(
          "Pulsa el botón de refrescar para verlo en la lista",
          "Click the refresh button to see it in the list",
        ),
      );
      setShowNewExerciseDialog(false);
    } catch (error) {
      console.error("Error al crear el ejercicio:", error);
      notify.error(
        pick("Error al crear", "Error creating"),
        pick(
          "Ocurrió un error al crear el ejercicio. Intenta de nuevo.",
          "Could not create the exercise. Please try again.",
        ),
      );
    } finally {
      setSaved(false);
      setIsUploadingVideo(false);
    }
  };

  const handleRefreshExercises = async () => {
    if (refreshing) return;
    setRefreshing(true);

    try {
      const queryCoachId = resolveCoachIdForExerciseQuery(user);
      const rawExercises = await getExerciseByMuscleGroupId(
        routineForm.muscleGroupId,
        queryCoachId,
      );
      const visibleExercises = filterExercisesForUser(rawExercises, user, Number(studentId));
      setExercises(visibleExercises);
    } catch (error) {
      console.error("Error al refrescar:", error);
      notify.error(
        t("common.error"),
        pick("Error al refrescar, intenta de nuevo", "Error refreshing, please try again"),
      );
    } finally {
      setRefreshing(false);
    }
  };

  const handleEnableEdit = (routine: Exercise) => {
    if (!isUpdating) {
      newRoutineDraftRef.current = {
        routineForm: { ...routineForm },
        isSuperSet,
        selectedSuperSetTag,
        combinedRestTime,
        selectedDate,
      };
    }

    setRoutineForm({
      dailyStudentExerciseId: routine.dailyExerciseId,
      exerciseId: routine.exerciseId,
      exerciseName: routine.exerciseName,
      muscleGroupId: routine.muscleGroupId!,
      muscleGroupName: routine.muscleGroupName,
      description: routine.description,
      coachNotes: routine.coachNotes,
      scheduledDate: routine.scheduledDate,
      dailyExerciseSets: routine.dailyExerciseSets,
      superSetTag: routine.superSetTag ?? null,
      superSetOrder: routine.superSetOrder ?? null,
    });

    if (routine.muscleGroupId) {
      handleExercises(routine.muscleGroupId);
    }

    if (routine.superSetTag) {
      const tag = routine.superSetTag.trim().toUpperCase();
      setIsSuperSet(true);
      setSelectedSuperSetTag(tag);
      setCombinedRestTime(routine.dailyExerciseSets?.[0]?.restTime || "90");
    } else {
      setIsSuperSet(false);
      setSelectedSuperSetTag(existingTags[0] || "A");
      setCombinedRestTime("90");
    }

    setIsUpdating(true);
    setGetShowForm("");
    setShowForm(true);
  };

  const handleUpdateRoutine = async () => {
    if (isSavingRoutineRef.current || savedRoutine) return;

    const incomplete = routineForm.dailyExerciseSets.some(
      (e) => !e.targetReps || !e.targetWeight || !e.restTime,
    );
    if (incomplete) {
      notify.error(
        pick("Sets incompletos", "Incomplete sets"),
        pick("Completa los campos para cada serie", "Complete all fields for each set"),
      );
      return;
    }

    isSavingRoutineRef.current = true;
    setSavedRoutine(true);

    const superSetTagClean = isSuperSet ? effectiveTag : null;
    const superSetOrderClean = isSuperSet ? effectiveOrder : null;

    try {
      // 1. Eliminar sets que fueron removidos por el usuario en la interfaz
      const currentRoutine = routines.find(
        (r) => r.dailyExerciseId === routineForm.dailyStudentExerciseId,
      );
      const originalSetIds = (currentRoutine?.dailyExerciseSets || [])
        .map((s) => Number(s.id))
        .filter((id) => !Number.isNaN(id) && id > 0);
      const currentSetIds = routineForm.dailyExerciseSets
        .map((s) => Number(s.id))
        .filter((id) => !Number.isNaN(id) && id > 0);
      const deletedSetIds = originalSetIds.filter((id) => !currentSetIds.includes(id));

      if (deletedSetIds.length > 0) {
        await Promise.all(deletedSetIds.map((id) => deleteDailyExercisesSets(id)));
      }

      // 2. Mapear TODOS los sets (los existentes con su ID real y los nuevos/duplicados con id: 0)
      const setsPayload: DailyExerciseSetsDto[] = routineForm.dailyExerciseSets.map((s, index) => {
        const rawId = Number(s.id);
        const validId = !Number.isNaN(rawId) && rawId > 0 ? rawId : 0;
        return {
          id: validId,
          dailyStudentExerciseId: Number(routineForm.dailyStudentExerciseId),
          setNumber: Number(index + 1),
          targetReps: Number(s.targetReps),
          targetWeight: Number(s.targetWeight),
          restTime: String(s.restTime),
          actualReps:
            s.actualReps !== undefined && s.actualReps !== null ? Number(s.actualReps) : undefined,
          actualWeight:
            s.actualWeight !== undefined && s.actualWeight !== null
              ? Number(s.actualWeight)
              : undefined,
          isAchieved: Boolean(s.isAchieved),
        };
      });

      const dailyExerciseToUpdate: UpdateDailyStudentExerciseDto = {
        id: Number(routineForm.dailyStudentExerciseId),
        coachId: user!.coachId!,
        studentId: Number(studentId),
        exerciseId: routineForm.exerciseId,
        scheduledDate: routineForm.scheduledDate,
        superSetTag: superSetTagClean ?? undefined,
        superSetOrder: superSetOrderClean ?? undefined,
        dailyExerciseSets: setsPayload,
        exerciseName: routineForm.exerciseName,
        muscleGroupName: routineForm.muscleGroupName,
        coachNotes: routineForm.coachNotes,
      };

      const updatedDailyExercises = await updateDailyStudentsExercises(
        Number(routineForm.dailyStudentExerciseId),
        dailyExerciseToUpdate,
      );

      const finalSets = updatedDailyExercises?.dailyExerciseSets?.length
        ? updatedDailyExercises.dailyExerciseSets.map((s: any, idx: number) => ({
            id: Number(s.id),
            setNumber: String(s.setNumber || idx + 1),
            targetReps: String(s.targetReps),
            targetWeight: String(s.targetWeight),
            restTime: String(s.restTime || "90"),
            actualReps: Number(s.actualReps || 0),
            actualWeight: Number(s.actualWeight || 0),
            isAchieved: Boolean(s.isAchieved),
          }))
        : setsPayload.map((s, idx) => ({
            id: s.id || idx + 1,
            setNumber: String(s.setNumber),
            targetReps: String(s.targetReps),
            targetWeight: String(s.targetWeight),
            restTime: String(s.restTime),
            actualReps: Number(s.actualReps || 0),
            actualWeight: Number(s.actualWeight || 0),
            isAchieved: Boolean(s.isAchieved),
          }));

      setRoutines((prev) =>
        prev.map((r) =>
          r.dailyExerciseId === routineForm.dailyStudentExerciseId
            ? {
                ...r,
                exerciseId: routineForm.exerciseId,
                exerciseName: routineForm.exerciseName || r.exerciseName,
                muscleGroupName: routineForm.muscleGroupName || r.muscleGroupName,
                coachNotes: routineForm.coachNotes || r.coachNotes || "",
                dailyExerciseSets: finalSets,
                superSetTag: superSetTagClean,
                superSetOrder: superSetOrderClean,
              }
            : r,
        ),
      );

      notify.updated(
        t("exercises.updatedToast"),
        pick("La rutina se ha actualizado con éxito.", "The routine was updated successfully."),
      );
      restoreCreateDraftOrReset();
      setShowForm(false);
    } catch (error) {
      console.error("Error al actualizar la rutina:", error);
      notify.error(
        pick("Error al actualizar", "Error updating"),
        pick(
          "Ocurrió un error al actualizar la rutina. Intenta de nuevo.",
          "Could not update the routine. Please try again.",
        ),
      );
    } finally {
      isSavingRoutineRef.current = false;
      setSavedRoutine(false);
    }
  };

  const handleSaveRoutine = async () => {
    if (isSavingRoutineRef.current || savedRoutine) return;

    if (!routineForm.muscleGroupId) {
      notify.error(
        pick("Falta el grupo muscular", "Muscle group required"),
        pick("Selecciona grupo muscular", "Select a muscle group"),
      );
      return;
    }

    if (!routineForm.exerciseId) {
      notify.error(
        pick("Falta el ejercicio", "Exercise required"),
        pick("Selecciona ejercicio", "Select an exercise"),
      );
      return;
    }

    const incomplete = routineForm.dailyExerciseSets.some(
      (e) => !e.targetReps || !e.targetWeight || !e.restTime,
    );
    if (incomplete) {
      notify.error(
        pick("Sets incompletos", "Incomplete sets"),
        pick("Completa los campos para cada serie", "Complete all fields for each set"),
      );
      return;
    }

    isSavingRoutineRef.current = true;
    setSavedRoutine(true);

    const dailyExerciseSetsData: DailyExerciseSetsDto[] = routineForm.dailyExerciseSets.map(
      (set, index) => {
        return {
          id: 0,
          dailyStudentExerciseId: 0,
          setNumber: Number(index + 1),
          targetReps: Number(set.targetReps),
          targetWeight: Number(set.targetWeight),
          restTime: set.restTime,
          isAchieved: false,
        };
      },
    );

    const scheduledDateFormatted = format(selectedDate || new Date(), "yyyy-MM-dd");
    const superSetTagClean = isSuperSet ? effectiveTag : null;
    const superSetOrderClean = isSuperSet ? effectiveOrder : null;

    const dailyExerciseData: DailyStudentExerciseDto = {
      assign: {
        coachId: user!.coachId!,
        studentId: Number(studentId),
        exerciseId: routineForm.exerciseId,
        scheduledDate: scheduledDateFormatted,
        dailyExerciseSets: dailyExerciseSetsData,
        coachNotes: routineForm.coachNotes!,
        superSetTag: superSetTagClean ?? undefined,
        superSetOrder: superSetOrderClean ?? undefined,
      },
    };

    try {
      const exercisesResponse = await postDailyStudentExercises(dailyExerciseData);

      const exerciseExtraData = await getExercise(exercisesResponse.exerciseId);

      const completeDay = determineDate(exercisesResponse.scheduledDate).day;
      const shortDay = determineDate(exercisesResponse.scheduledDate).short;

      const newRoutine: Exercise = {
        exerciseId: exercisesResponse.exerciseId,
        coachId: exercisesResponse.coachId,
        dailyExerciseId: exercisesResponse.id,
        studentId: exercisesResponse.studentId,
        exerciseName: exerciseExtraData.name,
        muscleGroupName: exerciseExtraData.muscleGroup,
        coachNotes: exercisesResponse.coachNotes,
        studentNotes: exercisesResponse.studentNotes,
        isCompleted: exercisesResponse.isCompleted,
        scheduledDate: exercisesResponse.scheduledDate,
        day: completeDay,
        short: shortDay,
        superSetTag: exercisesResponse.superSetTag ?? superSetTagClean,
        superSetOrder: exercisesResponse.superSetOrder ?? superSetOrderClean,
        dailyExerciseSets: exercisesResponse.dailyExerciseSets.map(
          (set: GetDailyExerciseSetsDto) => set,
        ),
      };

      setRoutines((prev) => [newRoutine, ...prev]);

      notify.created(
        pick("Rutina creada", "Routine created"),
        pick(
          `${newRoutine.exerciseName} con ${routineForm.dailyExerciseSets.length} ${
            routineForm.dailyExerciseSets.length === 1 ? "serie" : "series"
          } para ${client.name}`,
          `${newRoutine.exerciseName} with ${routineForm.dailyExerciseSets.length} ${
            routineForm.dailyExerciseSets.length === 1 ? "set" : "sets"
          } for ${client.name}`,
        ),
      );
      newRoutineDraftRef.current = null;
      resetForm();
    } catch (error) {
      console.error("Error al guardar la rutina:", error);
      notify.error(
        t("exercises.saveErrorTitle"),
        pick(
          "Ocurrió un error al guardar la rutina. Intenta de nuevo.",
          "Could not save the routine. Please try again.",
        ),
      );
    } finally {
      isSavingRoutineRef.current = false;
      setSavedRoutine(false);
      setShowForm(false);
    }
  };

  const handleViewExerciseDetails = async (exercise: Exercise) => {
    setGetExerciseSetRoutineForm(exercise.dailyExerciseSets);
    setGetShowForm(exercise.dailyExerciseId);
  };

  return (
    <AppShell>
      <div className="min-h-screen bg-gradient-card text-foreground relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-mesh opacity-60 pointer-events-none" />
        <div className="relative max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10">
          <Link
            to="/clients"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" /> {pick("Volver a clientes", "Back to clients")}
          </Link>
          <div className="flex items-start justify-between gap-4 flex-wrap mb-8">
            <div className="flex items-center gap-4">
              <StorageImage
                src={client.avatarUrl}
                storageKey={client.profilePictureKey}
                alt={client.name}
                className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl object-cover"
                containerClassName="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl shrink-0 shadow-glow"
                fallback={
                  <div className="h-14 w-14 sm:h-16 sm:w-16 rounded-2xl bg-gradient-primary flex items-center justify-center font-display text-2xl text-primary-foreground shrink-0 shadow-glow">
                    {client.name.charAt(0)}
                  </div>
                }
              />
              <div>
                <p className="text-[10px] sm:text-xs uppercase tracking-[0.3em] text-primary-glow mb-1">
                  {t("common.client")}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl leading-tight">
                  {client.name}
                </h1>
                <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                  <Badge variant="secondary" className="uppercase text-[10px] tracking-widest">
                    {getGoalLabel(client.goal, locale)}
                  </Badge>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to="/clients/$studentId/edit"
                params={{ studentId }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-border bg-gradient-card text-xs font-medium text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors cursor-pointer"
                title={pick(
                  "Ajustar cliente y métricas del alumno",
                  "Adjust client and student metrics",
                )}
              >
                <UserCog className="h-4 w-4 text-primary-glow" />
                <span className="hidden sm:inline">{pick("Ajustar cliente", "Edit client")}</span>
              </Link>
              <Button
                onClick={handleAdd}
                className="bg-gradient-primary hover:opacity-90 shadow-glow cursor-pointer"
                size="lg"
              >
                <Plus className="h-4 w-4 mr-1" /> {pick("Añadir rutina", "Add routine")}
              </Button>
            </div>
          </div>

          <StudentClinicalOverview student={student} className="mb-6" />

          {showForm && (
            <Card className="relative z-20 bg-popover/95 backdrop-blur-xl border-primary/40 shadow-elevated p-5 sm:p-6 mb-6 animate-in fade-in slide-in-from-top-4 duration-300">
              <div className="flex items-start justify-between mb-4 gap-3">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.3em] text-primary-glow mb-1">
                    {isUpdating
                      ? pick("Modificar rutina", "Edit routine")
                      : pick("Nueva rutina", "New routine")}
                  </p>
                  <h2 className="font-display text-xl sm:text-2xl flex items-center gap-2">
                    <Dumbbell className="h-5 w-5 text-primary-glow" />
                    {isUpdating
                      ? pick("Actualizar rutina", "Update routine")
                      : pick("Crear rutina", "Create routine")}
                  </h2>
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={cancelOrCloseForm}
                  className="hover:bg-destructive/10 hover:text-destructive"
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="grid sm:grid-cols-2 gap-4 mb-5">
                <div>
                  <Label
                    className="text-[11px] uppercase tracking-widest text-muted-foreground"
                    htmlFor="muscleGroup"
                  >
                    {pick("Grupo Muscular", "Muscle Group")}
                  </Label>
                  <SearchableSelect
                    value={routineForm.muscleGroupId ? String(routineForm.muscleGroupId) : ""}
                    placeholder={pick("Selecciona el grupo muscular", "Select muscle group")}
                    options={muscleGroups.map((e) => ({ value: e.id.toString(), label: e.name }))}
                    onValueChange={(value) => {
                      handleExercises(Number(value));
                    }}
                    className="mt-1.5 bg-background/60 border-border focus:ring-primary/40 hover:text-white"
                  />
                </div>
                <div className="flex items-center justify-end gap-1.5">
                  <div className="w-[100%]">
                    <Label
                      className="text-[11px] uppercase tracking-widest text-muted-foreground"
                      htmlFor="exercise"
                    >
                      {pick("Ejercicio", "Exercise")}
                    </Label>
                    <SearchableSelect
                      value={routineForm.exerciseId ? String(routineForm.exerciseId) : ""}
                      placeholder={pick("Selecciona ejercicio", "Select exercise")}
                      options={exercises.map((e) => {
                        const variant = isVariantExercise(e);
                        return {
                          value: e.id.toString(),
                          label: e.name,
                          badge: variant ? t("exercises.tagVariant") : t("exercises.tagBase"),
                          badgeVariant: variant ? "variant" : "base",
                        };
                      })}
                      onValueChange={(value) => {
                        setRoutineForm((prev) => ({ ...prev, exerciseId: Number(value) }));
                      }}
                      className="mt-1.5 bg-background/60 border-border focus:ring-primary/40 hover:text-white"
                    />
                    <div className="text-center mb-5 mt-1">
                      <button
                        type="button"
                        onClick={() => setShowNewExerciseDialog(true)}
                        className="text-xs sm:text-sm text-muted-foreground transition-colors underline-offset-4"
                      >
                        {pick("¿No encuentras el ejercicio?", "Can't find the exercise?")}{" "}
                        <span className="text-primary-glow font-medium cursor-pointer">
                          {pick("Crea uno", "Create one")}
                        </span>
                      </button>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleRefreshExercises}
                    disabled={refreshing}
                    title={
                      pendingExercises.length > 0
                        ? pick(
                            `Refrescar (${pendingExercises.length})`,
                            `Refresh (${pendingExercises.length})`,
                          )
                        : pick("Refrescar lista de ejercicios", "Refresh exercise list")
                    }
                    className="relative h-7 w-7 rounded-md border border-border hover:bg-primary/10 hover:border-primary/50 hover:text-primary-glow"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
                    {pendingExercises.length > 0 && !refreshing && (
                      <span className="absolute -top-1 -right-1 h-2 w-2 rounded-full bg-primary shadow-glow" />
                    )}
                  </Button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 mb-5">
                <div>
                  <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {pick("Notas del Entrenador", "Coach Notes")}
                  </Label>
                  <Textarea
                    value={routineForm.coachNotes}
                    name="coachNotes"
                    onChange={(e) => handleInputChange(e)}
                    placeholder={pick("Notas", "Notes")}
                    maxLength={500}
                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4 mb-5">
                <div>
                  <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {pick("Fecha Ejercicio", "Workout Date")}
                  </Label>
                  <DatePicker
                    value={selectedDate}
                    onChange={(date) => setSelectedDate(date)}
                    placeholder={pick("Fecha Ejercicio", "Workout Date")}
                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                  />
                </div>
              </div>
              {/* Botón de Serie Combinada (Link) */}
              <div className="rounded-xl border border-border/80 bg-background/50 p-3 sm:p-4 mb-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <Button
                    type="button"
                    variant={isSuperSet ? "default" : "outline"}
                    size="sm"
                    onClick={handleToggleSuperSet}
                    className={
                      isSuperSet
                        ? "bg-amber-500 hover:bg-amber-600 text-black font-semibold h-8 px-3 text-xs shadow-md transition-all"
                        : "border-dashed border-border hover:border-amber-500/60 hover:text-amber-500 h-8 px-3 text-xs transition-all"
                    }
                  >
                    <Link2
                      className={`h-3.5 w-3.5 mr-1.5 ${isSuperSet ? "text-black" : "text-amber-500"}`}
                    />
                    {isSuperSet
                      ? pick("Serie Combinada Activada", "Superset Enabled")
                      : pick("Vincular a Serie Combinada", "Link to Superset")}
                  </Button>
                  <span className="text-[11px] text-muted-foreground">
                    {isSuperSet
                      ? hasExistingInSelectedTag
                        ? pick(
                            `Ejercicio #${effectiveOrder} vinculado a Serie #${effectiveTag}`,
                            `Exercise #${effectiveOrder} linked to Superset #${effectiveTag}`,
                          )
                        : pick(
                            `1er ejercicio de Serie #${effectiveTag}: define el descanso único`,
                            `1st exercise of Superset #${effectiveTag}: set shared rest`,
                          )
                      : pick(
                          "Vincula ejercicios en combinación sin descanso entre series",
                          "Combine exercises back-to-back with shared rest",
                        )}
                  </span>
                </div>

                {isSuperSet && (
                  <div className="pt-3 border-t border-border/60 space-y-3 animate-in fade-in-50 duration-200">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <Label className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Link2 className="h-3.5 w-3.5" />
                          {pick("Combinación para este día:", "Superset for this day:")}
                        </Label>
                        <span className="text-[10px] text-muted-foreground">
                          {pick(
                            "Puedes crear varias combinaciones (#A, #B, #C…) en el mismo día",
                            "You can create multiple supersets (#A, #B, #C…) on the same day",
                          )}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {existingTags.map((tag) => {
                          const count = existingSuperSetsByTag[tag]?.length || 0;
                          const isSelected = effectiveTag === tag;
                          return (
                            <Button
                              key={tag}
                              type="button"
                              size="sm"
                              variant={isSelected ? "default" : "outline"}
                              onClick={() => handleSelectSuperSetTag(tag)}
                              className={`h-7 px-3 text-xs font-semibold rounded-lg transition-all ${
                                isSelected
                                  ? "bg-amber-500 text-black hover:bg-amber-600 shadow"
                                  : "border-border/80 hover:border-amber-500/50 hover:text-amber-400"
                              }`}
                            >
                              {pick(`Serie #${tag}`, `Set #${tag}`)}{" "}
                              {count > 0 ? pick(`(${count} ej.)`, `(${count} ex.)`) : ""}
                            </Button>
                          );
                        })}

                        {(!existingTags.includes(nextAvailableTag) ||
                          existingTags.length === 0) && (
                          <Button
                            type="button"
                            size="sm"
                            variant={effectiveTag === nextAvailableTag ? "default" : "outline"}
                            onClick={() => handleSelectSuperSetTag(nextAvailableTag)}
                            className={`h-7 px-3 text-xs font-semibold rounded-lg border-dashed transition-all ${
                              effectiveTag === nextAvailableTag
                                ? "bg-amber-500 text-black hover:bg-amber-600 shadow"
                                : "border-amber-500/60 text-amber-400 hover:bg-amber-500/10"
                            }`}
                          >
                            {pick(
                              `+ Nueva Serie (#${nextAvailableTag})`,
                              `+ New Superset (#${nextAvailableTag})`,
                            )}
                          </Button>
                        )}
                      </div>
                    </div>

                    {hasExistingInSelectedTag ? (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5 flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="h-6 px-2 rounded bg-amber-500 text-black text-xs font-bold flex items-center">
                            #{effectiveTag} •{" "}
                            {pick(`Ejercicio #${effectiveOrder}`, `Exercise #${effectiveOrder}`)}
                          </span>
                          <div className="text-xs">
                            <p className="font-medium text-foreground">
                              {pick(
                                `Vinculado a Serie Combinada #${effectiveTag} existente`,
                                `Linked to existing Superset #${effectiveTag}`,
                              )}
                            </p>
                            <p className="text-[11px] text-muted-foreground">
                              {pick(
                                `Descanso sincronizado con el 1er ejercicio (${firstExerciseInSelectedTag?.exerciseName || "Ejercicio #1"})`,
                                `Rest synced with 1st exercise (${firstExerciseInSelectedTag?.exerciseName || "Exercise #1"})`,
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 bg-background/60 px-2.5 py-1 rounded-md border border-border">
                          <span className="text-[11px] text-muted-foreground">
                            {pick("Descanso único:", "Shared rest:")}
                          </span>
                          <span className="text-xs font-bold text-amber-400 font-mono">
                            {establishedRestInSelectedTag}s
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="h-6 px-2 rounded bg-amber-500 text-black text-xs font-bold flex items-center">
                              #{effectiveTag} • {pick("Ejercicio #1", "Exercise #1")}
                            </span>
                            <Label className="text-[11px] uppercase tracking-widest text-amber-400 font-semibold">
                              {pick(
                                `Descanso Único para Serie #${effectiveTag}`,
                                `Shared Rest for Superset #${effectiveTag}`,
                              )}
                            </Label>
                          </div>
                          <span className="text-[11px] text-muted-foreground">
                            {pick(
                              "Reemplaza el descanso en las series de todos los ejercicios de este bloque",
                              "Overrides rest across all sets in this superset block",
                            )}
                          </span>
                        </div>

                        <div className="grid sm:grid-cols-[1fr_auto] gap-2.5 items-center">
                          <RestTimeInput
                            value={combinedRestTime}
                            onChange={handleCombinedRestTimeChange}
                            placeholder={pick("Ej. 90", "e.g. 90")}
                          />
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {["30", "60", "90", "120", "180"].map((time) => (
                              <Button
                                key={time}
                                type="button"
                                size="sm"
                                variant={combinedRestTime === time ? "default" : "outline"}
                                className={`h-8 sm:h-9 px-3 text-xs ${
                                  combinedRestTime === time
                                    ? "bg-amber-500 text-black hover:bg-amber-600 font-bold"
                                    : "border-border/60 hover:text-white"
                                }`}
                                onClick={() => handleCombinedRestTimeChange(time)}
                              >
                                {time}s
                              </Button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between mb-3">
                <h3 className="font-display text-base flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary-glow" />
                  {pick("Series", "Sets")}
                </h3>
                <span className="text-xs text-muted-foreground">
                  {routineForm.dailyExerciseSets.length}{" "}
                  {routineForm.dailyExerciseSets.length === 1
                    ? pick("serie", "set")
                    : pick("series", "sets")}
                </span>
              </div>
              <div className="space-y-3 mb-3">
                {routineForm.dailyExerciseSets.map((set, index) => (
                  <div
                    key={set.id}
                    className="rounded-lg border border-border bg-background/40 p-3 sm:p-4"
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-2">
                        <div className="h-7 w-7 rounded-md bg-primary/10 border border-primary/30 flex items-center justify-center text-[11px] font-display text-primary-glow">
                          {routineForm.dailyExerciseSets.length - index}
                        </div>
                        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                          {pick("Serie", "Set")}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copySet(set)}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-primary-glow hover:bg-primary/10"
                          title={pick("Copiar valores de esta serie para pegar", "Copy set values")}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1" /> {pick("Copiar", "Copy")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => duplicateSet(set)}
                          className="h-7 px-2 text-xs text-muted-foreground hover:text-primary-glow hover:bg-primary/10"
                          title={pick(
                            "Duplicar esta serie inmediatamente arriba",
                            "Duplicate this set at the top",
                          )}
                        >
                          <CopyPlus className="h-3.5 w-3.5 mr-1" /> {pick("Duplicar", "Duplicate")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-30 h-7 w-7 p-0"
                          onClick={() => removeSet(set.id.toString())}
                          disabled={routineForm.dailyExerciseSets.length === 1}
                          title={pick("Eliminar serie", "Remove set")}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3 mb-3">
                      <div>
                        <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          {pick("Repeticiones", "Repetitions")}
                        </Label>
                        <Input
                          value={set.targetReps}
                          name="targetReps"
                          onChange={(e) => {
                            updateSet(set.id.toString(), { targetReps: e.target.value });
                          }}
                          placeholder="12"
                          type="number"
                          min={1}
                          max={50}
                          className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Layers className="h-3 w-3" /> {pick("Peso", "Weight")}
                        </Label>
                        <WeightInput
                          value={set.targetWeight}
                          onChange={(val) => updateSet(set.id.toString(), { targetWeight: val })}
                          className="mt-1.5"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Repeat className="h-3 w-3" /> {pick("Descanso", "Rest")}{" "}
                          {isSuperSet && (
                            <span className="text-amber-400 text-[9px]">
                              ({pick("Fijo", "Locked")})
                            </span>
                          )}
                        </Label>
                        <RestTimeInput
                          value={set.restTime}
                          onChange={(val) => updateSet(set.id.toString(), { restTime: val })}
                          disabled={isSuperSet}
                          className="mt-1.5"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row items-center gap-2 mb-5">
                <Button
                  onClick={addSet}
                  variant="outline"
                  className="w-full flex-1 border-dashed border-primary/40 hover:bg-primary/10 hover:border-primary/60"
                >
                  <Plus className="h-4 w-4 mr-1 text-white" />{" "}
                  <span className="text-white">
                    {pick("Añadir otro set (arriba)", "Add another set (at top)")}
                  </span>
                </Button>
                {copiedSet && (
                  <Button
                    type="button"
                    onClick={pasteSet}
                    variant="outline"
                    className="w-full sm:w-auto border-primary/60 bg-primary/10 hover:bg-primary/20 text-primary-glow"
                    title={pick("Pegar la serie copiada arriba", "Paste copied set at top")}
                  >
                    <ClipboardPaste className="h-4 w-4 mr-1.5" />{" "}
                    {pick("Pegar serie", "Paste set")} ({copiedSet.targetReps} reps •{" "}
                    {formatWeightWithEquivalent(copiedSet.targetWeight)})
                  </Button>
                )}
              </div>
              <div className="flex items-center gap-3 justify-end flex-wrap">
                {!isUpdating && hasDraftContent && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-xs text-muted-foreground hover:text-destructive mr-auto"
                    onClick={() => {
                      resetForm();
                      notify.info(
                        pick("Borrador limpiado", "Draft cleared"),
                        pick(
                          "Se han restablecido los campos del ejercicio",
                          "Exercise fields have been reset",
                        ),
                      );
                    }}
                  >
                    {pick("Limpiar campos", "Clear fields")}
                  </Button>
                )}
                <Button
                  variant="outline"
                  className="border-border hover:text-white"
                  onClick={cancelOrCloseForm}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  onClick={isUpdating ? handleUpdateRoutine : handleSaveRoutine}
                  className="bg-gradient-primary hover:opacity-90 shadow-glow disabled:opacity-70 disabled:cursor-not-allowed"
                  disabled={savedRoutine}
                >
                  {savedRoutine ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {isUpdating
                        ? pick("Actualizando rutina…", "Updating routine…")
                        : pick("Guardando rutina…", "Saving routine…")}
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4 mr-1" />{" "}
                      {isUpdating
                        ? pick("Actualizar rutina", "Update routine")
                        : pick("Guardar rutina", "Save routine")}
                    </>
                  )}
                </Button>
              </div>
            </Card>
          )}
          <Card className="bg-gradient-card border-border p-4 sm:p-5 mb-4 flex items-center gap-3 sm:gap-4 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center shrink-0">
                <Calendar className="h-4 w-4 text-primary-glow" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.25em] text-primary-glow leading-tight">
                  {pick("Fecha de los ejercicios", "Workout date")}
                </p>
                <p className="text-xs text-muted-foreground truncate">
                  {pick(
                    "Selecciona día para buscar rutinas asignadas a esa fecha.",
                    "Select a day to view routines assigned to that date.",
                  )}
                </p>
              </div>
            </div>
            <div className="ml-auto">
              <DatePicker
                value={selectedDateSearch}
                onChange={(date) => handleSearchDatePickerDate(date)}
                placeholder={pick("Elegir fecha", "Choose date")}
                size="lg"
                className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
              />
            </div>
          </Card>

          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-xl sm:text-2xl flex items-center gap-2">
              <Dumbbell className="h-5 w-5 text-primary-glow" />
              {pick("Rutinas asignadas", "Assigned routines")}
            </h2>
            <span className="text-xs text-muted-foreground">
              {routines.length}{" "}
              {routines.length === 1 ? pick("rutina", "routine") : pick("rutinas", "routines")}
            </span>
          </div>
          {routines.length === 0 ? (
            <Card className="bg-gradient-card border-border p-10 text-center">
              <p className="text-muted-foreground mb-4">
                {pick(
                  "Este cliente todavía no tiene rutinas asignadas.",
                  "This client does not have routines assigned yet.",
                )}
              </p>
              <Button
                onClick={handleAdd}
                variant="outline"
                className="border-primary/40 hover:bg-primary/10 hover:text-white"
              >
                <Plus className="h-4 w-4 mr-1" /> {pick("Crear la primera", "Create the first one")}
              </Button>
            </Card>
          ) : (
            <div className="space-y-3">
              {routines.map((routine, index) => {
                const todayFormatted = format(new Date(), "yyyy-MM-dd");
                const routineDayFormatted = routine.scheduledDate.includes("T")
                  ? routine.scheduledDate.split("T")[0]
                  : routine.scheduledDate;

                const isFutureRoutine = todayFormatted <= routineDayFormatted;

                const superSetTag = (routine.superSetTag || "").trim();
                const superSetGroup = superSetTag
                  ? routines
                      .filter(
                        (r) =>
                          (r.superSetTag || "").trim().toLowerCase() === superSetTag.toLowerCase(),
                      )
                      .sort(
                        (a, b) => (Number(a.superSetOrder) || 0) - (Number(b.superSetOrder) || 0),
                      )
                  : [];
                const isSuperSet = superSetGroup.length > 0;
                const totalInSuperSet = superSetGroup.length;
                const groupPartners = superSetGroup.filter((r) =>
                  r.dailyExerciseId && routine.dailyExerciseId
                    ? r.dailyExerciseId !== routine.dailyExerciseId
                    : r.exerciseId !== routine.exerciseId,
                );

                const prevRoutine = index > 0 ? routines[index - 1] : null;
                const isNewSuperSetBlock = Boolean(
                  superSetTag &&
                    (!prevRoutine ||
                      (prevRoutine.superSetTag || "").trim().toLowerCase() !==
                        superSetTag.toLowerCase()),
                );

                return (
                  <div
                    key={routine.dailyExerciseId || `${routine.exerciseId}-${index}`}
                    className="space-y-2"
                  >
                    {isNewSuperSetBlock && (
                      <div className="flex items-center justify-between gap-2 py-2 px-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs shadow-sm mt-4 first:mt-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Link2 className="h-4 w-4 text-amber-400 shrink-0" />
                          <span className="font-bold tracking-wide uppercase text-[11px]">
                            {pick(`Bloque Combinado #${superSetTag}`, `Superset Block #${superSetTag}`)}
                          </span>
                          <span className="text-amber-200/80">
                            • {superSetGroup.map((r) => r.exerciseName).join(" + ")}
                          </span>
                        </div>
                        <Badge
                          variant="outline"
                          className="border-amber-500/40 text-amber-300 bg-amber-500/10 text-[10px]"
                        >
                          {pick(
                            `${totalInSuperSet} ejercicios vinculados`,
                            `${totalInSuperSet} linked exercises`,
                          )}
                        </Badge>
                      </div>
                    )}

                    <Card
                      className={cn(
                        "bg-gradient-card border-border p-4 sm:p-5 hover:border-primary/50 hover:shadow-card transition-all duration-300",
                        isSuperSet &&
                          "border-amber-500/35 bg-gradient-to-r from-amber-500/[0.04] to-transparent shadow-[0_0_15px_rgba(245,158,11,0.04)]",
                      )}
                    >
                      <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap mb-5">
                        <div
                          className={cn(
                            "h-12 w-12 rounded-xl flex items-center justify-center shrink-0",
                            routine.isCompleted
                              ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-400"
                              : isSuperSet
                                ? "bg-amber-500/15 border border-amber-500/40 text-amber-400"
                                : "bg-primary/10 border border-primary/30 text-primary-glow",
                          )}
                        >
                          {routine.isCompleted ? (
                            <CheckCircle2 className="h-5 w-5" />
                          ) : isSuperSet ? (
                            <Link2 className="h-5 w-5" />
                          ) : (
                            <Dumbbell className="h-5 w-5" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-lg sm:text-xl leading-tight truncate">
                              {routine.exerciseName}
                            </h3>
                            {isSuperSet && (
                              <Badge className="bg-gradient-to-r from-amber-500/20 to-orange-500/20 text-amber-300 border-amber-500/40 gap-1.5 text-xs py-0.5 px-2.5 font-semibold shadow-sm">
                                <Link2 className="h-3.5 w-3.5 text-amber-400" />
                                <span>
                                  {pick(`Serie Combinada #${superSetTag}`, `Superset #${superSetTag}`)}
                                </span>
                                {routine.superSetOrder && (
                                  <span className="text-amber-200/90 font-normal">
                                    •{" "}
                                    {pick(
                                      `Ejercicio ${routine.superSetOrder} de ${totalInSuperSet}`,
                                      `Exercise ${routine.superSetOrder} of ${totalInSuperSet}`,
                                    )}
                                  </span>
                                )}
                              </Badge>
                            )}
                          </div>

                          {isSuperSet && groupPartners.length > 0 && (
                            <div className="flex items-center gap-1.5 mt-1 text-[11px] text-amber-200/90 flex-wrap">
                              <span className="text-muted-foreground">
                                {pick("Combinado con:", "Paired with:")}
                              </span>
                              <span className="font-semibold text-amber-300">
                                {groupPartners.map((p) => p.exerciseName).join(" + ")}
                              </span>
                            </div>
                          )}

                          <div className="flex items-center gap-3 text-[11px] sm:text-xs text-muted-foreground mt-1 flex-wrap">
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-primary-glow" />
                              {(() => {
                                const fechaCruda = routine.scheduledDate;

                                if (!fechaCruda) {
                                  return <span>{pick("Sin fecha asignada", "No date assigned")}</span>;
                                }

                                const parsedDate = new Date(fechaCruda);
                                const esValida = !isNaN(parsedDate.getTime());

                                return esValida ? (
                                  <>
                                    <span>{pick("Asignada para: ", "Scheduled for: ")}</span>
                                    <span className="font-semibold text-foreground">
                                      {parsedDate.toLocaleDateString(
                                        locale === "en" ? "en-US" : "es-ES",
                                        {
                                          day: "2-digit",
                                          month: "2-digit",
                                          year: "numeric",
                                          timeZone: "UTC",
                                        },
                                      )}
                                    </span>
                                  </>
                                ) : (
                                  <span>{pick("Cargando fecha…", "Loading date…")}</span>
                                );
                              })()}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 ml-auto">
                          <Button
                            variant="outline"
                            size="sm"
                            className="border-border hover:border-primary/50 hover:bg-primary/10 hover:text-white"
                            onClick={() => handleViewExerciseDetails(routine)}
                          >
                            <Eye className="h-4 w-4 mr-1" /> {pick("Ver", "View")}
                            <ChevronRight className="h-3 w-3 ml-0.5 opacity-60" />
                          </Button>
                          {isFutureRoutine && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => setPendingDelete(routine)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </div>
                      {getShowForm === routine.dailyExerciseId && (
                        <div className="space-y-3 mb-3">
                          {isSuperSet && (
                            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs text-amber-300 flex-wrap">
                              <div className="flex items-center gap-2">
                                <Link2 className="h-4 w-4 text-amber-400 shrink-0" />
                                <div>
                                  <p className="font-semibold text-amber-300">
                                    {pick(
                                      `Serie Combinada #${superSetTag} • Ejercicio #${routine.superSetOrder ?? 1}`,
                                      `Superset #${superSetTag} • Exercise #${routine.superSetOrder ?? 1}`,
                                    )}
                                  </p>
                                  {groupPartners.length > 0 && (
                                    <p className="text-[11px] text-muted-foreground">
                                      {pick("Ejercicios vinculados: ", "Linked exercises: ")}
                                      {superSetGroup.map((r) => r.exerciseName).join(" + ")}
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Badge
                                variant="outline"
                                className="border-amber-500/40 text-amber-300 bg-background/50 text-[10px]"
                              >
                                {pick(
                                  "Descanso único al finalizar la ronda",
                                  "Shared rest at end of round",
                                )}
                              </Badge>
                            </div>
                          )}
                          <div className="grid grid-cols-2 gap-2 sm:gap-3 mt-3">
                            <div>
                              <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                {pick("Notas del Cliente", "Client Notes")}
                              </Label>
                              <Textarea
                                value={routine.studentNotes || ""}
                                placeholder={pick("Notas del cliente", "Client notes")}
                                className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                                disabled
                              />
                            </div>
                          </div>
                          {getExerciseSetForm.map((exerciseSet, index) => (
                            <div
                              key={exerciseSet.id}
                              className="rounded-lg border border-border bg-background/40 p-3 sm:p-4"
                            >
                              <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                  <div className="h-7 w-7 rounded-md bg-primary/10 border border-primary/30 flex items-center justify-center text-[11px] font-display text-primary-glow">
                                    {getExerciseSetForm.length - index}
                                  </div>
                                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                                    {pick("Serie", "Set")}
                                  </span>
                                </div>
                                {isFutureRoutine && (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-30"
                                    onClick={() => removeSet(exerciseSet.id.toString())}
                                    disabled={getExerciseSetForm.length === 1}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                              <div className="grid sm:grid-cols-2 gap-3 mb-3">
                                <div>
                                  <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">
                                    {pick("Repeticiones", "Repetitions")}
                                  </Label>
                                  <Input
                                    value={exerciseSet.targetReps || ""}
                                    onChange={(e) =>
                                      updateSet(exerciseSet.id.toString(), {
                                        targetReps: e.target.value,
                                      })
                                    }
                                    placeholder="4"
                                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                                    disabled
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                                <div>
                                  <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                    <Layers className="h-3 w-3" /> {pick("Peso", "Weight")}
                                  </Label>
                                  <WeightInput
                                    value={exerciseSet.targetWeight || ""}
                                    onChange={(val) =>
                                      updateSet(exerciseSet.id.toString(), {
                                        targetWeight: val,
                                      })
                                    }
                                    className="mt-1.5"
                                    disabled
                                  />
                                </div>
                                <div>
                                  <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                    <Repeat className="h-3 w-3" /> {pick("Descanso", "Rest")}
                                  </Label>
                                  <RestTimeInput
                                    value={exerciseSet.restTime || ""}
                                    onChange={(val) =>
                                      updateSet(exerciseSet.id.toString(), {
                                        restTime: val,
                                      })
                                    }
                                    className="mt-1.5"
                                    disabled
                                  />
                                </div>
                                <div>
                                  <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                    {pick(
                                      "Repeticiones Logradas por el Cliente",
                                      "Client Completed Reps",
                                    )}
                                  </Label>
                                  <Input
                                    type="number"
                                    min={0}
                                    max={50}
                                    value={exerciseSet.actualReps || ""}
                                    onChange={(e) =>
                                      updateSet(exerciseSet.id.toString(), {
                                        actualReps: Number(e.target.value),
                                      })
                                    }
                                    placeholder="12"
                                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                                    disabled
                                  />
                                </div>
                              </div>
                              <div className="grid grid-cols-2 gap-2 sm:gap-3 mt-3">
                                <div>
                                  <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                                    <Layers className="h-3 w-3" />{" "}
                                    {pick(
                                      "Peso Logrado por el Cliente (kg)",
                                      "Client Completed Weight (kg)",
                                    )}
                                  </Label>
                                  <Input
                                    type="number"
                                    min={1}
                                    max={700}
                                    value={exerciseSet.actualWeight || ""}
                                    onChange={(e) =>
                                      updateSet(exerciseSet.id.toString(), {
                                        actualWeight: Number(e.target.value),
                                      })
                                    }
                                    placeholder="10 kg"
                                    className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                                    disabled
                                  />
                                </div>
                              </div>
                            </div>
                          ))}
                          <div className="flex items-center gap-3 justify-end flex-wrap">
                            {isFutureRoutine && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="border-border hover:text-white"
                                onClick={() => handleEnableEdit(routine)}
                              >
                                <Pencil className="h-4 w-4 mr-1.5" />
                                {t("common.edit")}
                              </Button>
                            )}
                            <Button
                              variant="outline"
                              className="border-border hover:text-white"
                              onClick={() => {
                                setGetShowForm("");
                              }}
                            >
                              {t("common.close")}
                            </Button>
                          </div>
                        </div>
                      )}
                    </Card>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <AlertDialog
          open={!!pendingDelete}
          onOpenChange={(open) => !open && setPendingDelete(null)}
        >
          <AlertDialogContent className="bg-popover/95 backdrop-blur-xl border-border">
            <AlertDialogHeader>
              <AlertDialogTitle className="font-display text-2xl">
                {pick("¿Eliminar rutina?", "Delete routine?")}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {pick("Vas a eliminar ", "You are about to remove ")}
                <span className="text-foreground font-medium">{pendingDelete?.exerciseName}</span>
                {pick(
                  ` de ${client.name}. Esta acción no se puede deshacer.`,
                  ` from ${client.name}. This action cannot be undone.`,
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="border-border">{t("common.cancel")}</AlertDialogCancel>
              <AlertDialogAction
                onClick={confirmDelete}
                className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
              >
                {t("common.delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <Dialog
          open={showNewExerciseDialog}
          onOpenChange={(open) => {
            setShowNewExerciseDialog(open);
          }}
        >
          <DialogContent className="bg-popover/95 backdrop-blur-xl border-primary/40 shadow-elevated sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="font-display text-2xl flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-primary-glow" />
                {t("exercises.createExerciseBtn")}
              </DialogTitle>
              <DialogDescription>
                {pick(
                  "Añade un ejercicio nuevo. Después pulsa el botón de refrescar para verlo en la lista.",
                  "Add a new exercise. Then click refresh to see it in the list.",
                )}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div>
                <Label
                  className="text-[11px] uppercase tracking-widest text-muted-foreground"
                  htmlFor="muscleGroup"
                >
                  {pick("Grupo Muscular", "Muscle Group")}
                </Label>
                <Select
                  value={newExerciseForm.muscleGroupId ? String(newExerciseForm.muscleGroupId) : ""}
                  onValueChange={(value) => {
                    handleExercises(Number(value), true);
                  }}
                >
                  <SelectTrigger id="muscleGroup" className="bg-input/60">
                    <SelectValue
                      placeholder={pick("Selecciona el grupo muscular", "Select muscle group")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {muscleGroups?.map((m) => (
                      <SelectItem key={m.id} value={String(m.id)} className="focus:text-white">
                        {m.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {pick("Nombre del ejercicio", "Exercise name")}
                </Label>
                <Input
                  value={newExerciseForm.name}
                  name="name"
                  onChange={(e) => handleInputChange(e, true)}
                  placeholder={t("exercises.fieldNamePlaceholder")}
                  maxLength={80}
                  autoFocus
                  className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                  disabled={saved || isUploadingVideo}
                />
              </div>
              <div>
                <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {pick("Descripción (opcional)", "Description (optional)")}
                </Label>
                <Input
                  value={newExerciseForm.description || ""}
                  name="description"
                  onChange={(e) => handleInputChange(e, true)}
                  placeholder={pick(
                    "Instrucciones o notas del ejercicio",
                    "Instructions or exercise notes",
                  )}
                  maxLength={150}
                  className="mt-1.5 bg-background/60 border-border focus-visible:ring-primary/40"
                  disabled={saved || isUploadingVideo}
                />
              </div>

              <ExerciseVideoSelector
                videoMode={newExerciseVideoMode}
                onVideoModeChange={setNewExerciseVideoMode}
                videoUrl={newExerciseForm.videoUrl || ""}
                onVideoUrlChange={(url) =>
                  setNewExerciseForm((prev) => ({ ...prev, videoUrl: url }))
                }
                selectedFile={selectedExerciseVideoFile}
                onFileSelected={setSelectedExerciseVideoFile}
                uploading={isUploadingVideo}
                uploadProgress={videoUploadProgress}
                disabled={saved}
              />
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                className="border-border"
                onClick={() => setShowNewExerciseDialog(false)}
                disabled={saved || isUploadingVideo}
              >
                {t("common.cancel")}
              </Button>
              <Button
                onClick={handleSaveNewExercise}
                className="bg-gradient-primary hover:opacity-90 shadow-glow"
                disabled={saved || isUploadingVideo}
              >
                {saved || isUploadingVideo ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                    {isUploadingVideo ? t("exercises.uploadingVideoBtn") : t("common.saving")}
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4 mr-1" /> {t("common.save")}
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </AppShell>
  );
}
