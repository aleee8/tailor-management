import React, { useState } from "react";
import { useListCustomers, useGetCustomerOrders, Customer } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, Plus, Phone, User, Package, Coins, CalendarDays, ChevronRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { formatCurrency, formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { STATUS_ARABIC, STATUS_COLORS } from "@/lib/constants";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";

function CustomerDetails({ customerId, open, onOpenChange }: { customerId: number | null, open: boolean, onOpenChange: (o: boolean) => void }) {
  const { data: orders, isLoading } = useGetCustomerOrders(customerId as number, { 
    query: { enabled: !!customerId && open } as any 
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" className="w-full sm:max-w-md md:max-w-lg overflow-y-auto border-r-0 border-l" dir="rtl">
        <SheetHeader className="text-right pb-4 border-b">
          <SheetTitle>سجل الطلبيات</SheetTitle>
          <SheetDescription>جميع الطلبيات الخاصة بهذا الزبون</SheetDescription>
        </SheetHeader>
        
        <div className="py-6 space-y-4">
          {isLoading ? (
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded-lg" />
            ))
          ) : orders?.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <Package className="w-12 h-12 mx-auto mb-4 opacity-20" />
              لا توجد طلبيات سابقة لهذا الزبون
            </div>
          ) : (
            orders?.map((order) => (
              <Card key={order.id} className="overflow-hidden">
                <div className="p-4 flex flex-col gap-3">
                  <div className="flex justify-between items-start">
                    <div>
                      <div className="font-mono font-bold text-primary mb-1">{order.orderNumber}</div>
                      <div className="text-sm text-muted-foreground flex items-center gap-1">
                        <CalendarDays className="w-3.5 h-3.5" />
                        {formatDate(order.createdAt)}
                      </div>
                    </div>
                    <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                      {STATUS_ARABIC[order.status]}
                    </Badge>
                  </div>
                  
                  <div className="flex items-center justify-between text-sm bg-muted/30 p-2 rounded-md">
                    <div>
                      <span className="text-muted-foreground ml-1">التكلفة:</span>
                      <span className="font-medium">{formatCurrency(order.price)}</span>
                    </div>
                    {order.price > order.paidAmount ? (
                      <div className="text-rose-500 font-medium">
                        متبقي: {formatCurrency(order.price - order.paidAmount)}
                      </div>
                    ) : (
                      <div className="text-emerald-500 font-medium">خالص</div>
                    )}
                  </div>
                </div>
              </Card>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function Customers() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  React.useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 500);
    return () => clearTimeout(timer);
  }, [search]);

  const { data: customers, isLoading } = useListCustomers({ search: debouncedSearch || undefined });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">الزبائن</h1>
        <Button className="gap-2">
          <Plus className="w-5 h-5" />
          إضافة زبون
        </Button>
      </div>

      <div className="relative max-w-md w-full">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input 
          placeholder="ابحث بالاسم أو رقم الهاتف..." 
          className="pr-9 bg-card"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center gap-4">
                  <Skeleton className="h-12 w-12 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-32" />
                    <Skeleton className="h-4 w-24" />
                  </div>
                </div>
                <div className="flex justify-between">
                  <Skeleton className="h-10 w-20" />
                  <Skeleton className="h-10 w-24" />
                </div>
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
              transition={{ delay: i * 0.05 }}
            >
              <Card className="hover:border-primary/50 transition-colors cursor-pointer hover:shadow-md" onClick={() => setSelectedCustomer(customer)}>
                <CardContent className="p-6">
                  <div className="flex items-start gap-4 mb-6">
                    <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-lg shrink-0">
                      {customer.name.substring(0, 1)}
                    </div>
                    <div className="overflow-hidden">
                      <h3 className="font-bold text-lg truncate" title={customer.name}>{customer.name}</h3>
                      <div className="flex items-center gap-1.5 text-sm text-muted-foreground mt-1">
                        <Phone className="w-3.5 h-3.5" />
                        <span dir="ltr" className="text-right">{customer.phone || "لا يوجد رقم"}</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-2 gap-2 p-3 bg-muted/30 rounded-lg">
                    <div className="text-center border-l border-border">
                      <div className="text-xs text-muted-foreground mb-1">الطلبيات</div>
                      <div className="font-bold text-primary flex items-center justify-center gap-1.5">
                        <Package className="w-4 h-4" />
                        {customer.totalOrders || 0}
                      </div>
                    </div>
                    <div className="text-center">
                      <div className="text-xs text-muted-foreground mb-1">إجمالي الدفع</div>
                      <div className="font-bold flex items-center justify-center gap-1.5">
                        <Coins className="w-4 h-4 text-emerald-500" />
                        {customer.totalSpent ? formatCurrency(customer.totalSpent) : "0"}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))
        )}
      </div>

      <CustomerDetails 
        customerId={selectedCustomer?.id || null} 
        open={!!selectedCustomer} 
        onOpenChange={(open) => !open && setSelectedCustomer(null)} 
      />
    </div>
  );
}