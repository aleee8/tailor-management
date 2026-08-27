import React, { useState, useRef, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useListCustomers, useCreateCustomer } from "@workspace/api-client-react";
import { getStoredToken } from "@/lib/auth";
import { useCurrency } from "@/lib/currency";
import { formatDate } from "@/lib/utils";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Loader2, Plus, Scissors, User, CalendarDays, Pencil, Trash2,
  ChevronDown, ChevronUp, Ruler, Search, Phone, Printer,
} from "lucide-react";
import { printTafseelOrder } from "@/components/print-label";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiUrl } from "@/lib/api-base";

// ── Types ─────────────────────────────────────────────────────────────────────
type Measurements = {
  chest?: string; shoulder?: string; waist?: string; hip?: string;
  length?: string; sleeve?: string; neck?: string; inseam?: string;
  thigh?: string; extra?: string;
};

type TafseelOrder = {
  id: number; customerId?: number | null; customerName?: string | null;
  type: string; quantity: number; deadline?: string | null;
  measurements?: Measurements; status: string;
  price: number; paidAmount: number; notes?: string | null; createdAt: string;
};

const STATUS_ARABIC: Record<string, string> = {
  pending: "قيد الانتظار", in_progress: "قيد العمل",
  ready: "جاهز", delivered: "تم التسليم",
};
const STATUS_COLORS: Record<string, string> = {
  pending: "border-amber-400 text-amber-700 bg-amber-50",
  in_progress: "border-blue-400 text-blue-700 bg-blue-50",
  ready: "border-emerald-400 text-emerald-700 bg-emerald-50",
  delivered: "border-gray-400 text-gray-600 bg-gray-50",
};
const STATUS_SOFT: Record<string, string> = {
  pending: "bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300",
  in_progress: "bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/40 dark:text-blue-300",
  ready: "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300",
  delivered: "bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-800/40 dark:text-gray-300",
};
const STATUSES = ["pending", "in_progress", "ready", "delivered"];

const MEASUREMENT_LABELS: { key: keyof Measurements; label: string }[] = [
  { key: "chest",    label: "الصدر" },
  { key: "shoulder", label: "الكتف" },
  { key: "waist",    label: "الخصر" },
  { key: "hip",      label: "الورك" },
  { key: "length",   label: "الطول" },
  { key: "sleeve",   label: "الكم" },
  { key: "neck",     label: "الرقبة" },
  { key: "inseam",   label: "الداخل" },
  { key: "thigh",    label: "الفخذ" },
  { key: "extra",    label: "ملاحظة قياسات" },
];

const TYPE_SUGGESTIONS = ["بدلة", "قميص", "بنطال", "جاكيت", "عباءة", "فستان", "تنورة", "جلابية", "شورت", "سترة"];

