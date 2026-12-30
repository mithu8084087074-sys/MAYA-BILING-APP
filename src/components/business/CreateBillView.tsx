import React, { useMemo, useState } from 'react';
import { Plus, Trash2, Save, FileDown, User, ShoppingCart } from 'lucide-react';
import { apiRequest, formatINR } from '../../api';
import type { Business, Customer, InvoiceItem, Product } from '../../types';
import type { InvoicePdfPayload } from '../../utils/pdf';

interface CreateBillViewProps {
  business: Business;
  products: Product[];
  customers: Customer[];
  onInvoiceCreated: (payload: InvoicePdfPayload, openPdf: boolean) => void;
  onRefreshData: () => void;
  onToast: (msg: string) => void;
}

interface DraftRow {
  key: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  price: number;
  discount: number;
  gst_rate: number;
}

export const CreateBillView: React.FC<CreateBillViewProps> = ({
  business,
  products,
  customers,
  onInvoiceCreated,
  onRefreshData,
  onToast,
}) => {
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<DraftRow[]>([
    { key: crypto.randomUUID(), product_id: null, product_name: '', quantity: 1, price: 0, discount: 0, gst_rate: 18 },
  ]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [gstRate, setGstRate] = useState(business.gst_status === 'GST Registered' ? 18 : 0);
  const [paymentStatusChoice, setPaymentStatusChoice] = useState<'Paid' | 'Unpaid' | 'Partially Paid'>('Paid');
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'UPI' | 'Bank Transfer' | 'Other'>('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const c = customers.find((x) => x.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerMobile(c.mobile);
      setCustomerAddress(c.address || '');
    }
  };

  const handleSelectProduct = (rowKey: string, prodId: string) => {
    const p = products.find((x) => x.id === prodId);
    setRows((prev) =>
      prev.map((r) =>
        r.key === rowKey
          ? p
            ? { ...r, product_id: p.id, product_name: p.name, price: p.selling_price, gst_rate: p.gst_rate }
            : { ...r, product_id: null }
          : r
      )
    );
  };

  const updateRow = (rowKey: string, field: keyof DraftRow, val: string | number) => {
    setRows((prev) => prev.map((r) => (r.key === rowKey ? { ...r, [field]: val } : r)));
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { key: crypto.randomUUID(), product_id: null, product_name: '', quantity: 1, price: 0, discount: 0, gst_rate: gstRate },
    ]);
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => (prev.length === 1 ? prev : prev.filter((r) => r.key !== rowKey)));
  };

  const calc = useMemo(() => {
    const subtotal = rows.reduce((sum, r) => {
      const line = Math.max(0, Number(r.quantity || 0) * Number(r.price || 0) - Number(r.discount || 0));
      return sum + line;
    }, 0);
    const disc = Math.max(0, Math.min(subtotal, Number(billDiscount || 0)));
    const taxable = Math.max(0, subtotal - disc);
    const gstAmount = Math.round((taxable * Math.max(0, Number(gstRate || 0))) / 100);
    const grandTotal = Math.round((taxable + gstAmount) * 100) / 100;
    const paid =
      paymentStatusChoice === 'Paid'
        ? grandTotal
        : paymentStatusChoice === 'Unpaid'
          ? 0
          : paidAmount === ''
            ? 0
            : Math.max(0, Math.min(grandTotal, Number(paidAmount || 0)));
    const balance = Math.max(0, Math.round((grandTotal - paid) * 100) / 100);
    return { subtotal, disc, gstAmount, grandTotal, paid, balance };
  }, [rows, billDiscount, gstRate, paymentStatusChoice, paidAmount]);

  const handleSave = async (openPdf: boolean) => {
    setError('');
    if (!customerName.trim() || !customerMobile.trim()) {
      setError('Customer Name and Mobile Number are required.');
      return;
    }
    const validItems: InvoiceItem[] = rows
      .filter((r) => r.product_name.trim())
      .map((r) => {
        const qty = Math.max(0.01, Number(r.quantity || 1));
        const price = Math.max(0, Number(r.price || 0));
        const d = Math.max(0, Number(r.discount || 0));
        return {
          product_id: r.product_id,
          product_name: r.product_name.trim(),
          quantity: qty,
          price,
          discount: d,
          gst_rate: Number(r.gst_rate || 0),
          total: Math.max(0, Math.round((qty * price - d) * 100) / 100),
        };
      });

    if (validItems.length === 0) {
      setError('Add at least one product with a name.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          customer_id: selectedCustomerId || undefined,
          customer_name: customerName.trim(),
          customer_mobile: customerMobile.trim(),
          customer_address: customerAddress.trim(),
          invoice_date: invoiceDate,
          items: validItems,
          discount: calc.disc,
          gst_rate: Number(gstRate || 0),
          paid_amount: calc.paid,
          payment_method: paymentMethod,
          reference_no: referenceNo.trim(),
          notes: notes.trim(),
        }),
      });
      onToast(`Invoice ${res.invoice.invoice_number} saved!`);
      onRefreshData();
      onInvoiceCreated(res, openPdf);
      // Reset draft
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerMobile('');
      setCustomerAddress('');
      setRows([{ key: crypto.randomUUID(), product_id: null, product_name: '', quantity: 1, price: 0, discount: 0, gst_rate: gstRate }]);
      setBillDiscount(0);
      setPaymentStatusChoice('Paid');
      setPaidAmount('');
      setReferenceNo('');
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="font-display font-bold text-2xl text-slate-900">Create New Bill</h1>
        <p className="text-sm text-slate-500">Auto-calculates totals, GST, balances, and generates a real PDF invoice.</p>
      </div>

      {error && (
        <div className="px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
      )}

      {/* Customer Details Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <User className="w-4 h-4 text-[#0057d9]" />
            Customer Details
          </h2>
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium text-slate-500">Invoice Date:</label>
            <input
              type="date"
              value={invoiceDate}
              onChange={(e) => setInvoiceDate(e.target.value)}
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="lg:col-span-1">
            <label className="block text-xs font-semibold text-slate-600 mb-1">Select Saved Customer</label>
            <select
              value={selectedCustomerId}
              onChange={(e) => handleSelectCustomer(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
            >
              <option value="">+ New Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.mobile})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Customer Name *</label>
            <input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name"
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile Number *</label>
            <input
              value={customerMobile}
              onChange={(e) => setCustomerMobile(e.target.value)}
              placeholder="Mobile Number"
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Address (Optional)</label>
            <input
              value={customerAddress}
              onChange={(e) => setCustomerAddress(e.target.value)}
              placeholder="Address"
              className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
            />
          </div>
        </div>
      </div>

      {/* Add Products Table */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display font-bold text-base text-slate-900 flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#0057d9]" />
            Products &amp; Services
          </h2>
          <button
            type="button"
            onClick={addRow}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Product
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[680px]">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-2 font-semibold w-44">Saved Product</th>
                <th className="py-2 px-2 font-semibold">Product Name *</th>
                <th className="py-2 px-2 font-semibold w-20 text-center">Qty</th>
                <th className="py-2 px-2 font-semibold w-28 text-right">Price (₹)</th>
                <th className="py-2 px-2 font-semibold w-24 text-right">Disc (₹)</th>
                <th className="py-2 px-2 font-semibold w-28 text-right">Total</th>
                <th className="py-2 pl-2 w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => {
                const lineTotal = Math.max(0, Number(r.quantity || 0) * Number(r.price || 0) - Number(r.discount || 0));
                return (
                  <tr key={r.key}>
                    <td className="py-2.5 pr-2">
                      <select
                        value={r.product_id || ''}
                        onChange={(e) => handleSelectProduct(r.key, e.target.value)}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                      >
                        <option value="">Custom Item</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} (₹{p.selling_price})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        value={r.product_name}
                        onChange={(e) => updateRow(r.key, 'product_name', e.target.value)}
                        placeholder="Product Name"
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0.01}
                        step="any"
                        value={r.quantity}
                        onChange={(e) => updateRow(r.key, 'quantity', Number(e.target.value))}
                        className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm text-center tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={r.price}
                        onChange={(e) => updateRow(r.key, 'price', Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm text-right tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-2">
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={r.discount}
                        onChange={(e) => updateRow(r.key, 'discount', Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg text-sm text-right tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-2 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                      {formatINR(lineTotal)}
                    </td>
                    <td className="py-2.5 pl-2 text-right">
                      <button
                        type="button"
                        onClick={() => removeRow(r.key)}
                        className="p-2 text-red-500 hover:bg-red-50 rounded-lg"
                        aria-label="Remove product"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Summary & Payment Section */}
        <div className="pt-4 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as 'Cash' | 'UPI' | 'Bank Transfer' | 'Other')}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm bg-white"
                >
                  <option value="Cash">Cash</option>
                  <option value="UPI">UPI</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Ref / UTR (Optional)</label>
                <input
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="Ref / UTR"
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Invoice Notes (Optional)</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Invoice Notes"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm"
              />
            </div>
          </div>

          <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600 font-medium">Subtotal</span>
              <span className="font-semibold tabular-nums">{formatINR(calc.subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-600 font-medium">Bill Discount (₹)</span>
              <input
                type="number"
                min={0}
                value={billDiscount}
                onChange={(e) => setBillDiscount(Number(e.target.value))}
                className="w-28 px-2.5 py-1 border border-slate-300 rounded-lg text-right tabular-nums bg-white"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-600 font-medium">GST Rate (%)</span>
              <div className="flex items-center gap-2">
                <select
                  value={gstRate}
                  onChange={(e) => setGstRate(Number(e.target.value))}
                  className="px-2 py-1 border border-slate-300 rounded-lg bg-white text-xs"
                >
                  {[0, 5, 12, 18, 28].map((g) => (
                    <option key={g} value={g}>
                      {g}% GST
                    </option>
                  ))}
                </select>
                <span className="w-20 text-right tabular-nums text-slate-700">{formatINR(calc.gstAmount)}</span>
              </div>
            </div>
            <div className="flex justify-between py-2.5 px-3 -mx-1 rounded-lg bg-[#e8f1ff] text-[#0057d9] font-display font-extrabold text-lg">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(calc.grandTotal)}</span>
            </div>
            <div className="pt-1 space-y-2">
              <span className="block text-xs font-semibold text-slate-600">Payment Status</span>
              <div className="grid grid-cols-3 gap-2">
                {(['Paid', 'Unpaid', 'Partially Paid'] as const).map((st) => {
                  const active = paymentStatusChoice === st;
                  const activeClass =
                    st === 'Paid'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                      : st === 'Unpaid'
                        ? 'bg-red-600 text-white border-red-600 shadow-sm'
                        : 'bg-amber-500 text-white border-amber-500 shadow-sm';
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        setPaymentStatusChoice(st);
                        if (st === 'Paid') setPaidAmount('');
                        if (st === 'Unpaid') setPaidAmount('0');
                        if (st === 'Partially Paid' && (paidAmount === '0' || paidAmount === '')) {
                          setPaidAmount('');
                        }
                      }}
                      className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
                        active ? activeClass : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {st === 'Partially Paid' ? 'Partial' : st}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-700 font-semibold">Paid Amount (₹)</span>
              <input
                type="number"
                min={0}
                value={
                  paymentStatusChoice === 'Paid'
                    ? String(calc.grandTotal)
                    : paymentStatusChoice === 'Unpaid'
                      ? '0'
                      : paidAmount
                }
                disabled={paymentStatusChoice === 'Paid' || paymentStatusChoice === 'Unpaid'}
                onChange={(e) => {
                  const val = e.target.value;
                  setPaidAmount(val);
                  if (val === '' || Number(val) === 0) {
                    setPaymentStatusChoice('Partially Paid');
                  } else if (Number(val) >= calc.grandTotal && calc.grandTotal > 0) {
                    setPaymentStatusChoice('Paid');
                    setPaidAmount('');
                  } else {
                    setPaymentStatusChoice('Partially Paid');
                  }
                }}
                placeholder="0"
                className="w-32 px-2.5 py-1.5 border border-slate-300 rounded-lg text-right tabular-nums bg-white disabled:bg-slate-100 disabled:text-slate-600 font-semibold"
              />
            </div>
            <div className="flex justify-between pt-1 border-t border-slate-200">
              <span className="font-semibold text-slate-700">Remaining Balance</span>
              <span className={`font-bold tabular-nums ${calc.balance > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                {formatINR(calc.balance)}
              </span>
            </div>
          </div>
        </div>

        {/* Submit Actions */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSave(false)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] disabled:opacity-60 text-white font-semibold text-sm transition-colors"
          >
            <Save className="w-4 h-4" />
            {submitting ? 'Saving...' : 'Save Invoice'}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => handleSave(true)}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold text-sm transition-colors"
          >
            <FileDown className="w-4 h-4" />
            Save &amp; Generate PDF
          </button>
        </div>
      </div>
    </div>
  );
};
