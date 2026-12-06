/**
 * Client-safe CSV helpers — used by /admin/reports (and other tables) for
 * "CSV Export" buttons. Adds a UTF-8 BOM so Bangla opens correctly in Excel.
 */

export type CsvCell = string | number | null | undefined;

export function buildCsv(headers: string[], rows: CsvCell[][]): string {
  const escape = (cell: CsvCell): string => {
    const s = cell === null || cell === undefined ? "" : String(cell);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.map(escape).join(","), ...rows.map((row) => row.map(escape).join(","))];
  return lines.join("\r\n");
}

export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][]): void {
  const bom = "\uFEFF";
  const blob = new Blob([bom + buildCsv(headers, rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
