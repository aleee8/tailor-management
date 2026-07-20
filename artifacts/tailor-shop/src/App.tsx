import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrencyProvider } from '@/lib/currency';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter } from 'wouter';
import { Layout } from '@/components/layout';

import Dashboard from '@/pages/dashboard';
import Orders from '@/pages/orders';
import Customers from '@/pages/customers';
import Workers from '@/pages/workers';
import Payments from '@/pages/payments';
import Reports from '@/pages/reports';
import ScanBarcode from '@/pages/scan';
import WorkerPortal from '@/pages/worker-portal';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 5 * 60 * 1000,
    },
  },
});

function Router() {
  return (
    <Switch>
      {/* بوابة العامل — بدون القائمة الجانبية */}
      <Route path="/worker/:id" component={WorkerPortal} />
      <Route>
        <Layout>
          <Switch>
            <Route path="/" component={Dashboard} />
            <Route path="/orders" component={Orders} />
            <Route path="/customers" component={Customers} />
            <Route path="/workers" component={Workers} />
            <Route path="/payments" component={Payments} />
            <Route path="/reports" component={Reports} />
            <Route path="/scan" component={ScanBarcode} />
            <Route component={NotFound} />
          </Switch>
        </Layout>
      </Route>
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
          <Router />
        </WouterRouter>
        <Toaster position="top-center" dir="rtl" />
      </TooltipProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  );
}

export default App;