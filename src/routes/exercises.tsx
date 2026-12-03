import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppShell } from "@/components/AppShell";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { notify } from "@/components/NotificationCenter";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import {
  canDeleteExercise,
  canEditGeneralExercises,
  canManageExercise as canEditExerciseHelper,
  isGeneralExercise,
} from "@/utils/admin";
import { translate, useTranslation } from "@/i18n";
import {
  getExerciseByCoachId,
  getMuscleGroups,
  postExercise,
  updateExercise,
  deleteExercise,
} from "@/services/routine.service";
import {
  cleanExerciseDescription,
  filterExercisesForUser,
  formatExerciseDescriptionWithStudentId,
  isUserIndependent,
} from "@/utils/exerciseFilter";
import {
  getFileContentType,
  getPresignedVideoUrl,
  getServeUrl,
  getServeDownloadUrl,
  invalidateDownloadUrlCache,
  uploadFileToPresignedUrl,
} from "@/services/storage.service";
import { GetExerciseDto, GetMuscleGroupDto } from "@/dtos/exerciseDto";
import { VideoThumbnail } from "@/components/VideoThumbnail";
import {
  Dumbbell,
  Search,
  Plus,
  Pencil,
  Trash2,
  PlayCircle,
  Video,
  VideoOff,
  X,
  Filter,
  Sparkles,
  ListFilter,
  LayoutGrid,
  Upload,
  Link2,
  Loader2,
  FileVideo,
  CheckCircle2,
} from "lucide-react";

export const Route = createFileRoute("/exercises")({
  head: () => ({
    meta: [
      { title: translate("exercises.metaTitle") },
      {
        name: "description",
        content: translate("exercises.metaDesc"),
      },
    ],
  }),
  loader: async () => {
    const auth = useAuthStore.getState();
    const coachId = auth.user?.coachId || auth.user?.id || 1;

    const [muscleGroups, exercises] = await Promise.all([
      getMuscleGroups().catch((err) => {
        console.error("Error al cargar grupos musculares:", err);
        return [] as GetMuscleGroupDto[];
      }),
      getExerciseByCoachId(coachId).catch((err) => {
        console.error("Error al cargar ejercicios del coach:", err);
        return [] as GetExerciseDto[];
      }),
    ]);

    return {
      muscleGroups,
      exercises,
      coachId,
    };
  },
  component: EjerciciosPage,
});

/* -------------------------------- helpers -------------------------------- */

function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/);
  return m?.[1] ?? null;
}

function thumbFor(url: string | null | undefined): string | null {
  const id = youtubeId(url);
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : null;
}

function resolveVideoUrl(videoKey?: string | null, videoUrl?: string | null): string {
  const key = videoKey?.trim();
  if (key) {
    if (key.startsWith("http://") || key.startsWith("https://")) {
      return key;
    }
    return getServeUrl(key);
  }
  const url = videoUrl?.trim();
  if (url) {
    return url;
  }
  return "";
}

/* --------------------------------- types --------------------------------- */

interface ExerciseFormState {
  name: string;
  muscleGroupId: number;
  description: string;
  videoUrl: string;
  videoKey: string;
  isCustom: boolean;
}

const FALLBACK_MUSCLE_GROUPS: GetMuscleGroupDto[] = [
  { id: 1, name: "Pecho", description: "Pectorales", imageUrl: "", createdAt: "" },
  { id: 2, name: "Espalda", description: "Dorsales y trapecios", imageUrl: "", createdAt: "" },
  { id: 3, name: "Hombros", description: "Deltoides", imageUrl: "", createdAt: "" },
  { id: 4, name: "Bíceps", description: "Bíceps braquial", imageUrl: "", createdAt: "" },
  { id: 5, name: "Tríceps", description: "Tríceps braquial", imageUrl: "", createdAt: "" },
  { id: 6, name: "Cuádriceps", description: "Pierna frontal", imageUrl: "", createdAt: "" },
  { id: 7, name: "Isquiotibiales", description: "Femorales", imageUrl: "", createdAt: "" },
  { id: 8, name: "Glúteos", description: "Glúteos", imageUrl: "", createdAt: "" },
  { id: 9, name: "Pantorrillas", description: "Gemelos y sóleo", imageUrl: "", createdAt: "" },
  { id: 10, name: "Abdomen", description: "Core", imageUrl: "", createdAt: "" },
];

