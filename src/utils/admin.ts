import { UserAuth } from "@/types/auth";

export interface ExercisePermissionTarget {
  coachId?: number | null;
  isCustom?: boolean;
}

/**
 * Determina si el usuario autenticado tiene permisos de administrador.
 */
export function isAdminUser(user?: UserAuth | null): boolean {
  if (!user) return false;

  const candidate = user as UserAuth & {
    isAdmin?: boolean;
    roleName?: string;
  };

  return (
    candidate.isAdmin === true ||
    (candidate.role as string | undefined)?.toLowerCase() === "admin" ||
    candidate.roleName?.toLowerCase() === "admin"
  );
}

/**
 * Determina si el usuario autenticado tiene rol de Supervisor
 * (puede crear/editar ejercicios de la biblioteca base, pero NO borrarlos).
 */
export function isSupervisorUser(user?: UserAuth | null): boolean {
  if (!user) return false;

  const candidate = user as UserAuth & {
    isSupervisor?: boolean;
    roleName?: string;
  };

  return (
    candidate.isSupervisor === true ||
    candidate.roleName?.toLowerCase() === "supervisor"
  );
}

/**
 * Determina si el usuario puede crear o editar ejercicios de la biblioteca base
 * (incluyendo subir/reemplazar videos demostrativos).
 */
export function canEditGeneralExercises(user?: UserAuth | null): boolean {
  return isAdminUser(user) || isSupervisorUser(user);
}

/**
 * Determina si el ejercicio pertenece a la biblioteca base de PyrosFit.
 */
export function isGeneralExercise(exercise?: ExercisePermissionTarget | null): boolean {
  if (!exercise) return false;
  return !exercise.coachId || Number(exercise.coachId) === 0 || !exercise.isCustom;
}

/**
 * Permiso de edición sobre un ejercicio:
 * - Biblioteca base: Admin o Supervisor.
 * - Personalizado: Admin o el coach propietario.
 */
export function canManageExercise(
  exercise: ExercisePermissionTarget,
  user?: UserAuth | null,
  fallbackCoachId?: number | null,
): boolean {
  if (!user) return false;
  if (isGeneralExercise(exercise)) {
    return canEditGeneralExercises(user);
  }
  if (isAdminUser(user)) return true;
  const effectiveCoachId = Number(user.coachId || fallbackCoachId || user.id || 0);
  return effectiveCoachId > 0 && Number(exercise.coachId) === effectiveCoachId;
}

/**
 * Permiso de eliminación sobre un ejercicio:
 * - Biblioteca base: ÚNICAMENTE Admin (los Supervisores NO pueden borrar ejercicios base).
 * - Personalizado: Admin o el coach propietario.
 */
export function canDeleteExercise(
  exercise: ExercisePermissionTarget,
  user?: UserAuth | null,
  fallbackCoachId?: number | null,
): boolean {
  if (!user) return false;
  if (isGeneralExercise(exercise)) {
    return isAdminUser(user);
  }
  if (isAdminUser(user)) return true;
  const effectiveCoachId = Number(user.coachId || fallbackCoachId || user.id || 0);
  return effectiveCoachId > 0 && Number(exercise.coachId) === effectiveCoachId;
}
