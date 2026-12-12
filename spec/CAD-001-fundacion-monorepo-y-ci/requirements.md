# CAD-001 · Fundación técnica, monorepo y esquema base — Requisitos

- name: `fundacion-monorepo-y-ci` · priority: must · sdd: true
- aprobado por: pepe · 2026-12-12T12:15:00.789Z

## Contexto

Configurar estructura del repositorio (apps/wear, apps/web, packages/shared), variables de entorno, linting, typecheck y tablas iniciales

## Requisitos funcionales

R1. Tras `corepack pnpm install --frozen-lockfile` en un clon limpio con Node 22, Java 21 y Android SDK, `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm test`, `corepack pnpm test:rules` y `corepack pnpm build` terminan con código 0.
R2. `packages/shared` exporta los esquemas Zod `Task`, `StudySession` y `BiometricReading` con los campos, tipos y rangos de la dimensión data_model, y un JSON Schema generado de cada uno.
R3. Los tests rechazan los valores límite inválidos (título de 0 y 201 caracteres, `durationMin` 4 y 481, `heartRateBpm` 29 y 221, `movementLevel` fuera de 0–1, `endedAt` anterior a `startedAt`) y aceptan los límites válidos.
R4. Un test de contrato falla si un campo de los data classes Kotlin de `apps/wear` no coincide con el JSON Schema.
R5. `.env` está en `.gitignore`, junto con `google-services.json` y los JSON de cuenta de servicio, y `.env.example` documenta todas las variables que lee el helper de configuración sin valores reales; un test lo comprueba.
R6. `firebase/firestore.rules` limita cada documento bajo `users/{uid}` a `request.auth.uid == uid`, y `test:rules` demuestra con el emulador que el propietario puede leer y escribir y que otro usuario, el anónimo y una ruta fuera de `users/{uid}` son denegados.
R7. `corepack pnpm build` compila `packages/shared`, ejecuta `next build` de `apps/web` (con `manifest` de PWA) y `:wear:assembleDebug` de `apps/wear`, que genera un APK. Si falta el Android SDK, falla con un mensaje explicativo.
R8. `.harness/gates.config.json` define los gates `typecheck`, `lint`, `test`, `test:rules`, `build` (con `corepack pnpm`) y `diff-scope`.
R9. Existe `.github/workflows/ci.yml` con tres jobs (node, rules y wear) que ejecutan esos mismos comandos, y su YAML es válido.

## Restricciones

- **error_states:** ZodError con ruta del campo; error nombrando la variable ausente
- **auth_secrets:** .env ignorado, .env.example documentado, reglas Firestore por uid
- **rollback_compat:** git revert; cambios de esquema aditivos

