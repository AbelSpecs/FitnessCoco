import type { AppLocale } from "@/i18n/types";

/**
 * Documentación Legal Oficial de PYROSFIT (ES / EN)
 * Fecha de vigencia: Agosto de 2026
 * Plataforma: Aplicación Móvil y Sitio Web (pyrosfit.com)
 */

export interface LegalSubSection {
  subtitle?: string;
  text: string;
}

export interface LegalSection {
  id: string;
  number: string;
  title: string;
  isWarning?: boolean;
  intro?: string;
  bullets?: string[];
  subsections?: LegalSubSection[];
}

export const LEGAL_METADATA = {
  appName: "PYROSFIT",
  effectiveDate: "Agosto de 2026",
  platform: "Aplicación Móvil y Sitio Web (pyrosfit.com)",
  supportEmail: "soporte@pyrosfit.com",
  version: "1.0",
} as const;

export function getLegalMetadata(locale: AppLocale = "es") {
  if (locale === "en") {
    return {
      appName: "PYROSFIT",
      effectiveDate: "August 2026",
      platform: "Mobile App & Website (pyrosfit.com)",
      supportEmail: "soporte@pyrosfit.com",
      version: "1.0",
    };
  }
  return LEGAL_METADATA;
}

export const TERMS_OF_USE_SECTIONS: LegalSection[] = [
  {
    id: "aceptacion",
    number: "1.1",
    title: "Aceptación de los Términos",
    intro:
      "El uso de PYROSFIT implica la aceptación expresa y sin reservas de estos Términos y Condiciones, así como de nuestra Política de Privacidad. El servicio está dirigido exclusivamente a personas con capacidad legal para contratar.",
  },
  {
    id: "descripcion",
    number: "1.2",
    title: "Descripción del Servicio",
    intro:
      "PYROSFIT es una plataforma digital de acondicionamiento físico, seguimiento de rutinas (Pyros Streak) y gestión de comunidad orientada a fomentar hábitos de vida saludables. Los servicios incluyen planes de entrenamiento, herramientas de registro de actividad y funciones interactivas para usuarios.",
  },
  {
    id: "exencion-medica",
    number: "1.3",
    title: "Exención de Responsabilidad Médica",
    isWarning: true,
    subsections: [
      {
        subtitle: "No somos profesionales médicos",
        text: "El contenido, rutinas y herramientas proporcionadas por PYROSFIT tienen fines exclusivamente informativos y motivacionales. No constituyen asesoramiento médico, diagnóstico o tratamiento profesional.",
      },
      {
        subtitle: "Consulta previa",
        text: "Debes consultar a un médico o profesional de la salud antes de iniciar cualquier programa de ejercicios, rutinas de alta intensidad o cambios en tu dieta, especialmente si padeces condiciones de salud preexistentes.",
      },
      {
        subtitle: "Riesgo del usuario",
        text: "El uso de las rutinas de entrenamiento de PYROSFIT se realiza bajo tu propia cuenta y riesgo. PYROSFIT, sus creadores y desarrolladores no asumen responsabilidad alguna por lesiones, daños físicos o perjuicios derivados de la práctica de los ejercicios mostrados en la app.",
      },
    ],
  },
  {
    id: "cuentas-seguridad",
    number: "1.4",
    title: "Cuentas de Usuario y Seguridad",
    bullets: [
      "Para acceder a las funciones principales de la app, deberás crear una cuenta de usuario proporcionando información veraz y actualizada.",
      "Eres el único responsable de mantener la confidencialidad de tus datos de acceso y de todas las actividades que ocurran bajo tu cuenta.",
      "PYROSFIT se reserva el derecho de suspender o cancelar cuentas que incumplan las normas de la comunidad o realicen un uso fraudulento.",
    ],
  },
  {
    id: "propiedad-intelectual",
    number: "1.5",
    title: "Propiedad Intelectual",
    intro:
      "Todo el contenido disponible en PYROSFIT (incluyendo, entre otros, el logotipo P+F, tipografías, diseños de interfaz, textos, gráficos, iconos y código fuente) es propiedad exclusiva de PYROSFIT y está protegido por las leyes de propiedad intelectual. Se prohíbe la reproducción, distribución, modificación o uso comercial no autorizado de cualquier elemento de la marca sin el consentimiento previo por escrito.",
  },
  {
    id: "conducta-comunidad",
    number: "1.6",
    title: 'Conducta de la Comunidad ("Gente Fit")',
    intro:
      "Fomentamos un ambiente de respeto, motivación y apoyo mutuo. Queda estrictamente prohibido publicar o transmitir contenido ofensivo, discriminatorio, acosador o inapropiado dentro de las funciones comunitarias de la app, así como intentar vulnerar la seguridad de la plataforma.",
  },
];

