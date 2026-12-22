"use client";

import { useState } from "react";
import { Download, Plus, Printer, Receipt, Trash2 } from "lucide-react";

interface InvoiceLine {
  id: string;
  itemName: string;
  hsn: string;
  batchNo: string;
  qty: number;
  rate: number;
  gstRate: number;
}

export function WholesalerGstInvoice({
  sellerName,
  sellerArea,
  sellerPhone,
}: {
  sellerName: string;
  sellerArea: string;
  sellerPhone: string;
}) {
  const [sellerGstin, setSellerGstin] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [buyerGstin, setBuyerGstin] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [invoiceNo, setInvoiceNo] = useState(() => `WS-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-01`);
  const [interstate, setInterstate] = useState(false);
  const [lines, setLines] = useState<InvoiceLine[]>([
    { id: "1", itemName: "", hsn: "3004", batchNo: "", qty: 1, rate: 0, gstRate: 12 },
  ]);

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      { id: String(Date.now()), itemName: "", hsn: "3004", batchNo: "", qty: 1, rate: 0, gstRate: 12 },
    ]);
  };

  const updateLine = (id: string, patch: Partial<InvoiceLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLine = (id: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));
  };

  const totals = lines.reduce(
    (acc, l) => {
      const taxable = Math.max(0, Number(l.qty) || 0) * Math.max(0, Number(l.rate) || 0);
      const gst = (taxable * (Number(l.gstRate) || 0)) / 100;
      acc.subtotal += taxable;
      if (interstate) {
        acc.igst += gst;
      } else {
        acc.cgst += gst / 2;
        acc.sgst += gst / 2;
      }
      acc.total += taxable + gst;
      return acc;
    },
    { subtotal: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
  );

  const downloadCsv = () => {
    const header = "invoice_no,date,seller,seller_gstin,buyer,buyer_gstin,item_name,hsn,batch_no,qty,rate,gst_rate,taxable,cgst,sgst,igst,line_total";
    const dateStr = new Date().toISOString().slice(0, 10);
    const csvRows = lines.map((l) => {
      const taxable = (Number(l.qty) || 0) * (Number(l.rate) || 0);
      const gst = (taxable * (Number(l.gstRate) || 0)) / 100;
      const cgst = interstate ? 0 : gst / 2;
      const sgst = interstate ? 0 : gst / 2;
      const igst = interstate ? gst : 0;
      const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
      return [
        esc(invoiceNo),
        dateStr,
        esc(sellerName),
        esc(sellerGstin),
        esc(buyerName || "Retail Medical/Shop"),
        esc(buyerGstin),
        esc(l.itemName || "Item"),
        esc(l.hsn),
        esc(l.batchNo),
        l.qty,
        l.rate,
        l.gstRate,
        taxable.toFixed(2),
        cgst.toFixed(2),
        sgst.toFixed(2),
        igst.toFixed(2),
        (taxable + gst).toFixed(2),
      ].join(",");
    });
    const blob = new Blob([[header, ...csvRows].join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${invoiceNo || "gst-invoice"}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="bg-white rounded-3xl border border-line shadow-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-bold text-sm flex items-center gap-1.5 text-stone-900">
            <Receipt className="w-4 h-4 text-teal-700" /> GST इनवॉइस बनाएँ (Built-in — बिना Marg के भी)
          </h2>
          <p className="text-xs text-muted mt-0.5">
            मेडिकल/रिटेल दुकान को थोक GST बिल PDF/प्रिंट या Marg/Tally CSV में भेजें।
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            onClick={downloadCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold text-stone-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Marg / CSV डाउनलोड
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-xs font-bold text-white cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> GST बिल प्रिंट / PDF
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs print:hidden">
        <input
          value={invoiceNo}
          onChange={(e) => setInvoiceNo(e.target.value)}
          placeholder="इनवॉइस नंबर"
          className="rounded-xl border border-stone-300 px-3 py-2 font-mono"
        />
        <input
          value={sellerGstin}
          onChange={(e) => setSellerGstin(e.target.value.toUpperCase())}
          placeholder="आपका GSTIN (वैकल्पिक)"
          maxLength={15}
          className="rounded-xl border border-stone-300 px-3 py-2 font-mono"
        />
        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-stone-200 bg-stone-50 font-semibold text-stone-700">
          <input
            type="checkbox"
            checked={interstate}
            onChange={(e) => setInterstate(e.target.checked)}
          />
          अन्य राज्य (IGST लागू करें)
        </label>
        <input
          value={buyerName}
          onChange={(e) => setBuyerName(e.target.value)}
          placeholder="खरीदार मेडिकल / दुकान का नाम"
          className="rounded-xl border border-stone-300 px-3 py-2"
        />
        <input
          value={buyerGstin}
          onChange={(e) => setBuyerGstin(e.target.value.toUpperCase())}
          placeholder="खरीदार GSTIN (वैकल्पिक)"
          maxLength={15}
          className="rounded-xl border border-stone-300 px-3 py-2 font-mono"
        />
        <input
          value={buyerAddress}
          onChange={(e) => setBuyerAddress(e.target.value)}
          placeholder="पता / शहर"
          className="rounded-xl border border-stone-300 px-3 py-2"
        />
      </div>

      <div className="space-y-2 print:hidden">
        {lines.map((l, idx) => (
          <div key={l.id} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-center text-xs bg-stone-50 p-2.5 rounded-2xl border border-stone-200">
            <input
              value={l.itemName}
              onChange={(e) => updateLine(l.id, { itemName: e.target.value })}
              placeholder={`दवा / सामान #${idx + 1}`}
              className="col-span-2 sm:col-span-4 rounded-xl border border-stone-300 bg-white px-2.5 py-2"
            />
            <input
              value={l.hsn}
              onChange={(e) => updateLine(l.id, { hsn: e.target.value })}
              placeholder="HSN"
              className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-2.5 py-2 font-mono"
            />
            <input
              value={l.batchNo}
              onChange={(e) => updateLine(l.id, { batchNo: e.target.value })}
              placeholder="बैच"
              className="sm:col-span-2 rounded-xl border border-stone-300 bg-white px-2.5 py-2"
            />
            <input
              type="number"
              min={1}
              value={l.qty}
              onChange={(e) => updateLine(l.id, { qty: Number(e.target.value) })}
              placeholder="मात्रा"
              className="sm:col-span-1 rounded-xl border border-stone-300 bg-white px-2 py-2"
            />
            <input
              type="number"
              min={0}
              step="0.01"
              value={l.rate || ""}
              onChange={(e) => updateLine(l.id, { rate: Number(e.target.value) })}
              placeholder="रेट ₹"
              className="sm:col-span-1 rounded-xl border border-stone-300 bg-white px-2 py-2"
            />
            <select
              value={l.gstRate}
              onChange={(e) => updateLine(l.id, { gstRate: Number(e.target.value) })}
              className="sm:col-span-1 rounded-xl border border-stone-300 bg-white px-1.5 py-2"
            >
              <option value={0}>0%</option>
              <option value={5}>5%</option>
              <option value={12}>12%</option>
              <option value={18}>18%</option>
            </select>
            <button
              type="button"
              onClick={() => removeLine(l.id)}
              aria-label="लाइन हटाएँ"
              className="sm:col-span-1 inline-flex items-center justify-center p-2 rounded-xl text-red-600 hover:bg-red-50 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
        <button
          type="button"
          onClick={addLine}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-stone-300 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> और आइटम जोड़ें
        </button>
      </div>

      {/* Printable GST Tax Invoice Preview */}
      <div className="rounded-2xl border border-stone-300 p-4 text-xs space-y-3 bg-stone-50/40 print:border-0 print:bg-white">
        <div className="flex flex-wrap justify-between gap-2 border-b border-stone-200 pb-2">
          <div>
            <div className="font-bold text-sm text-stone-900">{sellerName}</div>
            <div className="text-stone-600">{sellerArea} • {sellerPhone}</div>
            {sellerGstin && <div className="font-mono text-stone-700">GSTIN: {sellerGstin}</div>}
          </div>
          <div className="text-right">
            <div className="font-bold text-stone-900">TAX INVOICE (GST)</div>
            <div className="font-mono text-stone-700">No: {invoiceNo}</div>
            <div className="text-stone-600">Date: {new Date().toLocaleDateString("en-IN")}</div>
          </div>
        </div>
        {(buyerName || buyerGstin || buyerAddress) && (
          <div className="text-stone-700">
            <span className="font-bold">Bill To:</span> {buyerName || "—"}
            {buyerAddress ? ` • ${buyerAddress}` : ""}
            {buyerGstin ? ` • GSTIN: ${buyerGstin}` : ""}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-4 pt-1 font-semibold text-stone-800 border-t border-stone-200">
          <span>Taxable: ₹{totals.subtotal.toFixed(2)}</span>
          {interstate ? (
            <span>IGST: ₹{totals.igst.toFixed(2)}</span>
          ) : (
            <>
              <span>CGST: ₹{totals.cgst.toFixed(2)}</span>
              <span>SGST: ₹{totals.sgst.toFixed(2)}</span>
            </>
          )}
          <span className="font-bold text-sm text-teal-800">कुल: ₹{totals.total.toFixed(2)}</span>
        </div>
      </div>
    </section>
  );
}
