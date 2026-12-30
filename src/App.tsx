import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  PlusCircle,
  Package,
  Users,
  FileText,
  CreditCard,
  BarChart3,
  Settings,
  Crown,
  Shield,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { apiRequest, setOwnerToken, setUserToken } from './api';
import { MayaLogo } from './components/MayaLogo';
import { LoginScreen } from './components/LoginScreen';
import { OwnerLoginScreen } from './components/OwnerLoginScreen';
import { BusinessRegistration } from './components/BusinessRegistration';
import { InvoicePreviewModal } from './components/InvoicePreviewModal';
import { DashboardView } from './components/business/DashboardView';
import { CreateBillView } from './components/business/CreateBillView';
import { CustomersView, ProductsView } from './components/business/ProductsCustomersView';
import { InvoiceHistoryView, PaymentsView, SalesReportsView } from './components/business/InvoicesPaymentsReportsView';
import { UpgradePlanView } from './components/business/UpgradePlanView';
import { OwnerDashboard } from './components/owner/OwnerDashboard';
import type {
  AppView,
  Business,
  Customer,
  Invoice,
  OwnerSettings,
  Product,
  SignatureRecord,
  User,
} from './types';
import type { InvoicePdfPayload } from './utils/pdf';

type Mode = 'loading' | 'login' | 'register' | 'app' | 'owner-login' | 'owner-panel';

