/**
 * Protects CSV exports from spreadsheet formula injection (=, +, -, @, tab, CR)
 * and applies RFC 4180 quoting.
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadCsvRows(
  filename: string,
  headers: string[],
  rows: Array<Array<unknown>>
): void {
  const csv = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ].join('\r\n');
  triggerFileDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const content = JSON.stringify(data, null, 2);
  triggerFileDownload(
    new Blob([content], { type: 'application/json;charset=utf-8;' }),
    filename
  );
}
