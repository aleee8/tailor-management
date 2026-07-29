import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrencyProvider } from '@/lib/currency';
import { AuthProvider, useAuth } from '@/lib/auth';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { Layout } from '@/components/layout';

import Dashboard  from '@/pages/dashboard';
import Orders     from '@/pages/orders';
import Tafseel    from '@/pages/tafseel';
import Customers  from '@/pages/customers';
import Workers    from '@/pages/workers';
import Payments   from '@/pages/payments';
import Reports    from '@/pages/reports';
import ScanBarcode from '@/pages/scan';
import Login      from '@/pages/login';
import Reception  from '@/pages/reception';
import ReceptionCustomers from '@/pages/reception-customers';
import WorkerDesk from
import WorkerPortal from '@/pages/worker-desk';
import WorkerPortal from '@/pages/worker-portal';

const queryClient = new QueryClient({
  defaultOptions: { queries: { refetchOnWindowFocus: false, staleTime: 5 * 60 * 1000 } },
});

function LoadingScreen() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

/** Redirect logged-in user away from /login */
function LoginRoute() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (!user) return;
    if (user.role === 'admin')     navigate('/');
    else if (user.role === 'reception') navigate('/reception');
    else navigate('/work');
  }, [user, navigate]);
  if (user === undefined) return <LoadingScreen />;
  if (user) return null;
  return <Login />;
}

/** Only admin */
function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (user === undefined) return;
    if (!user)                    { navigate('/login'); return; }
    if (user.role === 'reception') { navigate('/reception'); return; }
    if (user.role === 'worker')    { navigate('/work'); return; }
  }, [user, navigate]);
  if (user === undefined) return <LoadingScreen />;
  if (!user || user.role !== 'admin') return null;
  return <>{children}</>;
}

/** Admin or Reception */
function RequireReception({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (user === undefined) return;
    if (!user)                 { navigate('/login'); return; }
    if (user.role === 'worker') { navigate('/work'); return; }
  }, [user, navigate]);
  if (user === undefined) return <LoadingScreen />;
  if (!user || user.role === 'worker') return null;
  return <>{children}</>;
}

/** Any authenticated user */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (user === undefined) return;
    if (!user) navigate('/login');
  }, [user, navigate]);
  if (user === undefined) return <LoadingScreen />;
  if (!user) return null;
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginRoute} />

      {/* Reception standalone pages */}
      <Route path="/reception">
        <RequireReception>
          <Reception />
        </RequireReception>
      </Route>

      <Route path="/reception/customers">
        <RequireReception>
          <ReceptionCustomers />
        </RequireReception>
      </Route>

      {/* Worker desk standalone page */}
      <Route path="/work">
        <RequireAuth>
          <WorkerDesk />
        </RequireAuth>
      </Route>

      {/* Admin pages inside full Layout */}
      <Route>
        <RequireAdmin>
          <Layout>
            <Switch>
              <Route path="/"         component={Dashboard} />
              <Route path="/orders"   component={Orders} />
              <Route path="/customers" component={Customers} />
              <Route path="/workers"  component={Workers} />
              <Route path="/payments" component={Payments} />
              <Route path="/reports"  component={Reports} />
              <Route path="/scan"     component={ScanBarcode} />
              <Route path="/tafseel" component={Tafseel} />
              <Route path="/worker-portal" component={WorkerPortal} />
              <Route path="/worker-portal" component={WorkerPortal} />
              <Route component={NotFound} />
            </Switch>
          </Layout>
        </RequireAdmin>
      </Route>
    </Switch>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <CurrencyProvider>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <AuthProvider>
              <Router />
            </AuthProvider>
          </WouterRouter>
          <Toaster position="top-center" dir="rtl" />
        </TooltipProvider>
      </CurrencyProvider>
    </QueryClientProvider>
  );
}
