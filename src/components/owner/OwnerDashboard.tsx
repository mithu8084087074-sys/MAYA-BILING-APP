import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  Store,
  Package,
  UserCircle2,
  FileText,
  FileCog,
  PenTool,
  ArrowUpCircle,
  QrCode,
  CreditCard,
  Settings,
  BarChart3,
  DatabaseBackup,
  Activity,
  LogOut,
  Crown,
  Menu,
  X,
  Check,
  Ban,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../../api';
import type { Business, Customer, Invoice, OwnerSection, OwnerSettings, Product, UpgradeRequest, User } from '../../types';
import {
  OwnerBackupPanel,
  OwnerLogsPanel,
  OwnerPlansPanel,
  OwnerQrPanel,
  OwnerReportsPanel,
  OwnerSettingsPanel,
  OwnerSignaturePanel,
} from './OwnerPanels';

interface OwnerDashboardProps {
  onSettingsUpdated: (settings: OwnerSettings) => void;
  onLogout: () => void;
  onBackToApp: () => void;
  onToast: (msg: string) => void;
}

export const OwnerDashboard: React.FC<OwnerDashboardProps> = ({
  onSettingsUpdated,
  onLogout,
  onBackToApp,
  onToast,
}) => {
  const [section, setSection] = useState<OwnerSection>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [stats, setStats] = useState<Record<string, number> | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [upgrades, setUpgrades] = useState<UpgradeRequest[]>([]);
  const [previewShot, setPreviewShot] = useState<string | null>(null);

  const loadSection = async (target: OwnerSection) => {
    try {
      if (target === 'dashboard') {
        const res = await apiRequest('/api/owner/dashboard', {}, 'owner');
        setStats(res.stats);
        setUpgrades(res.recentUpgrades || []);
      } else if (target === 'users') {
        const res = await apiRequest('/api/owner/users', {}, 'owner');
        setUsers(res.users || []);
      } else if (target === 'businesses') {
        const res = await apiRequest('/api/owner/businesses', {}, 'owner');
        setBusinesses(res.businesses || []);
      } else if (target === 'products') {
        const res = await apiRequest('/api/owner/products', {}, 'owner');
        setProducts(res.products || []);
      } else if (target === 'customers') {
        const res = await apiRequest('/api/owner/customers', {}, 'owner');
        setCustomers(res.customers || []);
      } else if (target === 'invoices') {
        const res = await apiRequest('/api/owner/invoices', {}, 'owner');
        setInvoices(res.invoices || []);
      } else if (target === 'upgrades') {
        const res = await apiRequest('/api/owner/upgrades', {}, 'owner');
        setUpgrades(res.requests || []);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load data.');
    }
  };

  useEffect(() => {
    loadSection(section);
  }, [section]);

  const navItems: Array<{ id: OwnerSection; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'users', label: 'User Management', icon: Users },
    { id: 'businesses', label: 'Business Management', icon: Store },
    { id: 'products', label: 'Product Management', icon: Package },
    { id: 'customers', label: 'Customer Management', icon: UserCircle2 },
    { id: 'invoices', label: 'Invoice Management', icon: FileText },
    { id: 'pdf-settings', label: 'PDF Settings', icon: FileCog },
    { id: 'signature', label: 'Owner Signature', icon: PenTool },
    { id: 'upgrades', label: 'Upgrade Management', icon: ArrowUpCircle },
    { id: 'qr', label: 'QR Code Management', icon: QrCode },
    { id: 'subscriptions', label: 'Subscription Plans', icon: CreditCard },
    { id: 'app-settings', label: 'Application Settings', icon: Settings },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'backup', label: 'Backup & Restore', icon: DatabaseBackup },
    { id: 'logs', label: 'Activity Logs', icon: Activity },
  ];

  const handleReviewUpgrade = async (id: string, decision: 'approved' | 'rejected') => {
    try {
      await apiRequest(`/api/owner/upgrades/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }, 'owner');
      onToast(decision === 'approved' ? 'Upgrade approved & Premium Plan activated!' : 'Upgrade request rejected.');
      loadSection(section);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Review failed.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] flex">
      {/* Dark Royal Blue Sidebar (Matching Mockup) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#071f4d] text-white flex flex-col transition-transform lg:translate-x-0 lg:static ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400/20 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <p className="font-display font-bold text-sm leading-tight">Owner Admin</p>
              <p className="text-[11px] text-blue-200">Maya Billing App</p>
            </div>
          </div>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-blue-200 hover:text-white">
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors text-left ${
                  active ? 'bg-[#0057d9] text-white' : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={onBackToApp}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Billing App
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold text-white"
          >
            <LogOut className="w-3.5 h-3.5" />
            Owner Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display font-bold text-lg text-slate-900 truncate">
              {navItems.find((n) => n.id === section)?.label || 'Owner Dashboard'}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setSection('qr')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0057d9] text-white text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5" />
            QR Settings
          </button>
        </header>

        <main className="p-4 sm:p-6 flex-1 overflow-y-auto">
          {/* 1. OVERVIEW */}
          {section === 'dashboard' && stats && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                {[
                  { label: 'Total Users', value: stats.totalUsers, tone: 'text-[#0057d9]' },
                  { label: 'Active Users', value: stats.activeUsers, tone: 'text-emerald-700' },
                  { label: 'Inactive Users', value: stats.inactiveUsers, tone: 'text-slate-600' },
                  { label: 'Total Businesses', value: stats.totalBusinesses, tone: 'text-indigo-700' },
                  { label: 'Total Invoices', value: stats.totalInvoices, tone: 'text-[#0057d9]' },
                  { label: 'Total Products', value: stats.totalProducts, tone: 'text-amber-700' },
                  { label: 'Total Customers', value: stats.totalCustomers, tone: 'text-sky-700' },
                  { label: 'Upgrade Requests', value: stats.upgradeRequests, tone: 'text-rose-600' },
                  { label: 'Pending Payments', value: formatINR(stats.pendingPayments), tone: 'text-red-600' },
                  { label: 'Premium Subs', value: stats.premiumSubscriptions, tone: 'text-emerald-700' },
                ].map((k) => (
                  <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-4">
                    <p className={`font-display font-extrabold text-2xl tabular-nums ${k.tone}`}>{k.value}</p>
                    <p className="text-xs text-slate-500 mt-1">{k.label}</p>
                  </div>
                ))}
              </div>

              <div className="bg-[#0057d9] text-white rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="font-display font-extrabold text-xl">Complete Control Panel</h2>
                  <p className="text-sm text-blue-100 mt-0.5">
                    Billing Volume: <strong className="tabular-nums">{formatINR(stats.totalBillingVolume)}</strong> · Approved Upgrade Revenue: <strong className="tabular-nums">{formatINR(stats.totalRevenue)}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setSection('upgrades')} className="px-4 py-2 rounded-xl bg-amber-400 text-slate-900 font-bold text-xs">
                    Review Upgrades ({stats.upgradeRequests})
                  </button>
                  <button type="button" onClick={() => setSection('signature')} className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs">
                    Owner Signature
                  </button>
                  <button type="button" onClick={() => setSection('app-settings')} className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs">
                    App Settings
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                  <h3 className="font-display font-bold text-base">Recent Upgrade Requests</h3>
                  <button type="button" onClick={() => setSection('upgrades')} className="text-xs font-semibold text-[#0057d9] hover:underline">View All</button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-2.5 px-4 text-left">Business</th>
                        <th className="py-2.5 px-4 text-left">Plan</th>
                        <th className="py-2.5 px-4 text-left">Ref / UTR</th>
                        <th className="py-2.5 px-4 text-right">Amount</th>
                        <th className="py-2.5 px-4 text-left">Status</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {upgrades.map((u) => (
                        <tr key={u.id}>
                          <td className="py-2.5 px-4 font-medium">{u.business_name || u.user_name}</td>
                          <td className="py-2.5 px-4">{u.plan_name}</td>
                          <td className="py-2.5 px-4 font-mono text-xs">{u.transaction_ref}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatINR(u.amount)}</td>
                          <td className="py-2.5 px-4 capitalize text-xs font-semibold">{u.status}</td>
                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            {u.status === 'pending' && (
                              <div className="inline-flex gap-1">
                                <button type="button" onClick={() => handleReviewUpgrade(u.id, 'approved')} className="px-2.5 py-1 rounded bg-emerald-600 text-white text-xs font-semibold">Approve</button>
                                <button type="button" onClick={() => handleReviewUpgrade(u.id, 'rejected')} className="px-2.5 py-1 rounded bg-red-600 text-white text-xs font-semibold">Reject</button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 2. USERS */}
          {section === 'users' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">User</th>
                      <th className="py-3 px-4 text-left">Contact</th>
                      <th className="py-3 px-4 text-left">Business</th>
                      <th className="py-3 px-4 text-left">Plan</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4 font-semibold">{u.name}</td>
                        <td className="py-3 px-4 text-xs text-slate-600">{u.email || u.mobile || '—'}</td>
                        <td className="py-3 px-4 text-slate-700">{u.business_name || 'Unregistered'}</td>
                        <td className="py-3 px-4 text-xs font-semibold text-[#0057d9]">{u.plan_name || 'Free Plan'}</td>
                        <td className="py-3 px-4 text-xs font-semibold capitalize">
                          <span className={u.status === 'active' ? 'text-emerald-700' : 'text-red-600'}>{u.status}</span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/owner/users/${u.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: u.status === 'active' ? 'inactive' : 'active' }),
                              }, 'owner');
                              loadSection('users');
                              onToast('User status updated.');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold"
                          >
                            {u.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/owner/users/${u.id}`, { method: 'DELETE' }, 'owner');
                              loadSection('users');
                              onToast('User deleted.');
                            }}
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg align-middle"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. BUSINESSES */}
          {section === 'businesses' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Business</th>
                      <th className="py-3 px-4 text-left">Owner</th>
                      <th className="py-3 px-4 text-left">GST</th>
                      <th className="py-3 px-4 text-right">Bills</th>
                      <th className="py-3 px-4 text-right">Total Sales</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {businesses.map((b) => (
                      <tr key={b.id}>
                        <td className="py-3 px-4 font-semibold">{b.business_name}</td>
                        <td className="py-3 px-4 text-slate-600">{b.owner_name || '—'}</td>
                        <td className="py-3 px-4 text-xs">{b.gst_status}</td>
                        <td className="py-3 px-4 text-right tabular-nums">{b.invoice_count || 0}</td>
                        <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatINR(b.total_sales || 0)}</td>
                        <td className="py-3 px-4 text-xs font-semibold capitalize">
                          <span className={b.status === 'active' ? 'text-emerald-700' : 'text-red-600'}>{b.status}</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              await apiRequest(`/api/owner/businesses/${b.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: b.status === 'active' ? 'inactive' : 'active' }),
                              }, 'owner');
                              loadSection('businesses');
                              onToast('Business status updated.');
                            }}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-semibold"
                          >
                            {b.status === 'active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 4. PRODUCTS */}
          {section === 'products' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Product</th>
                      <th className="py-3 px-4 text-left">Business</th>
                      <th className="py-3 px-4 text-left">Category</th>
                      <th className="py-3 px-4 text-right">Price</th>
                      <th className="py-3 px-4 text-right">Delete</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {products.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4 font-medium">{p.name}</td>
                        <td className="py-2.5 px-4 text-slate-500">{p.business_name}</td>
                        <td className="py-2.5 px-4 text-slate-600">{p.category}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatINR(p.selling_price)}</td>
                        <td className="py-2.5 px-4 text-right">
                          <button type="button" onClick={async () => { await apiRequest(`/api/owner/products/${p.id}`, { method: 'DELETE' }, 'owner'); loadSection('products'); }} className="p-1 text-red-500 hover:bg-red-50 rounded">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 5. CUSTOMERS */}
          {section === 'customers' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Customer</th>
                      <th className="py-3 px-4 text-left">Mobile</th>
                      <th className="py-3 px-4 text-left">Business</th>
                      <th className="py-3 px-4 text-right">Pending Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 px-4 font-medium">{c.name}</td>
                        <td className="py-2.5 px-4 font-mono text-xs">{c.mobile}</td>
                        <td className="py-2.5 px-4 text-slate-500">{c.business_name}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-semibold text-red-600">{formatINR(c.pending_balance || 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 6. INVOICES */}
          {section === 'invoices' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Invoice</th>
                      <th className="py-3 px-4 text-left">Business</th>
                      <th className="py-3 px-4 text-left">Customer</th>
                      <th className="py-3 px-4 text-right">Total</th>
                      <th className="py-3 px-4 text-left">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.map((i) => (
                      <tr key={i.id}>
                        <td className="py-2.5 px-4 font-mono text-xs font-bold text-[#0057d9]">{i.invoice_number}</td>
                        <td className="py-2.5 px-4 text-slate-600">{i.business_name}</td>
                        <td className="py-2.5 px-4">{i.customer_name}</td>
                        <td className="py-2.5 px-4 text-right tabular-nums font-semibold">{formatINR(i.grand_total)}</td>
                        <td className="py-2.5 px-4 text-xs font-semibold">{i.payment_status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 7. PDF SETTINGS */}
          {section === 'pdf-settings' && (
            <OwnerSettingsPanel mode="pdf" onSaved={onSettingsUpdated} onToast={onToast} />
          )}

          {/* 8. SIGNATURE */}
          {section === 'signature' && <OwnerSignaturePanel onToast={onToast} />}

          {/* 9. UPGRADE REQUESTS */}
          {section === 'upgrades' && (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4 text-left">Date</th>
                      <th className="py-3 px-4 text-left">User / Business</th>
                      <th className="py-3 px-4 text-left">Plan</th>
                      <th className="py-3 px-4 text-left">UTR Ref</th>
                      <th className="py-3 px-4 text-left">Screenshot</th>
                      <th className="py-3 px-4 text-right">Amount</th>
                      <th className="py-3 px-4 text-left">Status</th>
                      <th className="py-3 px-4 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {upgrades.map((u) => (
                      <tr key={u.id}>
                        <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">{formatDate(u.created_at)}</td>
                        <td className="py-3 px-4 font-medium">{u.business_name || u.user_name}</td>
                        <td className="py-3 px-4">{u.plan_name}</td>
                        <td className="py-3 px-4 font-mono text-xs">{u.transaction_ref}</td>
                        <td className="py-3 px-4">
                          {u.screenshot_data ? (
                            <button type="button" onClick={() => setPreviewShot(u.screenshot_data)} className="text-xs font-semibold text-[#0057d9] hover:underline">
                              View Proof
                            </button>
                          ) : (
                            <span className="text-xs text-slate-400">None</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-bold">{formatINR(u.amount)}</td>
                        <td className="py-3 px-4 text-xs font-semibold capitalize">{u.status}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {u.status === 'pending' ? (
                            <div className="inline-flex gap-1.5">
                              <button type="button" onClick={() => handleReviewUpgrade(u.id, 'approved')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold">
                                <Check className="w-3.5 h-3.5" /> Approve
                              </button>
                              <button type="button" onClick={() => handleReviewUpgrade(u.id, 'rejected')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold">
                                <Ban className="w-3.5 h-3.5" /> Reject
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Reviewed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 10. QR CODE */}
          {section === 'qr' && <OwnerQrPanel onToast={onToast} />}

          {/* 11. SUBSCRIPTIONS */}
          {section === 'subscriptions' && <OwnerPlansPanel onToast={onToast} />}

          {/* 12. APP SETTINGS */}
          {section === 'app-settings' && (
            <OwnerSettingsPanel mode="app" onSaved={onSettingsUpdated} onToast={onToast} />
          )}

          {/* 13. REPORTS */}
          {section === 'reports' && <OwnerReportsPanel />}

          {/* 14. BACKUP */}
          {section === 'backup' && <OwnerBackupPanel onToast={onToast} />}

          {/* 15. LOGS */}
          {section === 'logs' && <OwnerLogsPanel />}
        </main>
      </div>

      {previewShot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4" onClick={() => setPreviewShot(null)}>
          <div className="bg-white rounded-2xl p-4 max-w-md w-full" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <p className="font-display font-bold text-sm">Payment Proof Screenshot</p>
              <button type="button" onClick={() => setPreviewShot(null)}><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <img src={previewShot} alt="Payment proof" referrerPolicy="no-referrer" className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-200" />
          </div>
        </div>
      )}
    </div>
  );
};
