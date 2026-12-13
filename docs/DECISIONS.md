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

**2026-12-12 · CCI: heurística versionada, no escala clínica** — Revisión de fuentes para el motor de CAD-002. Con respaldo: HRV de referencia 42 ms (Nunan et al. 2010, media agrupada de RMSSD a corto plazo; rango 19–75 ms y fuerte variación por edad, sexo y dispositivo) y sueño pleno desde 7 h (consenso AASM/SRS 2015, adultos de 18 a 60 años). Sin respaldo: pesos de las señales, rampas, umbrales de zona 70/40, umbral de movimiento y horizonte de urgencia; la OMS (2020) no fija umbrales de sedentarismo y la evidencia de HRV y cognición es correlacional. Decisión: estos parámetros se tratan como heurística (`CCI_MODEL_VERSION = "heuristic-1"`), el contrato son la API y las propiedades del modelo, y cualquier cambio de parámetros sube la versión y regenera los fixtures. Las pantallas presentan el CCI como orientativo. Fuentes adicionales (segunda revisión): suelo de sueño de 240 min = dosis más baja de Van Dongen et al. 2003 (Sleep 26(2):117–126; restricción crónica a 4 h y 6 h con déficits dosis-dependientes); urgencia hiperbólica según la Temporal Motivation Theory de Steel 2007 (Psychol Bull 133(1):65–94), con constante de 48 h propia; respiración lenta de ~6 ciclos/min como acción de recuperación (Laborde et al. 2022, Neurosci Biobehav Rev 138:104711, 223 estudios, sube la HRV vagal); peso bajo del movimiento (interrumpir el sedentarismo: función ejecutiva g≈0.18, memoria g≈0.37, sin efecto claro en atención; dato de un resumen secundario, por verificar). Precedente comercial no clínico: WHOOP (recuperación roja 0–33, amarilla 34–66, verde 67–100) y Oura (readiness «Good» desde 70); nuestros 70/40 caen en ese rango. Sin fuente y explícitamente heurísticos: pesos 0.40/0.25/0.25/0.10, rampas de HRV (0.5–1.2) y pulso (0–30 bpm), umbral de movimiento 0.3, umbral `urgent` de 24 h, bloques de 45/25 min (un estudio de 2023 con estudiantes no halló ventaja de pausas fijas sobre autorreguladas; ninguna fuente respalda que 25 min sea especial), descanso de 15 min y respiración de 5 min. No se pudo verificar: magnitudes por dominio de Lim y Dinges 2010, la regla de 0.5 DE de la HRV guiada (solo en fuente secundaria) y el criterio de pulso en reposo del consenso de sobreentrenamiento (Meeusen 2013). Las páginas de WHOOP y Oura son material comercial y sus zonas cambian entre fuentes.

**2026-12-14 · CCI: `heartRateBpm` como proxy del pulso en reposo** — La descripción de CAD-002 habla de "pulso en reposo" y "tiempo sedentario", pero `BiometricReading` solo trae `heartRateBpm` y `movementLevel`. El motor (`packages/shared/src/cci.ts`) puntúa `heartRateBpm` contra `restingHeartRateBpm` de la línea base, y deriva el sedentarismo de `movementLevel` (sin cambiar el esquema). Si CAD-005 aporta un pulso en reposo real, se rellenará `baseline.restingHeartRateBpm` sin cambiar la API. Los fixtures de `fixtures/cci-scenarios.json` se generaron con un modelo independiente en Python y quedan ligados a `CCI_MODEL_VERSION`.

<!-- harness:CAD-001 -->
## 2026-12-12 · CAD-001 aprobado

Contexto: se aprobó el spec `CAD-001` (Fundación técnica, monorepo y esquema base).

Decisiones registradas:

- **auth_secrets:** .env ignorado, .env.example documentado, reglas Firestore por uid
- **rollback_compat:** git revert; cambios de esquema aditivos
- **tests:** Vitest, contrato Kotlin↔JSON Schema, .env.example, reglas con emulador, builds y CI

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

<!-- harness:CAD-002 -->
## 2026-12-12 · CAD-002 aprobado

