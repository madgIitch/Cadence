import { mkdirSync, writeFileSync } from "node:fs";
import { allJsonSchemas } from "../src/json-schema";

const outDir = new URL("../schema/", import.meta.url);
mkdirSync(outDir, { recursive: true });
for (const [name, schema] of Object.entries(allJsonSchemas())) {
  writeFileSync(new URL(`${name}.schema.json`, outDir), `${JSON.stringify(schema, null, 2)}\n`);
  console.log(`schema/${name}.schema.json`);
}
