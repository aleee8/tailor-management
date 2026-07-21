import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";

/** Print HTML via a hidden iframe — avoids popup blockers inside Replit's proxy iframe */
function printViaIframe(html: string) {
  const existing = document.getElementById("__print_frame__");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "__print_frame__";
  // 302px ≈ 80mm at 96 dpi; real height so browser lays out correctly
  iframe.style.cssText =
    "position:fixed;top:-9999px;left:-9999px;width:302px;height:800px;border:none;visibility:hidden;";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;
  doc.open();
  doc.write(html);
  doc.close();

  const doprint = () => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 3000);
  };

  const fonts = (iframe.contentDocument as any)?.fonts;
  if (fonts?.ready) {
    fonts.ready.then(doprint);
  } else {
    setTimeout(doprint, 900);
  }
}

// ─── shared receipt CSS (80 mm Star TSP100 / TSP143) ────────────────────────
const CSS = `
* { box-sizing: border-box; margin: 0; padding: 0; }
@page { size: 80mm auto; margin: 0; }
body {
  font-family: 'Noto Sans Arabic', Arial, sans-serif;
  font-size: 11pt;
  color: #000;
  background: #fff;
  width: 80mm;
  padding: 3mm 4mm;
}
.shop-name {
  text-align: center;
  font-size: 15pt;
  font-weight: bold;
  border-bottom: 2px solid #000;
  padding-bottom: 2mm;
  margin-bottom: 2mm;
}
.sub {
  text-align: center;
  font-size: 8.5pt;
  margin-bottom: 3mm;
}
.customer-box {
  text-align: center;
  font-size: 14pt;
  font-weight: bold;
  border: 2px solid #000;
  padding: 2mm;
  margin-bottom: 3mm;
}
table.info {
  width: 100%;
  border-collapse: collapse;
  font-size: 10pt;
}
table.info td {
  padding: 1.5mm 1mm;
  border-bottom: 1px dotted #999;
  vertical-align: middle;
}
table.info td.lbl {
  font-weight: bold;
  white-space: nowrap;
  text-align: right;
  width: 42%;
}
table.info td.val {
  text-align: left;
}
.divider {
  border: none;
  border-top: 1px dashed #000;
  margin: 2mm 0;
}
.barcode-wrap {
  text-align: center;
  margin-top: 4mm;
}
.barcode {
  font-family: 'Libre Barcode 39 Text', monospace;
  font-size: 30pt;
  line-height: 1;
  white-space: nowrap;
  letter-spacing: 0;
  display: block;
}
.order-num {
  font-size: 10pt;
  font-weight: bold;
  letter-spacing: 2px;
  margin-top: 1mm;
  font-family: monospace;
  text-align: center;
}
`;

// ─── Order label ─────────────────────────────────────────────────────────────
export function printOrderLabel(order: Order) {
  const price     = Number(order.price);
  const paid      = Number(order.paidAmount);
  const remaining = price - paid;

  const debtRow = remaining > 0
    ? `<tr><td class="lbl" style="font-weight:bold">المتبقي:</td><td class="val" style="font-weight:bold">${remaining.toFixed(0)}</td></tr>`
    : `<tr><td class="lbl">الحالة:</td><td class="val">✓ مدفوع بالكامل</td></tr>`;

  const notesRow = order.notes
    ? `<tr><td class="lbl">ملاحظات:</td><td class="val" style="font-size:9pt">${order.notes}</td></tr>`
    : "";

  printViaIframe(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>${CSS}</style>
</head>
<body>
  <div class="shop-name">محل الخياطة</div>
  <div class="sub">وصل استلام طلبية</div>
  <div class="customer-box">${order.customerName || "غير محدد"}</div>

  <table class="info">
    <tr><td class="lbl">رقم الطلبية:</td><td class="val" style="font-family:monospace;font-weight:bold">${order.orderNumber}</td></tr>
    <tr><td class="lbl">عدد القطع:</td><td class="val">${order.piecesCount} قطع</td></tr>
    <tr><td class="lbl">لون الكيس:</td><td class="val">${order.bagColor || "---"}</td></tr>
    <tr><td class="lbl">العامل:</td><td class="val">${order.workerName || "---"}</td></tr>
    <tr><td class="lbl">موعد التسليم:</td><td class="val">${formatDate(order.deliveryDate)}</td></tr>
    <tr><td class="lbl">المبلغ الكلي:</td><td class="val">${price.toFixed(0)}</td></tr>
    <tr><td class="lbl">المدفوع:</td><td class="val">${paid.toFixed(0)}</td></tr>
    ${debtRow}
    ${notesRow}
  </table>

  <div class="barcode-wrap">
    <span class="barcode">*${order.orderNumber}*</span>
    <div class="order-num">${order.orderNumber}</div>
  </div>
</body>
</html>`);
}

// ─── Worker barcode ───────────────────────────────────────────────────────────
export function workerBarcode(workerId: number): string {
  return `WRK-${String(workerId).padStart(3, "0")}`;
}

export function printWorkerBadge(worker: { id: number; name: string; specialty?: string | null }) {
  const code = workerBarcode(worker.id);

  printViaIframe(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>
    ${CSS}
    .worker-name { text-align:center; font-size:18pt; font-weight:bold; margin: 3mm 0 1mm; }
    .specialty   { text-align:center; font-size:10pt; margin-bottom:3mm; }
    .code        { font-size:10pt; font-weight:bold; letter-spacing:3px; font-family:monospace; text-align:center; }
  </style>
</head>
<body>
  <div class="shop-name">محل الخياطة</div>
  <div class="sub">بطاقة عامل</div>
  <div class="worker-name">${worker.name}</div>
  <div class="specialty">${worker.specialty || "خياط عام"}</div>
  <div class="barcode-wrap">
    <span class="barcode">*${code}*</span>
    <div class="code">${code}</div>
  </div>
</body>
</html>`);
}

/** Kept for backward compat */
export function PrintLabel(_props: { order: unknown }) {
  return null;
}
