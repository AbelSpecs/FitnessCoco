// Type Exercise for Exercises View (Coach)

export interface DailyExerciseSets {
  id: number;
  setNumber: string;
  targetReps: string;
  targetWeight: string;
  restTime: string;
  actualReps: number;
  actualWeight: number;
  isAchieved: boolean;
}

export interface Exercise {
  dailyExerciseId: number;
  exerciseId: number;
  coachId: number;
  studentId: number;
  exerciseName: string;
  description?: string;
  muscleGroupId?: number;
  muscleGroupName: string;
  coachNotes: string;
  studentNotes: string;
  isCompleted: boolean;
  scheduledDate: string;
  day: string;
  short: string;
  dailyExerciseSets: DailyExerciseSets[];
  videoKey?: string | null;
  videoUrl?: string | null;
  superSetTag?: string | null;
  superSetOrder?: number | null;
}

export interface DailyExerciseSetsForm {
  id: number | string;
  setNumber: string;
  targetReps: string;
  targetWeight: string;
  restTime: string;
  actualReps?: number;
  actualWeight?: number;
  isAchieved: boolean;
}

export interface ExerciseForm {
  dailyStudentExerciseId: number;
  exerciseId: number;
  exerciseName: string;
  muscleGroupId: number;
  muscleGroupName: string;
  description?: string;
  coachNotes?: string;
  studentNotes?: string;
  scheduledDate: string;
  dailyExerciseSets: DailyExerciseSetsForm[];
  superSetTag?: string | null;
  superSetOrder?: number | null;
}

export interface MuscleGroupSelect {
  id: number;
  name: string;
}

export interface ExerciseSelect {
  id: number;
  name: string;
  isCustom?: boolean;
  coachId?: number | null;
}

// interface for the dates calculated in the routine page
export interface CompleteDate {
  day: string;
  short: string;
  original: string;
}

export interface NewExercise {
  name: string;
  muscleGroupId: number;
  videoUrl?: string;
  videoKey?: string;
}

// (Client)
export interface DayRoutine {
  id: number;
  name: string;
  short: string;
  scheduledDate: string;
  rest: boolean;
  muscleGroupName: string;
  estimated: string;
  exercises: Exercise[];
}

export interface History {
  name: string;
  date: string;
  min?: number;
  seconds?: number;
}

