# CAD-004 · Sincronización en tiempo real y simulador biométrico — Diseño

## Scope (archivos que puede tocar)

- `apps/web/**`
- `apps/wear/**`
- `packages/shared/**`
- `firebase/**`
- `.env.example`
- `README.md`

## Enfoque

- **data_model:** Cada bloque completado registra una sesión y conserva el estado de la tarea.
- **external_contracts:** Firebase Auth y Firestore con demo reproducible en emuladores.
- **edge_cases:** Última escritura confirmada para el simulador e identificador persistente para la sesión.
- **ui_states:** Cuatro escenarios en la PWA y controles mínimos de sincronización y de bloque en el reloj.

La PWA y el reloj usan `capturedAt` de la última lectura confirmada como instante de evaluación del plan. El reloj guarda las últimas tareas, la lectura válida y el estado del bloque por UID para reconstruirlos al reiniciar.

## Referencias visuales

- PWA. La composición del panel toma como referencia la maqueta [Simulador](../../docs/diseno/pantallas-pwa-wearos.html#PWA-Simulador). El selector ofrece los cuatro escenarios del spec y los ajustes se publican al interactuar con los controles.
- Wear OS. El anillo, la jerarquía y las acciones principales siguen las maquetas de [siguiente bloque](../../docs/diseno/pantallas-pwa-wearos.html#Reloj-Inicio), [bloque en curso](../../docs/diseno/pantallas-pwa-wearos.html#Reloj-Bloque), [bloque completado](../../docs/diseno/pantallas-pwa-wearos.html#Reloj-Completado) y [energía baja](../../docs/diseno/pantallas-pwa-wearos.html#Reloj-Pausa).

## Decisiones de la entrevista

- **data_model:** Confirmado por el desarrollador. Usar `users/{uid}/readings/simulator` para la última lectura simulada, `users/{uid}/tasks/{taskId}` para las tareas existentes y `users/{uid}/sessions/{sessionId}` para el registro de cada bloque. Completar un bloque registra una `StudySession` como `completed` y conserva el estado de la tarea, que puede requerir más bloques. Calcular el CCI y el plan en el reloj con un port Kotlin que reproduzca CAD-002. El motor TS sigue siendo la referencia.
- **error_states:** La web distingue pendiente de confirmación y escritura rechazada, con reintento de la última edición. El reloj conserva el último plan válido del mismo usuario, indica desconexión o fallo de sincronización y distingue un bloque pendiente de envío de uno confirmado. Si el servidor rechaza la sesión, muestra el fallo y permite reintentar con el mismo identificador.
- **edge_cases:** La última escritura de simulación confirmada por Firestore determina la lectura visible. Se agrupan cambios rápidos del mismo control con hasta 150 ms de espera y se vacía la actualización final al terminar la interacción. El reloj tolera documentos inválidos y conserva la última lectura válida. Si nunca recibió una, indica que espera al simulador. Cada bloque iniciado conserva localmente su `sessionId`, `taskId`, `startedAt` y `plannedMin`, incluso si cambia el plan durante el bloque. Al completarlo, se conserva también un único `endedAt` para permitir reintentos del mismo documento tras reiniciar.
- **auth_secrets:** Confirmado por el desarrollador. La PWA conserva su acceso anónimo para trabajar solo en la web. Para sincronizar, el usuario vincula esa sesión a un correo y contraseña mediante Firebase Auth para conservar su UID y tareas. El reloj inicia sesión con la misma cuenta. Una credencial ya asociada a otra cuenta muestra un error y conserva las tareas anónimas. Las contraseñas las gestiona Firebase Auth. Los listeners, el plan en caché y las escrituras pendientes se aíslan por UID en cada transición de cuenta.
- **external_contracts:** Usar listeners de Firestore en los clientes y el SDK de Firebase para Wear OS. Poder ejecutar la demo con la PWA, Firebase Emulator Suite y un emulador Wear OS, con configuración local documentada y sin credenciales de producción. Mantener las rutas de tareas y sesiones y aplicar reglas específicas para la lectura simulada, con pruebas de acceso por propietario. Las reglas existentes para otras lecturas siguen admitiendo sus contratos actuales.
- **ui_states:** Añadir `/simulador` con HRV 1–150 ms, pulso 30–220 lpm y sueño 0–1440 min, con pasos enteros. Cada preset ajusta también el movimiento en el rango 0–1, que se conserva al editar un slider. Usar las tuplas (HRV, pulso, sueño, movimiento) Descansado (60, 60, 480, 0.30), Post-clase (40, 75, 390, 0.20), Noche sin dormir (24, 80, 120, 0.10) y Estrés examen (30, 95, 360, 0.10). El reloj muestra el CCI, el estado de sincronización y el siguiente bloque con una acción principal por vista para iniciarlo o completarlo. Si no hay bloque elegible, indica si se debe a una cola vacía o a que todos están aplazados.
- **rollback_compat:** Mantener documentos de tareas y campos opcionales actuales, sin migración. El vínculo de Auth conserva el UID y la PWA sigue aceptando usuarios ya autenticados. Las nuevas lecturas y sesiones reutilizan los esquemas existentes. La reversión conserva los datos y la cuenta vinculada.
- **tests:** Medir diez cambios consecutivos tras establecer sesión y listeners, con la PWA y Wear OS emulado en la misma máquina y Firebase Emulator Suite. Medir del evento que aplica el valor en la PWA al estado renderizado en el reloj, correlacionado por un identificador de actualización y con una base de tiempo común. Los diez deben tardar menos de dos segundos. Añadir paridad Kotlin–TS del CCI y del plan con fixtures, pruebas de reglas con dos usuarios y un smoke test de reinicio sin red, finalización y posterior reconexión. Correlacionar cada actualización aunque el CCI y el orden del plan coincidan con los anteriores. Verificar el vínculo de la cuenta en el emulador, el arranque offline sin caché y el reinicio con una sesión pendiente.

