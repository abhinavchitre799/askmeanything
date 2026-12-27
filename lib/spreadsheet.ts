/**
 * Turn an Excel file into text the chat can search. Text is later cut into
 * pieces, so every row carries its column names: "Item: Rye; Price: $6.50".
 */

import { unzipSync, strFromU8 } from "fflate";
import type { Cell } from "read-excel-file/node";

/** An .xlsx is a zip: a tiny file can unpack into something enormous. */
const MAX_UNPACKED_BYTES = 40 * 1024 * 1024;
/** The reader builds the full grid, so one stray far-away cell is costly. */
const MAX_CELLS = 200_000;

/** A problem with the file that its owner can fix. */
export class FileProblem extends Error {}

/** Throws if a zip-based file (.xlsx, .docx) would unpack too large. */
export function checkUnpackedSize(buffer: Buffer): void {
  let total = 0;
  try {
    unzipSync(buffer, {
      filter: (file) => {
        total += file.originalSize;
        return false;
      },
    });
  } catch {
    throw new FileProblem(
      "We couldn't open this file. It may be damaged or password-protected."
    );
  }
  if (total > MAX_UNPACKED_BYTES) {
    throw new FileProblem("This file is too large. Split it into smaller files.");
  }
}

interface SheetInfo {
  name: string;
  hidden: boolean;
  hiddenRows: Set<number>;
  hiddenColumns: Array<[number, number]>;
}

function attributes(tag: string): Record<string, string> {
  const found: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    found[m[1].replace(/^\w+:/, "")] = m[2] ?? m[3] ?? "";
  }
  return found;
}

const isOn = (value?: string) => value === "1" || value === "true";

/** "BC" -> 55 */
function columnNumber(letters: string): number {
  return [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
}

/**
 * Find what's hidden, which the reader doesn't tell us, and refuse grids it
 * would run out of memory on.
 */
function inspect(buffer: Buffer): SheetInfo[] {
  const files = unzipSync(buffer, {
    filter: (f) =>
      /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(
        f.name
      ),
  });
  const read = (name: string) => (files[name] ? strFromU8(files[name]) : "");

  let cells = 0;
  for (const name of Object.keys(files)) {
    if (!name.startsWith("xl/worksheets/")) continue;
    let rows = 0;
    let columns = 0;
    for (const m of read(name).matchAll(
      /<(?:\w+:)?c\s[^>]*?\br=["']([A-Z]{1,3})(\d{1,7})["']/g
    )) {
      columns = Math.max(columns, columnNumber(m[1]));
      rows = Math.max(rows, Number(m[2]));
    }
    cells += rows * columns;
  }
  if (cells > MAX_CELLS) {
    throw new FileProblem(
      "This spreadsheet is too large, or has something typed far away from the table. Copy just the part you need into a new file."
    );
  }

  const targets = new Map<string, string>();
  for (const m of read("xl/_rels/workbook.xml.rels").matchAll(
    /<(?:\w+:)?Relationship\s[^>]*>/g
  )) {
    const a = attributes(m[0]);
    targets.set(a.Id, a.Target.replace(/^\/?(xl\/)?/, "xl/"));
  }

  return [...read("xl/workbook.xml").matchAll(/<(?:\w+:)?sheet\s[^>]*>/g)].map(
    (m) => {
      const a = attributes(m[0]);
      const xml = read(targets.get(a.id) ?? "");
      const hiddenRows = new Set<number>();
      for (const row of xml.matchAll(/<(?:\w+:)?row\s[^>]*>/g)) {
        const r = attributes(row[0]);
        if (isOn(r.hidden)) hiddenRows.add(Number(r.r));
      }
      const hiddenColumns: Array<[number, number]> = [];
      for (const col of xml.matchAll(/<(?:\w+:)?col\s[^>]*>/g)) {
        const c = attributes(col[0]);
        if (isOn(c.hidden)) hiddenColumns.push([Number(c.min), Number(c.max)]);
      }
      return {
        name: a.name,
        hidden: a.state === "hidden" || a.state === "veryHidden",
        hiddenRows,
        hiddenColumns,
      };
    }
  );
}

function dateText(date: Date): string {
  const [day, time] = date.toISOString().split("T");
  const clock = time.slice(0, 5);
  // A cell holding only a time is stored as a moment on Excel's "day zero".
  if (date.getUTCFullYear() < 1900) return clock;
  return clock === "00:00" ? day : `${day} ${clock}`;
}

/** Show a value the way its owner sees it: $6.50 and 20%, not 6.5 and 0.2. */
function cellText({ value, format = "", formatId }: Cell): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return dateText(value);
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value !== "number") return String(value).replace(/\s+/g, " ").trim();

  const tidy = (n: number) => String(Number(n.toPrecision(12)));
  if (format.includes("%") || formatId === 9 || formatId === 10) {
    return `${tidy(value * 100)}%`;
  }
  const currency =
    format.match(/\[\$([^\]-]+)/)?.[1].trim() ?? format.match(/[$€£¥₹]/)?.[0];
  if (currency) {
    const amount = Number.isInteger(value) ? String(value) : value.toFixed(2);
    return currency.length > 1 ? `${currency} ${amount}` : currency + amount;
  }
  return tidy(value);
}

/** Column names are words (or years), not measurements or contact details. */
const looksLikeName = (text: string) =>
  text === "" || /^(19|20)\d\d$/.test(text) || !/^[\d$€£¥₹+-]|@/.test(text);

/** One line of text per row, carrying the column names. */
export function tableText(rows: string[][]): string[] {
  let header: string[] | null = null;
  let started = false;
  return rows.map((row) => {
    const filled = row.filter(Boolean);
    // With two columns, "Monday: 9 to 5" reads well whether or not the first
    // row holds names, so there's no need to guess.
    if (!started && filled.length >= 3) {
      started = true;
      if (row.every(looksLikeName)) {
        header = row;
        return `Columns: ${filled.join(", ")}.`;
      }
    }
    if (header) {
      const names = header;
      return `${row
        .map((text, i) => (text && names[i] ? `${names[i]}: ${text}` : text))
        .filter(Boolean)
        .join("; ")}.`;
    }
    return `${filled.join(filled.length === 2 ? ": " : "; ")}.`;
  });
}

export async function spreadsheetToText(buffer: Buffer): Promise<string> {
  checkUnpackedSize(buffer);
  const info = inspect(buffer);
  const { default: readExcel } = await import(
    "read-excel-file/universal-single-thread"
  );
  const sheets = await readExcel(new Uint8Array(buffer).buffer, {
    detailed: true,
  });

  const lines: string[] = [];
  sheets.forEach((sheet, index) => {
    const about = info[index];
    // Hidden parts are often costs or notes that visitors mustn't be told.
    if (!about || about.hidden) return;
    const rows = sheet.cells
      .filter((_, r) => !about.hiddenRows.has(r + 1))
      .map((row) =>
        row
          .filter(
            (_, c) =>
              !about.hiddenColumns.some(([a, b]) => c + 1 >= a && c + 1 <= b)
          )
          .map(cellText)
      )
      .filter((row) => row.some(Boolean));
    if (rows.length > 0) lines.push(`${sheet.sheet}.`, ...tableText(rows));
  });
  return lines.join("\n");
}
