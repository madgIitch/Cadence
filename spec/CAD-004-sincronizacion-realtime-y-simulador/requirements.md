# CAD-004 · Sincronización en tiempo real y simulador biométrico — Requisitos

- name: `sincronizacion-realtime-y-simulador` · priority: must · sdd: true
- aprobado por: pepe · 2026-12-12T17:08:22.864Z

## Contexto

Canal en tiempo real entre companion app y smartwatch, más panel de control biométrico con presets (Descansado, Post-clase, Noche sin dormir, Estrés examen)

## Requisitos funcionales

R1. Vincular una sesión web anónima conserva su UID y todas sus tareas. El reloj autenticado con la misma cuenta recibe sus tareas y lecturas. Una cuenta diferente no puede leer ni escribir esos documentos. Cambiar de cuenta no muestra el plan anterior ni reenvía sesiones bajo el UID nuevo.
R2. En `/simulador`, aplicar cualquiera de los cuatro presets o mover HRV, pulso o sueño publica una lectura válida de origen `simulator`. Los diez cambios medidos en el escenario de emuladores actualizan el CCI y el plan renderizados en el reloj en menos de dos segundos cada uno. Tanto los valores mostrados como el orden del plan coinciden con el motor TS para los mismos datos e instante.
R3. Tras recibir un plan válido, el reloj puede cerrarse y volver a abrirse sin conexión y sigue mostrando ese plan. Completar un bloque durante el corte muestra la sesión pendiente, incluso tras reiniciar. Al reconectar aparece una única sesión completada con el identificador original y el documento de la tarea queda intacto.
R4. Si el reloj abre sin datos previos, distingue espera de lectura, cola vacía y falta de un bloque elegible. Si el servidor rechaza una escritura, el cliente afectado muestra el fallo y permite reintentar. Un documento rechazado nunca aparece como sincronizado.

## Restricciones

- **error_states:** Estados distinguibles de desconexión, envío pendiente y rechazo. El reintento conserva el ID.
- **auth_secrets:** Vínculo de la sesión anónima por correo y contraseña. Todos los datos se aíslan por UID.
- **rollback_compat:** Compatibilidad con tareas y cuentas existentes, sin migración.

