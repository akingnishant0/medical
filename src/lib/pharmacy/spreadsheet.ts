import { deflateRawSync, inflateRawSync } from "node:zlib";

/**
 * Reads the stock files shopkeepers have: Excel (.xlsx), CSV / TSV text, and the "Excel" files
 * some billing software saves as an HTML table with a .xls name. No extra package: an .xlsx is a
 * zip of XML files, read here with Node's own zlib.
 *
 * Old binary .xls (Excel 97-2003) is not read; the caller tells the shopkeeper to save it as .xlsx
 * or CSV from Excel.
 */

export type SpreadsheetKind = "xlsx" | "csv" | "tsv" | "html";

export class SpreadsheetError extends Error {
  code: "OLD_XLS" | "BAD_XLSX" | "EMPTY" | "TOO_BIG";
  constructor(code: SpreadsheetError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export const MAX_IMPORT_FILE_BYTES = 3 * 1024 * 1024;

/* ------------------------------ zip ------------------------------ */

function readZipEntries(buf: Buffer): Map<string, Buffer> {
  // End of central directory record: signature 0x06054b50, within the last 64 KB + 22 bytes.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new SpreadsheetError("BAD_XLSX", "Excel फ़ाइल पढ़ी नहीं जा सकी (zip नहीं मिला)।");

  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;

    if (!/\.(xml|rels)$/i.test(name)) continue;
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const start = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(start, start + compSize);
    let data: Buffer;
    if (method === 0) data = Buffer.from(raw);
    else if (method === 8) data = inflateRawSync(raw, { maxOutputLength: 64 * 1024 * 1024 });
    else continue;
    out.set(name.replace(/^\/+/, ""), data);
  }
  return out;
}

/* ------------------------------ xml helpers ------------------------------ */

function decodeXml(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

/** All <t> texts inside a fragment, joined (rich text runs come as several <t>). */
function textOf(fragment: string): string {
  let out = "";
  const re = /<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(fragment))) out += decodeXml(m[1]);
  return out;
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? decodeXml(m[1]) : null;
}

function columnIndex(ref: string): number {
  const letters = (ref.match(/^[A-Z]+/i)?.[0] || "A").toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/* ------------------------------ xlsx ------------------------------ */

function firstSheetPath(files: Map<string, Buffer>): string | null {
  const wb = files.get("xl/workbook.xml")?.toString("utf8");
  const rels = files.get("xl/_rels/workbook.xml.rels")?.toString("utf8");
  if (wb && rels) {
    const sheetTag = wb.match(/<(?:\w+:)?sheet\s[^>]*>/)?.[0];
    const rid = sheetTag ? attr(sheetTag, "r:id") : null;
    if (rid) {
      const relTags = rels.match(/<Relationship\s[^>]*>/g) || [];
      const rel = relTags.find((t) => attr(t, "Id") === rid);
      const target = rel ? attr(rel, "Target") : null;
      if (target) {
        const path = target.startsWith("/") ? target.slice(1) : `xl/${target.replace(/^\.\//, "")}`;
        if (files.has(path)) return path;
      }
    }
  }
  if (files.has("xl/worksheets/sheet1.xml")) return "xl/worksheets/sheet1.xml";
  const any = [...files.keys()].find((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k));
  return any || null;
}

export function readXlsxRows(buf: Buffer): string[][] {
  const files = readZipEntries(buf);
  const sheetPath = firstSheetPath(files);
  if (!sheetPath) throw new SpreadsheetError("BAD_XLSX", "Excel फ़ाइल में कोई शीट नहीं मिली।");

  const shared: string[] = [];
  const sst = files.get("xl/sharedStrings.xml")?.toString("utf8");
  if (sst) {
    const re = /<(?:\w+:)?si>([\s\S]*?)<\/(?:\w+:)?si>/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(sst))) shared.push(textOf(m[1]));
  }

  const xml = files.get(sheetPath)!.toString("utf8");
  const rows: string[][] = [];
  const rowRe = /<(?:\w+:)?row\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?row>)/g;
  let rm: RegExpExecArray | null;
  while ((rm = rowRe.exec(xml))) {
    const body = rm[1] || "";
    const cells: string[] = [];
    const cellRe = /<(?:\w+:)?c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g;
    let cm: RegExpExecArray | null;
    let nextCol = 0;
    while ((cm = cellRe.exec(body))) {
      const tag = ` ${cm[1]}`;
      const inner = cm[2] || "";
      const ref = attr(tag, "r");
      const col = ref ? columnIndex(ref) : nextCol;
      nextCol = col + 1;
      const type = attr(tag, "t");
      const v = inner.match(/<(?:\w+:)?v>([\s\S]*?)<\/(?:\w+:)?v>/)?.[1];
      let value = "";
      if (type === "s") value = shared[Number(v)] ?? "";
      else if (type === "inlineStr") value = textOf(inner);
      else if (type === "b") value = v === "1" ? "TRUE" : "FALSE";
      else value = v !== undefined ? decodeXml(v) : "";
      while (cells.length < col) cells.push("");
      cells[col] = value.trim();
    }
    rows.push(cells);
  }
  return rows;
}

