import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { NextRequest } from "next/server";
import { resetStoreForTests, createSeedState, getStore } from "../src/lib/store";
import { createSessionToken } from "../src/lib/security";
import { GET as pharmacyGet, POST as pharmacyPost } from "../src/app/api/shop/pharmacy/route";
import { GET as h1Get } from "../src/app/api/shop/pharmacy/h1-export/route";
import { findPharmacyBillRepo, listScheduleH1Repo } from "../src/lib/repo/pharmacy";
import {
  autoGuessImportMapping,
  commitStockImport,
  detectHeaderRow,
  getStockUpdateStatus,
  normalizeExpiryDate,
  parseImportFile,
  parseImportNumber,
  previewStockImport,
} from "../src/lib/pharmacy/import";
import { readXlsxRows, SpreadsheetError, writeCsv } from "../src/lib/pharmacy/spreadsheet";
import { detectExpiryFormat, formatExpiry } from "../src/lib/pharmacy/import-profile";
import { GET as stockExportGet } from "../src/app/api/shop/pharmacy/stock-export/route";

const SHOP = "shop_medcare";
const cookie = `dy_shop_session=${createSessionToken({ userId: SHOP, email: "s@x.in", name: "Shop", role: "shopkeeper", shopId: SHOP })}`;

function req(url: string, body?: unknown) {
  return new NextRequest(`http://localhost:3000${url}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/* ---------- a tiny .xlsx writer for tests (zip of XML, deflated) ---------- */

function zip(files: Record<string, string>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content, "utf8");
    const comp = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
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
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

/** Sheet rows: strings go to sharedStrings, numbers stay numbers. */
function makeXlsx(rows: Array<Array<string | number | null>>): Buffer {
  const shared: string[] = [];
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const col = (i: number) => String.fromCharCode(65 + i);
  const sheetRows = rows
    .map((r, ri) => {
      const cells = r
        .map((v, ci) => {
          if (v === null) return "";
          const ref = `${col(ci)}${ri + 1}`;
          if (typeof v === "number") return `<c r="${ref}"><v>${v}</v></c>`;
          shared.push(v);
          return `<c r="${ref}" t="s"><v>${shared.length - 1}</v></c>`;
        })
        .join("");
      return `<row r="${ri + 1}">${cells}</row>`;
    })
    .join("");
  return zip({
    "[Content_Types].xml": `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>`,
    "xl/workbook.xml": `<?xml version="1.0"?><workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Stock" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<?xml version="1.0"?><Relationships><Relationship Id="rId1" Type="worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    "xl/sharedStrings.xml": `<?xml version="1.0"?><sst>${shared.map((s) => `<si><t>${esc(s)}</t></si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0"?><worksheet><sheetData>${sheetRows}</sheetData></worksheet>`,
  });
}

let plainId = "";
let h1Id = "";
let plainName = "";

