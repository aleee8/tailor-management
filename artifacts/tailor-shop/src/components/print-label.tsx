import React from "react";
import { Order } from "@workspace/api-client-react";
import { formatDate } from "@/lib/utils";

export function PrintLabel({ order }: { order: Order | null }) {
  if (!order) return null;

  return (
    <div id="print-area" className="hidden print:flex flex-col items-center justify-center bg-white text-black p-4 border-2 border-black rounded-xl">
      <div className="text-center w-full border-b-2 border-black pb-2 mb-2">
        <h1 className="text-2xl font-bold font-sans">محل الخياطة</h1>
        <p className="text-sm font-sans">وصل استلام طلبية</p>
      </div>
      
      <div className="w-full space-y-2 mb-4 font-sans text-right" dir="rtl">
        <div className="flex justify-between font-bold text-lg border-b border-gray-300 pb-1">
          <span>الزبون:</span>
          <span>{order.customerName || "غير محدد"}</span>
        </div>
        <div className="flex justify-between border-b border-gray-300 pb-1">
          <span>عدد القطع:</span>
          <span className="font-bold">{order.piecesCount}</span>
        </div>
        <div className="flex justify-between border-b border-gray-300 pb-1">
          <span>لون الكيس:</span>
          <span className="font-bold">{order.bagColor || "---"}</span>
        </div>
        <div className="flex justify-between border-b border-gray-300 pb-1">
          <span>تاريخ التسليم:</span>
          <span className="font-bold">{formatDate(order.deliveryDate)}</span>
        </div>
      </div>

      <div className="mt-auto text-center space-y-1 w-full">
        {/* Fallback barcode for older systems / styling */}
        <div className="font-mono text-5xl text-center leading-none tracking-widest" style={{ fontFamily: "'Libre Barcode 39 Text', monospace" }}>
          *{order.orderNumber}*
        </div>
        <div className="text-xl font-bold font-sans tracking-widest">
          {order.orderNumber}
        </div>
      </div>
    </div>
  );
}