// ── API helpers ───────────────────────────────────────────────────────────────
function authHeaders() {
  const t = getStoredToken();
  return { "Content-Type": "application/json", ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

const API = {
  list:   (): Promise<TafseelOrder[]> =>
    fetch(apiUrl("/api/tafseel"), { headers: authHeaders() }).then(r => r.json()),
  create: (body: object): Promise<TafseelOrder> =>
    fetch(apiUrl("/api/tafseel"), { method: "POST", headers: authHeaders(), body: JSON.stringify(body) }).then(r => r.json()),
  update: (id: number, body: object): Promise<TafseelOrder> =>
    fetch(apiUrl(`/api/tafseel/${id}`), { method: "PATCH", headers: authHeaders(), body: JSON.stringify(body) }).then(r => r.json()),
  remove: (id: number): Promise<void> =>
    fetch(apiUrl(`/api/tafseel/${id}`), { method: "DELETE", headers: authHeaders() }).then(() => undefined),
};

const QUERY_KEY = ["tafseel"];

// ── Form state ────────────────────────────────────────────────────────────────
type FormState = {
  customerQuery: string;    // what the user typed
  customerId: string;       // "" = new customer, otherwise existing id
  newCustomerPhone: string; // phone only shown when creating new customer
  type: string;
  quantity: string;
  deadline: string;
  price: string;
  paidAmount: string;
  notes: string;
  status: string;
  measurements: Measurements;
};

function emptyForm(): FormState {
  return {
    customerQuery: "", customerId: "", newCustomerPhone: "",
    type: "", quantity: "1", deadline: "",
    price: "", paidAmount: "", notes: "", status: "pending",
    measurements: {},
  };
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function Tafseel() {
  const queryClient = useQueryClient();
  const { formatCurrency } = useCurrency();

  const { data: orders = [], isLoading } = useQuery<TafseelOrder[]>({
    queryKey: QUERY_KEY,
    queryFn: API.list,
    refetchInterval: 30_000,
  });

  const { data: customers = [] } = useListCustomers({}, { query: { staleTime: 60_000 } as any });
  const createCustomer = useCreateCustomer();

  const createMut = useMutation({
    mutationFn: API.create,
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success("تمت إضافة طلبية التفصيل");
      setDialogOpen(false);
    },
    onError: () => toast.error("حدث خطأ عند الحفظ"),
  });
  const updateMut = useMutation({
    mutationFn: ({ id, body }: { id: number; body: object }) => API.update(id, body),
    onSuccess: () => {
      queryClient.invalidateQueries();
      toast.success("تم التحديث");
      setDialogOpen(false);
      setEditingId(null);
    },
    onError: () => toast.error("حدث خطأ عند التحديث"),
  });
  const deleteMut = useMutation({
    mutationFn: API.remove,
    onSuccess: () => { queryClient.invalidateQueries(); toast.success("تم الحذف"); },
    onError: () => toast.error("حدث خطأ عند الحذف"),
  });

  const [dialogOpen, setDialogOpen]       = useState(false);
  const [editingId, setEditingId]         = useState<number | null>(null);
  const [form, setForm]                   = useState<FormState>(emptyForm());
  const [expandedId, setExpandedId]       = useState<number | null>(null);
  const [filterStatus, setFilterStatus]   = useState<string>("all");
  const [search, setSearch]               = useState("");
  const [customerDropOpen, setCustomerDropOpen] = useState(false);
  const customerInputRef = useRef<HTMLInputElement>(null);

  // Derived: is this a new (not-yet-existing) customer?
  const isNewCustomer = form.customerQuery.trim() !== "" && form.customerId === "";

  // Filtered customer suggestions for the dropdown
  const customerSuggestions = customers.filter(c =>
    c.name.toLowerCase().includes(form.customerQuery.toLowerCase())
  );

  function openNew() {
    setEditingId(null);
    setForm(emptyForm());
    setDialogOpen(true);
  }

  function openEdit(o: TafseelOrder) {
    setEditingId(o.id);
    setForm({
      customerQuery: o.customerName ?? "",
      customerId: o.customerId ? String(o.customerId) : "",
      newCustomerPhone: "",
      type: o.type,
      quantity: String(o.quantity),
      deadline: o.deadline ?? "",
      price: o.price ? String(o.price) : "",
      paidAmount: o.paidAmount ? String(o.paidAmount) : "",
      notes: o.notes ?? "",
      status: o.status,
      measurements: o.measurements ?? {},
    });
    setDialogOpen(true);
  }

  function setMeasure(key: keyof Measurements, val: string) {
    setForm(f => ({ ...f, measurements: { ...f.measurements, [key]: val } }));
  }

  function doCreate(customerId?: number) {
    const body = {
      customerId: customerId ?? (form.customerId ? parseInt(form.customerId) : null),
      type: form.type.trim(),
      quantity: parseInt(form.quantity) || 1,
      deadline: form.deadline || null,
      price: parseFloat(form.price) || 0,
      paidAmount: parseFloat(form.paidAmount) || 0,
      notes: form.notes || null,
      status: form.status,
      measurements: form.measurements,
    };
    createMut.mutate(body);
  }

  function doUpdate() {
    const body = {
      customerId: form.customerId ? parseInt(form.customerId) : null,
      customerName: form.customerId ? undefined : (form.customerQuery.trim() || null),
      type: form.type.trim(),
      quantity: parseInt(form.quantity) || 1,
      deadline: form.deadline || null,
      price: parseFloat(form.price) || 0,
      paidAmount: parseFloat(form.paidAmount) || 0,
      notes: form.notes || null,
      status: form.status,
      measurements: form.measurements,
    };
    updateMut.mutate({ id: editingId!, body });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.type.trim()) { toast.error("يرجى إدخال النوع"); return; }

    if (editingId != null) {
      // If editing and customerQuery changed to a new name, create customer first
      if (isNewCustomer) {
        createCustomer.mutate(
          { data: { name: form.customerQuery.trim(), phone: form.newCustomerPhone.trim() || undefined } },
          {
            onSuccess: (c) => {
              queryClient.invalidateQueries();
              setForm(f => ({ ...f, customerId: String(c.id), newCustomerPhone: "" }));
              updateMut.mutate({
                id: editingId!,
                body: {
                  customerId: c.id,
                  type: form.type.trim(),
                  quantity: parseInt(form.quantity) || 1,
                  deadline: form.deadline || null,
                  price: parseFloat(form.price) || 0,
                  paidAmount: parseFloat(form.paidAmount) || 0,
                  notes: form.notes || null,
                  status: form.status,
                  measurements: form.measurements,
                },
              });
            },
            onError: () => toast.error("حدث خطأ أثناء إضافة الزبون"),
          }
        );
        return;
      }
      doUpdate();
      return;
    }

    // Creating new order
    if (isNewCustomer) {
      createCustomer.mutate(
        { data: { name: form.customerQuery.trim(), phone: form.newCustomerPhone.trim() || undefined } },
        {
          onSuccess: (c) => {
            toast.success(`تمت إضافة الزبون "${c.name}"`);
            queryClient.invalidateQueries();
            doCreate(c.id);
          },
          onError: () => toast.error("حدث خطأ أثناء إضافة الزبون"),
        }
      );
      return;
    }
    doCreate();
  }

  const isPending = createMut.isPending || updateMut.isPending || createCustomer.isPending;

  // Search + status filter
  const searchLower = search.trim().toLowerCase();
  const filtered = orders.filter(o => {
    if (filterStatus !== "all" && o.status !== filterStatus) return false;
    if (!searchLower) return true;
    return (
      (o.customerName ?? "").toLowerCase().includes(searchLower) ||
      o.type.toLowerCase().includes(searchLower) ||
      (o.notes ?? "").toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-4" dir="rtl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Scissors className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-bold">التفصيل</h1>
          <Badge variant="secondary">{orders.length}</Badge>
        </div>
        <Button className="gap-1.5" onClick={openNew}>
          <Plus className="w-4 h-4" />طلبية جديدة
        </Button>
      </div>

      {/* Search bar */}
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
        <Input
          className="pr-9"
          placeholder="بحث بالاسم أو النوع أو الملاحظات…"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Status filter */}
      <div className="flex gap-2 flex-wrap">
        {["all", ...STATUSES].map(s => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium border-0 shadow-none transition-colors ${
              filterStatus === s
                ? "bg-primary text-primary-foreground"
                : s === "all"
                  ? "bg-muted text-muted-foreground hover:bg-muted/70"
                  : STATUS_SOFT[s]
            }`}
          >
            {s === "all" ? "الكل" : STATUS_ARABIC[s]}
            {s !== "all" && (
              <span className="mr-1 opacity-70">({orders.filter(o => o.status === s).length})</span>
            )}
          </button>
        ))}
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      )}

      {/* Empty */}
      {!isLoading && filtered.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {search ? `لا توجد نتائج لـ "${search}"` : "لا توجد طلبيات تفصيل بعد"}
          </CardContent>
        </Card>
      )}

      {/* Cards */}
      {filtered.map(order => {
        const expanded = expandedId === order.id;
        const remaining = order.price - order.paidAmount;
        const hasMeasurements = order.measurements && Object.values(order.measurements).some(v => v);
        return (
          <Card key={order.id} className="rounded-2xl border-border/60 shadow-sm hover:shadow-md transition-shadow">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold shrink-0">
                  {(order.customerName || "؟").charAt(0)}
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-base truncate">{order.customerName || "— زبون غير محدد"}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                    <span className="font-semibold text-foreground">{order.type}</span>
                    <span>{order.quantity} قطعة</span>
                    {order.deadline && (
                      <span className="flex items-center gap-1">
                        <CalendarDays className="w-3 h-3" />{formatDate(order.deadline)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-amber-600 dark:text-amber-400 font-bold">{formatCurrency(order.price)}</span>
                    {remaining > 0
                      ? <span className="text-rose-500 text-xs">متبقي: {formatCurrency(remaining)}</span>
                      : order.price > 0 && <span className="text-emerald-600 text-xs">✓ مدفوع</span>
                    }
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <Badge variant="outline" className={STATUS_COLORS[order.status]}>
                    {STATUS_ARABIC[order.status]}
                  </Badge>
                  <div className="flex gap-1">
                    <button
                      className="p-1.5 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                      title="طباعة"
                      onClick={() => printTafseelOrder(order)}
                    ><Printer className="w-3.5 h-3.5" /></button>
                    <button
                      className="p-1.5 rounded-full text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                      onClick={() => openEdit(order)}
                    ><Pencil className="w-3.5 h-3.5" /></button>
                    <button
                      className="p-1.5 rounded-full text-muted-foreground hover:text-rose-600 hover:bg-rose-500/10 transition-colors"
                      onClick={() => { if (confirm("حذف هذه الطلبية؟")) deleteMut.mutate(order.id); }}
                    ><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
              </div>

              {/* Status buttons */}
              <div className="flex gap-1.5 flex-wrap pt-1">
                {STATUSES.filter(s => s !== order.status).map(s => (
                  <Button
                    key={s} size="sm" variant="ghost"
                    className={`h-7 text-xs px-2.5 rounded-xl border-0 shadow-none ${STATUS_SOFT[s]}`}
                    disabled={updateMut.isPending}
                    onClick={() => updateMut.mutate({ id: order.id, body: { status: s } })}
                  >
                    {STATUS_ARABIC[s]}
                  </Button>
                ))}
              </div>

              {/* Measurements toggle */}
              {hasMeasurements && (
                <>
                  <button
                    className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground pt-1"
                    onClick={() => setExpandedId(expanded ? null : order.id)}
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    {expanded ? "إخفاء القياسات" : "عرض القياسات"}
                    {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {expanded && (
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-xl p-3 bg-muted/30 text-sm">
                      {MEASUREMENT_LABELS.map(({ key, label }) => {
                        const val = order.measurements?.[key];
                        if (!val) return null;
                        return (
                          <div key={key} className="flex items-center justify-between gap-2">
                            <span className="text-muted-foreground text-xs">{label}</span>
                            <span className="font-mono font-semibold">{val}</span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {order.notes && (
                <p className="text-xs text-muted-foreground border-t pt-2 mt-1">{order.notes}</p>
              )}
            </CardContent>
          </Card>
        );
      })}

      {/* Create / Edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={v => { if (!v) { setDialogOpen(false); setEditingId(null); } }}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="bg-primary/10 rounded-full p-1.5 flex items-center justify-center">
                <Scissors className="w-4 h-4 text-primary" />
              </span>
              {editingId ? "تعديل طلبية تفصيل" : "طلبية تفصيل جديدة"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={handleSubmit} className="space-y-4 pt-1">

            {/* ── Customer with inline-create ─────────────────────────── */}
            <div className="space-y-1.5">
              <Label>الزبون</Label>
              <div className="relative">
                <User className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                <Input
                  ref={customerInputRef}
                  className="pr-9"
                  placeholder="ابحث أو أدخل اسم زبون جديد…"
                  value={form.customerQuery}
                  autoComplete="off"
                  onChange={e => {
                    setForm(f => ({ ...f, customerQuery: e.target.value, customerId: "" }));
                    setCustomerDropOpen(true);
                  }}
                  onFocus={() => setCustomerDropOpen(true)}
                />
                {customerDropOpen && form.customerQuery.trim() !== "" && (
                  <div className="absolute z-50 mt-1 w-full rounded-md border bg-popover shadow-md">
                    {customerSuggestions.length === 0 && (
                      <p className="text-xs text-muted-foreground px-3 py-2">لا يوجد زبون بهذا الاسم</p>
                    )}
                    {customerSuggestions.slice(0, 6).map(c => (
                      <button
                        type="button"
                        key={c.id}
                        className="w-full text-right px-3 py-2 text-sm hover:bg-accent flex items-center gap-2"
                        onClick={() => {
                          setForm(f => ({ ...f, customerQuery: c.name, customerId: String(c.id), newCustomerPhone: "" }));
                          setCustomerDropOpen(false);
                        }}
                      >
                        <User className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                        <span>{c.name}</span>
                        {c.phone && <span className="text-xs text-muted-foreground mr-auto">{c.phone}</span>}
                      </button>
                    ))}
                    {/* "Add as new" option */}
                    {form.customerQuery.trim() !== "" && !customerSuggestions.some(c => c.name === form.customerQuery.trim()) && (
                      <button
                        type="button"
                        className="w-full text-right px-3 py-2 text-sm text-primary hover:bg-accent flex items-center gap-1.5 border-t"
                        onClick={() => {
                          setForm(f => ({ ...f, customerId: "" }));
                          setCustomerDropOpen(false);
                          customerInputRef.current?.blur();
                        }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        إضافة "{form.customerQuery.trim()}" كزبون جديد
                      </button>
                    )}
                  </div>
                )}
              </div>
              {isNewCustomer && !customerDropOpen && (
                <p className="text-xs text-primary flex items-center gap-1">
                  <Plus className="w-3 h-3" />
                  سيتم إضافة "{form.customerQuery.trim()}" كزبون جديد عند الحفظ
                </p>
              )}
            </div>

            {/* Phone — only shown for new customer */}
            {isNewCustomer && (
              <div className="border border-primary/20 bg-primary/5 rounded-lg p-3 space-y-1.5">
                <Label className="text-primary text-xs font-semibold flex items-center gap-1">
                  <Phone className="w-3 h-3" />رقم هاتف الزبون الجديد
                </Label>
                <Input
                  dir="ltr"
                  type="tel"
                  placeholder="05xxxxxxxx"
                  value={form.newCustomerPhone}
                  onChange={e => setForm(f => ({ ...f, newCustomerPhone: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">اختياري — يمكن إضافته لاحقاً من صفحة الزبائن</p>
              </div>
            )}

            {/* Type + Quantity */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>النوع <span className="text-rose-500">*</span></Label>
                <Input
                  required
                  list="type-suggestions"
                  placeholder="بدلة، قميص، بنطال…"
                  value={form.type}
                  onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                />
                <datalist id="type-suggestions">
                  {TYPE_SUGGESTIONS.map(t => <option key={t} value={t} />)}
                </datalist>
              </div>
              <div className="space-y-1.5">
                <Label>العدد</Label>
                <Input
                  type="number" min="1"
                  value={form.quantity}
                  onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                />
              </div>
            </div>

            {/* Deadline + Status */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>الموعد</Label>
                <Input
                  type="date"
                  value={form.deadline}
                  onChange={e => setForm(f => ({ ...f, deadline: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>الحالة</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUSES.map(s => <SelectItem key={s} value={s}>{STATUS_ARABIC[s]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Price + Paid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>السعر</Label>
                <Input
                  type="number" min="0" step="0.01" placeholder="0"
                  value={form.price}
                  onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <Label>المدفوع</Label>
                <Input
                  type="number" min="0" step="0.01" placeholder="0"
                  value={form.paidAmount}
                  onChange={e => setForm(f => ({ ...f, paidAmount: e.target.value }))}
                />
              </div>
            </div>

            {/* Measurements */}
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5" />القياسات (سم)
              </Label>
              <div className="grid grid-cols-2 gap-2">
                {MEASUREMENT_LABELS.map(({ key, label }) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs text-muted-foreground">{label}</label>
                    <Input
                      className="h-8 text-sm"
                      placeholder="—"
                      value={form.measurements[key] ?? ""}
                      onChange={e => setMeasure(key, e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Notes */}
            <div className="space-y-1.5">
              <Label>ملاحظات</Label>
              <Textarea
                rows={2}
                placeholder="أي تفاصيل إضافية…"
                value={form.notes}
                onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              />
            </div>

            <div className="flex gap-2 pt-1">
              <Button type="submit" className="flex-1 rounded-xl bg-gradient-to-l from-primary to-primary/85 border-0 shadow-md shadow-primary/20" disabled={isPending}>
                {isPending && <Loader2 className="w-4 h-4 animate-spin ml-2" />}
                {editingId ? "حفظ التعديلات" : "إضافة الطلبية"}
              </Button>
              <Button type="button" variant="outline" className="rounded-xl"
                onClick={() => { setDialogOpen(false); setEditingId(null); }}>
                إلغاء
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
