import React, { useState } from "react";
import { useLocation } from "wouter";
import { useListCustomers, useGetCustomerOrders, useCreateCustomer, Customer } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search, Plus, Phone, User, Package, CalendarDays, ArrowRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { formatDateTime } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { toast } from "sonner";

/* ── Order history sheet (no prices) ─────────────────────────── */
function CustomerOrdersSheet({
  customer,
  open,
  onOpenChange,
}: {
  customer: Customer | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { data: orders, isLoading } = useGetCustomerOrders(customer?.id as number, {
    query: { enabled: !!customer && open } as any,
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="left"
        className="w-full sm:max-w-md md:max-w-lg overflow-y-auto border-r-0 border-l"
        dir="rtl"
      >
        <SheetHeader className="text-right pb-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
              <Package className="w-4 h-4 text-primary" />
            </span>
            طلبيات {customer?.name}
          </SheetTitle>
          <SheetDescription>جميع الطلبيات الخاصة بهذا الزبون</SheetDescription>
        </SheetHeader>

        <div className="py-6 space-y-4">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))
          ) : orders?.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-20" />
              لا توجد طلبيات سابقة لهذا الزبون
            </div>
          ) : (
            orders?.map((order) => (
              <Card key={order.id} className="overflow-hidden rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
                <div className="p-4 flex flex-col gap-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-mono font-bold text-primary mb-1">{order.orderNumber}</div>
                      <div className="text-sm text-muted-foreground flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" />
                        {formatDateTime(order.createdAt)}
                      </div>
                    </div>
                    <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                      {STATUS_ARABIC[order.status]}
                    </Badge>
                  </div>
                  {order.piecesCount ? (
                    <div className="text-sm text-muted-foreground">
                      عدد القطع: <span className="font-medium text-foreground">{order.piecesCount}</span>
                    </div>
                  ) : null}
                </div>
              </Card>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ── Add customer dialog ──────────────────────────────────────── */
function AddCustomerDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onCreated?: (customer: Customer) => void;
}) {
  const queryClient = useQueryClient();
  const createCustomer = useCreateCustomer();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error("يرجى إدخال اسم الزبون"); return; }
    createCustomer.mutate(
      { data: { name: name.trim(), phone: phone.trim() || undefined } },
      {
        onSuccess: (customer) => {
          toast.success("تمت إضافة الزبون بنجاح");
          queryClient.invalidateQueries();
          setName(""); setPhone("");
          onOpenChange(false);
          onCreated?.(customer);
        },
        onError: () => toast.error("حدث خطأ أثناء إضافة الزبون"),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
              <Plus className="w-4 h-4 text-primary" />
            </span>
            إضافة زبون جديد
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>الاسم <span className="text-destructive">*</span></Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="اسم الزبون"
              required
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label>رقم الهاتف</Label>
            <Input
              dir="ltr"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="05xxxxxxxx"
              type="tel"
            />
          </div>
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)}>
              إلغاء
            </Button>
            <Button type="submit" className="rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" disabled={createCustomer.isPending}>
              {createCustomer.isPending ? "جاري الإضافة..." : "إضافة"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ── Main page ────────────────────────────────────────────────── */
export default function ReceptionCustomers() {
  const [, navigate] = useLocation();
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: customers, isLoading } = useListCustomers({ search: debouncedSearch || undefined });

  return (
    <div className="min-h-screen bg-background" dir="rtl">
      {/* Top bar */}
      <div className="bg-card border-b sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("/reception")}
            title="العودة للاستقبال"
          >
            <ArrowRight className="w-5 h-5" />
          </Button>
          <div className="flex items-center gap-2 font-bold text-lg">
            <User className="w-5 h-5 text-primary" />
            الزبائن
          </div>
          <div className="flex-1" />
          <Button size="sm" className="gap-2 rounded-xl" onClick={() => setShowAddDialog(true)}>
            <Plus className="w-4 h-4" />
            إضافة زبون
          </Button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">
        {/* Search */}
        <div className="relative max-w-md w-full">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="ابحث بالاسم أو رقم الهاتف..."
            className="pr-9 bg-card"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        {/* Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {isLoading ? (
            Array.from({ length: 8 }).map((_, i) => (
              <Card key={i} className="rounded-2xl border-border/60 shadow-sm">
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    <Skeleton className="h-11 w-11 rounded-full" />
                    <div className="space-y-2 flex-1">
                      <Skeleton className="h-4 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-10 w-full" />
                </CardContent>
              </Card>
            ))
          ) : customers?.length === 0 ? (
            <div className="col-span-full text-center py-12 text-muted-foreground bg-card rounded-xl border border-dashed">
              <User className="w-12 h-12 mx-auto mb-4 opacity-20" />
              لا يوجد زبائن يطابقون البحث
            </div>
          ) : (
            customers?.map((customer, i) => (
              <motion.div
                key={customer.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: i * 0.04 }}
              >
                <Card
                  className="rounded-2xl border-border/60 shadow-sm hover:shadow-md hover:border-primary/50 transition-all cursor-pointer"
                  onClick={() => setSelectedCustomer(customer)}
                >
                  <CardContent className="p-5">
                    <div className="flex items-start gap-3 mb-4">
                      <div className="w-11 h-11 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg shrink-0">
                        {customer.name.substring(0, 1)}
                      </div>
                      <div className="overflow-hidden flex-1">
                        <h3 className="font-bold text-base truncate" title={customer.name}>
                          {customer.name}
                        </h3>
                        <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-0.5">
                          <Phone className="w-3.5 h-3.5 shrink-0" />
                          <span dir="ltr">{customer.phone || "لا يوجد رقم"}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-2 p-2.5 bg-muted/30 rounded-lg text-sm">
                      <Package className="w-4 h-4 text-primary" />
                      <span className="text-muted-foreground">الطلبيات:</span>
                      <span className="font-bold text-primary">{customer.totalOrders || 0}</span>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))
          )}
        </div>
      </div>

      <CustomerOrdersSheet
        customer={selectedCustomer}
        open={!!selectedCustomer}
        onOpenChange={(open) => !open && setSelectedCustomer(null)}
      />

      <AddCustomerDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
      />
    </div>
  );
}
