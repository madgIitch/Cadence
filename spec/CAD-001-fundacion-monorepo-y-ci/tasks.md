# CAD-001 · Fundación técnica, monorepo y esquema base — Tareas

Checklist de implementación. El agente marca [x] al completar; los gates verifican.

- [ ] (T1) Tras `corepack pnpm install --frozen-lockfile` en un clon limpio con Node 22, Java 21 y Android SDK, `corepack pnpm typecheck`, `corepack pnpm lint`, `corepack pnpm test`, `corepack pnpm test:rules` y `corepack pnpm build` terminan con código 0.  ↔ R1
- [ ] (T2) `packages/shared` exporta los esquemas Zod `Task`, `StudySession` y `BiometricReading` con los campos, tipos y rangos de la dimensión data_model, y un JSON Schema generado de cada uno.  ↔ R2
- [ ] (T3) Los tests rechazan los valores límite inválidos (título de 0 y 201 caracteres, `durationMin` 4 y 481, `heartRateBpm` 29 y 221, `movementLevel` fuera de 0–1, `endedAt` anterior a `startedAt`) y aceptan los límites válidos.  ↔ R3
- [ ] (T4) Un test de contrato falla si un campo de los data classes Kotlin de `apps/wear` no coincide con el JSON Schema.  ↔ R4
- [ ] (T5) `.env` está en `.gitignore`, junto con `google-services.json` y los JSON de cuenta de servicio, y `.env.example` documenta todas las variables que lee el helper de configuración sin valores reales; un test lo comprueba.  ↔ R5
- [ ] (T6) `firebase/firestore.rules` limita cada documento bajo `users/{uid}` a `request.auth.uid == uid`, y `test:rules` demuestra con el emulador que el propietario puede leer y escribir y que otro usuario, el anónimo y una ruta fuera de `users/{uid}` son denegados.  ↔ R6
- [ ] (T7) `corepack pnpm build` compila `packages/shared`, ejecuta `next build` de `apps/web` (con `manifest` de PWA) y `:wear:assembleDebug` de `apps/wear`, que genera un APK. Si falta el Android SDK, falla con un mensaje explicativo.  ↔ R7
- [ ] (T8) `.harness/gates.config.json` define los gates `typecheck`, `lint`, `test`, `test:rules`, `build` (con `corepack pnpm`) y `diff-scope`.  ↔ R8
- [ ] (T9) Existe `.github/workflows/ci.yml` con tres jobs (node, rules y wear) que ejecutan esos mismos comandos, y su YAML es válido.  ↔ R9
- [ ] Tests que cubran los criterios de aceptación