export const TERMS_OF_USE_SECTIONS_EN: LegalSection[] = [
  {
    id: "aceptacion",
    number: "1.1",
    title: "Acceptance of Terms",
    intro:
      "Using PYROSFIT implies express and unconditional acceptance of these Terms & Conditions as well as our Privacy Policy. The service is intended exclusively for individuals with legal capacity to enter into agreements.",
  },
  {
    id: "descripcion",
    number: "1.2",
    title: "Service Description",
    intro:
      "PYROSFIT is a digital fitness platform for workout tracking (Pyros Streak) and community engagement designed to promote healthy lifestyle habits. Services include training plans, activity logging tools, and interactive features.",
  },
  {
    id: "exencion-medica",
    number: "1.3",
    title: "Medical Disclaimer",
    isWarning: true,
    subsections: [
      {
        subtitle: "We are not medical professionals",
        text: "The content, routines, and tools provided by PYROSFIT are strictly for informational and motivational purposes. They do not constitute medical advice, diagnosis, or professional treatment.",
      },
      {
        subtitle: "Prior medical consultation",
        text: "You should consult a physician or healthcare professional before starting any exercise program, high-intensity routines, or dietary changes, especially if you have pre-existing medical conditions.",
      },
      {
        subtitle: "User assumption of risk",
        text: "Use of PYROSFIT workout routines is entirely at your own risk. PYROSFIT, its creators, and developers assume no liability for injuries, physical harm, or damages resulting from performing the exercises shown in the platform.",
      },
    ],
  },
  {
    id: "cuentas-seguridad",
    number: "1.4",
    title: "User Accounts & Security",
    bullets: [
      "To access core features, you must create a user account providing accurate and up-to-date information.",
      "You are solely responsible for maintaining the confidentiality of your credentials and for all activities under your account.",
      "PYROSFIT reserves the right to suspend or terminate accounts that violate community guidelines or engage in fraudulent use.",
    ],
  },
  {
    id: "propiedad-intelectual",
    number: "1.5",
    title: "Intellectual Property",
    intro:
      "All content available on PYROSFIT (including but not limited to the P+F logo, typography, UI designs, text, graphics, icons, and source code) is the exclusive property of PYROSFIT and protected by intellectual property laws. Unauthorized reproduction, distribution, modification, or commercial use is strictly prohibited without prior written consent.",
  },
  {
    id: "conducta-comunidad",
    number: "1.6",
    title: 'Community Conduct ("Gente Fit")',
    intro:
      "We foster an environment of respect, motivation, and mutual support. Publishing or transmitting offensive, discriminatory, harassing, or inappropriate content within community features, or attempting to compromise platform security, is strictly prohibited.",
  },
];

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    id: "informacion-recopilada",
    number: "2.1",
    title: "Información que Recopilamos",
    bullets: [
      "Datos de Registro: Nombre de usuario, correo electrónico y contraseña necesarios para crear y asegurar tu cuenta en la plataforma.",
      "Datos de Actividad Física y Progreso: Historial de rutinas completadas, registros de rachas (Pyros Streak), estadísticas de entrenamiento y preferencias personales introducidas en la app.",
      "Información Técnica: Datos sobre el dispositivo móvil, dirección IP, sistema operativo y registros de errores recopilados automáticamente para garantizar el funcionamiento técnico del servicio.",
    ],
  },
  {
    id: "uso-informacion",
    number: "2.2",
    title: "Uso de la Información",
    intro: "Utilizamos la información recopilada estrictamente para:",
    bullets: [
      "Proporcionar, mantener y mejorar las funcionalidades de la aplicación y las rutinas de entrenamiento.",
      "Personalizar tu experiencia en la plataforma y realizar un seguimiento preciso de tu progreso físico y rachas.",
      "Enviar notificaciones importantes sobre el servicio, actualizaciones de la app o recordatorios motivacionales.",
    ],
  },
  {
    id: "seguridad-datos",
    number: "2.3",
    title: "Protección y Seguridad de los Datos",
    intro:
      "Implementamos medidas de seguridad técnicas y organizativas adecuadas para proteger tu información personal contra accesos no autorizados, alteraciones, divulgación o destrucción. Tus datos no son vendidos, alquilados ni compartidos con terceros con fines comerciales o publicitarios.",
  },
  {
    id: "derechos-usuario",
    number: "2.4",
    title: "Derechos del Usuario",
    intro:
      "Puedes acceder, actualizar o solicitar la eliminación de tu cuenta y datos personales en cualquier momento desde la configuración de la app o enviando una solicitud directa a nuestro equipo de soporte.",
  },
  {
    id: "contacto-legal",
    number: "2.5",
    title: "Contacto",
    intro:
      "Si tienes preguntas, dudas o inquietudes sobre nuestros Términos y Condiciones o sobre esta Política de Privacidad, puedes ponerte en contacto con nosotros en cualquier momento a través de nuestro correo oficial de soporte: soporte@pyrosfit.com",
  },
];