describe("Pharmacy API (works on both backends; here the file store)", () => {
  beforeEach(() => {
    const state = createSeedState();
    const items = state.catalogItems.slice(0, 2);
    plainId = items[0].id;
    h1Id = items[1].id;
    plainName = items[0].nameEn;
    items[0].scheduleType = "none";
    items[1].scheduleType = "H1";
    items[1].nameEn = "Azithromycin 500";
    resetStoreForTests(state);
  });

  it("purchase → bill (with H1 line) → return keeps stock, bill and H1 register in step", async () => {
    const pur = await pharmacyPost(
      req("/api/shop/pharmacy", {
        action: "purchase_entry",
        supplierName: "ABC Pharma",
        invoiceNo: "P-1",
        invoiceDate: "2026-12-20",
        lines: [
          { catalogItemId: plainId, itemName: "Paracetamol", batchNo: "B1", expiryDate: "2027-06-30", quantity: 50, purchaseRate: 20, mrp: 30 },
          { catalogItemId: h1Id, itemName: "Azithromycin 500", batchNo: "Z1", expiryDate: "2027-03-31", quantity: 10, purchaseRate: 80, mrp: 120 },
        ],
      })
    );
    assert.equal(pur.status, 201);

    const billRes = await pharmacyPost(
      req("/api/shop/pharmacy", {
        action: "create_bill",
        customerName: "रमेश",
        payment: "cash",
        doctorName: "Dr. Sharma",
        doctorRegNo: "UPMC-123",
        lines: [
          { catalogItemId: plainId, itemName: "Paracetamol", quantity: 5, unitPrice: 30 },
          { catalogItemId: h1Id, itemName: "Azithromycin 500", quantity: 2, unitPrice: 120 },
        ],
      })
    );
    assert.equal(billRes.status, 201);
    const bill = (await billRes.json()) as { bill: { id: string; invoiceNo: string }; h1Entries: unknown[]; pdfUrl: string };
    assert.equal(bill.h1Entries.length, 1);
    assert.match(bill.pdfUrl, new RegExp(bill.bill.id));

    const found = await findPharmacyBillRepo(bill.bill.id);
    assert.equal(found?.lines.length, 2);
    assert.equal((await listScheduleH1Repo(SHOP)).length, 1);

    const ret = await pharmacyPost(req("/api/shop/pharmacy", { action: "return_bill", billId: bill.bill.id, reason: "test" }));
    assert.equal(ret.status, 200);

    const batches = getStore().stockBatches!.filter((b) => b.shopId === SHOP);
    assert.equal(batches.find((b) => b.batchNo === "B1")?.quantity, 50);
    assert.equal(batches.find((b) => b.batchNo === "Z1")?.quantity, 10);

    const dash = await pharmacyGet(req("/api/shop/pharmacy"));
    assert.equal(dash.status, 200);
    const body = (await dash.json()) as { bills: Array<{ id: string; status: string }>; h1Register: unknown[] };
    assert.equal(body.bills.find((b) => b.id === bill.bill.id)?.status, "returned");
    assert.equal(body.h1Register.length, 1);
  });

  it("a failed action saves nothing", async () => {
    const before = JSON.stringify(getStore().bills);
    const res = await pharmacyPost(
      req("/api/shop/pharmacy", {
        action: "create_bill",
        payment: "cash",
        lines: [{ catalogItemId: h1Id, itemName: "Azithromycin 500", quantity: 1, unitPrice: 120 }],
      })
    );
    assert.equal(res.status, 400);
    assert.equal(JSON.stringify(getStore().bills), before);
  });

  it("H1 export stays behind its feature flag", async () => {
    delete process.env.FEATURE_H1_REGISTER;
    const res = await h1Get(req("/api/shop/pharmacy/h1-export"));
    assert.equal(res.status, 403);
  });

  it("Excel (.xlsx) weekly stock: preview saves nothing, commit re-reads the file, sums batches and logs the date", async () => {
    // Marg-style export: title rows before the header, one row per batch, MM/YY expiry, a total line.
    const xlsx = makeXlsx([
      ["MEDCARE PHARMACY"],
      ["Stock Openings as on 24-12-2026"],
      [],
      ["Product Name", "Pack", "Batch No.", "Exp.", "Cl. Stock", "M.R.P.", "Pur. Rate"],
      [plainName, "15s", "D1", "06/28", 20, 33, 24.5],
      [plainName, "15s", "D2", "Dec-2028", 15, 33, 24.5],
      ["Unknown Syrup 100ml", "1", "U1", "09/27", 4, 95, 70],
      ["Grand Total", "", "", "", 39, "", ""],
    ]);
    const fileBase64 = xlsx.toString("base64");
    const stockBefore = JSON.stringify(getStore().shopStock);

    const prev = await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64, fileName: "stock.xlsx", source: "marg" }));
    assert.equal(prev.status, 200);
    const p = (await prev.json()) as {
      mapping: Record<string, string>;
      matched: Array<{ expiryDate: string; quantity: number }>;
      unmatched: unknown[];
      totalRows: number;
    };
    assert.equal(p.mapping.itemName, "Product Name");
    assert.equal(p.mapping.batchNo, "Batch No.");
    assert.equal(p.mapping.expiryDate, "Exp.");
    assert.equal(p.mapping.quantity, "Cl. Stock");
    assert.equal(p.mapping.mrp, "M.R.P.");
    assert.equal(p.mapping.rate, "Pur. Rate");
    assert.equal(p.matched.length, 2);
    assert.equal(p.unmatched.length, 1);
    assert.equal(p.matched[0].expiryDate, "2028-06-30");
    assert.equal(p.matched[1].expiryDate, "2028-12-31");
    assert.equal(JSON.stringify(getStore().shopStock), stockBefore, "preview must not save");

    // An old batch of the same medicine that is not in the file goes to 0 (file = full closing stock)
    getStore().stockBatches = [
      ...(getStore().stockBatches || []),
      { id: "bat_old", shopId: SHOP, catalogItemId: plainId, batchNo: "OLD", expiryDate: "2027-01-31", quantity: 9, purchaseRate: 20, mrp: 33, createdAt: "", updatedAt: "" },
    ];

    const com = await pharmacyPost(
      req("/api/shop/pharmacy", { action: "import_commit", fileBase64, fileName: "stock.xlsx", source: "marg", mapping: p.mapping, confirmColumns: true })
    );
    assert.equal(com.status, 200);
    const c = (await com.json()) as { updatedCount: number; submittedCatalogCount: number };
    assert.equal(c.updatedCount, 1);
    assert.equal(c.submittedCatalogCount, 1);

    const st = getStore();
    assert.equal(st.shopStock.find((s) => s.shopId === SHOP && s.catalogItemId === plainId)?.quantity, 35);
    const batches = st.stockBatches!.filter((b) => b.shopId === SHOP && b.catalogItemId === plainId);
    assert.equal(batches.find((b) => b.batchNo === "D1")?.quantity, 20);
    assert.equal(batches.find((b) => b.batchNo === "D2")?.quantity, 15);
    assert.equal(batches.find((b) => b.batchNo === "OLD")?.quantity, 0);

    const dash = await pharmacyGet(req("/api/shop/pharmacy"));
    const d = (await dash.json()) as { stockUpdate: { lastUpdatedAt: string | null; lastSource: string; isStale: boolean; recent: Array<{ fileName: string }> } };
    assert.ok(d.stockUpdate.lastUpdatedAt);
    assert.equal(d.stockUpdate.lastSource, "marg");
    assert.equal(d.stockUpdate.isStale, false);
    assert.equal(d.stockUpdate.recent[0].fileName, "stock.xlsx");
  });

  it("column choice from the preview is used; unknown columns are refused", async () => {
    const csv = ["Code,Desc,Closing,Value", `X1,${plainName},12,400`].join("\n");
    const fileBase64 = Buffer.from(csv).toString("base64");
    const res = await pharmacyPost(
      req("/api/shop/pharmacy", { action: "import_commit", fileBase64, fileName: "s.csv", source: "csv", mapping: { itemName: "Desc", quantity: "Closing" }, confirmColumns: true })
    );
    assert.equal(res.status, 200);
    assert.equal(getStore().shopStock.find((s) => s.shopId === SHOP && s.catalogItemId === plainId)?.quantity, 12);

    // A made-up column name falls back to the automatic match, never to a column not in the file
    const res2 = await pharmacyPost(
      req("/api/shop/pharmacy", { action: "import_preview", fileBase64, fileName: "s.csv", mapping: { itemName: "Hacked", quantity: "Closing" } })
    );
    const p2 = (await res2.json()) as { mapping: { itemName: string } };
    assert.notEqual(p2.mapping.itemName, "Hacked");
  });

  it("old binary .xls gets a clear Hindi message", async () => {
    const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);
    const res = await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64: ole.toString("base64"), fileName: "stock.xls" }));
    assert.equal(res.status, 400);
    const b = (await res.json()) as { error: string };
    assert.match(b.error, /xlsx/);
  });

  it("manual stock: one medicine by hand, with and without batch; refuses bad expiry", async () => {
    const r1 = await pharmacyPost(req("/api/shop/pharmacy", { action: "manual_stock", catalogItemId: plainId, quantity: 7 }));
    assert.equal(r1.status, 200);
    assert.equal(getStore().shopStock.find((s) => s.shopId === SHOP && s.catalogItemId === plainId)?.quantity, 7);

    const bad = await pharmacyPost(req("/api/shop/pharmacy", { action: "manual_stock", catalogItemId: plainId, quantity: 5, batchNo: "M1", expiryDate: "kal" }));
    assert.equal(bad.status, 400);
    const noExp = await pharmacyPost(req("/api/shop/pharmacy", { action: "manual_stock", catalogItemId: plainId, quantity: 5, batchNo: "M1" }));
    assert.equal(noExp.status, 400);

    // Two batches by hand → total is their sum (hand entry never zeroes other batches)
    await pharmacyPost(req("/api/shop/pharmacy", { action: "manual_stock", catalogItemId: plainId, quantity: 5, batchNo: "M1", expiryDate: "12/2027" }));
    const r2 = await pharmacyPost(req("/api/shop/pharmacy", { action: "manual_stock", catalogItemId: plainId, quantity: 3, batchNo: "M2", expiryDate: "2028-03-31" }));
    const b2 = (await r2.json()) as { quantity: number };
    assert.equal(b2.quantity, 8);
    const m1 = getStore().stockBatches!.find((b) => b.shopId === SHOP && b.batchNo === "M1");
    assert.equal(m1?.expiryDate, "2027-12-31");
    assert.equal(getStockUpdateStatus(getStore(), SHOP).lastSource, "manual");
  });
});

