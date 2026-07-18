import React from "react";
import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";

export function PrintLabel({ order }: { order: Order | null }) {
  if (!order) return null;

  return (
    <div
      id="print-area"
      style={{
        position: "fixed",
        left: "-9999px",
        top: 0,
        width: "100mm",
        flexDirection: "column",
        alignItems: "center",
        background: "white",
        color: "black",
        fontFamily: "sans-serif",
        direction: "rtl",
      }}
    >
      {/* Header */}
      <div style={{ textAlign: "center", width: "100%", borderBottom: "2px solid black", paddingBottom: "4mm", marginBottom: "4mm" }}>
        <div style={{ fontSize: "18pt", fontWeight: "bold" }}>محل الخياطة</div>
        <div style={{ fontSize: "9pt" }}>وصل استلام طلبية</div>
      </div>

      {/* Details */}
      <div style={{ width: "100%", fontSize: "10pt" }}>
        <Row label="الزبون" value={order.customerName || "غير محدد"} bold />
        <Row label="رقم الطلبية" value={order.orderNumber} bold />
        <Row label="عدد القطع" value={`${order.piecesCount} قطع`} />
        <Row label="لون الكيس" value={order.bagColor || "---"} />
        <Row label="العامل" value={order.workerName || "---"} />
        <Row label="موعد التسليم" value={formatDate(order.deliveryDate)} />
        <Row label="المبلغ" value={`${order.price} د.ج`} />
        {order.price > order.paidAmount && (
          <Row label="المتبقي" value={`${(order.price - order.paidAmount).toFixed(0)} د.ج`} highlight />
        )}
        {order.notes && (
          <Row label="ملاحظات" value={order.notes} />
        )}
      </div>

      {/* Barcode */}
      <div style={{ marginTop: "auto", textAlign: "center", width: "100%", paddingTop: "4mm" }}>
        <div
          style={{
            fontFamily: "'Libre Barcode 39 Text', monospace",
            fontSize: "48pt",
            lineHeight: 1,
            letterSpacing: "2px",
          }}
        >
          *{order.orderNumber}*
        </div>
        <div style={{ fontSize: "10pt", fontWeight: "bold", letterSpacing: "3px", marginTop: "2mm" }}>
          {order.orderNumber}
        </div>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  bold,
  highlight,
}: {
  label: string;
  value: string;
  bold?: boolean;
  highlight?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        borderBottom: "1px solid #ccc",
        padding: "1.5mm 0",
        fontWeight: bold ? "bold" : "normal",
        color: highlight ? "#c00" : "inherit",
      }}
    >
      <span>{label}:</span>
      <span>{value}</span>
    </div>
  );
}
