import { spawnSync } from "node:child_process";

const result = spawnSync("java", ["-version"], { encoding: "utf8" });
if (result.error || result.status !== 0) {
  console.error("test:rules necesita Java (>= 21) para el emulador de Firestore y no se encontró `java` en el PATH.");
  console.error("Instálalo (p. ej. OpenJDK 21) y vuelve a ejecutar. Esta comprobación no se salta.");
  process.exit(1);
}
