# Arquitectura

> El agente lo lee antes de implementar. Mantén aquí el contexto que no cabe en una feature concreta.

## Visión general

Producto/proyecto: Cadence, app de reloj (Wear OS) y PWA companion que estiman la capacidad cognitiva del estudiante (HRV, pulso, sueño, movimiento) y reorganizan los bloques de estudio.

Usuarios principales: estudiantes universitarios o de secundaria que organizan su estudio.

Objetivo no negociable: no es un dispositivo médico ni diagnostica; funciona sin hardware físico mediante un simulador biométrico determinista; una única acción principal por vista en el reloj.

## Componentes

- `apps/wear`: app Wear OS (Kotlin + Compose for Wear OS), proyecto Gradle con módulo `:wear`. Espejo manual de los modelos en `model/Models.kt`.
- `apps/web`: PWA Next.js (App Router), instalable (manifest + service worker mínimo).
- `packages/shared`: esquemas Zod (`Task`, `StudySession`, `BiometricReading`), JSON Schema generado en `schema/`, helper de entorno.
- `firebase`: `firestore.rules`, índices y tests de reglas con el emulador.

## Flujo de datos

1. Reloj y PWA leen y escriben `users/{uid}/tasks|sessions|readings` en Firestore; la sincronización en tiempo real usa listeners (CAD-004).

## Integraciones externas

- Firebase (Auth + Firestore): reglas por `uid`; entorno local con el emulador de Firestore (`demo-cadence`). Variables en `.env.example`.
- Sin LLM ni otras APIs de IA (decisión de CAD-003): el desglose de temarios es un clasificador local por palabras clave y la dificultad la puntúa el estudiante de 1 a 10.

## Restricciones conocidas

- Datos biométricos con consentimiento explícito y minimización. Ventana del hackathon: 10–17 de diciembre de 2026.
- Cambios al esquema compartido deben ser aditivos (campos opcionales).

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

<!-- harness:CAD-002 -->
## CAD-002 · Motor del Índice de Capacidad Cognitiva (CCI) y planificador

Algoritmo determinista que calcula el CCI (0–100) a partir de HRV, pulso en reposo, horas de sueño y tiempo sedentario, y reordena la cola de tareas

### Scope aprobado

  - `packages/shared/**`
  - `docs/DECISIONS.md`

### Contexto técnico

- **data_model:** ok
- **external_contracts:** ok
- **edge_cases:** ok
- **ui_states:** ok

<!-- harness:CAD-003 -->
## CAD-003 · Desglose de temarios y etiquetado automático con IA

Permitir pegar un temario, lista de deberes o apuntes en la companion app y dividirlos automáticamente en micro-bloques etiquetados por carga cognitiva

### Scope aprobado

  - `apps/web/**`
  - `packages/shared/**`
  - `firebase/**`
  - `docs/DECISIONS.md`
  - `docs/ARCHITECTURE.md`
  - `.env.example`
  - `package.json`
  - `pnpm-lock.yaml`

### Contexto técnico

- **data_model:** ok
- **external_contracts:** ok
- **edge_cases:** ok
- **ui_states:** ok

<!-- harness:CAD-004 -->
## CAD-004 · Sincronización en tiempo real y simulador biométrico

Canal en tiempo real entre companion app y smartwatch, más panel de control biométrico con presets (Descansado, Post-clase, Noche sin dormir, Estrés examen)

### Scope aprobado

  - `apps/web/**`
  - `apps/wear/**`
  - `packages/shared/**`
  - `firebase/**`
  - `.env.example`
  - `README.md`

### Contexto técnico

- **data_model:** Cada bloque completado registra una sesión y conserva el estado de la tarea.
- **external_contracts:** Firebase Auth y Firestore con demo reproducible en emuladores.
- **edge_cases:** Última escritura confirmada para el simulador e identificador persistente para la sesión.
- **ui_states:** Cuatro escenarios en la PWA y controles mínimos de sincronización y de bloque en el reloj.

<!-- harness:CAD-005 -->
## CAD-005 · Lectura de sensores nativos y calibración de línea base

Integrar Google Health API para importar pulso, HRV, sueño y actividad sincronizados desde el Pixel Watch 3, calcular la línea base personal y alternar entre el plan real y los escenarios simulados del hackathon

### Scope aprobado

  - `apps/web/**`
  - `apps/wear/**`
  - `packages/shared/**`
  - `firebase/**`
  - `.env.example`
  - `README.md`
  - `pnpm-lock.yaml`

### Contexto técnico

- **data_model:** instantánea privada por UID y fuente
- **external_contracts:** Pixel Watch 3 y Google Health API
- **edge_cases:** ventana de calibración y proxy de movimiento propuestos
- **ui_states:** ajuste de fuente y estado de sincronización

<!-- harness:CAD-006 -->
## CAD-006 · Interfaz principal de smartwatch (One-Action-at-a-Time)

Diseñar las pantallas circulares/rectangulares de alto contraste: anillo de capacidad cognitiva, tarjeta de bloque activo y acciones rápidas sin listas largas

### Scope aprobado

  - `apps/wear/**`

### Contexto técnico

- **data_model:** ¿Dónde se decide el bloque recomendado?
- **external_contracts:** ¿Qué cambia en la comunicación con la PWA?
- **edge_cases:** alternativa de carga inferior
- **ui_states:** anillo y pausa de 15 minutos

<!-- harness:CAD-007 -->
## CAD-007 · Temporizador de estudio, háptica y detección de bloqueo

Monitorización opcional de pulso y movimiento en Wear OS durante el estudio, avisos orientativos, respiración guiada y resumen en vivo para la PWA.

### Scope aprobado

  - `apps/wear/**`
  - `packages/shared/**`
  - `apps/web/app/salud/**`
  - `apps/web/lib/**`
  - `apps/web/test/**`
  - `firebase/firestore.rules`
  - `firebase/test/**`

### Contexto técnico

- **data_model:** Sesión y resumen en vivo
- **external_contracts:** API de sensores del reloj
- **edge_cases:** Alertas orientativas
- **ui_states:** Acciones en el reloj


### Medición durante un bloque (CAD-007)

Wear OS mantiene una única instancia de WatchSync por proceso. SessionCoach coordina la guía, el temporizador y los avisos. MeasurementService escucha SensorManager mientras el usuario mantiene activada la medición. SignalWindows y Detector operan en memoria con tiempo monotónico. La referencia de pulso de un bloque es independiente de la línea base diaria de Google Health. La guía y el tiempo acumulado de descanso se conservan en la caché del bloque.

La activación de la vista web es independiente y dura hasta detener la medición o terminar el bloque. LivePublisher usa transacciones sobre users/{uid}/live/current. Al reconectar retira el resumen pendiente solo si pertenece a la misma sesión. La PWA en /salud descarta datos en caché o de más de 30 segundos. StudySession admite activeSeconds y finalCci opcionales. La prueba física debe verificar la entrega de muestras con pantalla apagada, el consumo y los patrones de vibración.
