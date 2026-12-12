import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "../app/manifest";

describe("manifest de la PWA", () => {
  const m = manifest();

  it("es instalable: nombre, start_url y display standalone", () => {
    expect(m.name).toBe("Cadence");
    expect(m.start_url).toBe("/");
    expect(m.display).toBe("standalone");
  });

  it("declara iconos de 192 y 512 que existen en public/", () => {
    const sizes = (m.icons ?? []).map((i) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    for (const icon of m.icons ?? []) {
      expect(existsSync(new URL(`../public${icon.src}`, import.meta.url)), `${icon.src} no existe`).toBe(true);
    }
  });

  it("incluye el service worker", () => {
    expect(existsSync(new URL("../public/sw.js", import.meta.url))).toBe(true);
  });
});