export const PRIVACY_POLICY_SECTIONS_EN: LegalSection[] = [
  {
    id: "informacion-recopilada",
    number: "2.1",
    title: "Information We Collect",
    bullets: [
      "Registration Data: Username, email address, and password required to create and secure your account.",
      "Physical Activity & Progress Data: Completed routine history, streak records (Pyros Streak), training statistics, and personal preferences entered in the platform.",
      "Technical Information: Device details, IP address, operating system, and error logs automatically collected to ensure technical stability.",
    ],
  },
  {
    id: "uso-informacion",
    number: "2.2",
    title: "How We Use Information",
    intro: "We use the collected information strictly to:",
    bullets: [
      "Provide, maintain, and improve application features and workout routines.",
      "Personalize your experience and accurately track your physical progress and streaks.",
      "Send important service notifications, app updates, or motivational reminders.",
    ],
  },
  {
    id: "seguridad-datos",
    number: "2.3",
    title: "Data Protection & Security",
    intro:
      "We implement appropriate technical and organizational security measures to protect your personal information against unauthorized access, alteration, disclosure, or destruction. Your data is never sold, rented, or shared with third parties for commercial or advertising purposes.",
  },
  {
    id: "derechos-usuario",
    number: "2.4",
    title: "User Rights",
    intro:
      "You may access, update, or request deletion of your account and personal data at any time from your account settings or by contacting our support team directly.",
  },
  {
    id: "contacto-legal",
    number: "2.5",
    title: "Contact",
    intro:
      "If you have any questions or concerns regarding our Terms & Conditions or this Privacy Policy, you can contact us anytime via our official support email: soporte@pyrosfit.com",
  },
];

export function getTermsOfUseSections(locale: AppLocale = "es"): LegalSection[] {
  return locale === "en" ? TERMS_OF_USE_SECTIONS_EN : TERMS_OF_USE_SECTIONS;
}

export function getPrivacyPolicySections(locale: AppLocale = "es"): LegalSection[] {
  return locale === "en" ? PRIVACY_POLICY_SECTIONS_EN : PRIVACY_POLICY_SECTIONS;
}
