# CAD-005 · Lectura de sensores nativos y calibración de línea base — Requisitos

- name: `sensores-nativos-y-calibracion-baseline` · priority: should · sdd: true
- aprobado por: pepe · 2026-12-12T22:00:14.788Z

## Contexto

Integrar Google Health API para importar pulso, HRV, sueño y actividad sincronizados desde el Pixel Watch 3, calcular la línea base personal y alternar entre el plan real y los escenarios simulados del hackathon

## Requisitos funcionales

R1. Desde `/salud` un usuario con cuenta Cadence vinculada autoriza a Google Health API, ve el estado de la conexión y puede actualizar o desconectar. Un estado OAuth caducado o reutilizado se rechaza. Los tokens quedan en el servidor y los clientes nunca pueden leerlos, ni siquiera el propietario. Otra cuenta no puede leer la instantánea y los clientes no pueden escribirla.
R2. Una actualización importa HRV diaria en RMSSD, pulso diario en reposo, minutos de sueño principal y pasos del Pixel Watch 3 mediante Google Health API. Con los mismos fixtures, el adaptador conserva fechas y unidades, distingue ausencia de cero, calcula la línea base con la mediana de al menos siete días emparejados en la ventana previa de 14 y normaliza los pasos del día civil previo como `min(1, pasos / 10000)`.
R3. En modo Real, el Pixel Watch 3 muestra el CCI y plan de la última instantánea válida, con su fuente y fecha. TS y Kotlin producen el mismo CCI y plan con las mismas entradas y línea base. Si falta una señal requerida, caduca la lectura o aún no hay línea base, indica el motivo y permite cambiar a Simulador. Los cuatro escenarios de CAD-004 siguen disponibles sin credenciales de Google y conservan sus resultados.
R4. Si el usuario desconecta Google o se confirma revocación, se eliminan sus tokens y la instantánea de Cadence. Una petición en curso al desvincular no los puede restaurar. Al cambiar de UID, el reloj no muestra los datos de la cuenta anterior y una copia offline de la lectura real deja de usarse al vencer.
R5. Con el reloj físico y una cuenta de prueba sincronizada, la prueba de extremo a extremo verifica la importación real de las cuatro señales con sus fechas, un plan calculado a partir de esas medidas en el reloj y la retirada del plan al desvincular.

## Restricciones

- **error_states:** ausencia, vigencia y revocación
- **auth_secrets:** OAuth y acceso por propietario
- **rollback_compat:** compatibilidad con CAD-004

