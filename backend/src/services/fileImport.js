import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { HttpError } from '../utils.js';

/**
 * File-based import: the caller sends a CSV/XLSX file instead of rows, so large
 * loads (1,000+ records) never have to pass through a prompt.
 *
 *   file: { name: "patients.csv", text: "<csv text>" }
 *   file: { name: "patients.xlsx", base64: "<base64>", sheet: "Patients" }
 *   file: { name: "patients.csv", url: "https://…/patients.csv" }
 *
 * Like a legacy EMR, only its own standard template (CSV/XLSX with one header
 * row) is accepted. XML, SQL dumps and other formats must be converted first.
 */
const MAX_BYTES = 20 * 1024 * 1024;

async function fetchBytes(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw new HttpError(422, 'file.url is not a valid URL');
  }
  if (!['http:', 'https:'].includes(u.protocol)) throw new HttpError(422, 'file.url must be http(s)');
  const res = await fetch(u, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new HttpError(422, `Could not download file.url (HTTP ${res.status})`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new HttpError(413, 'File is larger than 20 MB');
  return buf;
}

function fromCsv(text) {
  const res = Papa.parse(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: 'greedy', dynamicTyping: false });
  const headers = (res.meta.fields || []).map((h) => h.trim());
  const rows = res.data.map((r) => {
    const o = {};
    for (const [k, v] of Object.entries(r)) o[k.trim()] = typeof v === 'string' ? v.trim() : v;
    return o;
  });
  return { headers, rows, lines: rows.map((_, i) => i + 2) };
}

function fromXlsx(buf, sheet) {
  const wb = XLSX.read(buf, { type: 'buffer', cellDates: false });
  let name = sheet;
  if (name) {
    name = wb.SheetNames.find((n) => n.toLowerCase() === String(sheet).toLowerCase());
    if (!name) throw new HttpError(422, `Sheet "${sheet}" not found. Sheets: ${wb.SheetNames.join(', ')}`);
  } else {
    name = wb.SheetNames.find((n) => n.toLowerCase() !== 'instructions') || wb.SheetNames[0];
  }
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: false, defval: '', dateNF: 'yyyy-mm-dd', blankrows: true });
  const headers = (aoa[0] || []).map((h) => String(h).trim());
  const rows = [];
  const lines = [];
  aoa.slice(1).forEach((arr, i) => {
    if (!arr.some((c) => String(c).trim() !== '')) return;
    const o = {};
    headers.forEach((h, c) => { if (h) o[h] = String(arr[c] ?? '').trim(); });
    rows.push(o);
    lines.push(i + 2);
  });
  return { headers: headers.filter(Boolean), rows, lines, sheet: name };
}

export async function parseFile(file) {
  if (!file || typeof file !== 'object') throw new HttpError(400, '"file" must be an object');
  const name = String(file.name || 'upload.csv');
  const ext = name.toLowerCase().split('.').pop();
  if (!['csv', 'xlsx', 'xls', 'txt'].includes(ext)) {
    throw new HttpError(415, `Unsupported file type ".${ext}". This EMR imports its standard CSV or XLSX template only — XML and SQL dumps must be converted to the standard CSV/XLSX template first.`);
  }
  let buf;
  if (typeof file.text === 'string') buf = Buffer.from(file.text, 'utf8');
  else if (typeof file.base64 === 'string') buf = Buffer.from(file.base64, 'base64');
  else if (typeof file.url === 'string') buf = await fetchBytes(file.url);
  else throw new HttpError(400, 'file needs one of: text, base64, url');
  if (buf.length > MAX_BYTES) throw new HttpError(413, 'File is larger than 20 MB');
  const parsed = ext === 'xlsx' || ext === 'xls' ? fromXlsx(buf, file.sheet) : fromCsv(buf.toString('utf8'));
  return { name, ...parsed };
}

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

/** { sourceHeader: targetField } matched by field name, label or alias (same rule as the UI). */
export function autoMapping(headers, fields) {
  const used = new Set();
  const map = {};
  for (const fl of fields) {
    const candidates = new Set([fl.name, fl.label, ...(fl.aliases || [])].map(norm));
    const h = headers.find((x) => !used.has(x) && candidates.has(norm(x)));
    if (h) {
      map[h] = fl.name;
      used.add(h);
    }
  }
  return map;
}
