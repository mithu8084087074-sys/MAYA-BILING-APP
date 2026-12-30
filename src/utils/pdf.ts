import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Business, Invoice, InvoiceItem, OwnerSettings, SignatureRecord } from '../types';

export interface InvoicePdfPayload {
  invoice: Invoice;
  items: InvoiceItem[];
  business: Business;
  signature?: SignatureRecord | null;
  settings?: OwnerSettings | null;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#0057d9';
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function pdfCurrency(val: number): string {
  return 'Rs. ' + Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function buildInvoicePdfDoc(payload: InvoicePdfPayload): jsPDF {
  const { invoice, items, business, signature, settings } = payload;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentW = pageW - margin * 2;

  const tpl = settings?.pdf_template || 'classic-blue';
  const primaryHex =
    tpl === 'emerald-pro' ? '#047857' : tpl === 'minimal-slate' ? '#1e293b' : settings?.primary_color || '#0057d9';
  const [pr, pg, pb] = hexToRgb(primaryHex);

  // Subtle watermark if enabled
  if (settings?.show_watermark) {
    doc.saveGraphicsState();
    doc.setTextColor(232, 236, 242);
    doc.setFontSize(46);
    doc.setFont('helvetica', 'bold');
    doc.text(settings.app_name || 'MAYA BILLING APP', pageW / 2, 155, { align: 'center', angle: 35 });
    doc.restoreGraphicsState();
  }

  // ===== FIRST: BUSINESS DETAILS =====
  let y = 16;
  const hasLogo = Boolean(business.logo_data);
  if (hasLogo && business.logo_data) {
    try {
      const fmt = business.logo_data.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(business.logo_data, fmt, margin, y, 22, 22);
    } catch {
      // skip invalid image gracefully
    }
  } else {
    doc.setFillColor(pr, pg, pb);
    doc.roundedRect(margin, y, 20, 20, 4, 4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    const initials = (business.business_name || 'MB')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    doc.text(initials || 'MB', margin + 10, y + 12.5, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(business.business_name || 'Business Name', pageW / 2 + 6, y + 6, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  const fullAddr = [business.address, business.village_city, business.district, business.state, business.pin_code]
    .filter(Boolean)
    .join(', ');
  const addrLines = doc.splitTextToSize(fullAddr, contentW - 34);
  doc.text(addrLines, pageW / 2 + 6, y + 11.5, { align: 'center' });
  const contactY = y + 11.5 + addrLines.length * 4.2;
  const contactLine = `Mob: ${business.business_mobile}${business.business_email ? ` · Email: ${business.business_email}` : ''}`;
  doc.text(contactLine, pageW / 2 + 6, contactY, { align: 'center' });

  const showGst = settings?.show_gst_label !== 0 && settings?.show_gst_label !== false;
  let barY = contactY + 6;
  if (showGst) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    const gstText =
      business.gst_status === 'GST Registered' && business.gst_number
        ? `GSTIN: ${business.gst_number}`
        : 'Non-GST Invoice';
    doc.text(gstText, pageW / 2 + 6, barY, { align: 'center' });
    barY += 5;
  }

  // TAX INVOICE Header Bar
  barY = Math.max(barY, 44);
  doc.setFillColor(pr, pg, pb);
  doc.rect(margin, barY, contentW, 9, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(business.gst_status === 'GST Registered' ? 'TAX INVOICE' : 'BILL / INVOICE', pageW / 2, barY + 6.2, { align: 'center' });

  // ===== SECOND: CUSTOMER DETAILS =====
  const custY = barY + 15;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('Customer Details:', margin, custY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.8);
  doc.setTextColor(51, 65, 85);
  doc.text(invoice.customer_name, margin, custY + 5.5);
  doc.text(`Mob: ${invoice.customer_mobile}`, margin, custY + 10.5);
  if (invoice.customer_address) {
    doc.text(`Address: ${invoice.customer_address}`, margin, custY + 15.5);
  }

  // Right-side invoice meta
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Invoice No: ${invoice.invoice_number}`, pageW - margin, custY, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.text(`Date: ${invoice.invoice_date}`, pageW - margin, custY + 5.5, { align: 'right' });
  doc.text(`Payment: ${invoice.payment_method} (${invoice.payment_status})`, pageW - margin, custY + 10.5, { align: 'right' });

  // ===== THIRD: PRODUCT BILL DETAILS TABLE =====
  const tableStartY = custY + (invoice.customer_address ? 22 : 17);
  autoTable(doc, {
    startY: tableStartY,
    margin: { left: margin, right: margin },
    head: [['S.No.', 'Product Name', 'Quantity', 'Price', 'Total']],
    body: items.map((item, idx) => [
      String(idx + 1),
      item.product_name,
      String(item.quantity),
      pdfCurrency(item.price),
      pdfCurrency(item.total),
    ]),
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 9.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    bodyStyles: {
      textColor: [30, 41, 59],
      fontSize: 9.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      cellPadding: 3.5,
    },
    columnStyles: {
      0: { cellWidth: 16, halign: 'center' },
      1: { halign: 'left' },
      2: { cellWidth: 24, halign: 'center' },
      3: { cellWidth: 32, halign: 'right' },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || tableStartY + 20) + 2;

  // Summary block aligned right
  const summaryRows: Array<[string, string, boolean]> = [
    ['Subtotal', pdfCurrency(invoice.subtotal), false],
    ['Discount', pdfCurrency(invoice.discount), false],
    [`GST (${invoice.gst_rate}%)`, pdfCurrency(invoice.gst_amount), false],
    ['Grand Total', pdfCurrency(invoice.grand_total), true],
    ['Paid Amount', pdfCurrency(invoice.paid_amount), false],
    ['Balance', pdfCurrency(invoice.balance_amount), false],
  ];

  autoTable(doc, {
    startY: finalY,
    margin: { left: pageW - margin - 82, right: margin },
    body: summaryRows.map(([k, v]) => [k, v]),
    theme: 'plain',
    styles: {
      fontSize: 9.8,
      cellPadding: { top: 2.6, bottom: 2.6, left: 4, right: 3 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
    },
    columnStyles: {
      0: { halign: 'left', textColor: [51, 65, 85], fontStyle: 'bold', cellWidth: 42 },
      1: { halign: 'right', textColor: [15, 23, 42], cellWidth: 40 },
    },
    didParseCell(hook) {
      if (hook.row.index === 3) {
        hook.cell.styles.fillColor = [232, 241, 255];
        hook.cell.styles.textColor = [pr, pg, pb];
        hook.cell.styles.fontStyle = 'bold';
        hook.cell.styles.fontSize = 10.5;
      }
      if (hook.row.index === 5 && invoice.balance_amount > 0) {
        hook.cell.styles.textColor = [185, 28, 28];
        hook.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const afterSumY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || finalY + 42) + 12;

  // Terms/notes on left
  if (settings?.terms_text || invoice.notes) {
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.text('Terms & Notes:', margin, afterSumY - 4);
    doc.setFont('helvetica', 'normal');
    const noteText = [invoice.notes, settings?.terms_text].filter(Boolean).join(' · ');
    doc.text(doc.splitTextToSize(noteText, contentW - 85), margin, afterSumY + 1);
  }

  // ===== FOURTH: OWNER SIGNATURE =====
  const sigY = Math.max(afterSumY + 22, 238);
  const sigLabel = `${signature?.label || 'Owner Signature'}:`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(sigLabel, pageW - margin - 68, sigY);

  const showSig = signature && (signature.is_enabled === 1 || signature.is_enabled === true) && signature.signature_data;
  if (showSig && signature.signature_data) {
    try {
      const fmt = signature.signature_data.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(signature.signature_data, fmt, pageW - margin - 42, sigY - 13, 38, 15);
    } catch {
      // ignore invalid sig image
    }
  }
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(pageW - margin - 44, sigY + 2, pageW - margin, sigY + 2);

  // ===== FIFTH: PDF FOOTER =====
  const footY = 276;
  doc.setFillColor(pr, pg, pb);
  doc.rect(margin, footY, contentW, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(settings?.pdf_footer || 'Powered by MAYA BILLING APP', pageW / 2, footY + 6.6, { align: 'center' });

  return doc;
}

export function downloadInvoicePdf(payload: InvoicePdfPayload) {
  const doc = buildInvoicePdfDoc(payload);
  doc.save(`${payload.invoice.invoice_number}.pdf`);
}

export function printInvoicePdf(payload: InvoicePdfPayload) {
  const doc = buildInvoicePdfDoc(payload);
  doc.autoPrint();
  const blob = doc.output('blob');
  const url = URL.createObjectURL(blob);
  const iframe = document.createElement('iframe');
  iframe.style.display = 'none';
  iframe.src = url;
  document.body.appendChild(iframe);
  iframe.onload = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        document.body.removeChild(iframe);
        URL.revokeObjectURL(url);
      }, 60_000);
    }
  };
}

export async function shareInvoicePdf(payload: InvoicePdfPayload): Promise<string> {
  const { invoice, business } = payload;
  const doc = buildInvoicePdfDoc(payload);
  const blob = doc.output('blob');
  const file = new File([blob], `${invoice.invoice_number}.pdf`, { type: 'application/pdf' });
  const text = `Invoice ${invoice.invoice_number} from ${business.business_name} · Total: Rs. ${invoice.grand_total} · Paid: Rs. ${invoice.paid_amount} · Balance: Rs. ${invoice.balance_amount}. Powered by MAYA BILLING APP`;

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ title: `Invoice ${invoice.invoice_number}`, text, files: [file] });
    return 'Shared PDF successfully.';
  }
  if (navigator.share) {
    await navigator.share({ title: `Invoice ${invoice.invoice_number}`, text });
    return 'Shared invoice summary.';
  }
  downloadInvoicePdf(payload);
  await navigator.clipboard?.writeText(text).catch(() => {});
  return 'PDF downloaded and invoice summary copied to clipboard.';
}

export function buildWhatsAppLink(payload: InvoicePdfPayload): string {
  const { invoice, business, settings } = payload;
  const digits = invoice.customer_mobile.replace(/\D/g, '');
  const phone = digits.length === 10 ? `91${digits}` : digits;
  const msg =
    `*${business.business_name}* - Tax Invoice\n` +
    `Invoice No: ${invoice.invoice_number}\n` +
    `Date: ${invoice.invoice_date}\n` +
    `Customer: ${invoice.customer_name}\n` +
    `Grand Total: ₹${invoice.grand_total}\n` +
    `Paid: ₹${invoice.paid_amount}\n` +
    `Balance: ₹${invoice.balance_amount}\n` +
    `Status: ${invoice.payment_status}\n\n` +
    `${settings?.pdf_footer || 'Powered by MAYA BILLING APP'}`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
}

export function buildSmsLink(payload: InvoicePdfPayload): string {
  const { invoice, business } = payload;
  const digits = invoice.customer_mobile.replace(/\D/g, '');
  const msg = `${business.business_name}: Invoice ${invoice.invoice_number} Total Rs.${invoice.grand_total}, Paid Rs.${invoice.paid_amount}, Balance Rs.${invoice.balance_amount}. Thank you!`;
  return `sms:${digits}?body=${encodeURIComponent(msg)}`;
}
