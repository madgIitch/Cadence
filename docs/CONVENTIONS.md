# Convenciones

- Metodología: SDD (una feature a la vez, spec aprobado antes de implementar).
- Sin ramas por feature: el harness trabaja en la rama actual y commitea cada feature ahí (`feat(<name>): <título>`). Para aislar una corrida entera, usa un `git worktree`.
- Una feature `sdd:true` queda en `review_pending` tras implementar; revisas el diff y la cierras con `spec.mjs done` (o `git revert` para descartarla).
- Tests obligatorios para cerrar una feature.

## Estilo de código

Lenguaje/framework principal: TypeScript (Next.js, Zod) y Kotlin (Compose for Wear OS).

Gestor de paquetes: pnpm vía corepack (versión en `packageManager`), Node 22.

Comandos locales:

- Instalar: `corepack pnpm install --frozen-lockfile`
- Lint: `corepack pnpm lint`
- Typecheck/build: `corepack pnpm typecheck` / `corepack pnpm build`
- Test: `corepack pnpm test` (unitarios) y `corepack pnpm test:rules` (emulador de Firestore, requiere Java)
- Dev server: `corepack pnpm --filter @cadence/web dev`

Estructura relevante:

- `apps/wear`, `apps/web`, `packages/shared`, `firebase` (ver `README.md`).

Reglas de diseño/API:

- El esquema Zod de `packages/shared` es la fuente de verdad; Kotlin se actualiza a mano y el test de contrato lo vigila.
- Fechas como ISO-8601 UTC en los modelos compartidos.

## Implementación de pantallas

Al implementar o modificar pantallas de la PWA (`apps/web`) o de Wear OS (`apps/wear`), consulta el diseño correspondiente en [`docs/diseno/`](diseno/) para orientar la composición, la jerarquía visual y los componentes. El comportamiento y los estados de la pantalla se rigen por el spec aprobado de la feature.

Reglas de tests:

- Vitest en TS; cada criterio de aceptación tiene un test. `pnpm test` no usa red ni emulador.

Reglas de despliegue:

- El CI de GitHub (`.github/workflows/ci.yml`) ejecuta los mismos comandos que los gates. Aún no hay despliegue.
