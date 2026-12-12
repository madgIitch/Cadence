# Cadence

App de reloj (Wear OS) y PWA para estudiantes que estima la capacidad cognitiva en tiempo real a partir de señales biométricas y reorganiza los bloques de estudio. No es un dispositivo médico: las métricas son orientativas.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `apps/wear` | App Wear OS (Kotlin + Compose for Wear OS), proyecto Gradle. |
| `apps/web` | PWA companion (Next.js + React + TypeScript). |
| `packages/shared` | Modelos compartidos (Zod → JSON Schema), helper de entorno. |
| `firebase` | Reglas de Firestore, índices y tests con el emulador. |
| `docs`, `spec`, `progress` | Memoria del proyecto (flujo SDD, ver `HARNESS.md`). |

## Requisitos

- Node 22 (`.nvmrc`) y corepack (`corepack enable`); pnpm queda fijado por `packageManager`.
- Java 21 (emulador de Firestore y Gradle).
- Android SDK con `platforms;android-35` y `build-tools;35.0.0`, y `ANDROID_HOME` apuntando a él (por defecto se busca `~/Android/Sdk`).

## Comandos

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck     # tsc de shared, web y firebase
corepack pnpm lint          # eslint
corepack pnpm test          # tests unitarios (sin red ni emulador)
corepack pnpm test:rules    # reglas de Firestore con el emulador (necesita Java; descarga el JAR la primera vez)
corepack pnpm build         # shared (JSON Schema), next build de la web y :wear:assembleDebug
corepack pnpm --filter @cadence/web dev   # servidor de desarrollo de la PWA
```

El APK de debug queda en `apps/wear/app/build/outputs/apk/debug/wear-debug.apk`.

## Configuración y secretos

Copia `.env.example` a `.env` y rellena los valores. `.env`, `google-services.json` y los JSON de cuentas de servicio están en `.gitignore`: nunca se suben.

## Modelos compartidos

`packages/shared` es la fuente de verdad (Zod). `corepack pnpm build` genera el JSON Schema en `packages/shared/schema/`. Los data classes de Kotlin (`apps/wear/.../model/Models.kt`) se mantienen a mano; un test de contrato falla si divergen del esquema.

## CI

`.github/workflows/ci.yml` ejecuta tres jobs: `node` (typecheck, lint, test, build de la web), `rules` (emulador de Firestore) y `wear` (Gradle `assembleDebug`).
