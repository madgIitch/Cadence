# Decisiones (ADR)

Formato por entrada: **fecha · título** — contexto, decisión y consecuencias.
El harness añade entradas cuando se aprueba un spec; el agente también debe añadir entradas cuando toma
una decisión de arquitectura relevante durante implementación.

## Pendientes de decisión

- (rellenar) Decisiones que aún no deben asumirse automáticamente.

<!-- Nuevas entradas debajo -->

**2026-12-12 · Superficies del producto: wearable + PWA** — Cadence tiene dos clientes: la app de reloj (`apps/wear`) y una PWA companion (`apps/web`, Next.js) usada desde el móvil. No habrá app móvil nativa (Android/iOS). Consecuencia: `apps/web` debe ser instalable y responsive (manifest, service worker, diseño mobile-first); el emparejamiento reloj↔web va por Firebase (Auth + listeners de Firestore), no por un teléfono emparejado.

**2026-12-12 · Reloj: Wear OS** — `apps/wear` es Kotlin + Compose for Wear OS + Health Services. watchOS queda descartado (exige macOS/Xcode, no disponibles en el entorno de desarrollo).

**2026-12-12 · Backend: Firebase en lugar de Supabase** — Se usa Firebase (Auth + Firestore + Emulator Suite). Sustituye al `stack.backend` original (Supabase). Consecuencias: el directorio de backend es `firebase/` (no `supabase/`); el modelo es documental (`users/{uid}/tasks|sessions|readings`) y no relacional; la sincronización en tiempo real (CAD-004) usa listeners de Firestore; la seguridad se expresa en `firestore.rules`, probadas con el emulador (requiere Java).

**2026-12-12 · Modelos compartidos: Zod + JSON Schema** — La fuente de verdad del esquema es `packages/shared` (Zod). Se exporta JSON Schema y los data classes de Kotlin se escriben a mano, con un test de contrato que detecta divergencias de nombres de campo.

**2026-12-12 · Gates de CAD-001 ampliados** — Además de `typecheck`, `lint` y `test`, los gates incluyen `build` (shared + web + compilación Gradle de `apps/wear`) y `test:rules` (reglas de Firestore con el emulador). El CI de GitHub ejecuta los mismos.

<!-- harness:CAD-001 -->
## 2026-12-12 · CAD-001 aprobado

Contexto: se aprobó el spec `CAD-001` (Fundación técnica, monorepo y esquema base).

Decisiones registradas:

- **auth_secrets:** .env ignorado, .env.example documentado, reglas Firestore por uid
- **rollback_compat:** git revert; cambios de esquema aditivos
- **tests:** Vitest, contrato Kotlin↔JSON Schema, .env.example, reglas con emulador, builds y CI

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.
