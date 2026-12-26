/** A CSV cell for Excel, Numbers and Google Sheets. Text that looks like a formula stays text. */
export function csvCell(value: string): string {
  const v = value.replace(/\r\n?/g, "\n");
  const safe = /^[=+\-@\t]/.test(v) ? `'${v}` : v;
  return /[",\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export const toCsv = (rows: ReadonlyArray<readonly string[]>): string => `${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;

/** Response headers and body for a download. The first character tells Excel that the file is UTF-8. */
export function csvDownload(csv: string, filename: string): { body: string; headers: Record<string, string> } {
  return { body: `\uFEFF${csv}`, headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${filename}"`, "Cache-Control": "no-store" } };
}
