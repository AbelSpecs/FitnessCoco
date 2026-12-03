import React, { useEffect, useState, useMemo, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RestTimeInput } from "@/components/exercises/RestTimeInput";
import { WeightInput } from "@/components/exercises/WeightInput";
import { formatWeightWithEquivalent } from "@/utils/weightFormat";
import {
  Dumbbell,
  Plus,
  Trash2,
  Layers,
  Repeat,
  RefreshCw,
  Sparkles,
  X,
  Save,
  Calendar,
  Loader2,
  Copy,
  CopyPlus,
  ClipboardPaste,
  Link2,
} from "lucide-react";
import { notify } from "@/components/NotificationCenter";
import { useAuthStore } from "@/store/authStore";
import {
  filterExercisesForUser,
  formatExerciseDescriptionWithStudentId,
  getNextAvailableSuperSetTag,
  isUserIndependent,
  isVariantExercise,
  resolveCoachIdForExerciseQuery,
} from "@/utils/exerciseFilter";
import { useTranslation } from "@/i18n";
import {
  getMuscleGroups,
  getExerciseByMuscleGroupId,
  postDailyStudentExercises,
  getExercise,
  postExercise,
} from "@/services/routine.service";
import {
  getPresignedVideoUrl,
  uploadFileToPresignedUrl,
  getFileContentType,
} from "@/services/storage.service";
import { ExerciseVideoSelector } from "@/components/exercises/ExerciseVideoSelector";
import { determineDate } from "@/utils/determineDate";
import {
  DailyExerciseSetsForm,
  Exercise,
  ExerciseSelect,
  MuscleGroupSelect,
  NewExercise,
} from "@/types/exercises";
import {
  DailyExerciseSetsDto,
  DailyStudentExerciseDto,
  ExerciseDto,
  GetDailyExerciseSetsDto,
  GetMuscleGroupDto,
} from "@/dtos/exerciseDto";

interface AddDailyExerciseDialogProps {
  isOpen: boolean;
  onClose: () => void;
  studentId: number;
  scheduledDate: string; // "YYYY-MM-DD"
  onExerciseAdded: (exercise: Exercise) => void;
  existingExercises?: Exercise[];
}

const createEmptySet = (defaultRest: string = "90"): DailyExerciseSetsForm => ({
  id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
  setNumber: "",
  targetReps: "12",
  targetWeight: "20",
  restTime: defaultRest,
  isAchieved: false,
});

