import React from "react";
import { 
  useGetDailyReport, 
  useGetStatusBreakdown, 
  useGetTopCustomers 
} from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { useCurrency } from "@/lib/currency";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";

const COLORS = ['#eab308', '#3b82f6', '#10b981', '#64748b'];
const STATUS_NAMES = ['معلقة', 'قيد التنفيذ', 'جاهزة', 'تم التسليم'];

export default function Reports() {
  const { formatCurrency } = useCurrency();
  const { data: dailyReport, isLoading: isDailyLoading } = useGetDailyReport({ days: 14 });
  const { data: statusBreakdown, isLoading: isStatusLoading } = useGetStatusBreakdown();
  const { data: topCustomers, isLoading: isCustomersLoading } = useGetTopCustomers({ limit: 5 });

  const pieData = React.useMemo(() => {
    if (!statusBreakdown) return [];
    return [
      { name: STATUS_NAMES[0], value: statusBreakdown.pending },
      { name: STATUS_NAMES[1], value: statusBreakdown.inProgress },
      { name: STATUS_NAMES[2], value: statusBreakdown.ready },
      { name: STATUS_NAMES[3], value: statusBreakdown.delivered },
    ].filter(item => item.value > 0);
  }, [statusBreakdown]);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-card border shadow-lg p-3 rounded-lg" dir="rtl">
          <p className="font-bold border-b pb-1 mb-2">{label}</p>
          {payload.map((entry: any, index: number) => (
            <p key={`item-${index}`} className="text-sm flex justify-between gap-4 py-1" style={{ color: entry.color }}>
              <span>{entry.name}:</span>
              <span className="font-bold">
                {entry.dataKey === 'revenue' ? formatCurrency(entry.value) : entry.value}
              </span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">التقارير والإحصائيات</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>الدخل والطلبيات (آخر 14 يوم)</CardTitle>
            <CardDescription>نظرة عامة على الأداء المالي وعدد الطلبيات اليومية</CardDescription>
          </CardHeader>
          <CardContent>
            {isDailyLoading ? (
              <Skeleton className="w-full h-[300px]" />
            ) : dailyReport?.length === 0 ? (
              <div className="flex items-center justify-center h-[300px] text-muted-foreground border-2 border-dashed rounded-lg">
                لا توجد بيانات كافية لعرض الرسم البياني
              </div>
            ) : (
              <div className="h-[300px] w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailyReport}
                    margin={{ top: 20, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="date" 
                      tickFormatter={(value) => {
                        const date = new Date(value);
                        return `${date.getDate()}/${date.getMonth() + 1}`;
                      }}
                      tick={{ fill: 'hsl(var(--muted-foreground))' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis 
                      yAxisId="left" 
                      orientation="left" 
                      tick={{ fill: 'hsl(var(--muted-foreground))' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(value) => `${value >= 1000 ? (value/1000).toFixed(1) + 'k' : value}`}
                    />
                    <YAxis 
                      yAxisId="right" 
                      orientation="right" 
                      tick={{ fill: 'hsl(var(--muted-foreground))' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar yAxisId="left" dataKey="revenue" name="الدخل" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="newOrders" name="الطلبيات الجديدة" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>توزيع حالات الطلبيات</CardTitle>
            <CardDescription>الطلبيات الحالية في النظام</CardDescription>
          </CardHeader>
          <CardContent>
            {isStatusLoading ? (
              <Skeleton className="w-full h-[300px] rounded-full" />
            ) : pieData.length === 0 ? (
              <div className="flex items-center justify-center h-[300px] text-muted-foreground border-2 border-dashed rounded-lg">
                لا توجد طلبيات
              </div>
            ) : (
              <div className="h-[250px] w-full relative" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={90}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      formatter={(value, name) => [value, name]}
                      contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                
                {/* Custom Legend */}
                <div className="grid grid-cols-2 gap-2 mt-4" dir="rtl">
                  {pieData.map((entry, index) => (
                    <div key={`legend-${index}`} className="flex items-center gap-2 text-sm">
                      <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                      <span className="text-muted-foreground">{entry.name}:</span>
                      <span className="font-bold">{entry.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>أفضل الزبائن</CardTitle>
          <CardDescription>الزبائن الأكثر تعاملاً ودفعاً</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-muted/50">
                <tr>
                  <th className="p-4 font-medium text-muted-foreground">ترتيب</th>
                  <th className="p-4 font-medium text-muted-foreground">اسم الزبون</th>
                  <th className="p-4 font-medium text-muted-foreground">عدد الطلبيات</th>
                  <th className="p-4 font-medium text-muted-foreground">إجمالي المدفوعات</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {isCustomersLoading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i}>
                      <td className="p-4"><Skeleton className="h-5 w-8" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-32" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-16" /></td>
                      <td className="p-4"><Skeleton className="h-5 w-24" /></td>
                    </tr>
                  ))
                ) : topCustomers?.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-muted-foreground">
                      لا توجد بيانات للزبائن
                    </td>
                  </tr>
                ) : (
                  topCustomers?.map((customer, i) => (
                    <motion.tr 
                      key={customer.customerId}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.1 }}
                      className="hover:bg-muted/30 transition-colors"
                    >
                      <td className="p-4">
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold
                          ${i === 0 ? 'bg-amber-100 text-amber-700' : 
                            i === 1 ? 'bg-slate-200 text-slate-700' : 
                            i === 2 ? 'bg-amber-700/20 text-amber-900' : 
                            'bg-muted text-muted-foreground'}`}
                        >
                          {i + 1}
                        </div>
                      </td>
                      <td className="p-4 font-bold">{customer.customerName}</td>
                      <td className="p-4">{customer.totalOrders} طلبيات</td>
                      <td className="p-4 font-medium text-emerald-600">{formatCurrency(customer.totalSpent)}</td>
                    </motion.tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}