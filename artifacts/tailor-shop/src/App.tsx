import React, { useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { CurrencyProvider } from '@/lib/currency';
import { AuthProvider, useAuth } from '@/lib/auth';
import NotFound from '@/pages/not-found';
import { Route, Switch, Router as WouterRouter, useLocation } from 'wouter';
import { Layout } from '@/components/layout';

import Dashboard from '@/pages/dashboard';
import Orders from '@/pages/orders';
import Customers from '@/pages/customers';
import Workers from '@/pages/workers';
import Payments from '@/pages/payments';
import Reports from '@/pages/reports';
import ScanBarcode from '@/pages/scan';
import WorkerPortal from '@/pages/worker-portal';
import Login from '@/pages/login';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, staleTime: 5 * 60 * 1000 },
  },
});

/** Spinner while session is loading */
function LoadingScreen() {
  return <div className="min-h-screen bg-background flex items-center justify-center">
    <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
  </div>;
}

/** Admin-only guard — redirects to /login if not authed, or to worker portal */
function RequireAdmin({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (user === undefined) return;
    if (user === null) { navigate('/login'); return; }
    if (user.role === 'worker') { navigate(`/worker/${user.workerId}`); return; }
  }, [user, navigate]);

  if (user === undefined) return <LoadingScreen />;
  if (!user || user.role !== 'admin') return null;
  return <>{children}</>;
}

/** Any-auth guard — redirects to /login if not authed */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (user === undefined) return;
    if (user === null) { navigate('/login'); return; }
  }, [user, navigate]);

  if (user === undefined) return <LoadingScreen />;
  if (!user) return null;
  return <>{children}</>;
}

/** Login page guard — redirect away if already authenticated */
function LoginRoute() {
  const { user } = useAuth();
  const [, navigate] = useLocation();

  useEffect(() => {
    if (user === undefined) return;
    if (user === null) return;
    if (user.role === 'worker') { navigate(`/worker/${user.workerId}`); return; }
    navigate('/');
  }, [user, navigate]);

  if (user === undefined) return <LoadingScreen />;
  if (user) return null;
  return <Login />;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={LoginRoute} />

      {/* Worker portal — any valid session */}
      <Route path="/worker/:id">
        <RequireAuth>
          <WorkerPortal />
        </RequireAuth>
      </Route>

      {/* Admin pages */}
      <Route>
        <RequireAdmin>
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
        </RequireAdmin>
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

export default App;