export function AddDailyExerciseDialog({
  isOpen,
  onClose,
  studentId,
  scheduledDate,
  onExerciseAdded,
  existingExercises = [],
}: AddDailyExerciseDialogProps) {
  const { user } = useAuthStore();
  const { t, pick } = useTranslation();

  const [muscleGroups, setMuscleGroups] = useState<MuscleGroupSelect[]>([]);
  const [exercises, setExercises] = useState<ExerciseSelect[]>([]);
  const [selectedMuscleGroupId, setSelectedMuscleGroupId] = useState<number | null>(null);
  const [selectedExerciseId, setSelectedExerciseId] = useState<number | null>(null);
  const [notes, setNotes] = useState<string>("");
  const [sets, setSets] = useState<DailyExerciseSetsForm[]>([createEmptySet()]);
  const [copiedSet, setCopiedSet] = useState<DailyExerciseSetsForm | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  // Serie Combinada (Superserie)
  const [isSuperSet, setIsSuperSet] = useState<boolean>(false);
  const [selectedSuperSetTag, setSelectedSuperSetTag] = useState<string>("A");
  const [combinedRestTime, setCombinedRestTime] = useState<string>("90");

  const supersetExercises = useMemo(() => {
    return (existingExercises || []).filter((e) => !!e.superSetTag);
  }, [existingExercises]);

  const existingSuperSetsByTag = useMemo(() => {
    const map: Record<string, Exercise[]> = {};
    for (const e of supersetExercises) {
      const tag = (e.superSetTag || "").trim().toUpperCase();
      if (!tag) continue;
      if (!map[tag]) map[tag] = [];
      map[tag].push(e);
    }
    Object.keys(map).forEach((tag) => {
      map[tag].sort((a, b) => (Number(a.superSetOrder) || 1) - (Number(b.superSetOrder) || 1));
    });
    return map;
  }, [supersetExercises]);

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

  // New Exercise Dialog State
  const [showNewExerciseDialog, setShowNewExerciseDialog] = useState<boolean>(false);
  const [newExerciseForm, setNewExerciseForm] = useState({
    name: "",
    muscleGroupId: 0,
    videoUrl: "",
    description: "",
  });
  const [newExerciseVideoMode, setNewExerciseVideoMode] = useState<"url" | "upload">("url");
  const [selectedExerciseVideoFile, setSelectedExerciseVideoFile] = useState<File | null>(null);
  const [videoUploadProgress, setVideoUploadProgress] = useState<number>(0);
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [savingNewExercise, setSavingNewExercise] = useState<boolean>(false);
  const [pendingExercises, setPendingExercises] = useState<NewExercise[]>([]);

  // Load Muscle Groups on mount/open
  useEffect(() => {
    if (!isOpen) return;
    const fetchMuscleGroups = async () => {
      try {
        const groups = await getMuscleGroups();
        setMuscleGroups(groups.map((m: GetMuscleGroupDto) => ({ id: m.id, name: m.name })));
      } catch (err) {
        console.error("Error al cargar grupos musculares:", err);
      }
    };
    fetchMuscleGroups();
  }, [isOpen]);

  // Load exercises when muscle group changes
  const handleMuscleGroupChange = async (muscleGroupId: number) => {
    setSelectedMuscleGroupId(muscleGroupId);
    setSelectedExerciseId(null);
    try {
      const queryCoachId = resolveCoachIdForExerciseQuery(user);
      const raw = await getExerciseByMuscleGroupId(muscleGroupId, queryCoachId);
      const visible = filterExercisesForUser(raw, user, studentId);
      setExercises(visible);
    } catch (err) {
      console.error("Error al obtener ejercicios:", err);
      notify.error(
        t("common.error"),
        pick("No se pudieron cargar los ejercicios", "Could not load exercises"),
      );
    }
  };

  const handleRefreshExercises = async () => {
    if (!selectedMuscleGroupId || refreshing) return;
    setRefreshing(true);
    try {
      const queryCoachId = resolveCoachIdForExerciseQuery(user);
      const raw = await getExerciseByMuscleGroupId(selectedMuscleGroupId, queryCoachId);
      const visible = filterExercisesForUser(raw, user, studentId);
      setExercises(visible);
      notify.success(
        pick("Lista actualizada", "List refreshed"),
        pick("Ejercicios recargados", "Exercises reloaded"),
      );
    } catch (err) {
      console.error("Error al refrescar ejercicios:", err);
      notify.error(
        t("common.error"),
        pick("No se pudieron refrescar los ejercicios", "Could not refresh exercises"),
      );
    } finally {
      setRefreshing(false);
    }
  };

  // Set management
  const addSet = () => {
    const defaultRest = isSuperSet ? effectiveRestTime : "90";
    setSets((prev) => [createEmptySet(defaultRest), ...prev]);
  };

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
      setSets((prev) => prev.map((s) => ({ ...s, restTime: restToApply })));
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
    setSets((prev) => prev.map((s) => ({ ...s, restTime: restToApply })));
  };

  const handleCombinedRestTimeChange = (newRest: string) => {
    setCombinedRestTime(newRest);
    setSets((prev) => prev.map((s) => ({ ...s, restTime: newRest })));
  };

  const copySet = (set: DailyExerciseSetsForm) => {
    setCopiedSet({ ...set });
    notify.success(
      pick("Serie copiada", "Set copied"),
      `${set.targetReps || "0"} reps • ${formatWeightWithEquivalent(set.targetWeight)}`,
    );
  };

  const duplicateSet = (set: DailyExerciseSetsForm) => {
    const newSet: DailyExerciseSetsForm = {
      ...set,
      id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setSets((prev) => [newSet, ...prev]);
    notify.created(
      pick("Serie duplicada", "Set duplicated"),
      pick("Se añadió una copia arriba", "Added a copy at the top"),
    );
  };

  const pasteSet = () => {
    if (!copiedSet) return;
    const newSet: DailyExerciseSetsForm = {
      ...copiedSet,
      id: `set-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setSets((prev) => [newSet, ...prev]);
    notify.created(
      pick("Serie pegada", "Set pasted"),
      pick("Se añadió la serie copiada arriba", "Added copied set at the top"),
    );
  };

  const removeSet = (id: string | number) => {
    if (sets.length <= 1) return;
    setSets((prev) => prev.filter((s) => s.id !== id));
  };

  const updateSet = (id: string | number, patch: Partial<DailyExerciseSetsForm>) => {
    setSets((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const resetForm = () => {
    setSelectedMuscleGroupId(null);
    setSelectedExerciseId(null);
    setExercises([]);
    setNotes("");
    setSets([createEmptySet()]);
    setCopiedSet(null);
    setIsSuperSet(false);
    setSelectedSuperSetTag("A");
    setCombinedRestTime("90");
  };

  const hasDraft =
    Boolean(selectedMuscleGroupId) ||
    Boolean(selectedExerciseId) ||
    Boolean(notes.trim()) ||
    sets.length > 1 ||
    sets.some((s) => s.targetReps !== "12" || s.targetWeight !== "20" || s.restTime !== "90");

  const handleClose = () => {
    onClose();
  };

  // Save Exercise Assignment
  const handleSave = async () => {
    if (isSavingRef.current || saving) return;

    if (!selectedMuscleGroupId) {
      notify.error(
        pick("Falta grupo muscular", "Muscle group required"),
        pick("Selecciona el grupo muscular", "Select a muscle group"),
      );
      return;
    }
    if (!selectedExerciseId) {
      notify.error(
        pick("Falta ejercicio", "Exercise required"),
        pick("Selecciona el ejercicio a realizar", "Select an exercise"),
      );
      return;
    }

    const incomplete = sets.some((s) => !s.targetReps || !s.targetWeight || !s.restTime);
    if (incomplete) {
      notify.error(
        pick("Sets incompletos", "Incomplete sets"),
        pick(
          "Completa las repeticiones, peso y descanso para cada serie",
          "Fill in reps, weight, and rest for every set",
        ),
      );
      return;
    }

    isSavingRef.current = true;
    setSaving(true);
    try {
      const dailyExerciseSetsData: DailyExerciseSetsDto[] = sets.map((set, idx) => ({
        id: 0,
        dailyStudentExerciseId: 0,
        setNumber: idx + 1,
        targetReps: Number(set.targetReps),
        targetWeight: Number(set.targetWeight),
        restTime: set.restTime,
        isAchieved: false,
      }));

      const superSetTagClean = isSuperSet ? effectiveTag : null;
      const superSetOrderClean = isSuperSet ? effectiveOrder : null;

      const payload: DailyStudentExerciseDto = {
        assign: {
          coachId: Number(user?.coachId || user?.myCoachId || 9),
          studentId: Number(studentId),
          exerciseId: selectedExerciseId,
          scheduledDate: scheduledDate,
          dailyExerciseSets: dailyExerciseSetsData,
          coachNotes: notes || "",
          superSetTag: superSetTagClean ?? undefined,
          superSetOrder: superSetOrderClean ?? undefined,
        },
      };

      const response = await postDailyStudentExercises(payload);
      const extraData = await getExercise(response.exerciseId);
      const dateInfo = determineDate(response.scheduledDate);

      const newExercise: Exercise = {
        exerciseId: response.exerciseId,
        coachId: response.coachId,
        dailyExerciseId: response.id,
        studentId: response.studentId,
        exerciseName: extraData.name,
        muscleGroupName: extraData.muscleGroup,
        coachNotes: response.coachNotes,
        studentNotes: response.studentNotes,
        isCompleted: response.isCompleted,
        scheduledDate: response.scheduledDate
          ? response.scheduledDate.split("T")[0]
          : scheduledDate,
        day: dateInfo.day,
        short: dateInfo.short,
        dailyExerciseSets: (response.dailyExerciseSets || []).map((s: GetDailyExerciseSetsDto) => ({
          ...s,
          setNumber: String(s.setNumber),
          targetReps: String(s.targetReps),
          targetWeight: String(s.targetWeight),
          restTime: String(s.restTime),
        })),
        videoKey: extraData.videoKey || null,
        videoUrl: extraData.videoUrl || null,
        superSetTag: response.superSetTag ?? superSetTagClean,
        superSetOrder: response.superSetOrder ?? superSetOrderClean,
      };

      notify.created(
        pick("Ejercicio agregado", "Exercise added"),
        pick(
          `${newExercise.exerciseName} se añadió a la rutina`,
          `${newExercise.exerciseName} was added to the routine`,
        ),
      );
      onExerciseAdded(newExercise);
      handleClose();
    } catch (err) {
      console.error("Error al guardar ejercicio en la rutina:", err);
      notify.error(
        t("exercises.saveErrorTitle"),
        pick(
          "Ocurrió un error al añadir el ejercicio a la rutina",
          "Could not add the exercise to the routine",
        ),
      );
    } finally {
      isSavingRef.current = false;
      setSaving(false);
    }
  };

  // Save Brand New Custom Exercise
  const handleSaveNewExercise = async () => {
    if (savingNewExercise) return;

    const name = newExerciseForm.name.trim();
    if (!name) {
      notify.error(t("exercises.missingNameTitle"), t("exercises.missingNameDesc"));
      return;
    }
    if (!newExerciseForm.muscleGroupId) {
      notify.error(
        pick("Falta grupo muscular", "Muscle group required"),
        pick("Selecciona el grupo muscular", "Select a muscle group"),
      );
      return;
    }

    setSavingNewExercise(true);
    try {
      let finalVideoKey = "";

      if (newExerciseVideoMode === "upload" && selectedExerciseVideoFile) {
        setIsUploadingVideo(true);
        setVideoUploadProgress(0);

        const tempId = Math.floor(Date.now() % 100000000);
        const contentType = getFileContentType(selectedExerciseVideoFile);
        const presign = await getPresignedVideoUrl({
          trainerId: user?.coachId || 0,
          exerciseId: tempId,
          fileName: selectedExerciseVideoFile.name,
          contentType,
          expiresInSeconds: 600,
        });

        await uploadFileToPresignedUrl(
          presign.uploadUrl,
          selectedExerciseVideoFile,
          contentType,
          (pct) => setVideoUploadProgress(pct),
        );
        finalVideoKey = presign.key;
      } else if (newExerciseVideoMode === "url") {
        finalVideoKey = newExerciseForm.videoUrl?.trim() || "";
      }

      const independent = isUserIndependent(user);
      const userDesc = newExerciseForm.description?.trim() || "";
      let finalDesc = userDesc;
      if (independent && studentId) {
        finalDesc = formatExerciseDescriptionWithStudentId(userDesc, Number(studentId));
      }

      const exerciseDto: ExerciseDto = {
        exercise: {
          coachId: independent ? null : user?.coachId || null,
          name: name,
          description: finalDesc,
          muscleGroupId: newExerciseForm.muscleGroupId,
          videoKey: finalVideoKey || null,
          videoUrl: finalVideoKey || null,
          isCustom: true,
        },
      };

      await postExercise(exerciseDto);

      setPendingExercises((prev) => [
        ...prev,
        {
          name: name,
          muscleGroupId: newExerciseForm.muscleGroupId,
          videoUrl: finalVideoKey,
          videoKey: finalVideoKey,
        } as NewExercise,
      ]);

      // If the selected muscle group matches, automatically select this muscle group and refresh list
      setSelectedMuscleGroupId(newExerciseForm.muscleGroupId);
      const queryCoachId = resolveCoachIdForExerciseQuery(user);
      const raw = await getExerciseByMuscleGroupId(newExerciseForm.muscleGroupId, queryCoachId);
      const visible = filterExercisesForUser(raw, user, studentId);
      setExercises(visible);

      // Auto-select newly created exercise
      const foundNew = visible.find((e) => e.name.toLowerCase() === name.toLowerCase());
      if (foundNew) {
        setSelectedExerciseId(foundNew.id);
      }

      notify.created(
        t("exercises.createdToast"),
        pick(
          "El ejercicio está disponible para seleccionarlo",
          "The exercise is ready to be selected",
        ),
      );
      setShowNewExerciseDialog(false);
      setNewExerciseForm({ name: "", muscleGroupId: 0, videoUrl: "", description: "" });
      setSelectedExerciseVideoFile(null);
    } catch (err) {
      console.error("Error al crear nuevo ejercicio:", err);
      notify.error(
        pick("Error al crear", "Error creating"),
        pick("Ocurrió un error al registrar el ejercicio", "Could not create the exercise"),
      );
    } finally {
      setSavingNewExercise(false);
      setIsUploadingVideo(false);
    }
  };

  const dateDetails = determineDate(scheduledDate);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={(open) => !open && handleClose()}>
        <DialogContent className="bg-popover/95 backdrop-blur-xl border-primary/40 shadow-elevated max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center gap-2 text-primary-glow text-xs uppercase tracking-widest">
              <Calendar className="h-3.5 w-3.5" />
              <span>{dateDetails.day || scheduledDate}</span>
            </div>
            <DialogTitle className="font-display text-2xl flex items-center gap-2">
              <Dumbbell className="h-5 w-5 text-primary-glow" />
              {pick("Agregar ejercicio a la rutina", "Add exercise to routine")}
            </DialogTitle>
            <DialogDescription>
              {pick(
                "Selecciona el ejercicio, define las series y añádelo directamente al entrenamiento de este día.",
                "Select an exercise, configure sets, and add it directly to today's workout.",
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Muscle Group & Exercise */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                  {pick("Grupo Muscular", "Muscle Group")}
                </Label>
                <SearchableSelect
                  value={selectedMuscleGroupId ? String(selectedMuscleGroupId) : ""}
                  placeholder={pick("Selecciona grupo muscular", "Select muscle group")}
                  options={muscleGroups.map((g) => ({ value: String(g.id), label: g.name }))}
                  onValueChange={(val) => handleMuscleGroupChange(Number(val))}
                  className="mt-1.5 bg-background/60 border-border focus:ring-primary/40"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                    {pick("Ejercicio", "Exercise")}
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleRefreshExercises}
                    disabled={!selectedMuscleGroupId || refreshing}
                    title={pick("Refrescar lista", "Refresh list")}
                    className="h-6 w-6 rounded-md hover:text-primary-glow"
                  >
                    <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                  </Button>
                </div>
                <SearchableSelect
                  value={selectedExerciseId ? String(selectedExerciseId) : ""}
                  placeholder={
                    selectedMuscleGroupId
                      ? pick("Selecciona ejercicio", "Select exercise")
                      : pick("Primero elige un grupo muscular", "First choose a muscle group")
                  }
                  options={exercises.map((e) => {
                    const variant = isVariantExercise(e);
                    return {
                      value: String(e.id),
                      label: e.name,
                      badge: variant ? t("exercises.tagVariant") : t("exercises.tagBase"),
                      badgeVariant: variant ? "variant" : "base",
                    };
                  })}
                  onValueChange={(val) => setSelectedExerciseId(Number(val))}
                  className="mt-1.5 bg-background/60 border-border focus:ring-primary/40"
                />

                <div className="mt-1.5 text-right">
                  <button
                    type="button"
                    onClick={() => {
                      setNewExerciseForm((prev) => ({
                        ...prev,
                        muscleGroupId: selectedMuscleGroupId || 0,
                      }));
                      setShowNewExerciseDialog(true);
                    }}
                    className="text-xs text-muted-foreground hover:text-primary-glow transition-colors underline-offset-4"
                  >
                    {pick("¿No encuentras el ejercicio?", "Can't find the exercise?")}{" "}
                    <span className="text-primary-glow font-medium">
                      {pick("Crea uno", "Create one")}
                    </span>
                  </button>
                </div>
              </div>
            </div>

            {/* Sets & Reps */}
            <div className="space-y-3">
              <div className="rounded-xl border border-border/80 bg-background/50 p-3 space-y-2.5">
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
                  <div className="pt-2.5 border-t border-border/60 space-y-2.5 animate-in fade-in-50 duration-200">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between flex-wrap gap-1">
                        <Label className="text-[11px] font-semibold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                          <Link2 className="h-3.5 w-3.5" />
                          {pick("Combinación para este día:", "Superset for this day:")}
                        </Label>
                        <span className="text-[10px] text-muted-foreground">
                          {pick(
                            "Varias combinaciones posibles (#A, #B, #C…)",
                            "Multiple supersets supported (#A, #B, #C…)",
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
                              className={`h-7 px-2.5 text-xs font-semibold rounded-lg transition-all ${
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

                        {(!existingTags.includes(nextAvailableTag) || existingTags.length === 0) && (
                          <Button
                            type="button"
                            size="sm"
                            variant={effectiveTag === nextAvailableTag ? "default" : "outline"}
                            onClick={() => handleSelectSuperSetTag(nextAvailableTag)}
                            className={`h-7 px-2.5 text-xs font-semibold rounded-lg border-dashed transition-all ${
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
                            #{effectiveTag} • {pick(`Ejercicio #${effectiveOrder}`, `Exercise #${effectiveOrder}`)}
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
                      <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5 space-y-2">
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
                          <span className="text-[10px] text-muted-foreground">
                            {pick("Reemplaza el descanso en las series", "Overrides rest across sets")}
                          </span>
                        </div>

                        <div className="grid sm:grid-cols-[1fr_auto] gap-2 items-center">
                          <RestTimeInput
                            value={combinedRestTime}
                            onChange={handleCombinedRestTimeChange}
                            placeholder={pick("Ej. 90", "e.g. 90")}
                            compact
                          />
                          <div className="flex items-center gap-1 flex-wrap">
                            {["30", "60", "90", "120", "180"].map((time) => (
                              <Button
                                key={time}
                                type="button"
                                size="sm"
                                variant={combinedRestTime === time ? "default" : "outline"}
                                className={`h-8 px-2 text-xs ${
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

              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display text-sm flex items-center gap-1.5 text-foreground">
                  <Layers className="h-4 w-4 text-primary-glow" />
                  {pick(`Series programadas (${sets.length})`, `Planned sets (${sets.length})`)}
                </h3>
              </div>

              <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                {sets.map((set, idx) => (
                  <div
                    key={set.id}
                    className="rounded-lg border border-border bg-background/40 p-3 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="h-6 w-6 rounded bg-primary/10 border border-primary/30 flex items-center justify-center text-[10px] font-display text-primary-glow">
                          {idx + 1}
                        </div>
                        <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
                          {pick(`Serie ${idx + 1}`, `Set ${idx + 1}`)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => copySet(set)}
                          className="h-7 px-2 text-[11px] text-muted-foreground hover:text-primary-glow hover:bg-primary/10"
                          title={pick("Copiar valores de esta serie para pegar", "Copy set values")}
                        >
                          <Copy className="h-3.5 w-3.5 mr-1" /> {pick("Copiar", "Copy")}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => duplicateSet(set)}
                          className="h-7 px-2 text-[11px] text-muted-foreground hover:text-primary-glow hover:bg-primary/10"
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
                          disabled={sets.length === 1}
                          onClick={() => removeSet(set.id)}
                          className="h-7 w-7 p-0 text-destructive hover:bg-destructive/10"
                          title={pick("Eliminar serie", "Remove set")}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">
                          Reps
                        </Label>
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          value={set.targetReps}
                          onChange={(e) => updateSet(set.id, { targetReps: e.target.value })}
                          className="h-8 mt-1 bg-background/60 text-xs"
                          placeholder="12"
                        />
                      </div>
                      <div>
                        <Label className="text-[10px] uppercase tracking-widest text-muted-foreground flex items-center gap-1">
                          <Layers className="h-3 w-3" /> {pick("Peso", "Weight")}
                        </Label>
                        <WeightInput
                          value={set.targetWeight}
                          onChange={(val) => updateSet(set.id, { targetWeight: val })}
                          compact
                          className="mt-1"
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
                          onChange={(val) => updateSet(set.id, { restTime: val })}
                          disabled={isSuperSet}
                          compact
                          className="mt-1"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-2 mt-2">
                <Button
                  type="button"
                  onClick={addSet}
                  variant="outline"
                  size="sm"
                  className="w-full flex-1 border-dashed border-primary/40 hover:bg-primary/10 text-xs"
                >
                  <Plus className="h-3.5 w-3.5 mr-1 text-primary-glow" />{" "}
                  {pick("Añadir nueva serie (arriba)", "Add new set (at top)")}
                </Button>
                {copiedSet && (
                  <Button
                    type="button"
                    onClick={pasteSet}
                    variant="outline"
                    size="sm"
                    className="w-full sm:w-auto border-primary/60 bg-primary/10 hover:bg-primary/20 text-primary-glow text-xs"
                    title={pick("Pegar la serie copiada arriba", "Paste copied set at top")}
                  >
                    <ClipboardPaste className="h-3.5 w-3.5 mr-1" />{" "}
                    {pick("Pegar serie", "Paste set")} ({copiedSet.targetReps} reps •{" "}
                    {formatWeightWithEquivalent(copiedSet.targetWeight)})
                  </Button>
                )}
              </div>
            </div>

            {/* Notes */}
            <div>
              <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {pick("Notas / Indicaciones", "Notes / Cues")}
              </Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={pick(
                  "Observaciones de técnica, tempo, sensaciones…",
                  "Technique, tempo, or training cues…",
                )}
                maxLength={500}
                className="mt-1.5 h-16 bg-background/60 border-border focus-visible:ring-primary/40 text-xs"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            {hasDraft && (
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
            <Button variant="ghost" onClick={handleClose} disabled={saving}>
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving}
              className="bg-gradient-primary hover:opacity-90 shadow-glow"
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> {t("common.saving")}
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-1.5" />{" "}
                  {pick("Guardar ejercicio", "Save exercise")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Subdialog: Create Brand New Exercise */}
      <Dialog
        open={showNewExerciseDialog}
        onOpenChange={(open) => {
          setShowNewExerciseDialog(open);
        }}
      >
        <DialogContent className="bg-popover/95 backdrop-blur-xl border-primary/40 shadow-elevated sm:max-w-md max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary-glow" />
              {pick("Crear nuevo ejercicio", "Create new exercise")}
            </DialogTitle>
            <DialogDescription>
              {pick(
                "Crea un ejercicio personalizado para tus rutinas.",
                "Create a custom exercise for your routines.",
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {pick("Grupo Muscular", "Muscle Group")}
              </Label>
              <Select
                value={newExerciseForm.muscleGroupId ? String(newExerciseForm.muscleGroupId) : ""}
                onValueChange={(val) =>
                  setNewExerciseForm((prev) => ({ ...prev, muscleGroupId: Number(val) }))
                }
              >
                <SelectTrigger className="mt-1.5 bg-input/60">
                  <SelectValue
                    placeholder={pick("Selecciona grupo muscular", "Select muscle group")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {muscleGroups.map((g) => (
                    <SelectItem key={g.id} value={String(g.id)}>
                      {g.name}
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
                onChange={(e) => setNewExerciseForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder={t("exercises.fieldNamePlaceholder")}
                className="mt-1.5 bg-background/60"
              />
            </div>

            <div>
              <Label className="text-[11px] uppercase tracking-widest text-muted-foreground">
                {pick("Descripción", "Description")}
              </Label>
              <Textarea
                value={newExerciseForm.description}
                onChange={(e) =>
                  setNewExerciseForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder={pick(
                  "Detalles sobre ejecución, agarre…",
                  "Execution, grip, or technique details…",
                )}
                className="mt-1.5 bg-background/60 text-xs h-16"
              />
            </div>

            <div>
              <Label className="text-[11px] uppercase tracking-widest text-muted-foreground mb-1 block">
                {t("exercises.fieldVideo")}
              </Label>
              <ExerciseVideoSelector
                videoMode={newExerciseVideoMode}
                onVideoModeChange={setNewExerciseVideoMode}
                videoUrl={newExerciseForm.videoUrl}
                onVideoUrlChange={(url) =>
                  setNewExerciseForm((prev) => ({ ...prev, videoUrl: url }))
                }
                selectedFile={selectedExerciseVideoFile}
                onFileSelected={setSelectedExerciseVideoFile}
                uploading={isUploadingVideo}
                uploadProgress={videoUploadProgress}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setShowNewExerciseDialog(false)}
              disabled={savingNewExercise}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSaveNewExercise}
              disabled={savingNewExercise}
              className="bg-gradient-primary hover:opacity-90 shadow-glow"
            >
              {savingNewExercise ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> {t("common.saving")}
                </>
              ) : (
                t("exercises.createExerciseBtn")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
