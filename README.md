# Cadence

App de reloj (Wear OS) y PWA para estudiantes que estima la capacidad cognitiva en tiempo real a partir de señales biométricas y reorganiza los bloques de estudio. No es un dispositivo médico: las métricas son orientativas.

## Estructura

| Ruta | Contenido |
| --- | --- |
| `apps/wear` | App Wear OS (Kotlin + Compose for Wear OS), proyecto Gradle. |
| `apps/web` | PWA companion (Next.js + React + TypeScript). |
| `packages/shared` | Modelos compartidos (Zod → JSON Schema), helper de entorno. |
| `firebase` | Reglas de Firestore, índices y tests con el emulador. |
| `docs`, `spec`, `progress` | Memoria del proyecto (flujo SDD, ver `HARNESS.md`). |

## Requisitos

- Node 22 (`.nvmrc`) y corepack (`corepack enable`); pnpm queda fijado por `packageManager`.
- Java 21 (emulador de Firestore y Gradle).
- Android SDK con `platforms;android-35` y `build-tools;35.0.0`, y `ANDROID_HOME` apuntando a él (por defecto se busca `~/Android/Sdk`).

## Comandos

```bash
corepack pnpm install --frozen-lockfile
corepack pnpm typecheck     # tsc de shared, web y firebase
corepack pnpm lint          # eslint
corepack pnpm test          # tests unitarios (sin red ni emulador)
corepack pnpm test:rules    # reglas de Firestore con el emulador (necesita Java; descarga el JAR la primera vez)
corepack pnpm build         # shared (JSON Schema), next build de la web y :wear:assembleDebug
corepack pnpm --filter @cadence/web dev   # servidor de desarrollo de la PWA
```

El APK de debug queda en `apps/wear/app/build/outputs/apk/debug/wear-debug.apk`.

## Configuración y secretos

Copia `.env.example` a `.env` y rellena los valores. `.env`, `google-services.json` y los JSON de cuentas de servicio están en `.gitignore`: nunca se suben.

## Demo de sincronización con emuladores

Arranca los emuladores de Firebase desde la raíz.

```bash
corepack pnpm --filter @cadence/firebase exec firebase emulators:start --only auth,firestore --project demo-cadence
```

Configura la PWA con estas variables en `apps/web/.env.local` y arranca `corepack pnpm --filter @cadence/web dev`.

```dotenv
NEXT_PUBLIC_FIREBASE_EMULATORS=true
NEXT_PUBLIC_FIREBASE_API_KEY=demo-cadence-key
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=localhost
NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-cadence
NEXT_PUBLIC_FIREBASE_APP_ID=1:123:web:cadence
```

Crea un dispositivo virtual Wear OS (API 35), arráncalo e instala la compilación local del reloj. Android Emulator usa `10.0.2.2` para acceder a los puertos 9099 y 8080 de la máquina anfitriona.

```bash
(cd apps/wear && ./gradlew :wear:assembleDebug -PcadenceFirebaseEmulators=true)
adb install -r apps/wear/app/build/outputs/apk/debug/wear-debug.apk
```

1. En `/tareas`, guarda algunas tareas con distintas cargas. Abre `/simulador` y vincula la sesión actual con correo y contraseña de prueba. En el reloj, entra con esa misma cuenta.
2. Aplica escenarios y ajusta los controles. Para medir diez cambios consecutivos tras conectar el reloj, empareja por ID cada evento `CADENCE_APPLIED` de la consola del navegador con `CADENCE_RENDERED` de `adb logcat -s CadenceSync:I`. Ambas marcas son milisegundos Unix. Mide el desfase del reloj comparando `adb shell date +%s%3N` con el punto medio entre las marcas del anfitrión antes y después de esa llamada. El log del reloj incluye el CCI y los IDs de las tareas en orden.
3. Con un plan válido, corta la red del reloj y reinicia la app. Inicia o completa un bloque y reinicia de nuevo para comprobar el estado pendiente. Reconecta y comprueba que Firestore contiene una única sesión con el mismo ID y que la tarea conserva su estado.

Para verificar la paridad del planificador con los fixtures compartidos, ejecuta `(cd apps/wear && ./gradlew :wear:testDebugUnitTest)`.

Para usar un proyecto Firebase real, habilita los proveedores Anónimo y Correo/Contraseña y registra la app Android `app.cadence.wear`. Compila el reloj con las propiedades Gradle `cadenceFirebaseProjectId`, `cadenceFirebaseAppId` y `cadenceFirebaseApiKey` del proyecto. Usa la configuración web del mismo proyecto en la PWA.

## Modelos compartidos

`packages/shared` es la fuente de verdad (Zod). `corepack pnpm build` genera el JSON Schema en `packages/shared/schema/`. Los data classes de Kotlin (`apps/wear/.../model/Models.kt`) se mantienen a mano; un test de contrato falla si divergen del esquema.

## CI

`.github/workflows/ci.yml` ejecuta tres jobs: `node` (typecheck, lint, test, build de la web), `rules` (emulador de Firestore) y `wear` (Gradle `assembleDebug`).

## CAD-005 con un Pixel Watch 3

Para la demo puedes usar los cuatro escenarios del simulador con Wear OS emulado o con el reloj. El modo inicial es Simulador. La opción de datos reales se encuentra en Ajustes del reloj.

Para probar la importación real, habilita Google Health API en un proyecto de Google Cloud y crea un cliente OAuth de tipo aplicación web. Añade la cuenta que sincroniza el Pixel Watch 3 como usuario de prueba y registra la URI exacta del callback `/api/salud/callback`. Configura las variables de servidor de `.env.example` en la PWA, incluida una clave generada con `openssl rand -base64 32`. El servidor necesita credenciales de administración de Firebase para el mismo proyecto que los clientes. En el despliegue registra solo la ruta del callback en el proxy, sin sus parámetros OAuth. [Configuración de Google Health API](https://developers.google.com/health/setup)

1. Sincroniza el reloj con Google. Usa una cuenta de prueba con un solo reloj vinculado y al menos siete días previos con HRV y pulso diario en reposo. El día evaluado debe incluir sueño principal y el día anterior debe tener un recuento de pasos.
2. En la PWA vincula la cuenta Cadence desde `/simulador`. Entra con esa misma cuenta en el reloj. Abre `/salud`, conecta Google y comprueba la fecha y las cuatro lecturas. El RMSSD diario se obtiene de datos ya sincronizados.
3. En los ajustes del reloj elige «Usar datos reales» y comprueba el CCI, la fecha y la tarea recomendada. Vuelve a `/salud`, desconecta Google y verifica que el reloj conectado retira el plan real. El simulador sigue disponible.

La línea base usa la mediana de la HRV y del pulso en reposo de al menos siete días emparejados de los 14 anteriores al día evaluado. El proxy de movimiento usa los pasos del día anterior a la lectura con `min(1, pasos / 10000)`. Ambos parámetros son decisiones de producto.
