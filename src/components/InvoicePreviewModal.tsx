import React, { useState } from 'react';
import { X, Download, Printer, Share2, MessageCircle, Smartphone } from 'lucide-react';
import { formatINR } from '../api';
import {
  buildSmsLink,
  buildWhatsAppLink,
  downloadInvoicePdf,
  printInvoicePdf,
  shareInvoicePdf,
  type InvoicePdfPayload,
} from '../utils/pdf';

interface InvoicePreviewModalProps {
  payload: InvoicePdfPayload;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const InvoicePreviewModal: React.FC<InvoicePreviewModalProps> = ({ payload, onClose, onToast }) => {
  const { invoice, items, business, signature, settings } = payload;
  const [sharing, setSharing] = useState(false);

  const tpl = settings?.pdf_template || 'classic-blue';
  const primary =
    tpl === 'emerald-pro' ? '#047857' : tpl === 'minimal-slate' ? '#1e293b' : settings?.primary_color || '#0057d9';

  const initials = (business.business_name || 'MB')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const showGst = settings?.show_gst_label !== 0 && settings?.show_gst_label !== false;
  const showSig = signature && (signature.is_enabled === 1 || signature.is_enabled === true) && signature.signature_data;
  const fullAddr = [business.address, business.village_city, business.district, business.state, business.pin_code]
    .filter(Boolean)
    .join(', ');

  const handleShare = async () => {
    setSharing(true);
    try {
      const msg = await shareInvoicePdf(payload);
      onToast(msg);
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') {
        onToast('Unable to share directly — PDF downloaded instead.');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Toolbar */}
        <div className="no-print flex items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-200 bg-slate-50">
          <div className="min-w-0">
            <h3 className="font-display font-bold text-slate-900 truncate">
              Invoice Preview · {invoice.invoice_number}
            </h3>
            <p className="text-xs text-slate-500 truncate">{invoice.customer_name} · {formatINR(invoice.grand_total)}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition-colors"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Invoice Document Body */}
        <div className="overflow-y-auto p-4 sm:p-7 bg-slate-100 flex-1">
          <div className="bg-white mx-auto max-w-[680px] shadow-md rounded-lg overflow-hidden border border-slate-200">
            {/* FIRST: Business Details */}
            <div className="p-5 sm:p-6 flex items-start gap-4">
              {business.logo_data ? (
                <img
                  src={business.logo_data}
                  alt={business.business_name}
                  referrerPolicy="no-referrer"
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover border border-slate-200 shrink-0"
                />
              ) : (
                <div
                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center text-white font-display font-extrabold text-lg shrink-0"
                  style={{ backgroundColor: primary }}
                >
                  {initials || 'MB'}
                </div>
              )}
              <div className="flex-1 text-center pr-6 sm:pr-12">
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-slate-900 leading-tight">
                  {business.business_name}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 mt-1">{fullAddr}</p>
                <p className="text-xs text-slate-600 mt-0.5">
                  Mob: {business.business_mobile}
                  {business.business_email ? ` · Email: ${business.business_email}` : ''}
                </p>
                {showGst && (
                  <p className="text-xs font-bold text-slate-800 mt-1">
                    {business.gst_status === 'GST Registered' && business.gst_number
                      ? `GSTIN: ${business.gst_number}`
                      : 'Non-GST Invoice'}
                  </p>
                )}
              </div>
            </div>

            {/* Blue Header Strip */}
            <div
              className="py-2 text-center text-white font-display font-bold tracking-wider text-sm"
              style={{ backgroundColor: primary }}
            >
              {business.gst_status === 'GST Registered' ? 'TAX INVOICE' : 'BILL / INVOICE'}
            </div>

            {/* SECOND: Customer Details */}
            <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-slate-200 text-sm">
              <div>
                <p className="font-bold text-slate-900 mb-1">Customer Details:</p>
                <p className="font-medium text-slate-800">{invoice.customer_name}</p>
                <p className="text-slate-600">Mob: {invoice.customer_mobile}</p>
                {invoice.customer_address && (
                  <p className="text-slate-600">Address: {invoice.customer_address}</p>
                )}
              </div>
              <div className="sm:text-right text-slate-700 space-y-0.5">
                <p className="font-bold text-slate-900 font-mono">#{invoice.invoice_number}</p>
                <p className="text-xs text-slate-600">Date: {invoice.invoice_date}</p>
                <p className="text-xs text-slate-600">
                  {invoice.payment_method} · <span className="font-semibold">{invoice.payment_status}</span>
                </p>
              </div>
            </div>

            {/* THIRD: Product Table */}
            <div className="px-5 sm:px-6 py-4">
              <div className="overflow-x-auto border border-slate-300 rounded-md">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900 border-b border-slate-300">
                      <th className="py-2 px-2.5 text-center border-r border-slate-300 w-12 font-semibold">S.No.</th>
                      <th className="py-2 px-3 text-left border-r border-slate-300 font-semibold">Product Name</th>
                      <th className="py-2 px-2.5 text-center border-r border-slate-300 w-20 font-semibold">Quantity</th>
                      <th className="py-2 px-3 text-right border-r border-slate-300 w-24 font-semibold">Price</th>
                      <th className="py-2 px-3 text-right w-28 font-semibold">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={item.id || idx} className="border-b border-slate-200 last:border-b-0">
                        <td className="py-2 px-2.5 text-center border-r border-slate-200 tabular-nums">{idx + 1}</td>
                        <td className="py-2 px-3 text-slate-900 border-r border-slate-200 font-medium">{item.product_name}</td>
                        <td className="py-2 px-2.5 text-center border-r border-slate-200 tabular-nums">{item.quantity}</td>
                        <td className="py-2 px-3 text-right border-r border-slate-200 tabular-nums">{formatINR(item.price)}</td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-900 tabular-nums">{formatINR(item.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Totals */}
              <div className="mt-4 flex flex-col sm:flex-row justify-between gap-4">
                <div className="text-xs text-slate-500 max-w-xs space-y-1">
                  {invoice.notes && (
                    <p><strong className="text-slate-700">Note:</strong> {invoice.notes}</p>
                  )}
                  {settings?.terms_text && (
                    <p><strong className="text-slate-700">Terms:</strong> {settings.terms_text}</p>
                  )}
                </div>
                <div className="w-full sm:w-64 border border-slate-200 rounded-md overflow-hidden text-sm">
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                    <span className="font-medium text-slate-600">Subtotal</span>
                    <span className="tabular-nums font-medium">{formatINR(invoice.subtotal)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                    <span className="font-medium text-slate-600">Discount</span>
                    <span className="tabular-nums">{formatINR(invoice.discount)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                    <span className="font-medium text-slate-600">GST ({invoice.gst_rate}%)</span>
                    <span className="tabular-nums">{formatINR(invoice.gst_amount)}</span>
                  </div>
                  <div
                    className="flex justify-between px-3 py-2 font-bold text-base border-b border-slate-200"
                    style={{ backgroundColor: '#e8f1ff', color: primary }}
                  >
                    <span>Grand Total</span>
                    <span className="tabular-nums">{formatINR(invoice.grand_total)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5 border-b border-slate-200">
                    <span className="font-medium text-slate-600">Paid Amount</span>
                    <span className="tabular-nums text-emerald-700 font-semibold">{formatINR(invoice.paid_amount)}</span>
                  </div>
                  <div className="flex justify-between px-3 py-1.5">
                    <span className="font-semibold text-slate-700">Balance</span>
                    <span className={`tabular-nums font-bold ${invoice.balance_amount > 0 ? 'text-red-600' : 'text-emerald-700'}`}>
                      {formatINR(invoice.balance_amount)}
                    </span>
                  </div>
                </div>
              </div>

              {/* FOURTH: Owner Signature */}
              <div className="mt-10 flex items-end justify-end gap-3">
                <span className="text-sm font-bold text-slate-800 pb-1">
                  {signature?.label || 'Owner Signature'}:
                </span>
                <div className="w-40 border-b border-slate-400 flex items-end justify-center h-12 pb-1">
                  {showSig && signature?.signature_data ? (
                    <img
                      src={signature.signature_data}
                      alt="Owner signature"
                      referrerPolicy="no-referrer"
                      className="max-h-11 object-contain"
                    />
                  ) : (
                    <span className="text-xs text-slate-400 italic">Authorized Sign</span>
                  )}
                </div>
              </div>
            </div>

            {/* FIFTH: Footer */}
            <div
              className="py-2.5 text-center text-white font-display font-bold text-xs tracking-wide"
              style={{ backgroundColor: primary }}
            >
              {settings?.pdf_footer || 'Powered by MAYA BILLING APP'}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="no-print px-5 py-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-center sm:justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadInvoicePdf(payload);
                onToast('PDF downloaded successfully.');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-[#0057d9] hover:bg-[#0044ad] rounded-lg transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Download PDF
            </button>
            <button
              type="button"
              onClick={() => printInvoicePdf(payload)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Print
            </button>
            <button
              type="button"
              disabled={sharing}
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <Share2 className="w-4 h-4" />
              {sharing ? 'Sharing...' : 'Share PDF'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildWhatsAppLink(payload)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp
            </a>
            <a
              href={buildSmsLink(payload)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4" />
              SMS
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
