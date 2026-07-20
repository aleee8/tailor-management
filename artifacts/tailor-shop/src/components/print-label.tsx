import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";

/** Opens a dedicated print window containing only the bag label. */
export function printOrderLabel(order: Order) {
  const win = window.open("", "_blank", "width=420,height=600");
  if (!win) return;

  const debt = order.price > order.paidAmount
    ? `<tr style="color:#c00;font-weight:bold">
         <td>المتبقي:</td>
         <td style="text-align:left">${(order.price - order.paidAmount).toFixed(0)} د.ج</td>
       </tr>`
    : `<tr style="color:green;font-weight:bold">
         <td colspan="2">✓ مدفوع بالكامل</td>
       </tr>`;

  const notes = order.notes
    ? `<tr><td>ملاحظات:</td><td style="text-align:left">${order.notes}</td></tr>`
    : "";

  win.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>ملصق طلبية ${order.orderNumber}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A5 portrait; margin: 10mm; }
    body {
      font-family: 'Noto Sans Arabic', Arial, sans-serif;
      font-size: 12pt;
      background: white;
      color: black;
      padding: 6mm;
    }
    .shop-name {
      text-align: center;
      font-size: 18pt;
      font-weight: bold;
      border-bottom: 3px solid black;
      padding-bottom: 3mm;
      margin-bottom: 4mm;
    }
    .sub-title {
      text-align: center;
      font-size: 9pt;
      color: #555;
      margin-bottom: 5mm;
    }
    table {
      width: 100%;
      border-collapse: collapse;
    }
    td {
      padding: 2.5mm 1mm;
      border-bottom: 1px solid #ddd;
      vertical-align: top;
    }
    td:first-child {
      font-weight: bold;
      white-space: nowrap;
      width: 40%;
    }
    .barcode-wrap {
      text-align: center;
      margin-top: 6mm;
      border-top: 2px dashed #aaa;
      padding-top: 4mm;
    }
    .barcode {
      font-family: 'Libre Barcode 39 Text', monospace;
      font-size: 52pt;
      line-height: 1;
      letter-spacing: 2px;
      display: block;
    }
    .order-num {
      font-size: 13pt;
      font-weight: bold;
      letter-spacing: 4px;
      margin-top: 2mm;
    }
  </style>
</head>
<body>
  <div class="shop-name">محل الخياطة</div>
  <div class="sub-title">وصل استلام طلبية</div>

  <table>
    <tr><td>الزبون:</td><td style="text-align:left;font-weight:bold;font-size:13pt">${order.customerName || "غير محدد"}</td></tr>
    <tr><td>رقم الطلبية:</td><td style="text-align:left;font-family:monospace;font-weight:bold">${order.orderNumber}</td></tr>
    <tr><td>عدد القطع:</td><td style="text-align:left">${order.piecesCount} قطع</td></tr>
    <tr><td>لون الكيس:</td><td style="text-align:left">${order.bagColor || "---"}</td></tr>
    <tr><td>العامل:</td><td style="text-align:left">${order.workerName || "---"}</td></tr>
    <tr><td>موعد التسليم:</td><td style="text-align:left">${formatDate(order.deliveryDate)}</td></tr>
    <tr><td>المبلغ الكلي:</td><td style="text-align:left">${order.price} د.ج</td></tr>
    ${debt}
    ${notes}
  </table>

  <div class="barcode-wrap">
    <span class="barcode">*${order.orderNumber}*</span>
    <div class="order-num">${order.orderNumber}</div>
  </div>

  <script>
    // Wait for fonts then print
    document.fonts.ready.then(function() {
      window.print();
      window.close();
    });
  </script>
</body>
</html>`);
  win.document.close();
}

/** باركود بطاقة العامل — الصيغة: WRK-001 */
export function workerBarcode(workerId: number): string {
  return `WRK-${String(workerId).padStart(3, "0")}`;
}

/** Opens a print window with the worker's badge (name + barcode). */
export function printWorkerBadge(worker: { id: number; name: string; specialty?: string | null }) {
  const code = workerBarcode(worker.id);
  const win = window.open("", "_blank", "width=420,height=500");
  if (!win) return;

  win.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
  <meta charset="utf-8"/>
  <title>بطاقة العامل ${worker.name}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com"/>
  <link href="https://fonts.googleapis.com/css2?family=Libre+Barcode+39+Text&family=Noto+Sans+Arabic:wght@400;700&display=swap" rel="stylesheet"/>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    @page { size: A6 landscape; margin: 8mm; }
    body {
      font-family: 'Noto Sans Arabic', Arial, sans-serif;
      background: white;
      color: black;
      padding: 6mm;
      text-align: center;
    }
    .shop-name {
      font-size: 12pt;
      font-weight: bold;
      border-bottom: 2px solid black;
      padding-bottom: 2mm;
      margin-bottom: 4mm;
    }
    .worker-name { font-size: 20pt; font-weight: bold; margin-bottom: 1mm; }
    .specialty { font-size: 11pt; color: #555; margin-bottom: 5mm; }
    .barcode {
      font-family: 'Libre Barcode 39 Text', monospace;
      font-size: 54pt;
      line-height: 1;
      letter-spacing: 2px;
      display: block;
    }
    .code { font-size: 13pt; font-weight: bold; letter-spacing: 4px; margin-top: 2mm; font-family: monospace; }
  </style>
</head>
<body>
  <div class="shop-name">محل الخياطة — بطاقة عامل</div>
  <div class="worker-name">${worker.name}</div>
  <div class="specialty">${worker.specialty || "خياط عام"}</div>
  <span class="barcode">*${code}*</span>
  <div class="code">${code}</div>
  <script>
    document.fonts.ready.then(function() {
      window.print();
      window.close();
    });
  </script>
</body>
</html>`);
  win.document.close();
}

/** Kept for backward compat – renders nothing (print handled via printOrderLabel). */
export function PrintLabel(_props: { order: unknown }) {
  return null;
}
