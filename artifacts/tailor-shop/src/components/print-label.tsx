import JsBarcode from "jsbarcode";
import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";
import { formatCurrencyWith } from "@/lib/currency";

// ── Paper width preference (stored in localStorage) ─────────────────────────
const PAPER_WIDTH_KEY = "tailor_paper_width_mm";

export function getPaperWidthMm(): 58 | 80 {
  try {
    const v = localStorage.getItem(PAPER_WIDTH_KEY);
    if (v === "58") return 58;
    if (v === "80") return 80;
  } catch {
    /* localStorage unavailable */
  }
  return 80;
}

export function setPaperWidthMm(mm: 58 | 80): void {
  try {
    localStorage.setItem(PAPER_WIDTH_KEY, String(mm));
  } catch {
    /* ignore */
  }
}

// ── Real SVG barcode (Code 39) ───────────────────────────────────────────────
function renderBarcodeSvg(value: string, height = 50): string {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  JsBarcode(svg as unknown as HTMLElement, value, {
    format: "CODE128",
    width: 2,
    height,
    displayValue: true,
    fontSize: 13,
    margin: 10,   // quiet zone required for scanner lock-on — never set to 0
    background: "#ffffff",
    lineColor: "#000000",
  });
  return svg.outerHTML;
}

// ── Print engine ─────────────────────────────────────────────────────────────
// Opens a dedicated popup window so the content renders in a clean document
// with no interference from the main app's CSS or React. @page size uses a
// fixed width and "auto" height so the browser fits the page to the content —
// this is the correct way to get thermal-receipt-style variable-length prints.
function printInPage(innerHtml: string, inlineBodyCss: string) {
  const widthMm = getPaperWidthMm();

  const win = window.open("", "_blank", `width=500,height=700`);
  if (!win) {
    // Popup was blocked — fall back to alert so the user knows
    alert("يرجى السماح بالنوافذ المنبثقة لهذا الموقع لتشغيل الطباعة.");
    return;
  }

  win.document.write(`<!DOCTYPE html>
<html dir="rtl" lang="ar">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  @page {
    /* One explicit length for width; height:auto lets browser fit to content */
    size: ${widthMm}mm auto;
    margin: 0;
  }
  html { margin: 0; padding: 0; }
  body {
    margin: 0;
    padding: 0;
    background: #fff;
    ${inlineBodyCss}
  }
</style>
</head>
<body>
${innerHtml}
</body>
</html>`);

  win.document.close();
  win.focus();

  // Print after fonts/images have had a moment to load
  win.onload = () => {
    win.print();
    // Give the print dialog time to open before closing the window
    win.addEventListener("afterprint", () => win.close());
    // Safety fallback: close after 30 s even if afterprint never fires
    setTimeout(() => { if (!win.closed) win.close(); }, 30_000);
  };

  // Fallback if onload already fired (document was cached / instant)
  setTimeout(() => {
    if (win.document.readyState === "complete" && !win.closed) {
      win.print();
      win.addEventListener("afterprint", () => win.close());
      setTimeout(() => { if (!win.closed) win.close(); }, 30_000);
    }
  }, 800);
}

// ── Shared receipt styles ────────────────────────────────────────────────────
const BODY_CSS =
  "font-family:'Noto Sans Arabic',Arial,sans-serif;font-size:11pt;color:#000;width:100%;padding:2mm;";

const CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  .shop-name {
    text-align: center; font-size: 15pt; font-weight: bold;
    border-bottom: 2px solid #000; padding-bottom: 2mm; margin-bottom: 2mm;
  }
  .sub { text-align: center; font-size: 8.5pt; margin-bottom: 3mm; }
  .customer-box {
    text-align: center; font-size: 14pt; font-weight: bold;
    border: 2px solid #000; padding: 2mm; margin-bottom: 3mm;
  }
  table.info { width: 100%; border-collapse: collapse; font-size: 10pt; }
  table.info td {
    padding: 1.5mm 1mm; border-bottom: 1px dotted #999; vertical-align: middle;
  }
  table.info td.lbl {
    font-weight: bold; white-space: nowrap; text-align: right; width: 42%;
  }
  table.info td.val { text-align: left; }
  hr.div { border: none; border-top: 1px dashed #000; margin: 2mm 0; }
  .barcode-wrap { text-align: center; margin-top: 4mm; }
  .barcode-wrap svg { display: inline-block; max-width: 100%; }
  .order-num {
    font-size: 10pt; font-weight: bold;
    letter-spacing: 2px; font-family: monospace; text-align: center; margin-top: 1mm;
  }
`;

// ── Compact bag label (auto-print on new order) ──────────────────────────────
export function printBagLabel(order: Order) {
  const price = Number(order.price);
  const paid = Number(order.paidAmount);
  const remaining = price - paid;

  const priceDisplay = formatCurrencyWith(price, "LBP");
  const remainDisplay =
    remaining > 0
      ? `<div class="remaining">متبقي: ${formatCurrencyWith(remaining, "LBP")}</div>`
      : `<div class="paid">✓ مدفوع بالكامل</div>`;

  const createdStr = order.createdAt
    ? new Intl.DateTimeFormat("ar-LB", {
        day: "2-digit",
        month: "2-digit",
        year: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(new Date(order.createdAt))
    : "---";

  const deliveryStr = order.deliveryDate ? formatDate(order.deliveryDate) : "---";
  const barcodeSvg = renderBarcodeSvg(order.orderNumber, 45);
  const widthMm = getPaperWidthMm();

  printInPage(
    `<style>
      * { box-sizing:border-box; margin:0; padding:0; }
      .name { font-size:16pt; font-weight:bold; text-align:center; border:2px solid #000; padding:1.5mm 2mm; margin-bottom:2mm; }
      table { width:100%; border-collapse:collapse; font-size:9.5pt; }
      td { padding:1mm 1.5mm; }
      td.lbl { font-weight:bold; white-space:nowrap; width:38%; border-left:1px solid #ccc; }
      tr { border-bottom:1px dotted #aaa; }
      .price-row td { font-size:10.5pt; font-weight:bold; }
      .remaining { color:#000; font-size:8.5pt; }
      .paid { font-size:8.5pt; }
      .barcode-wrap { text-align:center; margin-top:2mm; }
      .barcode-wrap svg { display:inline-block; max-width:100%; }
    </style>
    <div class="name">${order.customerName || "غير محدد"}</div>
    <table>
      <tr><td class="lbl">عدد القطع</td><td>${order.piecesCount} قطع</td></tr>
      <tr><td class="lbl">الاستلام</td><td>${createdStr}</td></tr>
      <tr><td class="lbl">التسليم</td><td>${deliveryStr}</td></tr>
      <tr class="price-row"><td class="lbl">السعر</td><td>${priceDisplay}<br>${remainDisplay}</td></tr>
    </table>
    <div class="barcode-wrap">${barcodeSvg}</div>`,
    `font-family:'Noto Sans Arabic',Arial,sans-serif;color:#000;width:${widthMm}mm;padding:2mm 3mm;`,
  );
}

// ── Full order label ──────────────────────────────────────────────────────────
export function printOrderLabel(order: Order) {
  const price = Number(order.price);
  const paid = Number(order.paidAmount);
  const remaining = price - paid;

  const debtRow =
    remaining > 0
      ? `<tr><td class="lbl" style="font-weight:bold">المتبقي:</td>
             <td class="val" style="font-weight:bold">${remaining.toFixed(0)}</td></tr>`
      : `<tr><td class="lbl">الحالة:</td><td class="val">✓ مدفوع</td></tr>`;

  const notesRow = order.notes
    ? `<tr><td class="lbl">ملاحظات:</td>
           <td class="val" style="font-size:9pt">${order.notes}</td></tr>`
    : "";

  const barcodeSvg = renderBarcodeSvg(order.orderNumber, 50);

  printInPage(
    `<style>${CSS}</style>
     <div class="shop-name">الدنون للخياطة</div>
     <div class="sub">وصل استلام طلبية</div>
     <div class="customer-box">${order.customerName || "غير محدد"}</div>
     <table class="info">
       <tr><td class="lbl">رقم الطلبية:</td>
           <td class="val" style="font-family:monospace;font-weight:bold">${order.orderNumber}</td></tr>
       <tr><td class="lbl">عدد القطع:</td>  <td class="val">${order.piecesCount} قطع</td></tr>
       <tr><td class="lbl">لون الكيس:</td>  <td class="val">${order.bagColor || "---"}</td></tr>
       <tr><td class="lbl">العامل:</td>      <td class="val">${order.workerName || "---"}</td></tr>
       <tr><td class="lbl">موعد التسليم:</td><td class="val">${formatDate(order.deliveryDate)}</td></tr>
       <tr><td colspan="2"><hr class="div"/></td></tr>
       <tr><td class="lbl">المبلغ الكلي:</td><td class="val">${price.toFixed(0)}</td></tr>
       <tr><td class="lbl">المدفوع:</td>     <td class="val">${paid.toFixed(0)}</td></tr>
       ${debtRow}
       ${notesRow}
     </table>
     <div class="barcode-wrap">${barcodeSvg}</div>`,
    BODY_CSS,
  );
}

// ── Worker barcode ───────────────────────────────────────────────────────────
export function workerBarcode(workerId: number): string {
  return `WRK-${String(workerId).padStart(3, "0")}`;
}

export function printWorkerBadge(worker: { id: number; name: string; specialty?: string | null }) {
  const code = workerBarcode(worker.id);
  const barcodeSvg = renderBarcodeSvg(code, 50);

  printInPage(
    `<style>
       ${CSS}
       .worker-name { text-align:center; font-size:18pt; font-weight:bold; margin:3mm 0 1mm; }
       .specialty   { text-align:center; font-size:10pt; margin-bottom:3mm; }
       .code        { font-size:10pt; font-weight:bold; letter-spacing:3px;
                      font-family:monospace; text-align:center; }
     </style>
     <div class="shop-name">الدنون للخياطة</div>
     <div class="sub">بطاقة عامل</div>
     <div class="worker-name">${worker.name}</div>
     <div class="specialty">${worker.specialty || "خياط عام"}</div>
     <div class="barcode-wrap">
       ${barcodeSvg}
       <div class="code">${code}</div>
     </div>`,
    BODY_CSS,
  );
}

// ── Tafseel (custom tailoring) full receipt ───────────────────────────────────
export type TafseelPrintData = {
  customerName?: string | null;
  type: string;
  quantity: number;
  deadline?: string | null;
  measurements?: {
    chest?: string; shoulder?: string; waist?: string; hip?: string;
    length?: string; sleeve?: string; neck?: string; inseam?: string;
    thigh?: string; extra?: string;
  };
  status?: string;
  price?: number;
  paidAmount?: number;
  notes?: string | null;
  createdAt?: string;
};

const MEASURE_LABELS: [string, string][] = [
  ["chest",    "الصدر"],
  ["shoulder", "الكتف"],
  ["waist",    "الخصر"],
  ["hip",      "الورك"],
  ["length",   "الطول"],
  ["sleeve",   "الكم"],
  ["neck",     "الرقبة"],
  ["inseam",   "الداخل"],
  ["thigh",    "الفخذ"],
  ["extra",    "ملاحظة قياسات"],
];

const STATUS_AR: Record<string, string> = {
  pending: "قيد الانتظار", in_progress: "قيد العمل",
  ready: "جاهز", delivered: "تم التسليم",
};

// Helper: two-line row — label (small, bold) on top, value (larger) below.
// Nothing ever overflows horizontally; works on any paper width.
function infoRow(label: string, value: string, bold = false): string {
  return `
    <div class="irow${bold ? " ibold" : ""}">
      <div class="ilbl">${label}:</div>
      <div class="ival">${value}</div>
    </div>`;
}

export function printTafseelOrder(order: TafseelPrintData) {
  const widthMm = getPaperWidthMm();
  const price     = Number(order.price ?? 0);
  const paid      = Number(order.paidAmount ?? 0);
  const remaining = price - paid;

  const createdStr = order.createdAt
    ? new Intl.DateTimeFormat("ar-SA", { day: "2-digit", month: "2-digit", year: "2-digit",
        numberingSystem: "latn" } as any)
        .format(new Date(order.createdAt))
    : "---";

  const deadlineStr = order.deadline
    ? new Intl.DateTimeFormat("ar-SA", { day: "numeric", month: "long", year: "numeric",
        numberingSystem: "latn" } as any)
        .format(new Date(order.deadline))
    : "---";

  // Measurements rows (only filled fields)
  const mRows = MEASURE_LABELS
    .map(([key, label]) => {
      const val = (order.measurements as any)?.[key];
      return val ? infoRow(label, `${val} سم`) : "";
    })
    .filter(Boolean)
    .join("");

  const hasMeasurements = mRows.length > 0;

  const priceRows = price > 0 ? `
    <hr class="hdiv"/>
    ${infoRow("المبلغ الكلي", price.toFixed(0))}
    ${infoRow("المدفوع", paid.toFixed(0))}
    ${remaining > 0
      ? infoRow("المتبقي", remaining.toFixed(0), true)
      : infoRow("الحالة", "✓ مدفوع")}
  ` : "";

  const notesBlock = order.notes
    ? `<div class="notes-block">${order.notes}</div>`
    : "";

  printInPage(
    `<style>
      * { box-sizing: border-box; margin: 0; padding: 0; }
      .shop-name {
        text-align: center; font-size: 15pt; font-weight: bold;
        border-bottom: 2px solid #000; padding-bottom: 2mm; margin-bottom: 2mm;
      }
      .sub { text-align: center; font-size: 8.5pt; margin-bottom: 3mm; }
      .customer-box {
        text-align: center; font-size: 14pt; font-weight: bold;
        border: 2px solid #000; padding: 2mm; margin-bottom: 3mm;
      }
      /* Stacked rows: label line then value line — nothing ever wraps horizontally */
      .irow {
        border-bottom: 1px dotted #999;
        padding: 1mm 0 0.5mm;
      }
      .ilbl {
        font-size: 8pt; font-weight: bold; color: #555;
        text-align: right; line-height: 1.3;
      }
      .ival {
        font-size: 11pt; text-align: right;
        line-height: 1.4; padding-bottom: 0.5mm;
        word-break: break-word;
      }
      .ibold .ival { font-weight: bold; }
      .irow.big-type .ival { font-size: 13pt; font-weight: bold; }
      hr.hdiv { border: none; border-top: 1px dashed #000; margin: 2mm 0; }
      .meas-title {
        font-size: 9pt; font-weight: bold; text-align: center;
        border-top: 2px solid #000; border-bottom: 1px solid #000;
        padding: 1mm 0; margin: 3mm 0 1mm; letter-spacing: 1px;
      }
      .notes-block {
        font-size: 9pt; border-top: 1px dashed #999;
        padding-top: 2mm; margin-top: 2mm;
      }
    </style>
    <div class="shop-name">الدنون للخياطة</div>
    <div class="sub">بطاقة تفصيل</div>
    <div class="customer-box">${order.customerName || "— زبون غير محدد —"}</div>

    <div class="irow big-type">${`<span class="ilbl">النوع:</span><span class="ival">${order.type}</span>`}</div>
    ${infoRow("العدد", `${order.quantity} قطعة`)}
    ${infoRow("تاريخ الاستلام", createdStr)}
    ${infoRow("موعد التسليم", deadlineStr, true)}
    ${order.status ? infoRow("الحالة", STATUS_AR[order.status] ?? order.status) : ""}
    ${priceRows}
    ${notesBlock}

    ${hasMeasurements ? `
    <div class="meas-title">◈ القياسات ◈</div>
    ${mRows}` : ""}`,
    `font-family:'Noto Sans Arabic',Arial,sans-serif;font-size:11pt;color:#000;width:${widthMm}mm;padding:2mm 3mm;`,
  );
}

/** Kept for backward compat */
export function PrintLabel(_props: { order: unknown }) {
  return null;
}
