import React from "react";
import { useListWorkers, useGetWorkerStats } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { HardHat, Plus, Scissors, Briefcase, Activity, CheckCircle2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { motion } from "framer-motion";
import { Badge } from "@/components/ui/badge";

export default function Workers() {
  const { data: workers, isLoading } = useListWorkers();
  const { data: stats, isLoading: isStatsLoading } = useGetWorkerStats();

  const getWorkerStat = (workerId: number) => {
    return stats?.find(s => s.workerId === workerId);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h1 className="text-3xl font-bold tracking-tight">العمال</h1>
        <Button className="gap-2">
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
            return (
              <motion.div 
                key={worker.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05 }}
              >
                <Card className={`relative overflow-hidden ${!worker.active ? 'opacity-70' : ''}`}>
                  <div className={`absolute top-0 left-0 w-1 h-full ${worker.active ? 'bg-emerald-500' : 'bg-muted-foreground'}`} />
                  <CardContent className="p-6">
                    <div className="flex justify-between items-start mb-6">
                      <div className="flex items-center gap-3">
                        <div className="bg-secondary/20 text-secondary-foreground p-3 rounded-full shrink-0">
                          <HardHat className="w-6 h-6" />
                        </div>
                        <div>
                          <h3 className="font-bold text-lg">{worker.name}</h3>
                          <Badge variant="secondary" className="mt-1 font-normal bg-secondary/10 hover:bg-secondary/20 text-secondary-foreground text-xs">
                            {worker.specialty || "خياط عام"}
                          </Badge>
                        </div>
                      </div>
                      <Badge variant={worker.active ? "outline" : "secondary"} className={worker.active ? "text-emerald-600 border-emerald-200 bg-emerald-50" : ""}>
                        {worker.active ? "نشط" : "غير نشط"}
                      </Badge>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <Scissors className="w-4 h-4 text-blue-500" />
                          <span className="text-sm">طلبيات قيد التنفيذ</span>
                        </div>
                        <span className="font-bold text-lg">{stat?.activeOrders ?? worker.currentOrdersCount ?? 0}</span>
                      </div>
                      
                      <div className="flex items-center justify-between p-3 bg-muted/40 rounded-lg">
                        <div className="flex items-center gap-2 text-muted-foreground">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                          <span className="text-sm">أنجزت هذا الشهر</span>
                        </div>
                        <span className="font-bold text-lg text-emerald-600">{stat?.completedThisMonth ?? 0}</span>
                      </div>
                    </div>
                    
                    <div className="mt-4 pt-4 border-t flex justify-end">
                      <Button variant="ghost" size="sm" className="text-primary hover:text-primary">
                        سجل الطلبيات
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
}