/* ------------------------------ text tables ------------------------------ */

function splitDelimitedLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else inQuotes = !inQuotes;
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function readDelimitedRows(text: string): { rows: string[][]; kind: "csv" | "tsv" } {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0);
  const sample = lines.slice(0, 20).join("\n");
  const tabs = (sample.match(/\t/g) || []).length;
  const commas = (sample.match(/,/g) || []).length;
  const semis = (sample.match(/;/g) || []).length;
  const sep = tabs >= commas && tabs >= semis && tabs > 0 ? "\t" : semis > commas ? ";" : ",";
  return { rows: lines.map((l) => splitDelimitedLine(l, sep)), kind: sep === "\t" ? "tsv" : "csv" };
}

function readHtmlTableRows(html: string): string[][] {
  const rows: string[][] = [];
  const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let tm: RegExpExecArray | null;
  while ((tm = trRe.exec(html))) {
    const cells: string[] = [];
    const tdRe = /<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi;
    let dm: RegExpExecArray | null;
    while ((dm = tdRe.exec(tm[1]))) {
      const text = decodeXml(dm[2].replace(/<br\s*\/?>/gi, " ").replace(/<[^>]+>/g, "")).replace(/&nbsp;/g, " ");
      cells.push(text.replace(/\s+/g, " ").trim());
      const span = Number(attr(` ${dm[1]}`, "colspan") || 1);
      for (let k = 1; k < span && k < 50; k++) cells.push("");
    }
    rows.push(cells);
  }
  return rows;
}

/* ------------------------------ entry ------------------------------ */

export function readSpreadsheet(buf: Buffer, fileName = ""): { rows: string[][]; kind: SpreadsheetKind } {
  if (buf.length === 0) throw new SpreadsheetError("EMPTY", "फ़ाइल खाली है।");
  if (buf.length > MAX_IMPORT_FILE_BYTES) {
    throw new SpreadsheetError("TOO_BIG", "फ़ाइल 3 MB से बड़ी है। कृपया छोटी फ़ाइल या CSV भेजें।");
  }
  // Zip signature "PK\x03\x04" → .xlsx
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) {
    return { rows: readXlsxRows(buf), kind: "xlsx" };
  }
  // OLE2 signature → old binary .xls
  if (buf[0] === 0xd0 && buf[1] === 0xcf && buf[2] === 0x11 && buf[3] === 0xe0) {
    throw new SpreadsheetError(
      "OLD_XLS",
      "यह पुरानी .xls (Excel 97-2003) फ़ाइल है। इसे Excel में खोलकर 'Save As' से .xlsx या CSV में सेव करें, फिर दोबारा डालें।"
    );
  }
  const text = buf.toString("utf8");
  if (/^\s*</.test(text) && /<table\b/i.test(text)) {
    return { rows: readHtmlTableRows(text), kind: "html" };
  }
  void fileName;
  return readDelimitedRows(text);
}

/* ------------------------------ writing ------------------------------ */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zipFiles(files: Array<[string, string]>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of files) {
    const data = Buffer.from(content, "utf8");
    const comp = deflateRawSync(data);
    const crc = crc32(data);
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    locals.push(local, nameBuf, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const xmlEsc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function colName(i: number): string {
  let s = "";
  let n = i + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

/**
 * A one-sheet .xlsx. Every cell is text (inline string), so an expiry like "06/28" or a
 * batch like "0012" stays exactly as written instead of Excel turning it into a date or number.
 */
export function writeXlsx(rows: string[][], sheetName = "Stock"): Buffer {
  const sheetRows = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) =>
          v === "" ? "" : `<c r="${colName(ci)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`
        )
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  const safeName = xmlEsc(sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Stock");
  return zipFiles([
    [
      "[Content_Types].xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    ],
    [
      "_rels/.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    ],
    [
      "xl/workbook.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeName}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    ],
    [
      "xl/_rels/workbook.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    ],
    [
      "xl/worksheets/sheet1.xml",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
    ],
  ]);
}

/** CSV with a UTF-8 BOM (so Excel shows Hindi names correctly). */
export function writeCsv(rows: string[][]): string {
  const esc = (v: string) => {
    // A leading = + - @ would run as a formula in Excel.
    const safe = /^[=+\-@]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return "\uFEFF" + rows.map((r) => r.map(esc).join(",")).join("\r\n") + "\r\n";
}
