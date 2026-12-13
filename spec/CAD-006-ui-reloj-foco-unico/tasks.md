# CAD-006 · Interfaz principal de smartwatch (One-Action-at-a-Time) — Tareas

Checklist de implementación. El agente marca [x] al completar; los gates verifican.

- [x] (T1) Con bloque recomendado, mostrar una única recomendación con título, minutos del bloque, carga, anillo y CCI numérico. Verde 70–100, ámbar 40–69 y rojo 0–39. Mantener acceso a Ajustes e indicadores de sincronización y fuente.  ↔ R1
- [x] (T2) «Iniciar» abre el temporizador del bloque visible con un toque. «Completar» registra la sesión con un toque y «Siguiente» vuelve al plan tras confirmación. Sin listas de tareas.  ↔ R2
- [x] (T3) «Más ligera» muestra con un toque la primera alternativa de menor carga no aplazada, sin iniciar ni modificar tareas. Comparar con el bloque visible (alta > media > mecánica) y respetar el orden del motor. Si no existe, ocultar la opción. Un cambio de plan restablece la recomendación antes de iniciar.  ↔ R3
- [x] (T4) Con CCI 0–39 y tareas pendientes, mostrar «Mejor una pausa». «Empezar pausa» inicia con un toque una única cuenta atrás de 15:00, incluso sin conexión. Al volver a abrir la app con el mismo UID se muestra el tiempo restante. Al terminar o pulsar «Finalizar pausa», volver al plan actual sin iniciar otra pausa, modificar tareas ni registrar sesiones de estudio.  ↔ R4
- [x] (T5) Sin tareas pendientes mostrar el estado vacío. Con CCI ≥40 y todas aplazadas indicar que no hay bloque adecuado. Los cambios de CCI no interrumpen un bloque o pausa activos. Conservar caché válida, fuente y fecha de datos reales, avisos de lectura no disponible, cambio al simulador, envío pendiente y reintento sin duplicados. Al cambiar de UID no se muestra la pausa anterior.  ↔ R5
- [x] (T6) Sobre negro puro, contraste de texto de al menos 4,5 a 1. En vistas redonda y rectangular de 192 dp de ancho a escala normal, el título ocupa hasta dos líneas con elipsis y las acciones no se recortan ni se solapan.  ↔ R6
- [x] Tests que cubran los criterios de aceptación

## Verificación

- Kotlin comprobó los umbrales 39/40 y 69/70, el orden de alternativas, la exclusión de aplazadas y el vencimiento de la pausa con tiempos simulados.
- En Wear OS API 35 se revisó un título de 200 caracteres a 192 dp de ancho en pantalla redonda y rectangular. Se probaron los cuatro escenarios del simulador y una lectura adicional con CCI 51 para cubrir ámbar y el caso de tareas aplazadas.
- «Más ligera» pasó de Matemáticas a Historia y después a Física. Se inició Historia desde la alternativa y el bloque continuó al bajar el CCI. Al completarlo sin conexión quedó pendiente y apareció una sola sesión en Firestore al reconectar.
- La pausa empezó sin red y se recuperó al reiniciar la app. Se comprobó el final manual y que no generase sesiones. El vencimiento automático se verificó con reloj simulado.
