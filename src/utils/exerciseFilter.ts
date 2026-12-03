import { UserAuth } from "@/types/auth";
import { translate } from "@/i18n";

/**
 * Determina si el usuario actual es un cliente independiente.
 * Un cliente es independiente si su rol es "student" y no tiene un entrenador asignado
 * (myCoachId es 0, undefined, null o el ID legado 9).
 */
export function isUserIndependent(user: UserAuth | null | undefined): boolean {
  if (!user) return false;

  const userId = Number(user.id);
  const studentId = Number(user.studentId);
  const coachId = Number(user.coachId);
  const myCoachId = Number(user.myCoachId);

  // El usuario con ID 53 (o studentId 23) siempre se considera independiente
  if (userId === 53 || studentId === 23) {
    return true;
  }

  // Cualquier usuario que dependa del coachId 9 (sea en myCoachId o coachId legado) es independiente
  if (coachId === 9 || myCoachId === 9) {
    return true;
  }

  // Si es un entrenador real (tiene coachId asignado > 0 y distinto de 9), no es independiente
  if (user.role === "coach" && coachId > 0 && coachId !== 9) {
    return false;
  }

  // Si tiene un entrenador asignado real (distinto de 0 y del ID legado 9), no es independiente
  if (myCoachId && !isNaN(myCoachId) && myCoachId !== 0 && myCoachId !== 9) {
    return false;
  }

  return true;
}

/**
 * Resuelve el `coachId` que debe enviarse al backend al consultar ejercicios por grupo muscular.
 * - Entrenador real: su propio `coachId`.
 * - Cliente con entrenador asignado: `myCoachId`.
 * - Cliente independiente: `null` (sus ejercicios custom se guardan con `coachId = null` y se filtran por `[studentId:X]`).
 */
export function resolveCoachIdForExerciseQuery(
  user: UserAuth | null | undefined,
): number | null {
  if (!user || isUserIndependent(user)) return null;
  if (user.role === "coach") {
    const cId = Number(user.coachId);
    return cId > 0 ? cId : null;
  }
  const myCId = Number(user.myCoachId);
  return myCId > 0 ? myCId : null;
}

/**
 * Determina si un ejercicio pertenece a una variante/personalizado (del entrenador o alumno)
 * frente a la biblioteca base de PyrosFit.
 */
export function isVariantExercise(exercise: {
  isCustom?: boolean;
  coachId?: number | null;
}): boolean {
  return Boolean(exercise.isCustom) || (Number(exercise.coachId) > 0);
}

/**
 * Agrega el tag del studentId al final de la descripción del ejercicio.
 * Ejemplo: "Hacer con pausa abajo [studentId:15]"
 */
export function formatExerciseDescriptionWithStudentId(
  description: string | null | undefined,
  studentId: number | string,
): string {
  const baseDesc = (description || "").trim();
  const idStr = String(studentId).trim();
  if (!idStr || idStr === "0") return baseDesc;

  const tag = `[studentId:${idStr}]`;
  if (baseDesc.includes(tag)) {
    return baseDesc;
  }
  return baseDesc ? `${baseDesc} ${tag}` : tag;
}

/**
 * Limpia el tag de studentId y normaliza puntuación/HTML residual de la descripción
 * para mostrar un texto limpio en la interfaz.
 */
export function cleanExerciseDescription(description: string | null | undefined): string {
  if (!description) return "";
  let text = description.replace(/\[student(?:Id)?:\s*\d+\]/gi, " ");
  text = text.replace(/<[^>]*>/g, " ");
  text = text.replace(/([.,:;!?])([A-Za-z\u00C0-\u00FF])/g, "$1 $2");
  text = text.replace(/([:;!?])(\d)/g, "$1 $2");
  text = text.replace(/(?<!\d)([.,])(\d)/g, "$1 $2");
  text = text.replace(/[ \t]+/g, " ").trim();
  return text;
}

/**
 * Filtra la lista de ejercicios según el usuario y alcance:
 * - Entrenador: ve la biblioteca base de PyrosFit (`!isCustom && !coachId`) y ÚNICAMENTE sus propios ejercicios (`coachId == user.coachId`).
 * - Cliente con entrenador asignado: ve la biblioteca base y los ejercicios de su entrenador (`coachId == user.myCoachId`).
 * - Cliente independiente: ve la biblioteca base y ÚNICAMENTE sus propios ejercicios personalizados (`[studentId:X]` en la descripción).
 */
export function filterExercisesForUser<
  T extends { isCustom?: boolean; coachId?: number | null; description?: string | null },
