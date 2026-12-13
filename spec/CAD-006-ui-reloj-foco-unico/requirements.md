# CAD-006 · Interfaz principal de smartwatch (One-Action-at-a-Time) — Requisitos

- name: `ui-reloj-foco-unico` · priority: must · sdd: true
- aprobado por: pepe · 2026-12-13T11:50:05.023Z

## Contexto

Diseñar las pantallas circulares/rectangulares de alto contraste: anillo de capacidad cognitiva, tarjeta de bloque activo y acciones rápidas sin listas largas

## Requisitos funcionales

R1. Con bloque recomendado, mostrar una única recomendación con título, minutos del bloque, carga, anillo y CCI numérico. Verde 70–100, ámbar 40–69 y rojo 0–39. Mantener acceso a Ajustes e indicadores de sincronización y fuente.
R2. «Iniciar» abre el temporizador del bloque visible con un toque. «Completar» registra la sesión con un toque y «Siguiente» vuelve al plan tras confirmación. Sin listas de tareas.
R3. «Más ligera» muestra con un toque la primera alternativa de menor carga no aplazada, sin iniciar ni modificar tareas. Comparar con el bloque visible (alta > media > mecánica) y respetar el orden del motor. Si no existe, ocultar la opción. Un cambio de plan restablece la recomendación antes de iniciar.
R4. Con CCI 0–39 y tareas pendientes, mostrar «Mejor una pausa». «Empezar pausa» inicia con un toque una única cuenta atrás de 15:00, incluso sin conexión. Al volver a abrir la app con el mismo UID se muestra el tiempo restante. Al terminar o pulsar «Finalizar pausa», volver al plan actual sin iniciar otra pausa, modificar tareas ni registrar sesiones de estudio.
R5. Sin tareas pendientes mostrar el estado vacío. Con CCI ≥40 y todas aplazadas indicar que no hay bloque adecuado. Los cambios de CCI no interrumpen un bloque o pausa activos. Conservar caché válida, fuente y fecha de datos reales, avisos de lectura no disponible, cambio al simulador, envío pendiente y reintento sin duplicados. Al cambiar de UID no se muestra la pausa anterior.
R6. Sobre negro puro, contraste de texto de al menos 4,5 a 1. En vistas redonda y rectangular de 192 dp de ancho a escala normal, el título ocupa hasta dos líneas con elipsis y las acciones no se recortan ni se solapan.

## Restricciones

- **error_states:** ¿Qué ocurre al perder conexión o fallar el envío?
- **auth_secrets:** ¿Cambia el acceso a la cuenta?
- **rollback_compat:** ¿Se requiere migrar datos?