describe("Stock import helpers", () => {
  it("reads expiry the Indian way and never invents a date", () => {
    assert.equal(normalizeExpiryDate("12/27"), "2027-12-31");
    assert.equal(normalizeExpiryDate("02/2028"), "2028-02-29");
    assert.equal(normalizeExpiryDate("31/12/2027"), "2027-12-31");
    assert.equal(normalizeExpiryDate("05-03-27"), "2027-03-05");
    assert.equal(normalizeExpiryDate("2027-11-30"), "2027-11-30");
    assert.equal(normalizeExpiryDate("Dec-27"), "2027-12-31");
    assert.equal(normalizeExpiryDate("JAN 2028"), "2028-01-31");
    assert.equal(normalizeExpiryDate("15-Mar-2028"), "2028-03-15");
    assert.equal(normalizeExpiryDate("46387"), "2026-12-31"); // Excel date serial
    assert.equal(normalizeExpiryDate("13/27"), "");
    assert.equal(normalizeExpiryDate("soon"), "");
    assert.equal(normalizeExpiryDate(""), "");
  });

  it("reads numbers with commas, rupee sign and free quantity", () => {
    assert.equal(parseImportNumber("1,234.50"), 1234.5);
    assert.equal(parseImportNumber("₹ 30"), 30);
    assert.equal(parseImportNumber("10+2"), 10);
    assert.equal(parseImportNumber("25 Strip"), 25);
    assert.equal(parseImportNumber(""), null);
  });

  it("finds the header row under title lines and maps Busy / Tally names", () => {
    const rows = [
      ["ABC Medical Store", ""],
      ["Closing Stock Report", ""],
      ["Item Description", "Batch", "Expiry Date", "Opening Qty", "Closing Qty", "Sale Rate", "Purchase Price", "HSN/SAC", "GST %"],
    ];
    assert.equal(detectHeaderRow(rows), 2);
    const m = autoGuessImportMapping(rows[2]);
    assert.equal(m.itemName, "Item Description");
    assert.equal(m.quantity, "Closing Qty");
    assert.equal(m.rate, "Purchase Price");
    assert.equal(m.hsn, "HSN/SAC");
    assert.equal(m.gstRate, "GST %");
  });

  it("matches catalog names loosely (Tab / Tablet, 650 MG / 650mg)", () => {
    const state = resetStoreForTests(createSeedState());
    state.catalogItems[0].nameEn = "Dolo 650mg Tablet";
    const { headers, rows } = parseImportFile(Buffer.from("Item,Qty\nDOLO 650 MG TAB,10\n"));
    const pv = previewStockImport(state, rows, autoGuessImportMapping(headers));
    assert.equal(pv.matched.length, 1);
    assert.equal(pv.matched[0].matchedCatalogItemId, state.catalogItems[0].id);
  });

  it("reads an HTML-table '.xls' and a plain .xlsx", () => {
    const html = `<html><table><tr><td>Item Name</td><td>Qty</td></tr><tr><td>A &amp; B</td><td>5</td></tr></table></html>`;
    const p = parseImportFile(Buffer.from(html), "x.xls");
    assert.equal(p.kind, "html");
    assert.equal(p.rows[0]["Item Name"], "A & B");

    const rows = readXlsxRows(makeXlsx([["Item Name", "Qty"], ["X", 3], [null, 4]]));
    assert.deepEqual(rows[0], ["Item Name", "Qty"]);
    assert.deepEqual(rows[2], ["", "4"]);
  });

  it("an unreadable expiry never creates a batch, an expired one is flagged", () => {
    const state = resetStoreForTests(createSeedState());
    const name = state.catalogItems[0].nameEn;
    const { headers, rows } = parseImportFile(Buffer.from(`Item Name,Batch,Expiry,Qty\n${name},Q1,someday,6\n${name},Q2,01/2020,2\n`));
    const pv = previewStockImport(state, rows, autoGuessImportMapping(headers), { todayIso: "2026-12-24" });
    assert.equal(pv.issueCount, 2);
    commitStockImport(state, { shopId: "shop_lifeline", matched: pv.matched });
    const b = (state.stockBatches || []).filter((x) => x.shopId === "shop_lifeline");
    assert.equal(b.find((x) => x.batchNo === "Q1"), undefined);
    assert.equal(b.find((x) => x.batchNo === "Q2")?.expiryDate, "2020-01-31");
    assert.equal(state.shopStock.find((s) => s.shopId === "shop_lifeline" && s.catalogItemId === state.catalogItems[0].id)?.quantity, 8);
  });

  it("file too big is refused before reading", () => {
    assert.throws(() => parseImportFile(Buffer.alloc(3 * 1024 * 1024 + 1, 65)), SpreadsheetError);
  });

  it("Marg / Tally details: value, mfg date, company columns are not picked; group and repeated header lines are skipped", () => {
    const tally = ["Particulars", "Closing Balance Quantity", "Closing Balance Rate", "Closing Balance Value"];
    const mt = autoGuessImportMapping(tally);
    assert.equal(mt.itemName, "Particulars");
    assert.equal(mt.quantity, "Closing Balance Quantity");

    const marg = ["Company", "Item Name", "Packing", "Batch", "Mfg. Date", "Exp. Date", "Qty.", "Free", "M.R.P.", "PTR", "Value"];
    const mm = autoGuessImportMapping(marg);
    assert.equal(mm.itemName, "Item Name");
    assert.equal(mm.expiryDate, "Exp. Date");
    assert.equal(mm.quantity, "Qty.");
    assert.equal(mm.rate, "PTR");
    assert.equal(mm.mrp, "M.R.P.");

    const state = resetStoreForTests(createSeedState());
    const name = state.catalogItems[0].nameEn;
    const csv = [
      "Particulars,Closing Balance Quantity",
      "Tablets,",
      `${name},12`,
      "Particulars,Closing Balance Quantity",
      `${name},3`,
    ].join("\n");
    const { headers, rows } = parseImportFile(Buffer.from(csv));
    const pv = previewStockImport(state, rows, autoGuessImportMapping(headers));
    assert.equal(pv.matched.length, 2);
    assert.equal(pv.unmatched.length, 0, "group line 'Tablets' must not become a new medicine");
  });

  it("re-importing last week's file does not send the same new medicine to admin again", () => {
    const state = resetStoreForTests(createSeedState());
    const { headers, rows } = parseImportFile(Buffer.from("Item Name,Qty\nBrand New Syrup 60ml,4\nBRAND NEW SYRUP 60 ML,1\n"));
    const pv = previewStockImport(state, rows, autoGuessImportMapping(headers));
    const r1 = commitStockImport(state, { shopId: "shop_lifeline", matched: pv.matched, unmatchedToSubmit: pv.unmatched });
    assert.equal(r1.submittedCatalogCount, 1);
    const r2 = commitStockImport(state, { shopId: "shop_lifeline", matched: pv.matched, unmatchedToSubmit: pv.unmatched });
    assert.equal(r2.submittedCatalogCount, 0);
  });

  it("day-first dates with a time part (CSV saved from Excel)", () => {
    assert.equal(normalizeExpiryDate("31-12-2027 00:00:00"), "2027-12-31");
    assert.equal(normalizeExpiryDate("2027-12-31T00:00:00.000Z"), "2027-12-31");
  });

  it("after an import, billing sells the batch that expires first (FEFO) and skips expired ones", async () => {
    const { createPharmacyBill } = await import("../src/lib/pharmacy/billing");
    const state = resetStoreForTests(createSeedState());
    const item = state.catalogItems[0];
    item.scheduleType = "none";
    const csv = `Item Name,Batch,Expiry,Qty\n${item.nameEn},LATE,12/2029,10\n${item.nameEn},EARLY,06/2028,4\n${item.nameEn},GONE,01/2020,9\n`;
    const { headers, rows } = parseImportFile(Buffer.from(csv));
    const pv = previewStockImport(state, rows, autoGuessImportMapping(headers), { todayIso: "2026-12-24" });
    commitStockImport(state, { shopId: "shop_lifeline", matched: pv.matched });
    const r = createPharmacyBill(state, {
      shopId: "shop_lifeline",
      payment: "cash",
      todayIso: "2026-12-24",
      lines: [{ catalogItemId: item.id, itemName: item.nameEn, quantity: 1, unitPrice: 10 }],
    });
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.bill.lines[0].batchNo, "EARLY");
  });
});

