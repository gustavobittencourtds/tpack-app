export const TEACHER_AREAS = {
  LANGUAGES: "Linguagens",
  MATHEMATICS: "Matemática",
  NATURAL_SCIENCES: "Ciências da Natureza",
  HUMAN_SCIENCES: "Ciências Humanas",
  COMPUTING: "Computação e Tecnologia",
  TECHNICAL_EDUCATION: "Formação Técnica e Profissional",
  OTHER: "Outra",
} as const;

export const TEACHING_STAGES = {
  EARLY_CHILDHOOD: "Educação Infantil",
  ELEMENTARY_EARLY: "Ensino Fundamental: anos iniciais",
  ELEMENTARY_LATE: "Ensino Fundamental: anos finais",
  HIGH_SCHOOL: "Ensino Médio",
  TECHNICAL: "Educação Profissional e Técnica",
  HIGHER_EDUCATION: "Ensino Superior",
  ADULT_EDUCATION: "Educação de Jovens e Adultos",
  OTHER: "Outra",
} as const;

export type TeacherAreaKey = keyof typeof TEACHER_AREAS;
export type TeachingStageKey = keyof typeof TEACHING_STAGES;

export const TEACHER_AREA_KEYS = Object.keys(TEACHER_AREAS) as [
  TeacherAreaKey,
  ...TeacherAreaKey[],
];
export const TEACHING_STAGE_KEYS = Object.keys(TEACHING_STAGES) as [
  TeachingStageKey,
  ...TeachingStageKey[],
];