export default function App() {
  const [mode, setMode] = useState<Mode>('loading');
  const [view, setView] = useState<AppView>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [appSettings, setAppSettings] = useState<OwnerSettings | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [business, setBusiness] = useState<Business | null>(null);
  const [businessSig, setBusinessSig] = useState<SignatureRecord | null>(null);

  const [stats, setStats] = useState({
    totalSales: 0,
    todaySales: 0,
    totalInvoices: 0,
    paidAmount: 0,
    unpaidAmount: 0,
    totalCustomers: 0,
    totalProducts: 0,
  });
  const [recentInvoices, setRecentInvoices] = useState<Invoice[]>([]);
  const [dailySales, setDailySales] = useState<Array<{ date: string; sales: number; collected: number }>>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);

  const [pdfModal, setPdfModal] = useState<InvoicePdfPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const loadBusinessData = useCallback(async () => {
    try {
      const [dash, prod, cust, inv, sig] = await Promise.all([
        apiRequest('/api/dashboard'),
        apiRequest('/api/products'),
        apiRequest('/api/customers'),
        apiRequest('/api/invoices'),
        apiRequest('/api/signature'),
      ]);
      setStats(dash.stats);
      setRecentInvoices(dash.recentInvoices || []);
      setDailySales(dash.dailySales || []);
      setProducts(prod.products || []);
      setCustomers(cust.customers || []);
      setInvoices(inv.invoices || []);
      setBusinessSig(sig.businessSignature || null);
    } catch {
      // handled gracefully
    }
  }, []);

  useEffect(() => {
    const boot = async () => {
      try {
        const pub = await apiRequest('/api/public/config', {}, 'public');
        setAppSettings(pub.settings || null);
      } catch {
        // ignore
      }
      try {
        const me = await apiRequest('/api/auth/me');
        setUser(me.user);
        setBusiness(me.business);
        if (me.business) {
          setMode('app');
          await loadBusinessData();
        } else {
          setMode('register');
        }
      } catch {
        setMode('login');
      }
    };
    boot();
  }, [loadBusinessData]);

  const handleLoginSuccess = async (token: string, nextUser: User, nextBusiness: Business | null) => {
    setUserToken(token);
    setUser(nextUser);
    setBusiness(nextBusiness);
    if (nextBusiness) {
      setMode('app');
      setView('dashboard');
      await loadBusinessData();
    } else {
      setMode('register');
    }
  };

  const handleBusinessSaved = async (savedBiz: Business) => {
    setBusiness(savedBiz);
    setMode('app');
    setView('dashboard');
    await loadBusinessData();
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUserToken(null);
    setUser(null);
    setBusiness(null);
    setMode('login');
  };

  const handleOwnerLogout = async () => {
    try {
      await apiRequest('/api/owner/logout', { method: 'POST' }, 'owner');
    } catch {
      // ignore
    }
    setOwnerToken(null);
    setMode(business ? 'app' : 'login');
  };

  const handleViewInvoice = async (invoiceId: string) => {
    try {
      const res = await apiRequest(`/api/invoices/${invoiceId}`);
      setPdfModal(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load invoice.');
    }
  };

  const navItems: Array<{ id: AppView; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'new-bill', label: 'Create New Bill', icon: PlusCircle },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'invoices', label: 'Invoice History', icon: FileText },
    { id: 'payments', label: 'Payments', icon: CreditCard },
    { id: 'reports', label: 'Sales Reports', icon: BarChart3 },
    { id: 'settings', label: 'Business Settings', icon: Settings },
    { id: 'upgrade', label: 'Upgrade Plan', icon: Crown },
  ];

  const appName = appSettings?.app_name || 'MAYA BILLING APP';

  if (mode === 'loading') {
    return (
      <div className="min-h-screen bg-[#0057d9] flex flex-col items-center justify-center text-white gap-3">
        <MayaLogo logoData={appSettings?.app_logo_data} size="lg" inverted />
        <p className="font-display font-extrabold text-xl tracking-tight">{appName}</p>
      </div>
    );
  }

  return (
    <>
      {mode === 'login' && (
        <LoginScreen
          settings={appSettings}
          onLoginSuccess={handleLoginSuccess}
          onOpenOwnerLogin={() => setMode('owner-login')}
        />
      )}

      {mode === 'owner-login' && (
        <OwnerLoginScreen
          onSuccess={(token) => {
            if (token) setOwnerToken(token);
            setMode('owner-panel');
          }}
          onBack={() => setMode(business ? 'app' : 'login')}
        />
      )}

      {mode === 'owner-panel' && (
        <OwnerDashboard
          onSettingsUpdated={(s) => setAppSettings(s)}
          onLogout={handleOwnerLogout}
          onBackToApp={() => setMode(business ? 'app' : 'login')}
          onToast={showToast}
        />
      )}

      {mode === 'register' && (
        <BusinessRegistration
          isFirstLogin
          existingBusiness={business}
          onSaved={handleBusinessSaved}
          onToast={showToast}
        />
      )}

      {mode === 'app' && business && (
        <div className="min-h-screen bg-[#f4f7fb] flex">
          {/* Desktop / Mobile Sidebar */}
          <aside
            className={`fixed inset-y-0 left-0 z-40 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform lg:translate-x-0 lg:static ${
              sidebarOpen ? 'translate-x-0' : '-translate-x-full'
            }`}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <MayaLogo logoData={appSettings?.app_logo_data} size="sm" />
                <span className="font-display font-extrabold text-sm text-slate-900 truncate">{appName}</span>
              </div>
              <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = view === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setView(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-colors text-left ${
                      active
                        ? 'bg-[#0057d9] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="p-3 border-t border-slate-100 space-y-1.5">
              <button
                type="button"
                onClick={() => setMode('owner-login')}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#071f4d] hover:bg-[#0d2d6b] text-white text-xs font-semibold"
              >
                <Shield className="w-4 h-4 text-amber-300" />
                Owner Dashboard
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-xl text-slate-600 hover:bg-red-50 hover:text-red-600 text-xs font-semibold"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </aside>

          {sidebarOpen && (
            <div className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden" onClick={() => setSidebarOpen(false)} />
          )}

          {/* Main Workspace */}
          <div className="flex-1 min-w-0 flex flex-col">
            <header className="bg-[#0057d9] text-white px-4 sm:px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-20 shadow-sm">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSidebarOpen(true)}
                  className="lg:hidden p-1.5 rounded-lg hover:bg-white/15"
                  aria-label="Open menu"
                >
                  <Menu className="w-5 h-5" />
                </button>
                <span className="font-display font-bold text-base truncate whitespace-nowrap">
                  {appName}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setView('new-bill')}
                  className="px-3.5 py-1.5 rounded-lg bg-white text-[#0057d9] hover:bg-blue-50 text-xs font-bold whitespace-nowrap"
                >
                  + New Bill
                </button>
              </div>
            </header>

            <main className="p-4 sm:p-6 flex-1 max-w-[1400px] w-full mx-auto">
              {view === 'dashboard' && (
                <DashboardView
                  business={business}
                  planName={user?.plan_name || 'Free Plan'}
                  stats={stats}
                  recentInvoices={recentInvoices}
                  dailySales={dailySales}
                  onNavigate={setView}
                  onOpenOwner={() => setMode('owner-login')}
                  onViewInvoice={handleViewInvoice}
                />
              )}

              {view === 'new-bill' && (
                <CreateBillView
                  business={business}
                  products={products}
                  customers={customers}
                  onRefreshData={loadBusinessData}
                  onToast={showToast}
                  onInvoiceCreated={(payload, openPdf) => {
                    if (openPdf) {
                      setPdfModal(payload);
                    }
                  }}
                />
              )}

              {view === 'products' && (
                <ProductsView products={products} onRefresh={loadBusinessData} onToast={showToast} />
              )}

              {view === 'customers' && (
                <CustomersView
                  customers={customers}
                  onRefresh={loadBusinessData}
                  onViewInvoice={handleViewInvoice}
                  onToast={showToast}
                />
              )}

              {view === 'invoices' && (
                <InvoiceHistoryView
                  invoices={invoices}
                  onViewInvoice={handleViewInvoice}
                  onRefresh={loadBusinessData}
                  onToast={showToast}
                />
              )}

              {view === 'payments' && (
                <PaymentsView onRefreshParent={loadBusinessData} onToast={showToast} />
              )}

              {view === 'reports' && <SalesReportsView />}

              {view === 'settings' && (
                <BusinessRegistration
                  existingBusiness={business}
                  existingSignature={businessSig}
                  onSaved={(biz) => {
                    setBusiness(biz);
                    loadBusinessData();
                  }}
                  onToast={showToast}
                />
              )}

              {view === 'upgrade' && (
                <UpgradePlanView onBack={() => setView('dashboard')} onToast={showToast} />
              )}
            </main>
          </div>
        </div>
      )}

      {pdfModal && (
        <InvoicePreviewModal
          payload={pdfModal}
          onClose={() => setPdfModal(null)}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-[60] bg-slate-900 text-white px-4 py-3 rounded-xl shadow-xl text-sm font-medium max-w-sm">
          {toast}
        </div>
      )}
    </>
  );
}
