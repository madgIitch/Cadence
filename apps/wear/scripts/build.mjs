import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const sdk = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT ?? (existsSync(join(homedir(), "Android/Sdk")) ? join(homedir(), "Android/Sdk") : undefined);

const fail = (msg) => {
  console.error(`\n[wear] ${msg}\n`);
  process.exit(1);
};

if (!sdk || !existsSync(join(sdk, "platforms"))) {
  fail(
    "No se encontró el Android SDK. Instálalo (Android Studio o cmdline-tools), exporta ANDROID_HOME " +
      "apuntando a él e instala la plataforma `platforms;android-35`. Sin SDK no se puede compilar apps/wear.",
  );
}
if (!existsSync(join(sdk, "platforms", "android-35"))) {
  fail(`Falta la plataforma android-35 en ${sdk}. Instálala con: sdkmanager "platforms;android-35" "build-tools;35.0.0"`);
}

const java = spawnSync("java", ["-version"], { encoding: "utf8" });
if (java.error || java.status !== 0) fail("No se encontró `java` en el PATH. Instala OpenJDK 21.");

const gradlew = process.platform === "win32" ? "gradlew.bat" : "./gradlew";
const result = spawnSync(gradlew, [":wear:assembleDebug", "--no-daemon", "--console=plain"], {
  stdio: "inherit",
  env: { ...process.env, ANDROID_HOME: sdk },
});
if (result.status !== 0) fail("Falló la compilación de Gradle (:wear:assembleDebug).");

const apk = join("app", "build", "outputs", "apk", "debug", "wear-debug.apk");
if (!existsSync(apk)) fail(`Gradle terminó sin generar el APK esperado en ${apk}.`);
console.log(`[wear] APK generado: apps/wear/${apk}`);