Contexto: se aprobó el spec `CAD-002` (Motor del Índice de Capacidad Cognitiva (CCI) y planificador).

Decisiones registradas:

- **auth_secrets:** ok
- **rollback_compat:** ok
- **tests:** ok

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

<!-- harness:CAD-003 -->
## 2026-12-12 · CAD-003 aprobado

Contexto: se aprobó el spec `CAD-003` (Desglose de temarios y etiquetado automático con IA).

Decisiones registradas:

- **auth_secrets:** ok
- **rollback_compat:** ok
- **tests:** ok

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

**2026-12-14 · CAD-003: sin LLM; la dificultad la puntúa el estudiante** — El spec original de CAD-003 preveía un LLM con fallback heurístico. Se descartó: para organizar tareas de estudio basta un troceo local por palabras clave (`splitSyllabus`) y que el estudiante puntúe cada tarea de 1 a 10. `difficulty` (entero 1–10, opcional) se traduce a `cognitiveLoad` con `loadFromDifficulty` (1–3 `mechanical`, 4–7 `medium`, 8–10 `high`) y a una duración inicial de 15/30/45 min; ambos umbrales son heurística sin fuente. La sugerencia automática (8 / 5 / 2 según palabras clave; gana la alta si hay mezcla) solo es un punto de partida. Consecuencias: no hay proveedor externo, ni ruta de servidor, ni `LLM_API_KEY` (se eliminó de `ENV_VARIABLES`, `ServerEnv` y `.env.example`); si más adelante se quisiera IA, sería una feature nueva que produzca `TaskDraft` sin cambiar el contrato. El nombre `clasificador-ia-y-desglose-temarios` se conserva por el id y los commits.

**2026-12-14 · Tareas: `urgent` y `difficulty` opcionales; el orden no se guarda** — `Task` gana `urgent?: boolean` y `difficulty?: number` (cambio aditivo). `planTasks` trata `urgent === true` como urgente aunque no haya deadline (urgencia numérica 1 si no hay deadline, y `PlannedItem.urgent` verdadero); sin esos campos su salida es idéntica a la de CAD-002, así que `CCI_MODEL_VERSION` y los fixtures no cambian. `difficulty` no entra en la prioridad: el planificador sigue usando solo `cognitiveLoad`. No existe orden manual persistido: «reordenar» es editar dificultad, duración, deadline o `urgent` y ver el plan recalculado. Si se quiere arrastrar y soltar, habrá que añadir un campo `order` y decidir cómo convive con el planificador.

**2026-12-14 · Firestore: reglas de forma para `tasks` y Anonymous Auth en la web** — La web usa Firebase Anonymous Auth para que las reglas por `uid` se cumplan sin pantalla de registro (suposición a revisar cuando haya cuentas). Las reglas de Firestore se combinan con OR, así que la regla genérica `users/{uid}/{collection}/{rest=**}` excluye `tasks`; `users/{uid}/tasks/{taskId}` valida la forma (campos obligatorios y permitidos, `id` igual al del documento, `cognitiveLoad` y `status` válidos, `durationMin` entero 5–480, `difficulty` entero 1–10, `urgent` booleano). Las fechas se guardan como cadenas ISO-8601 UTC, igual que en los modelos. Efecto: un documento antiguo con campos extra se rechaza al reescribirlo (no al leerlo). La web ignora al leer los documentos que no cumplen `Task`. No se conecta al emulador desde el navegador todavía.

<!-- harness:CAD-004 -->
## 2026-12-12 · CAD-004 aprobado

Contexto: se aprobó el spec `CAD-004` (Sincronización en tiempo real y simulador biométrico).

Decisiones registradas:

- **auth_secrets:** Vínculo de la sesión anónima por correo y contraseña. Todos los datos se aíslan por UID.
- **rollback_compat:** Compatibilidad con tareas y cuentas existentes, sin migración.
- **tests:** Diez cambios con latencia inferior a 2 s, paridad del motor, aislamiento y reconexión.

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

## CAD-005 · Señales reales y demo del hackathon

