# CAD-003 · Desglose de temarios y etiquetado automático con IA — Requisitos

- name: `clasificador-ia-y-desglose-temarios` · priority: must · sdd: true
- aprobado por: pepe · 2026-12-12T16:05:28.736Z

## Contexto

Permitir pegar un temario, lista de deberes o apuntes en la companion app y dividirlos automáticamente en micro-bloques etiquetados por carga cognitiva

## Requisitos funcionales

R1. `splitSyllabus` convierte texto libre (líneas, viñetas, numeración, `;`) en `TaskDraft` con `title`, `subject` (cabecera más cercana o `"General"`), `difficulty` entero 1–10 sugerida por palabras clave normalizadas (sin distinguir mayúsculas ni tildes) y `durationMin` entero múltiplo de 5 entre 15 y 45, devuelve a lo sumo 30 borradores y produce siempre el mismo resultado para la misma entrada.
R2. `loadFromDifficulty` devuelve `mechanical` para 1–3, `medium` para 4–7 y `high` para 8–10 y rechaza 0, 11 y no enteros; `durationFromDifficulty` devuelve 15, 30 o 45 min según esa carga; `draftToTask` produce una `Task` válida con `cognitiveLoad` derivada de `difficulty`.
R3. `Task` admite `urgent?: boolean` y `difficulty?: number` (entero 1–10): el esquema Zod, `Task.schema.json` y `Models.kt` coinciden (test de contrato); `planTasks` marca `urgent: true` en una tarea con `urgent === true` aunque no tenga deadline, y con las entradas de los fixtures de CAD-002 su salida no cambia.
R4. En la web, el estudiante pega un texto, pulsa «Desglosar» y obtiene una lista editable de borradores (título, asignatura, dificultad 1–10 con su carga visible, duración 15–45, urgente, deadline); puede editar, eliminar y añadir tareas antes de guardarlas; «Desglosar» está deshabilitado con texto vacío, un texto de más de 20 000 caracteres muestra un aviso y una fila inválida bloquea «Guardar» con el error visible en la fila.
R5. «Guardar» escribe todas las tareas en `users/{uid}/tasks` con un único `writeBatch` mediante Anonymous Auth, ignora un segundo clic mientras hay un guardado en curso y, si falla, conserva los borradores con un error visible y «Reintentar».
R6. La lista de tareas guardadas permite cambiar título, dificultad, duración y deadline, marcar o desmarcar urgente y borrar, y muestra el orden calculado por `planTasks` con un CCI fijo `peak`; no existe orden manual persistido.
R7. Las reglas de Firestore aceptan una tarea válida (con y sin `urgent` y `difficulty`) escrita por su dueño y rechazan una carga cognitiva inválida, una `durationMin` fuera de 5–480, una `difficulty` fuera de 1–10 y cualquier escritura de otro `uid` (tests en el emulador).
R8. No hay llamadas a servicios de IA ni a ninguna API externa distinta de Firebase, y `LLM_API_KEY` ya no figura en `ENV_VARIABLES`, `ServerEnv`, `.env.example` ni en el test de entorno.
R9. Los tests de `packages/shared` y `apps/web` no usan red y cubren cada criterio anterior.
R10. `corepack pnpm typecheck`, `lint`, `test`, `test:rules` y `build` pasan.

## Restricciones

- **error_states:** ok
- **auth_secrets:** ok
- **rollback_compat:** ok