>(
  exercisesList: T[],
  user: UserAuth | null | undefined,
  currentStudentId?: number | string,
): T[] {
  const isBaseLibrary = (exercise: T) =>
    !exercise.isCustom && (!exercise.coachId || Number(exercise.coachId) === 0);

  if (!isUserIndependent(user)) {
    const effectiveCoachId = resolveCoachIdForExerciseQuery(user);
    return exercisesList.filter((exercise) => {
      if (isBaseLibrary(exercise)) {
        return true;
      }
      if (effectiveCoachId && effectiveCoachId > 0) {
        return Number(exercise.coachId) === effectiveCoachId;
      }
      return false;
    });
  }

  const effectiveId = String(currentStudentId || user?.studentId || "").trim();

  return exercisesList.filter((exercise) => {
    // 1. Ejercicios globales / base de PyrosFit: visibles para todos
    if (isBaseLibrary(exercise)) {
      return true;
    }

    // 2. Si es personalizado, solo lo ve si la descripción contiene su studentId
    const desc = exercise.description || "";
    if (!desc || !effectiveId || effectiveId === "0") {
      return false;
    }

    const regex = new RegExp(`\\[student(?:Id)?:\\s*${effectiveId}\\]`, "i");
    return (
      regex.test(desc) ||
      desc.includes(`studentId:${effectiveId}`) ||
      desc.includes(`student:${effectiveId}`)
    );
  });
}

/**
 * Estructura resultante de agrupar ejercicios por superserie / biseries.
 */
export interface GroupedExercisesResult<T> {
  groups: Record<string, T[]>;
  standalone: T[];
  blocks: RoutineBlock<T>[];
}

export type RoutineBlock<T> =
  | { type: "standalone"; exercise: T }
  | { type: "superset"; tag: string; exercises: T[]; muscleGroupsTitle: string };

/**
 * Agrupa una lista de ejercicios por su superSetTag (ej. "A", "B").
 * Ordena los ejercicios dentro de cada superserie por su superSetOrder.
 */
export function groupExercisesBySuperSet<
  T extends { superSetTag?: string | null; superSetOrder?: number | null; muscleGroupName?: string },
>(exercisesList: T[]): GroupedExercisesResult<T> {
  const groups: Record<string, T[]> = {};
  const standalone: T[] = [];
  const blocks: RoutineBlock<T>[] = [];
  const seenGroups = new Set<string>();

  exercisesList.forEach((ex) => {
    const tag = (ex.superSetTag || "").trim();
    if (tag) {
      if (!groups[tag]) {
        groups[tag] = [];
      }
      groups[tag].push(ex);
    } else {
      standalone.push(ex);
    }
  });

  Object.keys(groups).forEach((tag) => {
    groups[tag].sort((a, b) => (Number(a.superSetOrder) || 0) - (Number(b.superSetOrder) || 0));
  });

  exercisesList.forEach((ex) => {
    const tag = (ex.superSetTag || "").trim();
    if (tag) {
      if (!seenGroups.has(tag)) {
        seenGroups.add(tag);
        const groupExercises = groups[tag];
        const muscleTitles = Array.from(
          new Set(groupExercises.map((e) => e.muscleGroupName).filter(Boolean)),
        ).join(" + ");

        blocks.push({
          type: "superset",
          tag,
          exercises: groupExercises,
          muscleGroupsTitle: muscleTitles || translate("common.superset"),
        });
      }
    } else {
      blocks.push({
        type: "standalone",
        exercise: ex,
      });
    }
  });

  return { groups, standalone, blocks };
}

/**
 * Genera el título combinado de grupos musculares para una lista de ejercicios (ej. "Pecho + Espalda").
 */
export function getMuscleGroupsTitle<T extends { muscleGroupName?: string }>(
  exercises: T[],
): string {
  const uniqueGroups = Array.from(
    new Set(exercises.map((e) => e.muscleGroupName).filter(Boolean)),
  );
  return uniqueGroups.length > 0 ? uniqueGroups.join(" + ") : translate("common.workout");
}

export const SUPERSET_TAG_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

export function getNextAvailableSuperSetTag(usedTags: string[]): string {
  const upperUsed = new Set(
    usedTags.map((t) => (t || "").trim().toUpperCase()).filter(Boolean),
  );
  for (const letter of SUPERSET_TAG_LETTERS) {
    if (!upperUsed.has(letter)) {
      return letter;
    }
  }
  return `C${upperUsed.size + 1}`;
}
