import { Goal } from "./goals";
import { User } from "./user";

export interface RegisterCredentials {
  firstName: string;
  lastName: string;
  email: string;
  userName: string;
  password: string;
  confirmPassword: string;
  phoneCode: string;
  phonePlaceHolder: string;
  partialPhoneNumber: string;
  phoneNumber: string;
  countryId: number;
  cityId: number;
  address: string;
  birthdate: Date;
  weight?: number;
  fitnessGoal?: Goal;
  preferredLanguage?: string;
}

export interface Auth {
  user?: UserAuth | null;
  token?: string | null;
  // isLoading: boolean;
  setAuth: (user: UserAuth, token: string) => void;
  updateUser?: (userData: Partial<User>) => void;
  logout: () => void;
  // setLoading: (status: boolean) => void;
}

export interface LoginCredentials {
  userName: string;
  password: string;
}

export type Role = "student" | "coach";

export interface UserAuth {
  id: number;
  studentId: number;
  coachId?: number;
  myCoachId?: number;
  isAdmin?: boolean;
  isSupervisor?: boolean;
  preferredLanguage?: string;
  email?: string;
  firstName?: string;
  profilePicture?: string;
  profilePictureKey?: string;
  profilePictureUrl?: string;
  role?: Role;
}

export interface CoachStudent {
  coachId: number;
  studentId: number;
  status: boolean;
}

export interface ConfirmEmailPayload {
  userId?: number | string;
  token?: string;
  code?: string;
}

export interface ForgotPasswordPayload {
  email: string;
}

export interface ResetPasswordPayload {
  code?: string;
  token?: string;
  userId?: number | string;
  newPassword: string;
  confirmPassword?: string;
}
