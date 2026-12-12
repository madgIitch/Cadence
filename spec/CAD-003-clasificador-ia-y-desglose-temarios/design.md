# CAD-003 · Desglose de temarios y etiquetado automático con IA — Diseño

## Scope (archivos que puede tocar)

- `apps/web/**`
- `packages/shared/**`
- `firebase/**`
- `docs/DECISIONS.md`
- `docs/ARCHITECTURE.md`
- `.env.example`
- `package.json`
- `pnpm-lock.yaml`

## Enfoque

- **data_model:** ok
- **external_contracts:** ok
- **edge_cases:** ok
- **ui_states:** ok

## Decisiones de la entrevista

- **data_model:** Cambios aditivos en `Task` (`packages/shared`): `urgent?: boolean` y `difficulty?: number` (entero 1–10). Se regeneran `schema/Task.schema.json` y el espejo Kotlin `Models.kt` (`val urgent: Boolean? = null`, `val difficulty: Int? = null`), y el test de contrato los vigila.

- `cognitiveLoad` sigue siendo el campo que consumen el planificador y el reloj. `difficulty` es la puntuación del estudiante, y `loadFromDifficulty(d)` la traduce: `1–3` → `mechanical`, `4–7` → `medium`, `8–10` → `high` (umbrales exportados como constantes y marcados como heurística en un comentario). Al editar la dificultad en la web, `cognitiveLoad` se recalcula y se guarda con ella; si `difficulty` no existe, manda `cognitiveLoad`.
- `durationFromDifficulty(d)` propone la duración inicial: `mechanical` 15, `medium` 30, `high` 45 min (múltiplos de 5 en 15–45). El estudiante puede cambiarla.
- `planTasks` trata `urgent === true` como urgente aunque no haya deadline: `PlannedItem.urgent = task.urgent === true || horasRestantes ≤ 24`, y su urgencia numérica es 1 si `urgent === true` y no hay deadline. Sin `urgent`, el resultado es idéntico al de CAD-002 (los fixtures no cambian y `CCI_MODEL_VERSION` se mantiene). `difficulty` no entra en la prioridad: el planificador sigue usando solo la carga.
- Tipos nuevos: `TaskDraft = { title, subject, difficulty, durationMin, urgent?, deadline? }` (`cognitiveLoad` se deriva de `difficulty`); `splitSyllabus(text, options?) → TaskDraft[]`, función pura y determinista (ver abajo); `draftToTask(draft, { id, nowIso }) → Task`, que añade `id`, `status: "todo"`, `createdAt`, `updatedAt` y `cognitiveLoad` (reloj inyectado, sin `Date.now()` en `packages/shared`).
- `splitSyllabus` parte el texto por líneas, viñetas, numeración (`1.`, `1)`) y `;`. `subject` = la cabecera más cercana (línea que acaba en `:` o empieza por `#`) o `"General"`. `difficulty` inicial sugerida por palabras clave normalizadas (sin mayúsculas ni tildes): `8` si hay verbos de producción o resolución (estudiar, demostrar, resolver, redactar, ensayo, examen, proyecto, problemas), `2` si son mecánicas (copiar, pasar a limpio, subrayar, formatear, entregar, imprimir, ordenar, fichas), `5` en otro caso. Es solo una sugerencia que el estudiante corrige.
- Fuente de verdad: Zod en `packages/shared`. Persistencia: Firestore `users/{uid}/tasks/{taskId}` con la forma de `Task`. El reordenamiento manual NO se guarda: el orden lo calcula siempre `planTasks` (CAD-002). «Reordenar» es cambiar dificultad, duración, deadline o `urgent` y ver el plan recalculado.
- Sin proveedor externo: se elimina `LLM_API_KEY` de `ENV_VARIABLES`, de `ServerEnv`, de `.env.example` y del test de entorno, y se anota en `docs/DECISIONS.md` y `docs/ARCHITECTURE.md`.
- **error_states:** Todo ocurre en el cliente, sin red salvo Firestore.
- Texto vacío o solo espacios: el botón «Desglosar» queda deshabilitado.
- Texto de más de 20 000 caracteres: la UI avisa del límite y no procesa.
- Ninguna línea útil: la UI dice «No encontré tareas» y ofrece «Añadir tarea a mano».
- Más de 30 borradores: se conservan los 30 primeros y la UI lo indica.
- Un borrador inválido (título vacío, dificultad fuera de 1–10, duración fuera de 15–45) se marca en la fila y bloquea «Guardar» hasta corregirlo; no se descarta en silencio.
- Fallo al guardar en Firestore (sin red, reglas, sin sesión): los borradores NO se pierden, siguen en el editor con un error visible y «Reintentar». Se escribe con un único `writeBatch`, sin guardados parciales.
- Sin `uid` (la autenticación anónima aún no resolvió o falló): «Guardar» queda deshabilitado con el motivo visible.
- **edge_cases:** Cubiertos por tests: texto de una sola línea; viñetas, numeración, guiones y líneas en blanco; cabeceras de asignatura; mayúsculas, tildes y `ñ`; líneas duplicadas (se conservan, con ids distintos); línea de más de 200 caracteres (título truncado a 200, sin perder la tarea); cabecera sin tareas debajo (no genera tarea); dos palabras clave contradictorias en una línea (gana `high` sobre `mechanical`, regla determinista y documentada); `difficulty` en los bordes 1, 3, 4, 7, 8 y 10, y valores 0, 11 y no enteros (rechazados); doble clic en «Guardar» (el segundo se ignora mientras hay un guardado en curso); edición concurrente desde el reloj: gana la última escritura de Firestore (`updatedAt`), sin fusión.
- **auth_secrets:** No hay secretos nuevos y desaparece `LLM_API_KEY`. Firestore: la web añade el SDK de cliente de Firebase y usa **Firebase Anonymous Auth** para que las reglas por `uid` de CAD-001 se cumplan sin pantalla de registro (suposición conservadora, a confirmar; el registro con cuenta queda para una feature posterior). Las variables `NEXT_PUBLIC_FIREBASE_*` ya existen. Las reglas de `users/{uid}/**` no cambian en lo esencial; se añade validación de forma para `tasks`: campos permitidos, `cognitiveLoad` válida, `durationMin` entero entre 5 y 480, `difficulty` entero entre 1 y 10 opcional y `urgent` booleano opcional, con tests en el emulador. El texto pegado nunca se guarda: solo las tareas resultantes.
- **external_contracts:** Sin APIs de terceros ni ruta de servidor. Dependencia nueva: `firebase` (cliente) en `apps/web`; ninguna en `packages/shared`. Exports nuevos de `@cadence/shared`: `TaskDraft`, `splitSyllabus`, `draftToTask`, `loadFromDifficulty`, `durationFromDifficulty`, las constantes de umbral, y los campos opcionales `urgent` y `difficulty` de `Task`. Cambios de esquema aditivos, compatibles con CAD-001 y CAD-002.
- **ui_states:** Nueva pantalla en la web (`apps/web/app/…`), mobile-first:
1. **Vacío**: área de texto con ejemplo y «Desglosar» deshabilitado.
2. **Borradores**: lista editable. Por fila: título, asignatura, **dificultad 1–10** (control numérico accesible, con la carga resultante visible: «mecánica / media / alta»), duración 15–45 en pasos de 5, interruptor «Urgente» y deadline opcional; eliminar y «Añadir tarea». Cambiar la dificultad actualiza la duración sugerida solo si el estudiante no la había tocado.
3. **Guardando / guardado / error de guardado** con «Reintentar».
4. **Error o vacío de resultado**: los mensajes de error_states.
5. **Lista de tareas guardadas** (lee de Firestore): edita los mismos campos, marca urgente, borra y muestra el orden de `planTasks` con un CCI fijo `peak` (el selector de escenario llega con CAD-004; se deja un TODO). Teclado y etiquetas accesibles en todos los controles.
- **rollback_compat:** Se revierte con `git revert` del commit `feat(clasificador-ia-y-desglose-temarios)`. `urgent` y `difficulty` son opcionales: los documentos antiguos de Firestore siguen siendo válidos y el reloj los ignora hasta que CAD-006/007 los usen (el espejo Kotlin los declara nulos por defecto). Quitar `LLM_API_KEY` solo afecta a `.env.example`, `ENV_VARIABLES` y `ServerEnv`, que ningún código usaba todavía. Si más adelante se quisiera IA, se añadiría como una feature nueva que produzca `TaskDraft` sin cambiar el contrato. Las reglas nuevas solo restringen la forma de `tasks` al escribir; datos previos con campos extra se rechazarían al reescribirlos, y se documenta en `docs/DECISIONS.md`.
- **tests:** Vitest, sin red ni emulador salvo `test:rules`.
- `packages/shared`: `splitSyllabus` (cargas y dificultades por palabras clave, cabeceras, viñetas, tope de 30, límites, determinismo, normalización de tildes); `loadFromDifficulty` y `durationFromDifficulty` en todos los bordes; `draftToTask`; `Task` con y sin `urgent` y `difficulty`; `planTasks` con `urgent` sin deadline y con los fixtures de CAD-002 intactos; contrato JSON Schema/Kotlin con los campos nuevos; test de entorno sin `LLM_API_KEY`.
- `apps/web`: lógica de la pantalla con un repositorio de tareas en memoria (estados, doble clic, reintento de guardado, validación de fila, recalculo de duración al cambiar la dificultad).
- `firebase`: reglas en el emulador para `tasks` (acepta tarea válida con y sin `urgent` y `difficulty`; rechaza carga inválida, duración fuera de rango, dificultad fuera de 1–10 y escritura de otro `uid`).
- Gate: `typecheck`, `lint`, `test`, `test:rules` y `build` pasan.

