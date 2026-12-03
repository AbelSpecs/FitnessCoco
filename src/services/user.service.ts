import { Coach, Student, User } from "@/types/user";
import { useAuthStore } from "@/store/authStore";
import api from "./api";

export const createStudent = async (studentData: Student) => {
  try {
    const response = await api.post("/Students", { student: studentData });

    const { data } = response.data;

    return data;
  } catch (error) {
    console.error("Error al crear el perfil del cliente", error);
    throw error;
  }
};

export const getUserDetails = async (id: number) => {
  try {
    const response = await api.get(`/Users/${id}/details`);
    const { data } = response.data;

    return data;
  } catch (error) {
    console.error("Error al obtener el perfil del usuario", error);
    throw error;
  }
};

export const getUser = async (id: number) => {
  try {
    const response = await api.get(`/Users/${id}`);
    const { data } = response.data;

    return data;
  } catch (error) {
    console.error("Error al obtener el perfil del usuario", error);
    throw error;
  }
};

export const updateProfilePictures = async (
  userId: number,
  payload: {
    profilePicture?: string | null;
    bannerPicture?: string | null;
  },
) => {
  try {
    const response = await api.put(`/Users/${userId}/profilePictures`, {
      userId: Number(userId),
      profilePicture: payload.profilePicture ?? null,
      bannerPicture: payload.bannerPicture ?? null,
    });

    const data = response.data?.data !== undefined ? response.data.data : response.data;
    return data;
  } catch (error) {
    console.error("Error al actualizar fotos de perfil/banner del usuario", error);
    throw error;
  }
};

export const deleteUser = async (userId: number) => {
  try {
    const response = await api.delete(`/Users/${userId}`);
    return response.data?.data !== undefined ? response.data.data : response.data;
  } catch (error) {
    console.error("Error al eliminar el usuario", error);
    throw error;
  }
};

export const updatePreferredLanguage = async (userId: number, language: string) => {
  try {
    const normalized = language.toLowerCase().startsWith("en") ? "en" : "es";
    const response = await api.put(`/Users/${userId}/language`, {
      preferredLanguage: normalized,
    });
    return response.data?.data !== undefined ? response.data.data : response.data;
  } catch (error) {
    console.error("Error al actualizar el idioma preferido del usuario", error);
    throw error;
  }
};
