import { z } from "zod";

/**
 * Variables de entorno que lee el código. `.env.example` debe documentarlas todas (lo comprueba un test).
 * `public`: se expone al navegador (prefijo NEXT_PUBLIC_). El resto es solo de servidor.
 */
export const ENV_VARIABLES = {
  NEXT_PUBLIC_FIREBASE_API_KEY: { public: true },
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: { public: true },
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: { public: true },
  NEXT_PUBLIC_FIREBASE_APP_ID: { public: true },
  FIREBASE_PROJECT_ID: { public: false },
  GOOGLE_APPLICATION_CREDENTIALS: { public: false },
  GOOGLE_HEALTH_CLIENT_ID: { public: false },
  GOOGLE_HEALTH_CLIENT_SECRET: { public: false },
  GOOGLE_HEALTH_REDIRECT_URI: { public: false },
  GOOGLE_HEALTH_TOKEN_KEY: { public: false },
} as const;

export type EnvVariableName = keyof typeof ENV_VARIABLES;

const required = (name: string) => z.string({ error: `Falta la variable de entorno ${name}` }).min(1, `La variable de entorno ${name} está vacía`);

export const ClientEnv = z.object({
  NEXT_PUBLIC_FIREBASE_API_KEY: required("NEXT_PUBLIC_FIREBASE_API_KEY"),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: required("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN"),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: required("NEXT_PUBLIC_FIREBASE_PROJECT_ID"),
  NEXT_PUBLIC_FIREBASE_APP_ID: required("NEXT_PUBLIC_FIREBASE_APP_ID"),
});
export type ClientEnv = z.infer<typeof ClientEnv>;

export const ServerEnv = ClientEnv.extend({
  FIREBASE_PROJECT_ID: required("FIREBASE_PROJECT_ID"),
  GOOGLE_APPLICATION_CREDENTIALS: required("GOOGLE_APPLICATION_CREDENTIALS"),
});
export type ServerEnv = z.infer<typeof ServerEnv>;

export const GoogleHealthEnv = z.object({
  GOOGLE_HEALTH_CLIENT_ID: required("GOOGLE_HEALTH_CLIENT_ID"),
  GOOGLE_HEALTH_CLIENT_SECRET: required("GOOGLE_HEALTH_CLIENT_SECRET"),
  GOOGLE_HEALTH_REDIRECT_URI: required("GOOGLE_HEALTH_REDIRECT_URI"),
  GOOGLE_HEALTH_TOKEN_KEY: required("GOOGLE_HEALTH_TOKEN_KEY"),
});


export class EnvError extends Error {
  constructor(public readonly missing: string[], message: string) {
    super(message);
    this.name = "EnvError";
  }
}

function parseEnv<T extends z.ZodType>(schema: T, env: Record<string, string | undefined>): z.infer<T> {
  const result = schema.safeParse(env);
  if (result.success) return result.data;
  const missing = [...new Set(result.error.issues.map((i) => String(i.path[0])))];
  throw new EnvError(missing, `Configuración de entorno inválida: ${missing.join(", ")}. Revisa .env.example.`);
}

/** Valida las variables públicas. Lanza `EnvError` nombrando cada variable ausente o vacía. */
export function readClientEnv(env: Record<string, string | undefined> = process.env): ClientEnv {
  return parseEnv(ClientEnv, env);
}

/** Valida todas las variables (servidor). Lanza `EnvError` nombrando cada variable ausente o vacía. */
export function readServerEnv(env: Record<string, string | undefined> = process.env): ServerEnv {
  return parseEnv(ServerEnv, env);
}
