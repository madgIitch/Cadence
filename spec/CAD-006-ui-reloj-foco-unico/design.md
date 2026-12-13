# CAD-006 · Interfaz principal de smartwatch (One-Action-at-a-Time) — Diseño

## Scope (archivos que puede tocar)

- `apps/wear/**`

## Enfoque

- **data_model:** ¿Dónde se decide el bloque recomendado?
- **external_contracts:** ¿Qué cambia en la comunicación con la PWA?
- **edge_cases:** alternativa de carga inferior
- **ui_states:** anillo y pausa de 15 minutos

## Decisiones de la entrevista

- **data_model:** Se reutilizan StudyPlan y PlannedBlock. El motor conserva orden, CCI, duración y bloques aplazados. La selección alternativa solo vive en la vista. Guardar el fin de la pausa por UID en almacenamiento local separado, sin crear StudySession.
- **error_states:** Conservar el plan válido en caché, el aviso sin conexión y los estados de envío pendiente, rechazado con reintento y confirmado. Mantener el motivo de lectura real no disponible y el acceso al simulador.
- **edge_cases:** Mostrar el primer bloque disponible de carga estrictamente inferior en el orden del motor (alta > media > mecánica). Ocultar el control si no existe. Volver a la recomendación al cambiar el plan antes de iniciar. Conservar el bloque activo al cambiar las lecturas.
- **auth_secrets:** Se conserva Firebase Auth, el acceso a Ajustes y el aislamiento por usuario. Sin permisos ni secretos nuevos.
- **external_contracts:** Se mantienen los contratos de Firestore, la PWA, Google Health y los cuatro escenarios del simulador.
- **ui_states:** Aplicar los colores del sprint al anillo con número y etiqueta. Mostrar «Mejor una pausa» en recuperación con «Empezar pausa» y una cuenta atrás local de 15 minutos. Conservar carga, vacío, bloque activo, finalización, fuente y fecha de datos reales.
- **rollback_compat:** No. Revertir el cambio de Wear OS conserva los formatos actuales de caché y sesiones.
- **tests:** Probar límites del CCI y selección y expiración de pausa con reloj controlado en Kotlin. Revisar capturas redondas y rectangulares, título de 200 caracteres, los cuatro escenarios del simulador, inicio, finalización y reconexión en emulador.