describe("Each shop's own file layout: confirm once, remember, export the same way", () => {
  let itemId = "";
  let itemName = "";
  beforeEach(() => {
    const state = createSeedState();
    itemId = state.catalogItems[0].id;
    itemName = state.catalogItems[0].nameEn;
    resetStoreForTests(state);
  });

  const margFile = (order: "a" | "b" = "a") => {
    const rows =
      order === "a"
        ? [
            ["Product Name", "Pack", "Batch No.", "Exp.", "Cl. Stock", "M.R.P.", "Pur. Rate"],
            [itemName, "15s", "D1", "06/28", 20, 33, 24.5],
          ]
        : [
            ["M.R.P.", "pur. rate", "Product Name", "Cl. Stock", "Exp.", "Batch No.", "Pack"],
            [40, 30, itemName, 9, "07/29", "E1", "15s"],
          ];
    return makeXlsx(rows).toString("base64");
  };

  it("first file: detected columns must be confirmed once; then the next file with the same columns asks nothing", async () => {
    const fileBase64 = margFile("a");
    const p1 = (await (await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64, source: "marg" }))).json()) as {
      mappingSource: string;
      needsConfirm: boolean;
      samples: Record<string, string[]>;
      mapping: Record<string, string>;
    };
    assert.equal(p1.mappingSource, "auto");
    assert.equal(p1.needsConfirm, true);
    assert.deepEqual(p1.samples["M.R.P."], ["33"]);

    const refused = await pharmacyPost(req("/api/shop/pharmacy", { action: "import_commit", fileBase64, source: "marg" }));
    assert.equal(refused.status, 409);
    assert.equal(getStore().stockImportLogs?.length || 0, 0, "nothing saved without confirmation");

    const okRes = await pharmacyPost(
      req("/api/shop/pharmacy", { action: "import_commit", fileBase64, source: "marg", mapping: p1.mapping, confirmColumns: true })
    );
    assert.equal(okRes.status, 200);
    const prof = getStore().stockImportProfiles?.find((x) => x.shopId === SHOP);
    assert.equal(prof?.mapping.mrp, "M.R.P.");
    assert.equal(prof?.expiryFormat, "MM/YY");

    // Same columns in another order and case: read with the saved layout, no question
    const file2 = margFile("b");
    const p2 = (await (await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64: file2 }))).json()) as {
      mappingSource: string;
      needsConfirm: boolean;
      mapping: Record<string, string>;
    };
    assert.equal(p2.mappingSource, "saved");
    assert.equal(p2.needsConfirm, false);
    assert.equal(p2.mapping.rate, "pur. rate");
    const c2 = await pharmacyPost(req("/api/shop/pharmacy", { action: "import_commit", fileBase64: file2 }));
    assert.equal(c2.status, 200);
    assert.equal(getStore().shopStock.find((x) => x.shopId === SHOP && x.catalogItemId === itemId)?.quantity, 9);
  });

  it("a different layout asks again, and forgetting the layout asks again", async () => {
    await pharmacyPost(req("/api/shop/pharmacy", { action: "import_commit", fileBase64: margFile("a"), confirmColumns: true }));
    const other = Buffer.from(`Item,Qty,Price\n${itemName},3,30\n`).toString("base64");
    const p = (await (await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64: other }))).json()) as {
      needsConfirm: boolean;
    };
    assert.equal(p.needsConfirm, true);

    const reset = await pharmacyPost(req("/api/shop/pharmacy", { action: "reset_import_profile" }));
    assert.equal(reset.status, 200);
    const p2 = (await (await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64: margFile("a") }))).json()) as {
      mappingSource: string;
    };
    assert.equal(p2.mappingSource, "auto");
  });

  it("warns when MRP looks like the wrong column (below purchase rate)", async () => {
    const swapped = makeXlsx([
      ["Item Name", "Qty", "MRP", "Rate"],
      [itemName, 5, 20, 33],
      ["Other medicine", 2, 10, 15],
    ]).toString("base64");
    const p = (await (await pharmacyPost(req("/api/shop/pharmacy", { action: "import_preview", fileBase64: swapped }))).json()) as {
      mrpWarning: string | null;
    };
    assert.match(p.mrpWarning || "", /MRP/);
  });

  it("stock export comes out in the shop's own columns, order and expiry style", async () => {
    await pharmacyPost(req("/api/shop/pharmacy", { action: "import_commit", fileBase64: margFile("a"), confirmColumns: true }));
    const res = await stockExportGet(req("/api/shop/pharmacy/stock-export?format=xlsx"));
    assert.equal(res.status, 200);
    const rows = readXlsxRows(Buffer.from(await res.arrayBuffer()));
    assert.deepEqual(rows[0], ["Product Name", "Pack", "Batch No.", "Exp.", "Cl. Stock", "M.R.P.", "Pur. Rate"]);
    const line = rows.find((r) => r[2] === "D1")!;
    assert.equal(line[3], "06/28");
    assert.equal(line[4], "20");
    assert.equal(line[5], "33");
    assert.equal(line[1], "", "columns the app has no value for stay empty");

    const csv = await stockExportGet(req("/api/shop/pharmacy/stock-export?format=csv"));
    const text = await csv.text();
    assert.match(text, /Product Name,Pack,Batch No\.,Exp\.,Cl\. Stock,M\.R\.P\.,Pur\. Rate/);
  });

  it("expiry style is detected and written back; CSV never starts a cell with a formula", () => {
    assert.equal(detectExpiryFormat(["06/28", "12/29", "1/30"]), "MM/YY");
    assert.equal(detectExpiryFormat(["Jun-2028", "Dec-2029"]), "MMM-YYYY");
    assert.equal(detectExpiryFormat(["31/12/2027"]), "DD/MM/YYYY");
    assert.equal(formatExpiry("2028-06-30", "MM/YY"), "06/28");
    assert.equal(formatExpiry("2028-06-30", "MMM-YY"), "Jun-28");
    assert.equal(formatExpiry("2028-06-30", "DD/MM/YYYY"), "30/06/2028");
    assert.equal(writeCsv([["=HYPERLINK(1)", "-5"]]), "\uFEFF'=HYPERLINK(1),-5\r\n");
  });
});

