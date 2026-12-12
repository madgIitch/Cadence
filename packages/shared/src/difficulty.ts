import { Difficulty, type CognitiveLoad } from "./schemas";

/** Última dificultad de cada carga: 1–3 `mechanical`, 4–7 `medium`, 8–10 `high`. HEURÍSTICA propia, sin fuente. */
export const DIFFICULTY_LOAD_MAX = { mechanical: 3, medium: 7 } as const;

/** Duración inicial propuesta por carga, en minutos (múltiplos de 5 entre 15 y 45). HEURÍSTICA propia, sin fuente. */
export const DURATION_BY_LOAD: Readonly<Record<CognitiveLoad, 15 | 30 | 45>> = { mechanical: 15, medium: 30, high: 45 };

/** Traduce la dificultad 1–10 a carga cognitiva. Lanza un error que nombra `difficulty` si no es un entero 1–10. */
export function loadFromDifficulty(difficulty: unknown): CognitiveLoad {
  const d = Difficulty.parse(difficulty);
  if (d <= DIFFICULTY_LOAD_MAX.mechanical) return "mechanical";
  if (d <= DIFFICULTY_LOAD_MAX.medium) return "medium";
  return "high";
}

/** Duración inicial (15, 30 o 45 min) según la carga que resulta de la dificultad. */
export function durationFromDifficulty(difficulty: unknown): 15 | 30 | 45 {
  return DURATION_BY_LOAD[loadFromDifficulty(difficulty)];
}
