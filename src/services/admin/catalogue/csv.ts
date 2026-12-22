// CSV helpers (RFC 4180 quoting, UTF-8 BOM for Excel). Pure.
export const CSV_BOM = "﻿";

export function csvEscape(v: unknown): string {
  if (v === null || v === undefined) return "";
  let s = typeof v === "string" ? v : Array.isArray(v) ? v.join("; ") : typeof v === "object" ? JSON.stringify(v) : String(v);
  // neutralise spreadsheet formula injection for text and list cells that start with = + - @ (but keep plain negative
  // numbers); a list is joined into one cell, so its first item decides
  if ((typeof v === "string" || Array.isArray(v)) && /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(columns: string[], rows: Record<string, unknown>[], withBom = true): string {
  const lines = [columns.map(csvEscape).join(",")];
  for (const r of rows) lines.push(columns.map((c) => csvEscape(r[c])).join(","));
  return (withBom ? CSV_BOM : "") + lines.join("\r\n") + "\r\n";
}
