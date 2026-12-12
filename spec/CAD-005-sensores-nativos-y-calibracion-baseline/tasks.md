# CAD-005 · Lectura de sensores nativos y calibración de línea base — Tareas

Checklist de implementación. El agente marca [x] al completar; los gates verifican.

- [x] (T1) Desde `/salud` un usuario con cuenta Cadence vinculada autoriza a Google Health API, ve el estado de la conexión y puede actualizar o desconectar. Un estado OAuth caducado o reutilizado se rechaza. Los tokens quedan en el servidor y los clientes nunca pueden leerlos, ni siquiera el propietario. Otra cuenta no puede leer la instantánea y los clientes no pueden escribirla.  ↔ R1
- [x] (T2) Una actualización importa HRV diaria en RMSSD, pulso diario en reposo, minutos de sueño principal y pasos del Pixel Watch 3 mediante Google Health API. Con los mismos fixtures, el adaptador conserva fechas y unidades, distingue ausencia de cero, calcula la línea base con la mediana de al menos siete días emparejados en la ventana previa de 14 y normaliza los pasos del día civil previo como `min(1, pasos / 10000)`.  ↔ R2
- [x] (T3) En modo Real, el Pixel Watch 3 muestra el CCI y plan de la última instantánea válida, con su fuente y fecha. TS y Kotlin producen el mismo CCI y plan con las mismas entradas y línea base. Si falta una señal requerida, caduca la lectura o aún no hay línea base, indica el motivo y permite cambiar a Simulador. Los cuatro escenarios de CAD-004 siguen disponibles sin credenciales de Google y conservan sus resultados.  ↔ R3
- [x] (T4) Si el usuario desconecta Google o se confirma revocación, se eliminan sus tokens y la instantánea de Cadence. Una petición en curso al desvincular no los puede restaurar. Al cambiar de UID, el reloj no muestra los datos de la cuenta anterior y una copia offline de la lectura real deja de usarse al vencer.  ↔ R4
- [ ] (T5) Con el reloj físico y una cuenta de prueba sincronizada, la prueba de extremo a extremo verifica la importación real de las cuatro señales con sus fechas, un plan calculado a partir de esas medidas en el reloj y la retirada del plan al desvincular.  ↔ R5
- [x] Pruebas automatizadas de los criterios T1 a T4

## Verificación

La PWA, Firebase Emulator Suite y Wear OS API 35 verificaron la conexión OAuth con respuestas simuladas de Google, la importación de las cuatro señales y un CCI de 98 en la PWA y el reloj. Desvincular retiró el plan real y el reloj volvió al simulador. Los tests automatizados verifican la línea base, la paridad del plan, las reglas por UID, el estado OAuth de un solo uso, la caducidad y las carreras de desvinculación.

T5 queda pendiente del Pixel Watch 3 físico y de una cuenta Google autorizada con al menos siete días válidos de historial.