/* --------------------------------- page ---------------------------------- */

function EjerciciosPage() {
  const { t } = useTranslation();
  const {
    muscleGroups: loadedMuscleGroups,
    exercises: initialExercises,
    coachId: loaderCoachId,
  } = Route.useLoaderData();
  const { user } = useAuthStore();
  const canEditGeneral = canEditGeneralExercises(user);
  const currentUserId = Number(user?.id || 0);
  const currentCoachId = user?.coachId || user?.id || loaderCoachId || 1;

  const canManageExercise = (item: GetExerciseDto) =>
    canEditExerciseHelper(item, user, currentCoachId);

  const canRemoveExercise = (item: GetExerciseDto) =>
    canDeleteExercise(item, user, currentCoachId);

  const muscleGroups = loadedMuscleGroups.length > 0 ? loadedMuscleGroups : FALLBACK_MUSCLE_GROUPS;

  const [items, setItems] = useState<GetExerciseDto[]>(initialExercises);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<string>("__ALL__");
  const [onlyVideo, setOnlyVideo] = useState(false);
  const [view, setView] = useState<"grid" | "list">("grid");

  // Form states
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GetExerciseDto | null>(null);
  const [videoMode, setVideoMode] = useState<"upload" | "url">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<ExerciseFormState>({
    name: "",
    muscleGroupId: muscleGroups[0]?.id || 1,
    description: "",
    videoUrl: "",
    videoKey: "",
    isCustom: true,
  });

  // Action states
  const [toDelete, setToDelete] = useState<GetExerciseDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [preview, setPreview] = useState<GetExerciseDto | null>(null);
  const [activeVideoUrl, setActiveVideoUrl] = useState<string>("");
  const [loadingVideo, setLoadingVideo] = useState<boolean>(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  useEffect(() => {
    if (!preview) {
      setActiveVideoUrl("");
      setLoadingVideo(false);
      setVideoError(null);
      return;
    }

    const raw = preview.videoUrl || preview.videoKey;
    if (!raw) {
      setActiveVideoUrl("");
      setVideoError(null);
      return;
    }

    const ytId = youtubeId(raw);
    if (ytId) {
      setActiveVideoUrl(`https://www.youtube.com/embed/${ytId}?autoplay=1`);
      setVideoError(null);
      return;
    }

    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      setActiveVideoUrl(raw);
      setVideoError(null);
      return;
    }

    // Storage Key: solicitar la downloadUrl real firmada a /api/Storage/serve con forceRefresh
    setLoadingVideo(true);
    setVideoError(null);
    getServeDownloadUrl(raw, true)
      .then((url) => {
        if (!url) {
          setVideoError(t("exercises.videoLinkError"));
        } else {
          setActiveVideoUrl(url);
        }
      })
      .catch((err) => {
        console.error("Error al cargar URL del video:", err);
        setVideoError(t("exercises.videoLoadError"));
      })
      .finally(() => {
        setLoadingVideo(false);
      });
  }, [preview, t]);

  // Filtered exercises
  const filtered = useMemo(() => {
    const visibleItems = filterExercisesForUser(items, user);
    const q = query.trim().toLowerCase();
    return visibleItems.filter((e) => {
      const muscleName =
        e.muscleGroup || muscleGroups.find((m) => m.id === e.muscleGroupId)?.name || "";
      const matchesGroup = group === "__ALL__" || muscleName === group;
      const hasVideo = !!(e.videoKey?.trim() || e.videoUrl?.trim());
      const matchesVideo = !onlyVideo || hasVideo;
      const cleanDesc = cleanExerciseDescription(e.description);
      const matchesQuery =
        !q ||
        e.name.toLowerCase().includes(q) ||
        muscleName.toLowerCase().includes(q) ||
        (cleanDesc && cleanDesc.toLowerCase().includes(q));

      return matchesGroup && matchesVideo && matchesQuery;
    });
  }, [items, query, group, onlyVideo, muscleGroups, user]);

  const withVideoCount = useMemo(() => {
    return items.filter((e) => !!(e.videoKey?.trim() || e.videoUrl?.trim())).length;
  }, [items]);

  function openCreate() {
    setEditing(null);
    setSelectedFile(null);
    setUploadProgress(0);
    setVideoMode("upload");
    setForm({
      name: "",
      muscleGroupId: muscleGroups[0]?.id || 1,
      description: "",
      videoUrl: "",
      videoKey: "",
      isCustom: true,
    });
    setFormOpen(true);
  }

  function openEdit(item: GetExerciseDto) {
    if (!canManageExercise(item)) {
      notify.error(
        t("exercises.restrictedAccess"),
        t("exercises.onlyAdminOrSupervisorEditGeneral"),
      );
      return;
    }
    setEditing(item);
    setSelectedFile(null);
    setUploadProgress(0);
    const hasExternalUrl = youtubeId(item.videoKey || item.videoUrl);
    setVideoMode(hasExternalUrl ? "url" : "upload");
    setForm({
      name: item.name,
      muscleGroupId: item.muscleGroupId || muscleGroups[0]?.id || 1,
      description: cleanExerciseDescription(item.description) || "",
      videoUrl: item.videoUrl || (hasExternalUrl ? item.videoKey || "" : ""),
      videoKey: item.videoKey || "",
      isCustom: item.isCustom,
    });
    setFormOpen(true);
  }

  const handleVideoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("video/")) {
      notify.error(t("exercises.invalidFormatTitle"), t("exercises.invalidFormatDesc"));
      return;
    }

    if (file.size > 50 * 1024 * 1024) {
      notify.error(t("exercises.fileTooLargeTitle"), t("exercises.fileTooLargeDesc"));
      return;
    }

    setSelectedFile(file);
  };

  async function handleSave() {
    if (saving) return;

    if (!form.name.trim()) {
      notify.error(t("exercises.missingNameTitle"), t("exercises.missingNameDesc"));
      return;
    }

    if (videoMode === "url" && form.videoUrl.trim()) {
      if (!/^https?:\/\//i.test(form.videoUrl.trim())) {
        notify.error(t("exercises.invalidUrlTitle"), t("exercises.invalidUrlDesc"));
        return;
      }
    }

    setSaving(true);
    let finalVideoKey = form.videoKey;
    const muscleName =
      muscleGroups.find((m) => m.id === form.muscleGroupId)?.name || t("common.general");

    try {
      if (editing) {
        const isEditingGeneral = isGeneralExercise(editing);
        if (isEditingGeneral && !canEditGeneral) {
          notify.error(
            t("exercises.restrictedAccess"),
            t("exercises.onlyAdminOrSupervisorEditGeneral"),
          );
          return;
        }

        // 1. Si estamos editando y seleccionó un archivo nuevo de video
        if (videoMode === "upload" && selectedFile) {
          setUploading(true);
          setUploadProgress(0);
          notify.info(t("exercises.uploadingToR2"));

          const contentType = getFileContentType(selectedFile);
          const presign = await getPresignedVideoUrl({
            trainerId: isEditingGeneral ? undefined : editing.coachId || currentCoachId,
            exerciseId: editing.id,
            fileName: selectedFile.name,
            contentType,
            userId: currentUserId || undefined,
            expiresInSeconds: 600,
          });

          await uploadFileToPresignedUrl(
            presign.uploadUrl,
            selectedFile,
            contentType,
            (percent) => setUploadProgress(percent),
          );

          finalVideoKey = presign.key;
          invalidateDownloadUrlCache(editing?.videoKey);
          invalidateDownloadUrlCache(finalVideoKey);
          setUploading(false);
        } else if (videoMode === "url") {
          finalVideoKey = form.videoUrl.trim();
        }

        const independent = isUserIndependent(user);
        const effectiveStudentId = user?.studentId ? Number(user.studentId) : undefined;
        let finalDescription = form.description.trim();
        if (independent && effectiveStudentId && !isEditingGeneral) {
          finalDescription = formatExerciseDescriptionWithStudentId(
            finalDescription,
            effectiveStudentId,
          );
        }

        const preservedCoachId = isEditingGeneral ? null : editing.coachId ?? currentCoachId;
        const preservedIsCustom = isEditingGeneral ? false : editing.isCustom;

        // 2. Actualizar ejercicio en BD
        await updateExercise(editing.id, {
          coachId: preservedCoachId,
          name: form.name.trim(),
          description: finalDescription,
          muscleGroupId: Number(form.muscleGroupId),
          videoKey: finalVideoKey || null,
          videoUrl: finalVideoKey || null,
          isCustom: preservedIsCustom,
        });

        setItems((prev) =>
          prev.map((e) =>
            Number(e.id) === Number(editing.id)
              ? {
                  ...e,
                  coachId: preservedCoachId,
                  name: form.name.trim(),
                  description: finalDescription,
                  muscleGroupId: Number(form.muscleGroupId),
                  muscleGroup: muscleName,
                  videoKey: finalVideoKey,
                  videoUrl: finalVideoKey,
                  isCustom: preservedIsCustom,
                }
              : e,
          ),
        );

        notify.updated(t("exercises.updatedToast"), form.name.trim());
      } else {
        // 3. Crear ejercicio nuevo en BD
        const independent = isUserIndependent(user);
        const effectiveStudentId = user?.studentId ? Number(user.studentId) : undefined;
        const createAsGeneral = canEditGeneral && !form.isCustom;
        let finalDescription = form.description.trim();
        if (independent && effectiveStudentId && !createAsGeneral) {
          finalDescription = formatExerciseDescriptionWithStudentId(
            finalDescription,
            effectiveStudentId,
          );
        }

        const targetCoachId = createAsGeneral ? null : independent ? null : currentCoachId;
        const targetIsCustom = createAsGeneral ? false : true;

        if (videoMode === "url") {
          finalVideoKey = form.videoUrl.trim();
        } else {
          finalVideoKey = "";
        }

        const responseData = await postExercise({
          coachId: targetCoachId,
          name: form.name.trim(),
          description: finalDescription,
          muscleGroupId: Number(form.muscleGroupId),
          videoKey: finalVideoKey || null,
          videoUrl: finalVideoKey || null,
          isCustom: targetIsCustom,
        });

        const newId = responseData?.id || responseData?.exercise?.id || Date.now();

        // Si el usuario seleccionó un archivo de video, ahora que el ejercicio existe en BD lo subimos a R2
        if (videoMode === "upload" && selectedFile && newId) {
          setUploading(true);
          setUploadProgress(0);
          notify.info(t("exercises.uploadingToR2"));

          const contentType = getFileContentType(selectedFile);
          const presign = await getPresignedVideoUrl({
            trainerId: createAsGeneral ? undefined : currentCoachId,
            exerciseId: Number(newId),
            fileName: selectedFile.name,
            contentType,
            userId: currentUserId || undefined,
            expiresInSeconds: 600,
          });

          await uploadFileToPresignedUrl(
            presign.uploadUrl,
            selectedFile,
            contentType,
            (percent) => setUploadProgress(percent),
          );

          finalVideoKey = presign.key;
          invalidateDownloadUrlCache(finalVideoKey);
          setUploading(false);

          await updateExercise(Number(newId), {
            coachId: targetCoachId,
            name: form.name.trim(),
            description: finalDescription,
            muscleGroupId: Number(form.muscleGroupId),
            videoKey: finalVideoKey,
            videoUrl: finalVideoKey,
            isCustom: targetIsCustom,
          });
        }

        const createdItem: GetExerciseDto = {
          id: newId,
          coachId: targetCoachId,
          name: form.name.trim(),
          description: finalDescription,
          muscleGroupId: Number(form.muscleGroupId),
          muscleGroup: muscleName,
          videoKey: finalVideoKey,
          videoUrl: videoMode === "url" ? form.videoUrl.trim() : "",
          isCustom: targetIsCustom,
        };

        setItems((prev) => [createdItem, ...prev]);
        notify.created(t("exercises.createdToast"), form.name.trim());
      }

      setFormOpen(false);
      setEditing(null);
      setSelectedFile(null);
      setUploadProgress(0);
    } catch (err: any) {
      console.error("Error al guardar ejercicio:", err);
      notify.error(
        t("exercises.saveErrorTitle"),
        err?.response?.data?.message || t("exercises.saveErrorDesc"),
      );
    } finally {
      setSaving(false);
      setUploading(false);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    if (!canRemoveExercise(toDelete)) {
      notify.error(t("exercises.restrictedAccess"), t("exercises.onlyAdminDeleteGeneral"));
      setToDelete(null);
      return;
    }
    setDeleting(true);

    try {
      await deleteExercise(toDelete.id);
      setItems((prev) => prev.filter((e) => e.id !== toDelete.id));
      notify.deleted(t("exercises.deletedToast"), toDelete.name);
      setToDelete(null);
    } catch (err: any) {
      console.error("Error al eliminar ejercicio:", err);
      notify.error(
        t("exercises.deleteErrorTitle"),
        err?.response?.data?.message || t("exercises.deleteErrorDesc"),
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
        {/* Header */}
        <header className="rounded-2xl border border-border bg-gradient-card p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-xl bg-gradient-primary flex items-center justify-center shadow-glow shrink-0">
                <Dumbbell className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="text-2xl font-display tracking-wide">{t("exercises.title")}</h1>
                <p className="text-sm text-muted-foreground">{t("exercises.subtitle")}</p>
              </div>
            </div>
            <Button onClick={openCreate} className="bg-gradient-primary shadow-glow">
              <Plus className="h-4 w-4 mr-2" /> {t("exercises.newExercise")}
            </Button>
          </div>

          <div className="grid grid-cols-3 gap-3 mt-5">
            {[
              { label: t("exercises.statTotal"), value: items.length, icon: Dumbbell },
              { label: t("exercises.statWithVideo"), value: withVideoCount, icon: Video },
              {
                label: t("exercises.statWithoutVideo"),
                value: items.length - withVideoCount,
                icon: VideoOff,
              },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-border bg-card/50 p-3">
                <div className="flex items-center gap-2 text-muted-foreground text-xs">
                  <s.icon className="h-3.5 w-3.5" />
                  {s.label}
                </div>
                <p className="text-2xl font-semibold mt-1">{s.value}</p>
              </div>
            ))}
          </div>
        </header>

        {/* Filters */}
        <Card className="p-4 bg-gradient-card border-border space-y-4">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative flex-1">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("exercises.searchPlaceholder")}
                className="pl-9"
              />
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                <Switch checked={onlyVideo} onCheckedChange={setOnlyVideo} />
                {t("exercises.onlyWithVideo")}
              </label>
              <div className="flex rounded-lg border border-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setView("grid")}
                  aria-label={t("exercises.gridView")}
                  className={cn(
                    "p-2 transition-colors",
                    view === "grid"
                      ? "bg-gradient-primary text-primary-foreground"
                      : "hover:bg-accent",
                  )}
                >
                  <LayoutGrid className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setView("list")}
                  aria-label={t("exercises.listView")}
                  className={cn(
                    "p-2 transition-colors",
                    view === "list"
                      ? "bg-gradient-primary text-primary-foreground"
                      : "hover:bg-accent",
                  )}
                >
                  <ListFilter className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Filter className="h-3.5 w-3.5 text-muted-foreground" />
            <button
              type="button"
              onClick={() => setGroup("__ALL__")}
              className={cn(
                "px-3 py-1 rounded-full text-xs border transition-all",
                group === "__ALL__"
                  ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow"
                  : "border-border text-muted-foreground hover:text-foreground hover:border-primary/40",
              )}
            >
              {t("common.all")}
            </button>
            {muscleGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.name)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs border transition-all",
                  group === g.name
                    ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-primary/40",
                )}
              >
                {g.name}
              </button>
            ))}
          </div>
        </Card>

        {/* Results */}
        {filtered.length === 0 ? (
          <Card className="p-10 text-center bg-gradient-card border-border">
            <Sparkles className="h-8 w-8 mx-auto text-primary-glow mb-3" />
            <p className="font-medium">{t("exercises.emptyTitle")}</p>
            <p className="text-sm text-muted-foreground">{t("exercises.emptyDesc")}</p>
          </Card>
        ) : view === "grid" ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((e) => {
              const rawVideo = e.videoUrl?.trim() || e.videoKey?.trim();
              const hasVideo = !!rawVideo;
              const muscleName =
                e.muscleGroup ||
                muscleGroups.find((m) => m.id === e.muscleGroupId)?.name ||
                t("common.general");

              return (
                <Card
                  key={e.id}
                  className="overflow-hidden bg-gradient-card border-border hover:border-primary/40 transition-colors flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => hasVideo && setPreview(e)}
                    className="relative block w-full aspect-video bg-card/60 group overflow-hidden border-b border-border/50 text-left cursor-pointer"
                  >
                    {hasVideo ? (
                      <VideoThumbnail
                        videoKey={e.videoKey}
                        videoUrl={e.videoUrl}
                        alt={t("exercises.videoThumbAlt", { name: e.name })}
                        hoverPlay={true}
                        showPlayBadge={true}
                        className="group-hover:scale-105"
                      />
                    ) : (
                      <div className="h-full w-full flex flex-col items-center justify-center text-muted-foreground gap-1 bg-zinc-950/60">
                        <VideoOff className="h-6 w-6 text-muted-foreground/50" />
                        <span className="text-xs text-muted-foreground/60">
                          {t("exercises.withoutVideo")}
                        </span>
                      </div>
                    )}
                  </button>

                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-medium text-base truncate">{e.name}</h2>
                        <Badge variant="secondary" className="shrink-0 text-xs">
                          {muscleName}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {cleanExerciseDescription(e.description) || t("exercises.noDescription")}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-border/50">
                      {e.isCustom ? (
                        <Badge className="bg-primary/15 text-primary-glow border-primary/30 text-[10px]">
                          {t("exercises.custom")}
                        </Badge>
                      ) : (
                        <span className="text-[11px] text-muted-foreground">
                          {t("exercises.baseLibrary")}
                        </span>
                      )}

                      <div className="flex gap-1">
                        {hasVideo && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setPreview(e)}
                            aria-label={t("exercises.playVideoAria", { name: e.name })}
                            className="h-8 w-8 text-primary hover:text-primary-glow"
                          >
                            <PlayCircle className="h-4 w-4" />
                          </Button>
                        )}
                        {canManageExercise(e) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEdit(e)}
                            aria-label={t("exercises.editAria", { name: e.name })}
                            className="h-8 w-8"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                        )}
                        {canRemoveExercise(e) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setToDelete(e)}
                            aria-label={t("exercises.deleteAria", { name: e.name })}
                            className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/15"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="bg-gradient-card border-border divide-y divide-border">
            {filtered.map((e) => {
              const videoSrc = resolveVideoUrl(e.videoKey, e.videoUrl);
              const muscleName =
                e.muscleGroup ||
                muscleGroups.find((m) => m.id === e.muscleGroupId)?.name ||
                t("common.general");

              return (
                <div key={e.id} className="flex items-center gap-3 p-3 sm:p-4">
                  <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 overflow-hidden border border-border/40">
                    {e.videoKey || e.videoUrl ? (
                      <VideoThumbnail
                        videoKey={e.videoKey}
                        videoUrl={e.videoUrl}
                        showPlayBadge={false}
                        hoverPlay={false}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Dumbbell className="h-4 w-4 text-primary-glow" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-medium truncate">{e.name}</p>
                      {e.isCustom && (
                        <Badge className="bg-primary/15 text-primary-glow border-primary/30 text-[9px] px-1.5 py-0">
                          {t("exercises.own")}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      {muscleName} • {videoSrc ? t("exercises.withVideo") : t("exercises.withoutVideo")}
                      {cleanExerciseDescription(e.description)
                        ? ` — ${cleanExerciseDescription(e.description)}`
                        : ""}
                    </p>
                  </div>
                  {videoSrc && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setPreview(e)}
                      aria-label={t("exercises.viewVideoAria", { name: e.name })}
                      className="text-primary hover:text-primary-glow"
                    >
                      <PlayCircle className="h-4 w-4" />
                    </Button>
                  )}
                  {canManageExercise(e) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(e)}
                      aria-label={t("exercises.editAria", { name: e.name })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                  )}
                  {canRemoveExercise(e) && (
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setToDelete(e)}
                      aria-label={t("exercises.deleteAria", { name: e.name })}
                      className="text-destructive hover:text-destructive hover:bg-destructive/15"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              );
            })}
          </Card>
        )}
      </div>

      {/* Create / Edit Modal */}
      <Dialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) {
            setEditing(null);
            setSelectedFile(null);
            setUploadProgress(0);
          }
        }}
      >
        <DialogContent className="bg-gradient-card border-border sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display tracking-wide text-xl">
              {editing
                ? isGeneralExercise(editing)
                  ? t("exercises.modalEditGeneralTitle")
                  : t("exercises.modalEditTitle")
                : t("exercises.modalCreateTitle")}
            </DialogTitle>
            <DialogDescription>
              {editing && isGeneralExercise(editing)
                ? t("exercises.modalEditGeneralDesc")
                : t("exercises.modalDefaultDesc")}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ex-name">{t("exercises.fieldName")}</Label>
              <Input
                id="ex-name"
                value={form.name}
                onChange={(ev) => setForm({ ...form, name: ev.target.value })}
                placeholder={t("exercises.fieldNamePlaceholder")}
                disabled={saving}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("exercises.fieldMuscleGroup")}</Label>
              <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-1 rounded-lg border border-border/50 bg-card/40">
                {muscleGroups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setForm({ ...form, muscleGroupId: g.id })}
                    className={cn(
                      "px-3 py-1.5 rounded-full text-xs font-medium border transition-all",
                      form.muscleGroupId === g.id
                        ? "bg-gradient-primary text-primary-foreground border-transparent shadow-glow"
                        : "border-border text-muted-foreground hover:border-primary/40",
                    )}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Video Section: Direct R2 Upload or External URL */}
            <div className="space-y-2 p-3.5 rounded-xl border border-border bg-card/60">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Video className="h-4 w-4 text-primary" /> {t("exercises.fieldVideo")}
                </Label>
                <div className="flex items-center gap-1 bg-muted/40 p-0.5 rounded-lg border border-border/60 text-xs">
                  <button
                    type="button"
                    onClick={() => setVideoMode("upload")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5",
                      videoMode === "upload"
                        ? "bg-gradient-primary text-primary-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Upload className="h-3 w-3" /> {t("exercises.videoModeUpload")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setVideoMode("url")}
                    className={cn(
                      "px-2.5 py-1 rounded-md transition-all flex items-center gap-1.5",
                      videoMode === "url"
                        ? "bg-gradient-primary text-primary-foreground font-medium"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <Link2 className="h-3 w-3" /> {t("exercises.videoModeUrl")}
                  </button>
                </div>
              </div>

              {videoMode === "upload" ? (
                <div className="space-y-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleVideoFileSelect}
                    className="hidden"
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-border hover:border-primary/60 rounded-xl p-4 text-center cursor-pointer transition-colors bg-card/40 flex flex-col items-center justify-center gap-2 group"
                  >
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center group-hover:scale-110 transition-transform">
                      <FileVideo className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <p className="text-xs font-medium">
                        {selectedFile ? selectedFile.name : t("exercises.selectVideoPrompt")}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        {selectedFile
                          ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
                          : t("exercises.selectVideoHint")}
                      </p>
                    </div>
                  </div>

                  {form.videoKey && !selectedFile && (
                    <div className="flex items-center justify-between text-xs p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
                      <div className="flex items-center gap-2 truncate">
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                        <span className="truncate">
                          {t("exercises.currentVideo", { key: form.videoKey })}
                        </span>
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setForm({ ...form, videoKey: "" })}
                        className="h-6 text-xs text-muted-foreground hover:text-destructive"
                      >
                        {t("exercises.removeVideo")}
                      </Button>
                    </div>
                  )}

                  {uploading && (
                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between text-xs text-muted-foreground">
                        <span>{t("exercises.uploadingProgress")}</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full bg-gradient-primary transition-all duration-300"
                          style={{ width: `${uploadProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Input
                    id="ex-video"
                    value={form.videoUrl}
                    onChange={(ev) => setForm({ ...form, videoUrl: ev.target.value })}
                    placeholder={t("exercises.videoUrlPlaceholder")}
                    disabled={saving}
                  />
                  {thumbFor(form.videoUrl) && (
                    <img
                      src={thumbFor(form.videoUrl)!}
                      alt={t("exercises.videoPreviewAlt")}
                      className="rounded-lg border border-border w-full aspect-video object-cover"
                    />
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ex-desc">{t("exercises.fieldDescription")}</Label>
              <Textarea
                id="ex-desc"
                rows={3}
                value={form.description}
                onChange={(ev) => setForm({ ...form, description: ev.target.value })}
                placeholder={t("exercises.fieldDescriptionPlaceholder")}
                disabled={saving}
              />
            </div>

            {!editing && canEditGeneral && (
              <label className="flex items-center gap-3 text-sm cursor-pointer pt-1">
                <Switch
                  checked={!form.isCustom}
                  onCheckedChange={(isGeneral) => setForm({ ...form, isCustom: !isGeneral })}
                  disabled={saving}
                />
                <span>{t("exercises.publishAsGeneral")}</span>
              </label>
            )}
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => {
                setFormOpen(false);
                setEditing(null);
                setSelectedFile(null);
                setUploadProgress(0);
              }}
              disabled={saving}
            >
              {t("common.cancel")}
            </Button>
            <Button
              onClick={handleSave}
              className="bg-gradient-primary shadow-glow transition-all disabled:opacity-70 disabled:cursor-not-allowed"
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {uploading
                    ? t("exercises.uploadingVideoBtn")
                    : editing
                      ? t("exercises.savingChangesBtn")
                      : t("exercises.savingExerciseBtn")}
                </>
              ) : editing ? (
                t("common.saveChanges")
              ) : (
                t("exercises.createExerciseBtn")
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <Dialog open={!!toDelete} onOpenChange={(o) => !o && !deleting && setToDelete(null)}>
        <DialogContent className="bg-gradient-card border-border sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("exercises.deleteDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("exercises.deleteDialogDesc", { name: toDelete?.name ?? "" })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setToDelete(null)} disabled={deleting}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={deleting}>
              {deleting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> {t("common.deleting")}
                </>
              ) : (
                <>
                  <Trash2 className="h-4 w-4 mr-2" /> {t("common.delete")}
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Video Preview Modal */}
      {preview && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
          onClick={() => setPreview(null)}
        >
          <div
            className="w-full max-w-3xl bg-gradient-card border border-border rounded-2xl overflow-hidden shadow-2xl p-4 space-y-3 animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-1 border-b border-border/60">
              <div className="min-w-0">
                <p className="font-display text-lg truncate">{preview.name}</p>
                <p className="text-xs text-muted-foreground">
                  {preview.muscleGroup ||
                    muscleGroups.find((m) => m.id === preview.muscleGroupId)?.name ||
                    t("common.general")}
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setPreview(null)}
                aria-label={t("exercises.closeVideoAria")}
                className="h-8 w-8"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            {(() => {
              const raw = preview.videoUrl || preview.videoKey;
              const ytId = youtubeId(raw);

              return (
                <div className="aspect-video rounded-xl overflow-hidden border border-border bg-black flex items-center justify-center">
                  {ytId ? (
                    <iframe
                      className="h-full w-full"
                      src={`https://www.youtube.com/embed/${ytId}?autoplay=1`}
                      title={t("exercises.demoVideoTitle", { name: preview.name })}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  ) : loadingVideo ? (
                    <div className="flex flex-col items-center justify-center p-8 text-muted-foreground gap-3">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-xs">{t("exercises.loadingVideo")}</p>
                    </div>
                  ) : videoError ? (
                    <div className="flex flex-col items-center justify-center p-6 text-muted-foreground gap-2 text-center">
                      <VideoOff className="h-8 w-8 text-destructive" />
                      <p className="text-sm font-medium text-destructive">{videoError}</p>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setLoadingVideo(true);
                          setVideoError(null);
                          getServeDownloadUrl(raw, true)
                            .then((url) => {
                              if (url) setActiveVideoUrl(url);
                              else setVideoError(t("exercises.videoFetchError"));
                            })
                            .finally(() => setLoadingVideo(false));
                        }}
                        className="mt-2"
                      >
                        {t("common.retry")}
                      </Button>
                    </div>
                  ) : activeVideoUrl ? (
                    <video
                      key={activeVideoUrl}
                      className="h-full w-full object-contain bg-black"
                      src={activeVideoUrl}
                      controls
                      playsInline
                      preload="auto"
                      onError={(e) => {
                        const err = e.currentTarget.error;
                        console.error("Error reproductor HTML5:", err?.code, err?.message);
                        setVideoError(t("exercises.videoFormatError"));
                      }}
                    />
                  ) : (
                    <div className="text-center text-muted-foreground p-6">
                      <VideoOff className="h-10 w-10 mx-auto mb-2 text-muted-foreground/60" />
                      <p className="text-sm">{t("exercises.noVideoAvailable")}</p>
                    </div>
                  )}
                </div>
              );
            })()}

            {cleanExerciseDescription(preview.description) && (
              <p className="text-xs text-muted-foreground bg-card/60 p-3 rounded-lg border border-border/40">
                {cleanExerciseDescription(preview.description)}
              </p>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
