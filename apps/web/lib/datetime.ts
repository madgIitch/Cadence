/** ISO-8601 UTC sin milisegundos (`2026-12-14T09:00:00Z`), el formato de los modelos compartidos. */
export const toIsoUtc = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** Valor de `<input type="datetime-local">` (hora local) → ISO UTC; "" si está vacío o no es válido. */
export function localToIso(value: string): string {
  if (value === "") return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : toIsoUtc(date);
}

/** ISO UTC → valor de `<input type="datetime-local">` en hora local; "" si no hay fecha. */
export function isoToLocal(iso: string | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
