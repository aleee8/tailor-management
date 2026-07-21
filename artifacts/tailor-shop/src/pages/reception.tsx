import React, { useState } from "react";
import {
  useListOrders,
  useCreateOrder,
  useListWorkers,
  useListCustomers,
  useCreateCustomer,
  OrderStatus,
} from "@workspace/api-client-react";
import { getListOrdersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Scissors, Plus, LogOut, Package, User, CalendarDays, Loader2 } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";

const BAG_COLORS = ["أحمر", "أزرق", "أخضر", "أصفر", "برتقالي", "بنفسجي", "أبيض", "أسود", "رمادي", "بني"];

export default function Reception() {
  const { logout } = useAuth();
  const queryClient = useQueryClient();

  const { data: orders = [], isLoading } = useListOrders({}, { query: { refetchInterval: 30_000 } as any });
  const { data: workers = [] } = useListWorkers();
  const { data: customers = [] } = useListCustomers();

  const createOrder   = useCreateOrder();
  const createCustomer = useCreateCustomer();

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    customerName: "",
    workerId: "",
    piecesCount: "1",
    bagColor: "",
    price: "",
    paidAmount: "0",
    deliveryDate: "",
    notes: "",
  });

  const activeOrders = orders.filter(o => o.status !== OrderStatus.delivered);

  const set = (key: string, val: string) => setForm(f => ({ ...f, [key]: val }));

  const handleCreate = async () => {
    const name = form.customerName.trim();
    if (!name || !form.piecesCount || !form.price) {
      toast.error("اسم الزبون، عدد القطع، والسعر إلزامية");
      return;
    }

    try {
      // Find or create customer
      let customerId: number | undefined;
      const existing = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
      if (existing) {
        customerId = existing.id;
      } else {
        const newC = await createCustomer.mutateAsync({ data: { name } });
        customerId = newC.id;
      }

      await createOrder.mutateAsync({
        data: {
          customerId,
          workerId: form.workerId ? parseInt(form.workerId) : undefined,
          piecesCount: parseInt(form.piecesCount),
          bagColor: form.bagColor || undefined,
          price: String(form.price),
          paidAmount: String(form.paidAmount || "0"),
          deliveryDate: form.deliveryDate || undefined,
          notes: form.notes || undefined,
          status: OrderStatus.pending,
        },
      });

      toast.success("تم إضافة الطلبية ✓");
      queryClient.invalidateQueries({ queryKey: getListOrdersQueryKey() });
      setForm({ customerName: "", workerId: "", piecesCount: "1", bagColor: "", price: "", paidAmount: "0", deliveryDate: "", notes: "" });
      setOpen(false);
    } catch {
      toast.error("حدث خطأ");
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-muted/30 pb-10">
      {/* Header */}
      <div className="bg-primary text-primary-foreground py-4 px-4 shadow-md sticky top-0 z-10">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-primary-foreground/15 p-2 rounded-lg">
              <Scissors className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-none">محل الخياطة</h1>
              <p className="text-primary-foreground/70 text-xs mt-0.5">نقطة الاستلام</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{activeOrders.length} طلبية</Badge>
            <Button
              variant="ghost" size="icon"
              className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10"
              onClick={async () => { await logout(); window.location.href = "/login"; }}
            >
              <LogOut className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 mt-6 space-y-4">
        {/* New order button */}
        <Button className="w-full h-14 text-base gap-2" onClick={() => setOpen(true)}>
          <Plus className="w-5 h-5" />
          طلبية جديدة
        </Button>

        {/* Orders list */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
          </div>
        ) : activeOrders.length === 0 ? (
          <Card><CardContent className="py-12 text-center text-muted-foreground">لا توجد طلبيات حالياً</CardContent></Card>
        ) : (
          activeOrders.map(order => (
            <Card key={order.id}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-muted-foreground shrink-0" />
                      <span className="font-bold text-base truncate">{order.customerName || "—"}</span>
                    </div>
                    <div className="flex flex-wrap gap-3 text-sm text-muted-foreground">
                      <span className="font-mono">{order.orderNumber}</span>
                      <span>{order.piecesCount} قطعة</span>
                      {order.bagColor && <span>كيس {order.bagColor}</span>}
                      {order.workerName && <span>العامل: {order.workerName}</span>}
                    </div>
                    {order.deliveryDate && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <CalendarDays className="w-3 h-3" />
                        {formatDate(order.deliveryDate)}
                      </div>
                    )}
                  </div>
                  <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                    {STATUS_ARABIC[order.status]}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>

      {/* New order dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="w-5 h-5 text-primary" />
              طلبية جديدة
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 max-h-[65vh] overflow-y-auto pl-1">
            <div className="space-y-1">
              <Label>اسم الزبون <span className="text-destructive">*</span></Label>
              <Input
                list="customers-list"
                value={form.customerName}
                onChange={e => set("customerName", e.target.value)}
                placeholder="اكتب الاسم..."
              />
              <datalist id="customers-list">
                {customers.map(c => <option key={c.id} value={c.name} />)}
              </datalist>
            </div>

            <div className="space-y-1">
              <Label>العامل</Label>
              <Select value={form.workerId} onValueChange={v => set("workerId", v)}>
                <SelectTrigger><SelectValue placeholder="اختر العامل..." /></SelectTrigger>
                <SelectContent>
                  {workers.filter(w => w.active).map(w => (
                    <SelectItem key={w.id} value={String(w.id)}>{w.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>عدد القطع <span className="text-destructive">*</span></Label>
                <Input type="number" min="1" value={form.piecesCount} onChange={e => set("piecesCount", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>لون الكيس</Label>
                <Select value={form.bagColor} onValueChange={v => set("bagColor", v)}>
                  <SelectTrigger><SelectValue placeholder="اختر..." /></SelectTrigger>
                  <SelectContent>
                    {BAG_COLORS.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>السعر <span className="text-destructive">*</span></Label>
                <Input type="number" min="0" value={form.price} onChange={e => set("price", e.target.value)} placeholder="0" />
              </div>
              <div className="space-y-1">
                <Label>المدفوع مقدماً</Label>
                <Input type="number" min="0" value={form.paidAmount} onChange={e => set("paidAmount", e.target.value)} placeholder="0" />
              </div>
            </div>

            <div className="space-y-1">
              <Label>موعد التسليم</Label>
              <Input type="date" value={form.deliveryDate} onChange={e => set("deliveryDate", e.target.value)} />
            </div>

            <div className="space-y-1">
              <Label>ملاحظات</Label>
              <Input value={form.notes} onChange={e => set("notes", e.target.value)} placeholder="أي ملاحظات..." />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              className="flex-1"
              onClick={handleCreate}
              disabled={createOrder.isPending || createCustomer.isPending}
            >
              {(createOrder.isPending || createCustomer.isPending)
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : "حفظ الطلبية"
              }
            </Button>
            <Button variant="outline" onClick={() => setOpen(false)}>إلغاء</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
