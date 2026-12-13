# CAD-007 · Temporizador de estudio, háptica y detección de bloqueo — Diseño

## Scope (archivos que puede tocar)

- `apps/wear/**`
- `packages/shared/**`
- `apps/web/app/salud/**`
- `apps/web/lib/**`
- `apps/web/test/**`
- `firebase/firestore.rules`
- `firebase/test/**`

## Enfoque

- **data_model:** Sesión y resumen en vivo
- **external_contracts:** API de sensores del reloj
- **edge_cases:** Alertas orientativas
- **ui_states:** Acciones en el reloj

## Decisiones de la entrevista

- **data_model:** StudySession añade activeSeconds y finalCci opcionales. Procesar las muestras en memoria. Publicar solo el último resumen si el usuario activa la vista web.
- **error_states:** Conservar el cronómetro, CCI y simulador si falla la API de sensores. Mostrar disponibilidad por señal. Descartar datos sin contacto, obsoletos o no fiables. Sin vibrador queda la guía visual.
- **edge_cases:** Los umbrales son hipótesis ajustables de producto para probar en el emulador. La inmovilidad de la muñeca no demuestra sedentarismo y una subida de pulso no demuestra estrés. No estimar HRV desde pulsaciones por minuto.
- **auth_secrets:** Activación voluntaria desde la app visible. Para target 34 declarar BODY_SENSORS, FOREGROUND_SERVICE, FOREGROUND_SERVICE_HEALTH y VIBRATE. Validar permisos según versión, cerrar recursos al revocar y aislar por UID. Sin secretos nuevos.
- **external_contracts:** API Kotlin local con inicio, flujo de muestras con instante monotónico, origen, calidad y disponibilidad, y parada. Adaptador SensorManager y fuente de prueba intercambiables. Google Health sigue aportando la línea base diaria. Firestore sirve a la PWA existente.
- **ui_states:** Una acción principal por vista. La guía de dos minutos durante el estudio es independiente del descanso de 15 minutos de CAD-006 y de las recomendaciones del planificador. Ningún aviso cambia la tarea por sí solo.
- **rollback_compat:** Mantener los documentos anteriores, sesiones pendientes, lectura de Google Health y los cuatro escenarios del simulador. Los clientes anteriores pueden ignorar el resumen temporal.
- **tests:** Pruebas deterministas con reloj y sensores falsos, contratos Zod, JSON Schema y Kotlin, reglas de Firestore, PWA y AVD API 35. Documentar aparte la prueba física en Pixel Watch 3 de frecuencia de entrega, pantalla apagada, batería y percepción de pulsos.

