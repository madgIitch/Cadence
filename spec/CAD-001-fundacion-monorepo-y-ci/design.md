# CAD-001 · Fundación técnica, monorepo y esquema base — Diseño

## Scope (archivos que puede tocar)

- `apps/wear/**`
- `apps/web/**`
- `packages/shared/**`
- `firebase/**`
- `.env.example`
- `.gitignore`
- `.nvmrc`
- `README.md`
- `package.json`
- `pnpm-workspace.yaml`
- `pnpm-lock.yaml`
- `tsconfig.base.json`
- `eslint.config.mjs`
- `.github/workflows/**`
- `.harness/gates.config.json`

## Enfoque

- **data_model:** Task, StudySession y BiometricReading en Zod con JSON Schema
- **external_contracts:** Firebase declarado sin cliente; Gradle y emulador de Firestore dentro de los gates
- **edge_cases:** límites numéricos, deadline opcional, endedAt anterior a startedAt
- **ui_states:** esqueletos sin estados funcionales

## Decisiones de la entrevista

- **data_model:** La fuente de verdad son los esquemas Zod de `packages/shared`; de ellos salen los tipos TS y el JSON Schema. Tres entidades, todas con `id` string y fechas como ISO-8601 UTC en el modelo compartido (la conversión a `Timestamp` de Firestore ocurre solo en el borde de acceso a datos):
- `Task`: `id`, `title` (1–200), `subject` (1–100), `durationMin` (entero 5–480), `cognitiveLoad` (`high | medium | mechanical`), `deadline` (ISO, opcional), `status` (`todo | in_progress | done | skipped`), `createdAt`, `updatedAt`.
- `StudySession`: `id`, `taskId`, `startedAt`, `endedAt` (opcional mientras está activa), `plannedMin`, `status` (`active | completed | interrupted`).
- `BiometricReading`: `id`, `capturedAt`, `source` (`sensor | simulator`), `hrvRmssdMs` (>0), `heartRateBpm` (30–220), `sleepMinutes` (0–1440, opcional), `movementLevel` (0–1).
Firestore: `users/{uid}/tasks`, `users/{uid}/sessions`, `users/{uid}/readings`. Los campos de `BiometricReading` son mínimos; CAD-002 puede ampliarlos añadiendo campos opcionales.
- **error_states:** Un dato que no cumple el esquema Zod se rechaza con un `ZodError` que incluye la ruta del campo; nada se escribe a medias. Si falta una variable de entorno requerida, el helper de configuración lanza un error que nombra la variable y arranca sin continuar. Si el clon limpio no tiene `pnpm` disponible, `corepack` lo provee. Si falta `ANDROID_HOME` o el SDK, `build` falla con un mensaje que explica qué instalar, y el README lo documenta. Si falta Java, `test:rules` falla con un mensaje claro y no se salta en silencio.
- **edge_cases:** Límites cubiertos por tests: título vacío o de 201 caracteres, `durationMin` 4 y 481, `heartRateBpm` 29 y 221, `movementLevel` fuera de 0–1, `deadline` ausente (válido) o inválido, `endedAt` anterior a `startedAt` (rechazado). Campos desconocidos se descartan (`strip`), no se rechazan. La concurrencia (varios dispositivos escribiendo) queda fuera: la resuelve CAD-004.
- **auth_secrets:** `.env` ignorado por git; `.env.example` documenta cada variable con comentario y sin valores reales: `NEXT_PUBLIC_FIREBASE_API_KEY`, `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_APP_ID`, `FIREBASE_PROJECT_ID`, `GOOGLE_APPLICATION_CREDENTIALS` (ruta al JSON de cuenta de servicio, solo servidor) y `LLM_API_KEY` (solo servidor). `google-services.json` del reloj y cualquier JSON de cuenta de servicio también van en `.gitignore`. `firestore.rules` restringe cada documento a `request.auth.uid == uid` de la ruta `users/{uid}`; sin sesión no hay acceso.
- **external_contracts:** Firebase se declara en `firebase/` (`firebase.json`, `firestore.rules`, `firestore.indexes.json`) pero CAD-001 no conecta ningún cliente. Toolchain: Node LTS y pnpm vía corepack, con workspaces `apps/web`, `packages/shared` y `apps/wear` como proyecto Gradle (Kotlin) sin integrar en pnpm. `apps/wear` compila con Gradle (wrapper versionado, `compileSdk 35`, `minSdk 30`, `targetSdk 34`, Kotlin + Compose for Wear OS) y requiere Android SDK y Java 21, ambos presentes. Las reglas de Firestore se prueban con `firebase-tools` y `@firebase/rules-unit-testing` sobre el emulador de Firestore, que requiere Java y descarga su JAR la primera vez. Scripts raíz: `typecheck`, `lint`, `test` (unitarios, sin red ni emulador), `test:rules`, `build` (shared, web y `:wear:assembleDebug`). Se versionan `pnpm-lock.yaml` y las versiones de Node en `.nvmrc`.
- **ui_states:** Ninguno funcional. `apps/web` es un esqueleto de Next.js con una página mínima y el `manifest` de la PWA; `apps/wear` es un esqueleto de Compose for Wear OS con una pantalla vacía. Los estados de carga, vacío y error llegan con CAD-006. El `manifest` de la PWA y un service worker mínimo sí se incluyen y se comprueban en el build.
- **rollback_compat:** Se revierte con `git revert` del commit `feat(fundacion-monorepo-y-ci)`. No hay datos en producción ni consumidores previos, así que no hay compatibilidad que mantener. Una vez cerrada, los cambios al esquema compartido deben ser aditivos (campos opcionales) para no romper CAD-002 en adelante.
- **tests:** Vitest en `packages/shared`: casos válidos e inválidos de cada esquema, incluidos los límites de edge_cases; un test de contrato que lee los data classes de Kotlin en `apps/wear` y comprueba que los nombres de campo coinciden con el JSON Schema; un test que comprueba que `.env.example` contiene todas las variables que lee el helper de configuración y que `.env` aparece en `.gitignore`. Reglas de Firestore (`test:rules`, con `@firebase/rules-unit-testing` bajo el emulador): el usuario A lee y escribe en `users/A/**`; el usuario B y el anónimo son denegados en lectura y escritura; una ruta fuera de `users/{uid}` es denegada. Build: `next build` de `apps/web` genera el manifest de la PWA y `:wear:assembleDebug` produce el APK. CI: workflow de GitHub con tres jobs (node: typecheck, lint, test y build de web; rules: Java 21 y `test:rules`; wear: Java 21, Android SDK y Gradle). Todos usan `corepack pnpm` desde un clon limpio tras `corepack pnpm install --frozen-lockfile`. El YAML del workflow se valida en local; su ejecución real solo ocurre al hacer push a GitHub.

