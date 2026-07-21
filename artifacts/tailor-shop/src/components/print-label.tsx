import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";

/** Shared receipt CSS for Star TSP100 / TSP143 — 80 mm thermal roll */
const RECEIPT_BASE_STYLE = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  @page { size: 80mm auto; margin: 3mm 4mm; }
  body {
    font-family: 'Noto Sans Arabic', Arial, sans-serif;
    font-size: 11pt;
    background: white;
    color: black;
    width: 72mm;
  }
  .shop-name {
    text-align: center;
    font-size: 15pt;
    font-weight: bold;
    border-bottom: 2px solid black;
    padding-bottom: 2mm;
    margin-bottom: 2mm;
  }
  .sub { text-align: center; font-size: 8.5pt; margin-bottom: 3mm; }
  .divider { border: none; border-top: 1px dashed #000; margin: 2.5mm 0; }
  .row {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 1.5mm 0;
    border-bottom: 1px dotted #999;
    gap: 2mm;
  }
  .row .label { font-weight: bold; white-space: nowrap; font-size: 10pt; }
  .row .val   { text-align: left; font-size: 10pt; }
  .customer-name {
    text-align: center;
    font-size: 16pt;
    font-weight: bold;
    margin: 2mm 0 3mm;
    border: 2px solid black;
    padding: 2mm;
  }
  .barcode-wrap { text-align: center; margin-top: 4mm; }
  .barcode {
    font-family: 'Libre Barcode 39 Text', monospace;
    font-size: 30pt;
    line-height: 1;
    display: block;
    white-space: nowrap;
    letter-spacing: 0;
  }
  .order-num {
    font-size: 11pt;
    font-weight: bold;
    letter-spacing: 3px;
    margin-top: 1mm;
    font-family: monospace;
  }
`;

/** Print HTML via a hidden iframe — avoids popup blockers inside Replit's proxy iframe */
function printViaIframe(html: string) {
  // Remove any previous print iframe
  const existing = document.getElementById("__print_frame__");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "__print_frame__";
  // 302px ≈ 80mm at 96 dpi — must have a real width so the browser renders at receipt width
  iframe.style.cssText = "position:fixed;top:-9999px;left:-9999px;width:302px;height:1px;border:none;visibility:hidden;";
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) return;

  doc.open();
  doc.write(html);
  doc.close();

  // Wait for fonts then print
  (iframe.contentWindow as any)?.document.fonts?.ready?.then(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 2000);
  }) ?? (() => {
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => iframe.remove(), 2000);
    }, 800);
  })();
}

/** Prints a bag label for the given order.
 *  Formatted for Star TSP100 / TSP143 80 mm thermal receipt printer. */
export function printOrderLabel(order: Order) {
  const remaining = Number(order.price) - Number(order.paidAmount);
  const debtRow = remaining > 0
    ? `<div class="row" style="font-weight:bold"><span class="label">المتبقي:</span><span class="val">${remaining.toFixed(0)}</span></div>`
    : `<div class="row"><span class="label">✓ مدفوع بالكامل</span><span class="val"></span></div>`;

  const notesRow = order.notes
    ? `<hr class="divider"/><div style="font-size:9pt;padding:1.5mm 0">${order.notes}</div>`
    : "";

  printViaIframe(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>${RECEIPT_BASE_STYLE}</style>
</head>
<body>
  <div class="shop-name">محل الخياطة</div>
  <div class="sub">وصل استلام طلبية</div>
  <div class="customer-name">${order.customerName || "غير محدد"}</div>
  <div class="row"><span class="label">رقم الطلبية:</span><span class="val" style="font-family:monospace;font-weight:bold">${order.orderNumber}</span></div>
  <div class="row"><span class="label">عدد القطع:</span><span class="val">${order.piecesCount} قطع</span></div>
  <div class="row"><span class="label">لون الكيس:</span><span class="val">${order.bagColor || "---"}</span></div>
  <div class="row"><span class="label">العامل:</span><span class="val">${order.workerName || "---"}</span></div>
  <div class="row"><span class="label">موعد التسليم:</span><span class="val">${formatDate(order.deliveryDate)}</span></div>
  <hr class="divider"/>
  <div class="row"><span class="label">المبلغ الكلي:</span><span class="val">${Number(order.price).toFixed(0)}</span></div>
  <div class="row"><span class="label">المدفوع:</span><span class="val">${Number(order.paidAmount).toFixed(0)}</span></div>
  ${debtRow}
  ${notesRow}
  <div class="barcode-wrap">
    <span class="barcode">*${order.orderNumber}*</span>
    <div class="order-num">${order.orderNumber}</div>
  </div>
</body>
</html>`);
}

/** باركود بطاقة العامل — الصيغة: WRK-012 */
export function workerBarcode(workerId: number): string {
  return `WRK-${String(workerId).padStart(3, "0")}`;
}

/** Prints a worker badge.
 *  Formatted for Star TSP100 / TSP143 80 mm thermal receipt printer. */
export function printWorkerBadge(worker: { id: number; name: string; specialty?: string | null }) {
  const code = workerBarcode(worker.id);

  printViaIframe(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>
    ${RECEIPT_BASE_STYLE}
    .worker-name { font-size: 19pt; font-weight: bold; text-align: center; margin: 3mm 0 1mm; }
    .specialty   { font-size: 10pt; text-align: center; margin-bottom: 3mm; }
    .code        { font-size: 11pt; font-weight: bold; letter-spacing: 3px; font-family: monospace; }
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

/** Kept for backward compat – renders nothing. */
export function PrintLabel(_props: { order: unknown }) {
  return null;
}
