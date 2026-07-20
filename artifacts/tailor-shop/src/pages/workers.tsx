import React, { useState, useEffect } from "react";
import {
  useListWorkers,
  useGetWorkerStats,
  useUpdateWorker,
  useCreateWorker,
  useDeleteWorker,
  useListWorkerHours,
  useCreateWorkerHours,
  useDeleteWorkerHours,
  Worker,
} from "@workspace/api-client-react";
import { getListWorkersQueryKey, getListWorkerHoursQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import {
  HardHat, Plus, Scissors, CheckCircle2, Pencil, Clock, Trash2, ChevronDown, ChevronUp, Barcode,
} from "lucide-react";
import { printWorkerBadge, workerBarcode } from "@/components/print-label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { formatDate } from "@/lib/utils";
import { useCurrency } from "@/lib/currency";

const SPECIALTIES = ["خياط عام", "تفصيل رجالي", "تفصيل نسائي", "تطريز", "كوي", "قصاص"];

// ─── Edit / Add Worker Dialog ───────────────────────────────────────────────
function WorkerFormDialog({
  worker, open, onOpenChange,
}: { worker: Worker | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const queryClient = useQueryClient();
  const updateWorker = useUpdateWorker();
  const createWorker = useCreateWorker();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [active, setActive] = useState(true);
  const [hourlyRate, setHourlyRate] = useState("");

  useEffect(() => {
    if (worker) {
      setName(worker.name);
      setPhone(worker.phone || "");
      setSpecialty(worker.specialty || "");
      setActive(worker.active);
      setHourlyRate(worker.hourlyRate != null ? String(worker.hourlyRate) : "");
    } else {
      setName(""); setPhone(""); setSpecialty(""); setActive(true); setHourlyRate("");
    }
  }, [worker, open]);

  const isPending = updateWorker.isPending || createWorker.isPending;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { toast.error("يرجى إدخال اسم العامل"); return; }

    const data = {
      name: name.trim(),
      phone: phone.trim() || undefined,
      specialty: specialty.trim() || undefined,
      active,
      hourlyRate: hourlyRate ? parseFloat(hourlyRate) : undefined,
    };

    if (worker) {
      updateWorker.mutate(
        { id: worker.id, data },
        {
          onSuccess: () => {
            toast.success("تم تحديث بيانات العامل");
            queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
            onOpenChange(false);
          },
          onError: () => toast.error("حدث خطأ أثناء تحديث العامل"),
        }
      );
    } else {
      createWorker.mutate(
        { data: { ...data, active: true } },
        {
          onSuccess: () => {
            toast.success("تمت إضافة العامل بنجاح");
            queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
            onOpenChange(false);
          },
          onError: () => toast.error("حدث خطأ أثناء إضافة العامل"),
        }
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" dir="rtl">
        <DialogHeader>
          <DialogTitle>{worker ? "تعديل بيانات العامل" : "إضافة عامل جديد"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>الاسم <span className="text-destructive">*</span></Label>
            <Input value={name} onChange={e => setName(e.target.value)} placeholder="اسم العامل" required autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label>رقم الهاتف</Label>
            <Input dir="ltr" value={phone} onChange={e => setPhone(e.target.value)} placeholder="05xxxxxxxx" type="tel" />
          </div>
          <div className="space-y-1.5">
            <Label>التخصص</Label>
            <Select value={specialty} onValueChange={setSpecialty}>
              <SelectTrigger>
                <SelectValue placeholder="اختر التخصص..." />
              </SelectTrigger>
              <SelectContent>
                {SPECIALTIES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label>أجر الساعة ($) — الافتراضي</Label>
            <Input
              type="text" inputMode="decimal"
              value={hourlyRate}
              onChange={e => setHourlyRate(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="مثال: 15"
            />
          </div>
          {worker && (
            <div className="flex items-center gap-3 p-3 bg-muted/40 rounded-lg">
              <Label className="flex-1">الحالة</Label>
              <button
                type="button"
                onClick={() => setActive(v => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none ${active ? "bg-emerald-500" : "bg-muted-foreground/30"}`}
              >
                <span className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${active ? "translate-x-1" : "-translate-x-5"}`} />
              </button>
              <span className={`text-sm font-medium ${active ? "text-emerald-600" : "text-muted-foreground"}`}>
                {active ? "نشط" : "غير نشط"}
              </span>
            </div>
          )}
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? "جاري الحفظ..." : "حفظ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Log Hours Dialog ────────────────────────────────────────────────────────
function LogHoursDialog({
  worker, open, onOpenChange,
}: { worker: Worker | null; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { formatCurrency } = useCurrency();
  const queryClient = useQueryClient();
  const createHours = useCreateWorkerHours();

  const todayStr = new Date().toISOString().split("T")[0];
  const [date, setDate] = useState(todayStr);
  const [fromTime, setFromTime] = useState("08:00");
  const [toTime, setToTime] = useState("14:00");
  const [rate, setRate] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (open) {
      setDate(todayStr);
      setFromTime("08:00");
      setToTime("14:00");
      setRate(worker?.hourlyRate != null ? String(worker.hourlyRate) : "");
      setNotes("");
    }
  }, [open, worker]);

  // Calculate hours and amount — supports overnight shifts (e.g. 22:00 → 06:00)
  const calcHours = () => {
    const [fh, fm] = fromTime.split(":").map(Number);
    const [th, tm] = toTime.split(":").map(Number);
    let diff = (th * 60 + tm) - (fh * 60 + fm);
    if (diff <= 0) diff += 24 * 60; // overnight shift
    return diff / 60;
  };
  const hoursWorked = calcHours();
  const rateNum = parseFloat(rate) || 0;
  const amount = hoursWorked * rateNum;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!worker) return;
    if (!fromTime || !toTime) { toast.error("يرجى تحديد وقت البداية والانتهاء"); return; }
    if (rateNum <= 0) { toast.error("يرجى إدخال أجر الساعة"); return; }

    createHours.mutate(
      { data: { workerId: worker.id, date, fromTime, toTime, hourlyRate: rateNum, notes: notes || undefined } },
      {
        onSuccess: () => {
          toast.success(`تم تسجيل ${hoursWorked.toFixed(1)} ساعة بمبلغ ${formatCurrency(amount)}`);
          queryClient.invalidateQueries({ queryKey: getListWorkerHoursQueryKey() });
          onOpenChange(false);
        },
        onError: () => toast.error("حدث خطأ أثناء تسجيل الساعات"),
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" dir="rtl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-primary" />
            تسجيل ساعات عمل — {worker?.name}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSave} className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <Label>التاريخ</Label>
            <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>من الساعة</Label>
              <Input type="time" value={fromTime} onChange={e => setFromTime(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>إلى الساعة</Label>
              <Input type="time" value={toTime} onChange={e => setToTime(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>أجر الساعة ($) <span className="text-destructive">*</span></Label>
            <Input
              type="text" inputMode="decimal"
              value={rate}
              onChange={e => setRate(e.target.value.replace(/[^\d.]/g, ""))}
              placeholder="مثال: 15"
            />
          </div>

          {/* Live calculation */}
          {hoursWorked > 0 && rateNum > 0 && (
            <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 text-sm space-y-1">
              <div className="flex justify-between">
                <span className="text-muted-foreground">مدة العمل:</span>
                <span className="font-medium">{hoursWorked.toFixed(2)} ساعة</span>
              </div>
              <div className="flex justify-between border-t pt-1">
                <span className="text-muted-foreground">المبلغ المستحق:</span>
                <span className="font-bold text-primary text-base">{formatCurrency(amount)}</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label>ملاحظات</Label>
            <Textarea
              rows={2}
              placeholder="اختياري..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>إلغاء</Button>
            <Button type="submit" disabled={createHours.isPending}>
              {createHours.isPending ? "جاري الحفظ..." : "تسجيل الساعات"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── Worker Hours History (expandable) ──────────────────────────────────────
function WorkerHoursHistory({ workerId }: { workerId: number }) {
  const { formatCurrency } = useCurrency();
  const queryClient = useQueryClient();
  const deleteHours = useDeleteWorkerHours();
  const { data: entries, isLoading } = useListWorkerHours({ workerId });

  const handleDelete = (id: number) => {
    deleteHours.mutate(
      { id },
      {
        onSuccess: () => {
          toast.success("تم حذف السجل");
          queryClient.invalidateQueries({ queryKey: getListWorkerHoursQueryKey() });
        },
        onError: () => toast.error("حدث خطأ أثناء الحذف"),
      }
    );
  };

  if (isLoading) return <div className="py-3 text-center text-xs text-muted-foreground">جاري التحميل...</div>;
  if (!entries?.length) return <div className="py-3 text-center text-xs text-muted-foreground">لا يوجد سجل ساعات بعد</div>;

  return (
    <div className="space-y-2 mt-2 max-h-64 overflow-y-auto">
      {entries.map(e => (
        <div key={e.id} className="flex items-center justify-between text-xs bg-muted/30 rounded-md px-3 py-2 gap-2">
          <div className="flex-1 min-w-0">
            <div className="font-medium">{e.date}</div>
            <div className="text-muted-foreground">{e.fromTime} ← {e.toTime} · {e.hoursWorked}س</div>
          </div>
          <div className="text-primary font-bold shrink-0">{formatCurrency(e.amount)}</div>
          <button
            className="text-destructive/60 hover:text-destructive transition-colors shrink-0"
            onClick={() => handleDelete(e.id)}
            title="حذف"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Main Page ───────────────────────────────────────────────────────────────
export default function Workers() {
  const { formatCurrency } = useCurrency();
  const { data: workers, isLoading } = useListWorkers();
  const { data: stats } = useGetWorkerStats();
  const queryClient = useQueryClient();
  const deleteWorker = useDeleteWorker();

  const [editingWorker, setEditingWorker] = useState<Worker | null>(null);
  const [showAddDialog, setShowAddDialog] = useState(false);
  const [logHoursWorker, setLogHoursWorker] = useState<Worker | null>(null);
  const [expandedHistory, setExpandedHistory] = useState<number | null>(null);
  const [confirmDeleteWorkerId, setConfirmDeleteWorkerId] = useState<number | null>(null);
  const [barcodeWorker, setBarcodeWorker] = useState<Worker | null>(null);

  const handleDeleteWorker = (workerId: number) => {
    if (confirmDeleteWorkerId !== workerId) { setConfirmDeleteWorkerId(workerId); return; }
    deleteWorker.mutate(
      { id: workerId },
      {
        onSuccess: () => {
          toast.success("تم حذف العامل");
          setConfirmDeleteWorkerId(null);
          queryClient.invalidateQueries({ queryKey: getListWorkersQueryKey() });
        },
        onError: () => toast.error("حدث خطأ أثناء الحذف"),
      }
    );
  };

  const getWorkerStat = (workerId: number) => stats?.find(s => s.workerId === workerId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">العمال</h1>
        <Button className="gap-2" onClick={() => setShowAddDialog(true)}>
          <Plus className="w-5 h-5" />
          إضافة عامل
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 8 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="flex items-center gap-4 mb-4">
                  <Skeleton className="h-12 w-12 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-5 w-24" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                </div>
                <div className="space-y-2 mt-6">
                  <Skeleton className="h-12 w-full" />
                  <Skeleton className="h-12 w-full" />
                </div>
              </CardContent>
            </Card>
          ))
        ) : workers?.length === 0 ? (
          <div className="col-span-full text-center py-12 text-muted-foreground bg-card rounded-xl border border-dashed">
            <HardHat className="w-12 h-12 mx-auto mb-4 opacity-20" />
            لا يوجد عمال مسجلين
          </div>
        ) : (
          workers?.map((worker, i) => {
            const stat = getWorkerStat(worker.id);
            const isExpanded = expandedHistory === worker.id;
            return (
              <motion.div
                key={worker.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card className={`relative overflow-hidden ${!worker.active ? "opacity-70" : ""}`}>
                  <div className={`absolute top-0 left-0 w-1 h-full ${worker.active ? "bg-emerald-500" : "bg-muted-foreground"}`} />
                  <CardContent className="p-5">
                    {/* Header row */}
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div className="bg-secondary/20 text-secondary-foreground p-2.5 rounded-full shrink-0">
                          <HardHat className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="font-bold text-base leading-tight">{worker.name}</h3>
                          <Badge variant="secondary" className="mt-1 font-normal text-xs">
                            {worker.specialty || "خياط عام"}
                          </Badge>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost" size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-primary"
                          onClick={() => setBarcodeWorker(worker)}
                          title="عرض بطاقة الباركود"
                        >
                          <Barcode className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost" size="icon"
                          className="h-7 w-7 text-muted-foreground hover:text-primary"
                          onClick={() => setEditingWorker(worker)}
                          title="تعديل"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <Button
                          variant="ghost" size="icon"
                          className={`h-7 w-7 ${confirmDeleteWorkerId === worker.id ? "text-destructive hover:text-destructive" : "text-muted-foreground hover:text-destructive"}`}
                          onClick={() => handleDeleteWorker(worker.id)}
                          title={confirmDeleteWorkerId === worker.id ? "تأكيد الحذف؟" : "حذف العامل"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                        <Badge variant={worker.active ? "outline" : "secondary"} className={`text-xs ${worker.active ? "text-emerald-600 border-emerald-200 bg-emerald-50" : ""}`}>
                          {worker.active ? "نشط" : "غير نشط"}
                        </Badge>
                      </div>
                    </div>

                    {/* Stats */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded-lg">
                        <div className="flex items-center gap-2 text-muted-foreground text-sm">
                          <Scissors className="w-3.5 h-3.5 text-blue-500" />
                          قيد التنفيذ
                        </div>
                        <span className="font-bold">{stat?.activeOrders ?? worker.currentOrdersCount ?? 0}</span>
                      </div>
                      <div className="flex items-center justify-between p-2.5 bg-muted/40 rounded-lg">
                        <div className="flex items-center gap-2 text-muted-foreground text-sm">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          أنجزت هذا الشهر
                        </div>
                        <span className="font-bold text-emerald-600">{stat?.completedThisMonth ?? 0}</span>
                      </div>
                    </div>

                    {/* Hourly rate badge */}
                    {worker.hourlyRate != null && (
                      <div className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Clock className="w-3 h-3" />
                        أجر الساعة: <span className="font-medium text-foreground">{formatCurrency(Number(worker.hourlyRate))}</span>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="mt-4 pt-3 border-t flex gap-2">
                      <Button
                        variant="outline" size="sm"
                        className="flex-1 gap-1.5 text-xs"
                        onClick={() => setLogHoursWorker(worker)}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        تسجيل ساعات
                      </Button>
                      <Button
                        variant="ghost" size="sm"
                        className="text-xs gap-1 text-muted-foreground"
                        onClick={() => setExpandedHistory(isExpanded ? null : worker.id)}
                      >
                        السجل
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </Button>
                    </div>

                    {/* Expandable hours history */}
                    {isExpanded && <WorkerHoursHistory workerId={worker.id} />}
                  </CardContent>
                </Card>
              </motion.div>
            );
          })
        )}
      </div>

      {/* Edit / Add dialogs */}
      <WorkerFormDialog
        worker={editingWorker}
        open={!!editingWorker}
        onOpenChange={(open) => !open && setEditingWorker(null)}
      />
      <WorkerFormDialog
        worker={null}
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
      />
      <LogHoursDialog
        worker={logHoursWorker}
        open={!!logHoursWorker}
        onOpenChange={(open) => !open && setLogHoursWorker(null)}
      />

      {/* Worker Barcode Preview Dialog */}
      <Dialog open={!!barcodeWorker} onOpenChange={(open) => !open && setBarcodeWorker(null)}>
        <DialogContent className="max-w-sm" dir="rtl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Barcode className="w-5 h-5 text-primary" />
              بطاقة العامل
            </DialogTitle>
          </DialogHeader>

          {barcodeWorker && (() => {
            const code = workerBarcode(barcodeWorker.id);
            return (
              <div className="flex flex-col items-center gap-3 py-4 bg-white rounded-xl border">
                <p className="text-base font-bold text-gray-800">{barcodeWorker.name}</p>
                <p className="text-xs text-gray-500">{barcodeWorker.specialty || "خياط عام"}</p>
                {/* Barcode rendered via CSS font — same font used in print */}
                <div
                  style={{
                    fontFamily: "'Libre Barcode 39 Text', monospace",
                    fontSize: "52pt",
                    lineHeight: 1,
                    letterSpacing: "2px",
                    color: "#000",
                    userSelect: "none",
                  }}
                >
                  *{code}*
                </div>
                <p className="text-sm font-bold tracking-widest text-gray-700" style={{ fontFamily: "monospace" }}>
                  {code}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  امسح هذا الباركود لتسجيل الدخول كعامل
                </p>
              </div>
            );
          })()}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setBarcodeWorker(null)}>إغلاق</Button>
            <Button
              className="gap-2"
              onClick={() => { if (barcodeWorker) printWorkerBadge(barcodeWorker); }}
            >
              <Barcode className="w-4 h-4" />
              طباعة البطاقة
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
