# CAD-002 · Motor del Índice de Capacidad Cognitiva (CCI) y planificador — Tareas

Checklist de implementación. El agente marca [x] al completar; los gates verifican.

- [ ] (T1) `computeCci` devuelve un `cci` entero entre 0 y 100, el estado (`peak` si `cci ≥ 70`, `maintenance` si `40 ≤ cci ≤ 69`, `recovery` si `cci < 40`), la zona (`green`, `amber`, `red`) y `recommendedBlockMin` de 45, 25 o 0 respectivamente, con los pesos y rampas de la dimensión data_model, y la respuesta incluye `modelVersion` igual a `CCI_MODEL_VERSION` (`heuristic-1`).  ↔ R1
- [ ] (T2) Con los mismos datos de entrada, `computeCci` y `planTasks` devuelven siempre el mismo resultado, no mutan sus argumentos y no leen el reloj del sistema ni hacen E/S.  ↔ R2
- [ ] (T3) Si falta `sleepMinutes`, el CCI se calcula renormalizando los pesos de las demás señales; con un `baseline` opcional se usa en lugar del valor por defecto (HRV 42 ms, pulso 65 bpm).  ↔ R3
- [ ] (T4) Una lectura inválida, un `baseline` fuera de rango, un `nowIso` no parseable o ids de tarea duplicados lanzan un error que nombra el campo.  ↔ R4
- [ ] (T5) En `maintenance`, `planTasks` devuelve las tareas `medium` y `mechanical` primero y las `high` al final con `deferred: true`, sin descartar ninguna tarea `todo` o `in_progress`.  ↔ R5
- [ ] (T6) En `recovery`, ninguna tarea recibe bloque (`blockMin` 0, todas `deferred: true`) y `recovery` es `guided_breathing` de 5 min si `cci < 20`, o `rest` de 15 min si `20 ≤ cci < 40`.  ↔ R6
- [ ] (T7) En `peak`, las tareas se ordenan por la prioridad `0.5·peso de carga + 0.5·urgencia`, con desempate por urgencia, `createdAt` y `id`, donde la urgencia vale 0 sin deadline, 1 si está vencida y `1 / (1 + horasRestantes / 48)` en otro caso, y `urgent` es verdadero si `horasRestantes ≤ 24`; las tareas `done` y `skipped` no aparecen en el plan.  ↔ R7
- [ ] (T8) Los tests cubren los bordes de zona 19, 20, 39, 40, 69 y 70 (derivados de las constantes exportadas), la lista vacía y el empate total, y verifican las propiedades de monotonía del CCI: más HRV o más sueño nunca baja el CCI y más pulso nunca lo sube.  ↔ R8
- [ ] (T9) `packages/shared/fixtures/cci-scenarios.json` contiene los escenarios Descansado (peak), Post-clase (maintenance), Noche sin dormir (recovery) y Estrés examen (recovery), con su `modelVersion`, y un test comprueba que el motor reproduce cada salida esperada y falla si la versión del fixture difiere de `CCI_MODEL_VERSION`.  ↔ R9
- [ ] (T10) Cada constante del modelo (`DEFAULT_BASELINE`, `CCI_WEIGHTS`, `ZONE_THRESHOLDS` y las rampas) lleva un comentario que cita su fuente (Nunan 2010, AASM/SRS 2015) o la marca como heurística, y `docs/DECISIONS.md` recoge el fundamento y los límites del modelo.  ↔ R10
- [ ] (T11) `corepack pnpm typecheck`, `lint`, `test`, `test:rules` y `build` pasan.  ↔ R11
- [ ] Tests que cubran los criterios de aceptación
