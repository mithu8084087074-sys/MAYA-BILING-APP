import React, { useEffect, useMemo, useState } from 'react';
import { Search, Eye, Trash2, Download, IndianRupee, X } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { apiRequest, exportToCsv, formatDate, formatINR } from '../../api';
import type { Invoice, Payment } from '../../types';

// ==================== INVOICE HISTORY ====================
interface InvoiceHistoryViewProps {
  invoices: Invoice[];
  onViewInvoice: (id: string) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const InvoiceHistoryView: React.FC<InvoiceHistoryViewProps> = ({
  invoices,
  onViewInvoice,
  onRefresh,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      const okStatus = statusFilter === 'All' || inv.payment_status === statusFilter;
      const okQ =
        !q ||
        inv.invoice_number.toLowerCase().includes(q) ||
        inv.customer_name.toLowerCase().includes(q) ||
        inv.customer_mobile.includes(q);
      return okStatus && okQ;
    });
  }, [invoices, search, statusFilter]);

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/invoices/${id}`, { method: 'DELETE' });
      onToast('Invoice deleted.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete invoice.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Invoice History</h1>
          <p className="text-sm text-slate-500">View, download, print, and share any saved PDF invoice</p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportToCsv(
              'maya_invoices.csv',
              filtered.map((i) => ({
                InvoiceNo: i.invoice_number,
                Date: i.invoice_date,
                Customer: i.customer_name,
                Mobile: i.customer_mobile,
                Total: i.grand_total,
                Paid: i.paid_amount,
                Balance: i.balance_amount,
                Status: i.payment_status,
                Method: i.payment_method,
              }))
            )
          }
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice number, customer name, or mobile..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
          {['All', 'Paid', 'Partially Paid', 'Unpaid'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Invoice No</th>
                <th className="py-3 px-4 text-left font-semibold">Date</th>
                <th className="py-3 px-4 text-left font-semibold">Customer</th>
                <th className="py-3 px-4 text-left font-semibold">Mobile</th>
                <th className="py-3 px-4 text-right font-semibold">Total</th>
                <th className="py-3 px-4 text-right font-semibold">Balance</th>
                <th className="py-3 px-4 text-left font-semibold">Status</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-slate-500">No invoices match your filter.</td></tr>
              ) : (
                filtered.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-[#0057d9] whitespace-nowrap">{inv.invoice_number}</td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDate(inv.invoice_date)}</td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">{inv.customer_name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">{inv.customer_mobile}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap">{formatINR(inv.grand_total)}</td>
                    <td className={`py-3 px-4 text-right font-semibold tabular-nums whitespace-nowrap ${inv.balance_amount > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {formatINR(inv.balance_amount)}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className={`text-xs font-semibold ${inv.payment_status === 'Paid' ? 'text-emerald-700' : inv.payment_status === 'Partially Paid' ? 'text-amber-700' : 'text-red-600'}`}>
                        {inv.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onViewInvoice(inv.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0057d9] hover:bg-[#0044ad] rounded-lg mr-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        View / PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(inv.id)}
                        className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label="Delete invoice"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ==================== PAYMENTS ====================
interface PaymentsViewProps {
  onRefreshParent: () => void;
  onToast: (msg: string) => void;
}

export const PaymentsView: React.FC<PaymentsViewProps> = ({ onRefreshParent, onToast }) => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [unpaid, setUnpaid] = useState<Invoice[]>([]);
  const [activeInv, setActiveInv] = useState<Invoice | null>(null);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('UPI');
  const [refNo, setRefNo] = useState('');
  const [notes, setNotes] = useState('');

  const load = async () => {
    const res = await apiRequest('/api/payments');
    setPayments(res.payments || []);
    setUnpaid(res.unpaidInvoices || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeInv) return;
    try {
      await apiRequest('/api/payments', {
        method: 'POST',
        body: JSON.stringify({
          invoice_id: activeInv.id,
          amount: Number(amount),
          payment_method: method,
          reference_no: refNo,
          notes,
        }),
      });
      onToast('Payment recorded and balance updated.');
      setActiveInv(null);
      setAmount('');
      setRefNo('');
      setNotes('');
      await load();
      onRefreshParent();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to record payment.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">Payment Management</h1>
        <p className="text-sm text-slate-500">Record Cash, UPI, Bank Transfer, or Other payments and auto-update balances</p>
      </div>

      {/* Pending Due Invoices */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display font-bold text-base text-slate-900">Pending Balances ({unpaid.length})</h2>
        </div>
        {unpaid.length === 0 ? (
          <p className="p-8 text-center text-sm text-emerald-700 font-medium">All invoices are fully paid!</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 text-left font-semibold">Invoice</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Customer</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Total</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Paid</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Balance Due</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Status</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Collect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {unpaid.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-bold">{inv.invoice_number}</td>
                    <td className="py-3 px-4 font-medium">{inv.customer_name}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatINR(inv.grand_total)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-emerald-700">{formatINR(inv.paid_amount)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-bold text-red-600">{formatINR(inv.balance_amount)}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-amber-700">{inv.payment_status}</td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveInv(inv);
                          setAmount(String(inv.balance_amount));
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                      >
                        <IndianRupee className="w-3.5 h-3.5" />
                        Receive
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Payment Ledger */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display font-bold text-base text-slate-900">Received Payments Ledger</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 text-left font-semibold">Date</th>
                <th className="py-2.5 px-4 text-left font-semibold">Invoice</th>
                <th className="py-2.5 px-4 text-left font-semibold">Customer</th>
                <th className="py-2.5 px-4 text-left font-semibold">Method</th>
                <th className="py-2.5 px-4 text-left font-semibold">Reference</th>
                <th className="py-2.5 px-4 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 text-slate-500 whitespace-nowrap">{formatDate(p.paid_at)}</td>
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold">{p.invoice_number}</td>
                  <td className="py-2.5 px-4">{p.customer_name}</td>
                  <td className="py-2.5 px-4 text-slate-700">{p.payment_method}</td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-500">{p.reference_no || '—'}</td>
                  <td className="py-2.5 px-4 text-right font-bold text-emerald-700 tabular-nums">{formatINR(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {activeInv && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleRecord} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">Receive Payment</h3>
              <button type="button" onClick={() => setActiveInv(null)}><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <p className="text-sm text-slate-600">
              Invoice <strong>{activeInv.invoice_number}</strong> · {activeInv.customer_name} · Due:{' '}
              <strong className="text-red-600">{formatINR(activeInv.balance_amount)}</strong>
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Amount Received (₹)</label>
              <input required type="number" step="any" min={1} max={activeInv.balance_amount} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm tabular-nums font-bold" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Method</label>
              <select value={method} onChange={(e) => setMethod(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Other')} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white">
                <option value="Cash">Cash</option>
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Reference / UTR (Optional)</label>
              <input value={refNo} onChange={(e) => setRefNo(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Notes</label>
              <input value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm">
              Save Payment
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ==================== SALES REPORTS ====================
const CHART_COLORS = ['#0057d9', '#16a34a', '#d97706', '#6366f1', '#dc2626'];

export const SalesReportsView: React.FC = () => {
  const [data, setData] = useState<{
    daily: Array<{ date: string; sales: number; paid: number; balance: number }>;
    byMethod: Array<{ method: string; total: number; count: number }>;
    byStatus: Array<{ status: string; count: number; amount: number }>;
    topProducts: Array<{ name: string; qty: number; revenue: number }>;
  } | null>(null);

  useEffect(() => {
    apiRequest('/api/reports').then(setData).catch(() => {});
  }, []);

  if (!data) {
    return <div className="p-10 text-center text-sm text-slate-500">Loading sales analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Sales Reports</h1>
          <p className="text-sm text-slate-500">Daily revenue, payment methods, and top-selling products</p>
        </div>
        <button
          type="button"
          onClick={() => exportToCsv('maya_sales_report.csv', data.daily)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">Daily Sales vs Collected</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748b' }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} width={52} />
                <Tooltip formatter={(val) => formatINR(Number(val))} />
                <Bar dataKey="sales" fill="#0057d9" radius={[6, 6, 0, 0]} name="Billed" />
                <Bar dataKey="paid" fill="#16a34a" radius={[6, 6, 0, 0]} name="Collected" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5">
          <h2 className="font-display font-bold text-base text-slate-900 mb-4">By Payment Method</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={data.byMethod} dataKey="total" nameKey="method" cx="50%" cy="50%" innerRadius={48} outerRadius={80} paddingAngle={3}>
                  {data.byMethod.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatINR(Number(val))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display font-bold text-base text-slate-900">Top Selling Products</h2>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-4 text-left font-semibold">Product</th>
              <th className="py-2.5 px-4 text-center font-semibold">Quantity Sold</th>
              <th className="py-2.5 px-4 text-right font-semibold">Revenue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.topProducts.map((p) => (
              <tr key={p.name}>
                <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                <td className="py-3 px-4 text-center tabular-nums">{p.qty}</td>
                <td className="py-3 px-4 text-right font-bold tabular-nums text-[#0057d9]">{formatINR(p.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
