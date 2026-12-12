# Arquitectura

> El agente lo lee antes de implementar. Mantén aquí el contexto que no cabe en una feature concreta.

## Visión general

Producto/proyecto:

Usuarios principales:

Objetivo no negociable:

## Componentes

- (rellenar) Componente:
  - Responsabilidad:
  - Entradas/salidas:
  - Dueño/riesgo:

## Flujo de datos

1. (rellenar)

## Integraciones externas

- (rellenar) Servicio/API:
  - Contrato:
  - Credenciales/config:
  - Entorno local/CI:

## Restricciones conocidas

- (rellenar) Rendimiento, seguridad, compatibilidad, despliegue, coste, etc.

## Decisiones abiertas

- (rellenar) Preguntas que bloquean diseño futuro.

<!-- Los specs aprobados se anexan debajo con marcadores harness:<id>. -->

<!-- harness:CAD-001 -->
## CAD-001 · Fundación técnica, monorepo y esquema base

Configurar estructura del repositorio (apps/wear, apps/web, packages/shared), variables de entorno, linting, typecheck y tablas iniciales

### Scope aprobado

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

### Contexto técnico

- **data_model:** Task, StudySession y BiometricReading en Zod con JSON Schema
- **external_contracts:** Firebase declarado sin cliente; Gradle y emulador de Firestore dentro de los gates
- **edge_cases:** límites numéricos, deadline opcional, endedAt anterior a startedAt
- **ui_states:** esqueletos sin estados funcionales

