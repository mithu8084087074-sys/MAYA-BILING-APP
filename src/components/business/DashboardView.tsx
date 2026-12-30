import React from 'react';
import {
  Plus,
  Package,
  Users,
  FileText,
  BarChart3,
  Settings,
  Crown,
  Shield,
  CreditCard,
  TrendingUp,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Store,
  Eye,
} from 'lucide-react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { formatDate, formatINR } from '../../api';
import type { AppView, Business, Invoice } from '../../types';

interface DashboardStats {
  totalSales: number;
  todaySales: number;
  totalInvoices: number;
  paidAmount: number;
  unpaidAmount: number;
  totalCustomers: number;
  totalProducts: number;
}

interface DashboardViewProps {
  business: Business;
  planName: string;
  stats: DashboardStats;
  recentInvoices: Invoice[];
  dailySales: Array<{ date: string; sales: number; collected: number }>;
  onNavigate: (view: AppView) => void;
  onOpenOwner: () => void;
  onViewInvoice: (id: string) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  business,
  planName,
  stats,
  recentInvoices,
  dailySales,
  onNavigate,
  onOpenOwner,
  onViewInvoice,
}) => {
  const kpis = [
    { label: 'Total Sales', value: formatINR(stats.totalSales), icon: TrendingUp, iconClass: 'text-[#0057d9] bg-blue-50' },
    { label: "Today's Sales", value: formatINR(stats.todaySales), icon: Calendar, iconClass: 'text-emerald-600 bg-emerald-50' },
    { label: 'Total Invoices', value: String(stats.totalInvoices), icon: FileText, iconClass: 'text-indigo-600 bg-indigo-50' },
    { label: 'Paid Amount', value: formatINR(stats.paidAmount), icon: CheckCircle2, iconClass: 'text-emerald-600 bg-emerald-50' },
    { label: 'Unpaid Amount', value: formatINR(stats.unpaidAmount), icon: AlertCircle, iconClass: 'text-red-600 bg-red-50' },
    { label: 'Total Customers', value: String(stats.totalCustomers), icon: Users, iconClass: 'text-sky-600 bg-sky-50' },
    { label: 'Total Products', value: String(stats.totalProducts), icon: Package, iconClass: 'text-amber-600 bg-amber-50' },
  ];

  const actions = [
    { label: 'Create New Bill', icon: Plus, bg: 'bg-[#0057d9] hover:bg-[#0044ad]', onClick: () => onNavigate('new-bill') },
    { label: 'Add Product', icon: Package, bg: 'bg-emerald-600 hover:bg-emerald-700', onClick: () => onNavigate('products') },
    { label: 'Customers', icon: Users, bg: 'bg-indigo-600 hover:bg-indigo-700', onClick: () => onNavigate('customers') },
    { label: 'Invoice History', icon: FileText, bg: 'bg-amber-600 hover:bg-amber-700', onClick: () => onNavigate('invoices') },
    { label: 'Sales Reports', icon: BarChart3, bg: 'bg-teal-600 hover:bg-teal-700', onClick: () => onNavigate('reports') },
    { label: 'Payments', icon: CreditCard, bg: 'bg-sky-600 hover:bg-sky-700', onClick: () => onNavigate('payments') },
    { label: 'Business Settings', icon: Settings, bg: 'bg-slate-700 hover:bg-slate-800', onClick: () => onNavigate('settings') },
    { label: 'Upgrade Plan', icon: Crown, bg: 'bg-rose-600 hover:bg-rose-700', onClick: () => onNavigate('upgrade') },
    { label: 'Owner Dashboard', icon: Shield, bg: 'bg-[#0b2559] hover:bg-[#07193d]', onClick: onOpenOwner },
  ];

  return (
    <div className="space-y-6">
      {/* Business Header Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          {business.logo_data ? (
            <img
              src={business.logo_data}
              alt={business.business_name}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-xl bg-blue-50 text-[#0057d9] flex items-center justify-center shrink-0">
              <Store className="w-7 h-7" />
            </div>
          )}
          <div className="min-w-0">
            <h1 className="font-display font-extrabold text-xl text-slate-900 truncate">{business.business_name}</h1>
            <p className="text-sm text-slate-500 truncate">
              {[business.village_city, business.district, business.state].filter(Boolean).join(', ') || business.address}
              <span className="mx-2 text-slate-300">·</span>
              <span>{business.gst_status}</span>
              <span className="mx-2 text-slate-300">·</span>
              <span className="font-medium text-emerald-700">{planName}</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('new-bill')}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Create New Bill
        </button>
      </div>

      {/* 7 KPI Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3.5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col gap-2">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${kpi.iconClass}`}>
                <Icon className="w-4 h-4" />
              </div>
              <div>
                <p className="font-display font-bold text-lg text-slate-900 tabular-nums truncate">{kpi.value}</p>
                <p className="text-xs text-slate-500 truncate">{kpi.label}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Main Action Grid (Matching Maya Billing Mockup) */}
      <div>
        <h2 className="font-display font-bold text-base text-slate-900 mb-3">Quick Actions</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
          {actions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.label}
                type="button"
                onClick={act.onClick}
                className={`${act.bg} text-white rounded-xl p-4 flex flex-col items-center justify-center gap-2 text-center transition-transform active:scale-[0.98] shadow-sm min-h-[96px]`}
              >
                <Icon className="w-6 h-6 shrink-0" />
                <span className="text-xs font-semibold leading-tight">{act.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chart + Recent Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-base text-slate-900">Sales Overview</h2>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#0057d9] hover:underline"
            >
              Full Report
            </button>
          </div>
          {dailySales.length > 0 ? (
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dailySales}>
                  <defs>
                    <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0057d9" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0057d9" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={48} />
                  <Tooltip formatter={(val) => formatINR(Number(val))} />
                  <Area type="monotone" dataKey="sales" stroke="#0057d9" strokeWidth={2.5} fill="url(#salesGrad)" name="Billed" />
                  <Area type="monotone" dataKey="collected" stroke="#16a34a" strokeWidth={2} fillOpacity={0} name="Collected" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-60 flex items-center justify-center text-sm text-slate-400">
              Create your first bill to view sales trends.
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-slate-900">Recent Invoices</h2>
            <button
              type="button"
              onClick={() => onNavigate('invoices')}
              className="text-xs font-semibold text-[#0057d9] hover:underline"
            >
              View All
            </button>
          </div>
          {recentInvoices.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No invoices created yet. Click <strong>Create New Bill</strong> to start.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-600 text-xs border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 text-left font-semibold">Invoice</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Customer</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Date</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Total</th>
                    <th className="py-2.5 px-4 text-left font-semibold">Status</th>
                    <th className="py-2.5 px-4 text-right font-semibold">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-800 whitespace-nowrap">
                        {inv.invoice_number}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium whitespace-nowrap">{inv.customer_name}</td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                        {formatINR(inv.grand_total)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs font-semibold ${
                            inv.payment_status === 'Paid'
                              ? 'text-emerald-700'
                              : inv.payment_status === 'Partially Paid'
                              ? 'text-amber-700'
                              : 'text-red-600'
                          }`}
                        >
                          {inv.payment_status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onViewInvoice(inv.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0057d9] hover:bg-blue-50 rounded-md"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
