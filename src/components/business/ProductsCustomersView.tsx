import React, { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, X, History } from 'lucide-react';
import { apiRequest, formatDate, formatINR } from '../../api';
import type { Customer, Invoice, Product } from '../../types';

// ==================== PRODUCTS ====================
interface ProductsViewProps {
  products: Product[];
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export const ProductsView: React.FC<ProductsViewProps> = ({ products, onRefresh, onToast }) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: '',
    purchase_price: '',
    selling_price: '',
    category: 'General',
    gst_rate: '18',
    unit: 'Pcs',
    stock_qty: '10',
  });
  const [error, setError] = useState('');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category || 'General')))],
    [products]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchCat = categoryFilter === 'All' || p.category === categoryFilter;
      const matchQ = !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [products, search, categoryFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', purchase_price: '', selling_price: '', category: 'General', gst_rate: '18', unit: 'Pcs', stock_qty: '10' });
    setError('');
    setModalOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      purchase_price: String(p.purchase_price),
      selling_price: String(p.selling_price),
      category: p.category,
      gst_rate: String(p.gst_rate),
      unit: p.unit,
      stock_qty: String(p.stock_qty),
    });
    setError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest(editing ? `/api/products/${editing.id}` : '/api/products', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify({
          name: form.name,
          purchase_price: Number(form.purchase_price || 0),
          selling_price: Number(form.selling_price || 0),
          category: form.category,
          gst_rate: Number(form.gst_rate || 0),
          unit: form.unit,
          stock_qty: Number(form.stock_qty || 0),
        }),
      });
      setModalOpen(false);
      onToast(editing ? 'Product updated.' : 'Product added.');
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
      onToast('Product deleted.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Product Management</h1>
          <p className="text-sm text-slate-500">{products.length} saved items ready for fast billing</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white text-sm font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Product
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search products by name or category..."
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm"
        >
          {categories.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Product Name</th>
                <th className="py-3 px-4 text-left font-semibold">Category</th>
                <th className="py-3 px-4 text-right font-semibold">Purchase</th>
                <th className="py-3 px-4 text-right font-semibold">Selling Price</th>
                <th className="py-3 px-4 text-center font-semibold">GST</th>
                <th className="py-3 px-4 text-center font-semibold">Stock</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No matching products found.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">{p.name}</td>
                    <td className="py-3 px-4 text-slate-500">{p.category}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600">{formatINR(p.purchase_price)}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-semibold text-slate-900">{formatINR(p.selling_price)}</td>
                    <td className="py-3 px-4 text-center tabular-nums text-slate-600">{p.gst_rate}%</td>
                    <td className="py-3 px-4 text-center tabular-nums text-slate-700">{p.stock_qty} {p.unit}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        className="p-1.5 text-slate-600 hover:text-[#0057d9] hover:bg-blue-50 rounded-lg mr-1"
                        aria-label="Edit"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p.id)}
                        className="p-1.5 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg"
                        aria-label="Delete"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-slate-900">
                {editing ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-500 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            {error && <div className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</div>}
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Product Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Purchase Price (₹)</label>
                <input type="number" step="any" min={0} value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Selling Price (₹) *</label>
                <input required type="number" step="any" min={0} value={form.selling_price} onChange={(e) => setForm({ ...form, selling_price: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Category</label>
                <input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">GST Rate (%)</label>
                <select value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm bg-white">
                  {[0, 5, 12, 18, 28].map((g) => <option key={g} value={g}>{g}%</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Unit</label>
                <input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Stock Qty</label>
                <input type="number" min={0} value={form.stock_qty} onChange={(e) => setForm({ ...form, stock_qty: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums" />
              </div>
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm">
              {editing ? 'Update Product' : 'Save Product'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

// ==================== CUSTOMERS ====================
interface CustomersViewProps {
  customers: Customer[];
  onRefresh: () => void;
  onViewInvoice: (id: string) => void;
  onToast: (msg: string) => void;
}

export const CustomersView: React.FC<CustomersViewProps> = ({ customers, onRefresh, onViewInvoice, onToast }) => {
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', mobile: '', address: '', email: '' });
  const [historyData, setHistoryData] = useState<{ customer: Customer; invoices: Invoice[] } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.mobile.includes(q) || (c.address || '').toLowerCase().includes(q)
    );
  }, [customers, search]);

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', mobile: '', address: '', email: '' });
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({ name: c.name, mobile: c.mobile, address: c.address || '', email: c.email || '' });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(editing ? `/api/customers/${editing.id}` : '/api/customers', {
        method: editing ? 'PUT' : 'POST',
        body: JSON.stringify(form),
      });
      setModalOpen(false);
      onToast(editing ? 'Customer updated.' : 'Customer added.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  const openHistory = async (id: string) => {
    try {
      const res = await apiRequest(`/api/customers/${id}/history`);
      setHistoryData(res);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to load history.');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Customer Management</h1>
          <p className="text-sm text-slate-500">Track customer profiles, billing history, and pending balances</p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white text-sm font-semibold whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name or mobile..."
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-left font-semibold">Customer</th>
                <th className="py-3 px-4 text-left font-semibold">Mobile</th>
                <th className="py-3 px-4 text-left font-semibold">Address</th>
                <th className="py-3 px-4 text-center font-semibold">Bills</th>
                <th className="py-3 px-4 text-right font-semibold">Pending Balance</th>
                <th className="py-3 px-4 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">No customers found.</td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-semibold text-slate-900">{c.name}</td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-600">{c.mobile}</td>
                    <td className="py-3 px-4 text-slate-500">{c.address || '—'}</td>
                    <td className="py-3 px-4 text-center tabular-nums">{c.invoice_count || 0}</td>
                    <td className={`py-3 px-4 text-right font-bold tabular-nums ${(c.pending_balance || 0) > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {formatINR(c.pending_balance || 0)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openHistory(c.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0057d9] hover:bg-blue-50 rounded-lg mr-1"
                      >
                        <History className="w-3.5 h-3.5" />
                        History
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="p-1.5 text-slate-600 hover:text-[#0057d9] hover:bg-blue-50 rounded-lg"
                        aria-label="Edit customer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{editing ? 'Edit Customer' : 'Add Customer'}</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-slate-500"><X className="w-5 h-5" /></button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number *</label>
              <input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Address</label>
              <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Email (optional)</label>
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm">
              {editing ? 'Update Customer' : 'Save Customer'}
            </button>
          </form>
        </div>
      )}

      {historyData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden shadow-xl">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-lg text-slate-900">{historyData.customer.name}</h3>
                <p className="text-xs text-slate-500">{historyData.customer.mobile} · {historyData.customer.address || 'No address'}</p>
              </div>
              <button type="button" onClick={() => setHistoryData(null)} className="p-1 text-slate-500"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 overflow-y-auto">
              {historyData.invoices.length === 0 ? (
                <p className="text-sm text-slate-500 text-center py-6">No bills found for this customer.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-xs text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 text-left">Invoice</th>
                      <th className="py-2 text-left">Date</th>
                      <th className="py-2 text-right">Total</th>
                      <th className="py-2 text-right">Balance</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyData.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 font-mono text-xs font-semibold">{inv.invoice_number}</td>
                        <td className="py-2.5 text-slate-600">{formatDate(inv.invoice_date)}</td>
                        <td className="py-2.5 text-right tabular-nums font-medium">{formatINR(inv.grand_total)}</td>
                        <td className={`py-2.5 text-right tabular-nums font-bold ${inv.balance_amount > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                          {formatINR(inv.balance_amount)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button type="button" onClick={() => onViewInvoice(inv.id)} className="text-xs font-semibold text-[#0057d9] hover:underline">
                            Open PDF
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
