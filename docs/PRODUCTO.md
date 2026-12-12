# Cadence: app del reloj y PWA

Cadence ayuda a estudiantes de secundaria y universidad a decidir qué estudiar en cada momento. La aplicación web progresiva (PWA) sirve para preparar el plan desde el móvil. La app de Wear OS está pensada para consultar el siguiente bloque de estudio desde la muñeca.

## PWA para organizar el estudio

Desde el navegador, el estudiante puede pegar un temario, una lista de deberes o sus apuntes. Cadence divide el texto en tareas y propone su dificultad mediante palabras clave. El estudiante puede revisar la propuesta o crear tareas a mano. Para cada tarea puede ajustar la asignatura, la dificultad del 1 al 10, la duración y la fecha de entrega, además de marcarla como urgente.

La PWA permite editar y borrar las tareas guardadas. En el prototipo actual, ordena las pendientes según su carga y urgencia con un valor de energía fijo.

## App del reloj para seguir el bloque

La experiencia prevista en Wear OS muestra de un vistazo el estado de energía, la tarea recomendada y su duración. El diseño propone una acción principal por pantalla, como iniciar o completar un bloque. El prototipo actual muestra la pantalla inicial de Cadence.

## Cómo se adapta el plan

El motor de Cadence ya calcula un Índice de Capacidad Cognitiva (CCI) de 0 a 100 a partir de la variabilidad de la frecuencia cardíaca, el pulso, el sueño y el movimiento. Es un indicador orientativo para planificar el estudio, sin finalidad diagnóstica. Según el resultado, el planificador puede sugerir un bloque exigente, uno más ligero o una pausa.

La siguiente fase prevé sincronizar las tareas, las lecturas y las sesiones mediante Firebase con la misma cuenta en ambos dispositivos. Un simulador en la PWA permitirá probar cómo cambia la recomendación del reloj con escenarios como «Descansado» o «Noche sin dormir». La lectura desde sensores reales sigue prevista para una fase posterior.

## Referencias

- [Arquitectura de Cadence](ARCHITECTURE.md)
- [Decisiones de diseño](DECISIONS.md)
- [Especificaciones y estado de las funcionalidades](../spec.json)
