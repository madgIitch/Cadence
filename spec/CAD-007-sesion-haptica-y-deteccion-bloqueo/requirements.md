# CAD-007 · Temporizador de estudio, háptica y detección de bloqueo — Requisitos

- name: `sesion-haptica-y-deteccion-bloqueo` · priority: must · sdd: true
- aprobado por: pepe · 2026-12-13T12:59:20.411Z

## Contexto

Monitorización opcional de pulso y movimiento en Wear OS durante el estudio, avisos orientativos, respiración guiada y resumen en vivo para la PWA.

## Requisitos funcionales

R1. Desde un bloque activo, el usuario puede activar y detener la medición local. Usar SensorManager para pulso en lpm y aceleración en m/s² mediante un servicio en primer plano de tipo health iniciado desde la app visible con notificación y acción de parada. Mostrar estado y pulso reciente. Al terminar el bloque, cambiar de UID, revocar permiso o detener la medición, liberar sensores y borrar muestras en memoria. Sin sensores, permiso o red, mantener el cronómetro y las funciones disponibles.
R2. Evaluar localmente ventanas consecutivas de 10 s. Suponer poco movimiento si la media de |norma de aceleración menos 9,81| es inferior a 0,5 m/s² con muestra en al menos 8 segundos distintos. Usar la mediana de pulsos fiables de cada ventana, con al menos una muestra nueva, positiva y finita. Calibrar con seis ventanas consecutivas válidas en reposo relativo y usar la mediana de sus seis valores como referencia del bloque. Tres ventanas consecutivas en reposo relativo con pulso al menos 20 lpm sobre la referencia generan una sugerencia de pausa. Un hueco o movimiento invalida la racha. Tras 30 min consecutivos con poco movimiento sugerir moverse, incluso sin pulso si hay aceleración válida. No etiquetar estrés ni recalcular el CCI diario con pulso instantáneo.
R3. Ante una nueva lectura de la misma fuente que cambie el CCI de verde a ámbar sugerir una tarea mecánica disponible o, si no existe, una pausa. De verde o ámbar a rojo sugerir recuperación. Sin aviso inicial, por datos repetidos o por cambio de fuente. Priorizar rojo, pulso, ámbar e inactividad en ese orden si coinciden. No repetir el mismo episodio hasta que cese su condición y transcurran al menos 5 min desde el aviso. Permitir seguir estudiando sin perder el bloque. Mostrar la sugerencia de tarea sin completarla ni cambiarla automáticamente.
R4. Distinguir por vibración inicio (un pulso corto), pausa (uno largo), aviso ámbar o inactividad (dos cortos) y rojo o pulso elevado (tres cortos). Respetar ajustes del dispositivo. Ofrecer guía voluntaria de 120 s con animación y 12 ciclos de inhalar 4 s, sostener 2 s y exhalar 4 s, con uno, dos y tres pulsos breves respectivamente al cambiar de fase. Permitir salir en todo momento. Sin más avisos durante la guía. Al concluir o salir detener pulsos, reanudar el bloque y reiniciar las rachas de detección.
R5. Conservar el tiempo restante y la pausa guiada al recrear la pantalla. Al completar, guardar una sola sesión por ID con activeSeconds enteros no negativos (tiempo transcurrido menos guía, redondeado hacia abajo) y finalCci de 0 a 100 si hay lectura válida, omitido en caso contrario. Ambos campos opcionales para sesiones antiguas. Mantener reintentos offline sin duplicados. No persistir series de pulso ni aceleración en la sesión.
R6. Compartir con la PWA requiere activación separada, desactivada por defecto. En /salud mostrar solo el último resumen de users/{uid}/live/current con sessionId, capturedAt UTC, source (sensor o simulator), heartRateBpm opcional y moving opcional. Actualizar como máximo una vez cada 10 s con red, sin reproducir muestras offline. Descartar resúmenes de más de 30 s y mostrar falta de señal. Al parar o desactivar el envío eliminar el resumen al disponer de red sin borrar el de otra sesión. Reglas Firestore validan forma y acceso exclusivo del propietario, incluida la exclusión de la regla genérica.
R7. Probar con fuente simulada identificada en el AVD, separada de las lecturas reales, pulso estable, subida con y sin movimiento, inactividad, señal ausente y cambios de CCI. Con reloj controlado comprobar umbrales, ausencia de alertas duplicadas, ciclo de respiración, cancelación y tiempo efectivo. Verificar permisos denegados, parada, aislamiento por UID, caducidad en la PWA y reconexión. Distinguir explícitamente resultados del emulador y pendientes de hardware real.

## Restricciones

- **error_states:** Degradación sin sensores, permisos o red
- **auth_secrets:** Permisos y privacidad
- **rollback_compat:** Compatibilidad aditiva