La demo del hackathon usa el simulador de CAD-004. La versión de uso real deberá obtener pulso, HRV, sueño y movimiento a partir de mediciones y alimentar el mismo CCI. La interfaz identifica la procedencia de los datos. El plan basado en mediciones reales requiere las señales que exige el motor.

Wear OS Health Services ofrece pulso y pasos. La disponibilidad del estado de sueño depende del dispositivo. Para HRV se evaluará una fuente que proporcione RMSSD o intervalos entre latidos. Quedan por validar la adquisición en el hardware objetivo, la cobertura de sueño, la conversión de pasos a movimiento y el protocolo de calibración. [Compatibilidad de Health Services](https://developer.android.com/health-and-fitness/health-services/compatibility) y [servicio de frecuencia cardíaca Bluetooth](https://www.bluetooth.com/wp-content/uploads/Files/Specification/HTML/HRS_v1.0/out/en/index-en.html)

### Pixel Watch 3 como reloj objetivo del hackathon

El equipo eligió Google Pixel Watch 3 para el hackathon. La PWA usa los escenarios biométricos simulados de CAD-004 y el reloj ejecuta el cliente Wear OS existente. La demo se puede reproducir también con el emulador Wear OS.

Para la futura integración con mediciones reales, Google Health API documenta el Pixel Watch 3 como compatible con HRV diaria en RMSSD. La lectura se obtiene tras la sincronización de los datos y con autorización del usuario. La integración y el protocolo de línea base siguen pendientes de especificar. [Datos de HRV](https://developers.google.com/health/data-types/vitals) y [autorización OAuth](https://developers.google.com/health/setup)

### Alternativa Amazfit evaluada

Para un Amazfit con Zepp OS, la vía de integración nativa es un Mini Program que entregue observaciones al CCI común. [Dispositivos Zepp OS](https://docs.zepp.com/docs/reference/related-resources/device-list/) y [arquitectura de Mini Programs](https://docs.zepp.com/docs/v2/guides/architecture/arc/)

Zepp OS documenta pulso, sueño y actividad. La selección de modelo queda condicionada a comprobar las APIs disponibles y una vía para leer RMSSD o intervalos entre latidos desde Cadence. Algunas versiones de Amazfit publican HRV en Apple Health. Esa vía depende del modelo y requeriría una integración de lectura en iOS. [Pulso](https://docs.zepp.com/docs/reference/device-app-api/newAPI/sensor/HeartRate/), [sueño](https://docs.zepp.com/docs/reference/device-app-api/newAPI/sensor/Sleep/), [pasos](https://docs.zepp.com/docs/v2/reference/device-app-api/newAPI/sensor/Step/) y [actualización Amazfit Balance](https://us.amazfit.com/blogs/product-update/amazfit-balance-series-software-update-smarter-training-navigation-and-health-insights)

<!-- harness:CAD-005 -->
## 2026-12-12 · CAD-005 aprobado

Contexto: se aprobó el spec `CAD-005` (Lectura de sensores nativos y calibración de línea base).

Decisiones registradas:

- **auth_secrets:** OAuth y acceso por propietario
- **rollback_compat:** compatibilidad con CAD-004
- **tests:** contrato emulado y smoke físico

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

<!-- harness:CAD-006 -->
## 2026-12-13 · CAD-006 aprobado

Contexto: se aprobó el spec `CAD-006` (Interfaz principal de smartwatch (One-Action-at-a-Time)).

Decisiones registradas:

- **auth_secrets:** ¿Cambia el acceso a la cuenta?
- **rollback_compat:** ¿Se requiere migrar datos?
- **tests:** ¿Cómo verificamos la interfaz?

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.

<!-- harness:CAD-007 -->
## 2026-12-13 · CAD-007 aprobado

Contexto: se aprobó el spec `CAD-007` (Temporizador de estudio, háptica y detección de bloqueo).

Decisiones registradas:

- **auth_secrets:** Permisos y privacidad
- **rollback_compat:** Compatibilidad aditiva
- **tests:** Verificación

Consecuencia: futuras features deben respetar este contrato salvo nuevo ADR.
