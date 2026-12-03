import axios from "axios";
import { LOCALE_STORAGE_KEY, normalizeLocale } from "@/i18n/types";
// Obtenemos la URL base desde las variables de entorno de Vite
// const API_BASE_URL = import.meta.env.VITE_API_URL;
const API_BASE_URL = "https://api.pyrosfit.com/api/v1";

function getInitialApiLanguage(): string {
  if (typeof window === "undefined") return "es";
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === "es" || stored === "en") return stored;
    return normalizeLocale(window.navigator?.language);
  } catch {
    return "es";
  }
}

let currentApiLanguage = getInitialApiLanguage();

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
    "Accept-Language": currentApiLanguage,
  },
});

export function setApiLanguage(language: string) {
  currentApiLanguage = normalizeLocale(language);
  api.defaults.headers.common["Accept-Language"] = currentApiLanguage;
}

api.interceptors.request.use((config) => {
  config.headers = config.headers ?? {};
  config.headers["Accept-Language"] = currentApiLanguage;
  return config;
});

// Interceptor para peticiones (Inyectar el Token)
// api.interceptors.request.use(
//   (config) => {
//     const isPublicRoute = config.url?.includes("login") || config.url?.includes("register");
//     // Obtenemos el token directamente del store de Zustand
//     if (!isPublicRoute) {
//       const token = useAuthStore.getState().token || localStorage.getItem("pyrosfit_token");
//       if (token) {
//         config.headers.Authorization = `Bearer ${token}`;
//       }
//     }

//     return config;
//   },
//   (error) => {
//     return Promise.reject(error);
//   },
// );
// Interceptor para respuestas (Manejo de errores globales)
// api.interceptors.response.use(
//   (response) => response,
//   (error) => {
//     if (error.response?.status === 401) {
//       // Si el token expira, cerramos sesión automáticamente
//       useAuthStore.getState().logout();
//       window.location.href = "/login";
//     }
//     return Promise.reject(error);
//   },
// );
export default api;
