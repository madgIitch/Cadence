# CAD-004 · Sincronización en tiempo real y simulador biométrico — Tareas

Checklist de implementación. El agente marca [x] al completar; los gates verifican.

- [x] (T1) Vincular una sesión web anónima conserva su UID y todas sus tareas. El reloj autenticado con la misma cuenta recibe sus tareas y lecturas. Una cuenta diferente no puede leer ni escribir esos documentos. Cambiar de cuenta no muestra el plan anterior ni reenvía sesiones bajo el UID nuevo.  ↔ R1
- [x] (T2) En `/simulador`, aplicar cualquiera de los cuatro presets o mover HRV, pulso o sueño publica una lectura válida de origen `simulator`. Los diez cambios medidos en el escenario de emuladores actualizan el CCI y el plan renderizados en el reloj en menos de dos segundos cada uno. Tanto los valores mostrados como el orden del plan coinciden con el motor TS para los mismos datos e instante.  ↔ R2
- [x] (T3) Tras recibir un plan válido, el reloj puede cerrarse y volver a abrirse sin conexión y sigue mostrando ese plan. Completar un bloque durante el corte muestra la sesión pendiente, incluso tras reiniciar. Al reconectar aparece una única sesión completada con el identificador original y el documento de la tarea queda intacto.  ↔ R3
- [x] (T4) Si el reloj abre sin datos previos, distingue espera de lectura, cola vacía y falta de un bloque elegible. Si el servidor rechaza una escritura, el cliente afectado muestra el fallo y permite reintentar. Un documento rechazado nunca aparece como sincronizado.  ↔ R4
- [x] Tests que cubran los criterios de aceptación

## Verificación con emuladores

Diez actualizaciones medidas en Chrome y Wear OS API 35 dieron 120, 71, 76, 53, 70, 52, 39, 60, 58 y 60 ms (incertidumbre de reloj de ±18 ms). El CCI y el orden del plan coincidieron con el motor TypeScript para las diez lecturas.

La prueba verificó el vínculo sin cambio de UID, el aislamiento de cuentas con un envío pendiente, el arranque offline sin plan previo, el reinicio con un plan en caché y el envío de una única sesión al reconectar. Las escrituras rechazadas en ambos clientes se reintentaron con sus IDs originales.
