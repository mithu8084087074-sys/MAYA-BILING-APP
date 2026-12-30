import React, { useEffect, useState } from 'react';
import { Store, Upload, Trash2, Save, CheckCircle2, PenTool } from 'lucide-react';
import { apiRequest, readFileAsDataUrl } from '../api';
import { SignaturePad } from './SignaturePad';
import type { Business, SignatureRecord } from '../types';

interface BusinessRegistrationProps {
  existingBusiness?: Business | null;
  existingSignature?: SignatureRecord | null;
  isFirstLogin?: boolean;
  onSaved: (business: Business) => void;
  onToast?: (msg: string) => void;
}

export const BusinessRegistration: React.FC<BusinessRegistrationProps> = ({
  existingBusiness,
  existingSignature,
  isFirstLogin = false,
  onSaved,
  onToast,
}) => {
  const [form, setForm] = useState({
    business_name: existingBusiness?.business_name || '',
    business_mobile: existingBusiness?.business_mobile || '',
    business_email: existingBusiness?.business_email || '',
    gst_number: existingBusiness?.gst_number || '',
    gst_status: (existingBusiness?.gst_status || 'GST Registered') as 'GST Registered' | 'Non-GST',
    address: existingBusiness?.address || '',
    village_city: existingBusiness?.village_city || '',
    district: existingBusiness?.district || '',
    state: existingBusiness?.state || '',
    pin_code: existingBusiness?.pin_code || '',
  });
  const [logoPreview, setLogoPreview] = useState<string | null>(existingBusiness?.logo_data || null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [sigData, setSigData] = useState<string | null>(existingSignature?.signature_data || null);
  const [removeSig, setRemoveSig] = useState(false);
  const [sigLabel, setSigLabel] = useState(existingSignature?.label || 'Owner Signature');
  const [sigEnabled, setSigEnabled] = useState(
    existingSignature ? Boolean(existingSignature.is_enabled) : true
  );
  const [sigDirty, setSigDirty] = useState(false);

  useEffect(() => {
    if (!sigDirty && existingSignature) {
      setSigData(existingSignature.signature_data || null);
      setSigLabel(existingSignature.label || 'Owner Signature');
      setSigEnabled(Boolean(existingSignature.is_enabled));
    }
  }, [existingSignature, sigDirty]);

  const normalizeMobile = (raw: string) => {
    let digits = raw.replace(/\D/g, '');
    if (digits.length >= 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    return digits.slice(0, 10);
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLogoPreview(dataUrl);
      setRemoveLogo(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid image.');
    }
    e.target.value = '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanMobile = normalizeMobile(form.business_mobile);
    if (!form.business_name.trim()) {
      setError('Business Name is required.');
      return;
    }
    if (cleanMobile.length !== 10 || !/^[6-9]\d{9}$/.test(cleanMobile)) {
      setError('Enter a valid 10-digit Business Mobile Number.');
      return;
    }
    if (!form.address.trim()) {
      setError('Complete Business Address is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest('/api/business', {
        method: existingBusiness ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...form,
          business_mobile: cleanMobile,
          logo_data: logoPreview && logoPreview !== existingBusiness?.logo_data ? logoPreview : undefined,
          remove_logo: removeLogo,
          signature_data: sigData && sigData !== existingSignature?.signature_data ? sigData : undefined,
          remove_signature: removeSig,
          signature_label: sigLabel,
          signature_enabled: sigEnabled,
        }),
      });
      setSigDirty(false);
      onToast?.('Business details & owner signature saved permanently.');
      onSaved(res.business);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save business details.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={isFirstLogin ? 'min-h-screen bg-[#f4f7fb] py-8 px-4' : 'space-y-6'}>
      <div className={isFirstLogin ? 'max-w-2xl mx-auto' : 'max-w-4xl'}>
        {isFirstLogin && (
          <div className="bg-[#0057d9] text-white rounded-t-2xl px-6 py-5 flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Store className="w-6 h-6" />
            </div>
            <div>
              <h1 className="font-display font-bold text-xl">Business Registration</h1>
              <p className="text-xs text-blue-100">Complete your shop profile &amp; owner signature to start billing.</p>
            </div>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className={`bg-white border border-slate-200 p-6 sm:p-8 shadow-sm ${
            isFirstLogin ? 'rounded-b-2xl' : 'rounded-2xl'
          }`}
        >
          {!isFirstLogin && (
            <div className="flex items-center gap-3 mb-6 pb-4 border-b border-slate-100">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-[#0057d9] flex items-center justify-center shrink-0">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-slate-900">Business Profile &amp; Settings</h2>
                <p className="text-xs text-slate-500">Shown at the top of every generated PDF invoice.</p>
              </div>
            </div>
          )}

          {error && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {/* Logo Upload */}
          <div className="flex flex-wrap items-center gap-4 mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200">
            {logoPreview ? (
              <img
                src={logoPreview}
                alt="Business Logo"
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-xl object-cover bg-white border border-slate-200"
              />
            ) : (
              <div className="w-16 h-16 rounded-xl bg-blue-100 text-[#0057d9] flex items-center justify-center">
                <Store className="w-8 h-8" />
              </div>
            )}
            <div className="flex-1 min-w-[180px]">
              <p className="text-sm font-semibold text-slate-900">Business Logo</p>
              <p className="text-xs text-slate-500">PNG, JPG, or WEBP (under 2 MB). Appears on invoices.</p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0057d9] hover:bg-[#0044ad] rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                Upload Logo
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogoUpload} className="hidden" />
              </label>
              {logoPreview && (
                <button
                  type="button"
                  onClick={() => {
                    setLogoPreview(null);
                    setRemoveLogo(true);
                  }}
                  className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                  aria-label="Remove logo"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Business Name *</label>
              <input
                required
                value={form.business_name}
                onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                placeholder="Business Name"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Business Mobile Number *</label>
              <div className="relative flex items-center">
                <span className="absolute left-3 text-xs font-semibold text-slate-500 select-none">+91</span>
                <input
                  required
                  type="tel"
                  inputMode="numeric"
                  value={form.business_mobile}
                  onChange={(e) => setForm({ ...form, business_mobile: normalizeMobile(e.target.value) })}
                  placeholder="Business Mobile Number"
                  className="w-full pl-10 pr-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Business Email</label>
              <input
                type="email"
                value={form.business_email}
                onChange={(e) => setForm({ ...form, business_email: e.target.value })}
                placeholder="Business Email"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">GST Status</label>
              <div className="flex items-center gap-4 py-2.5">
                {(['GST Registered', 'Non-GST'] as const).map((st) => (
                  <label key={st} className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      name="gst_status"
                      checked={form.gst_status === st}
                      onChange={() => setForm({ ...form, gst_status: st })}
                      className="accent-[#0057d9] w-4 h-4"
                    />
                    <span>{st}</span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">GST Number (GSTIN)</label>
              <input
                value={form.gst_number}
                onChange={(e) => setForm({ ...form, gst_number: e.target.value.toUpperCase() })}
                placeholder="GST Number"
                disabled={form.gst_status === 'Non-GST'}
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono uppercase disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Complete Business Address *</label>
              <input
                required
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Complete Business Address"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Village / City</label>
              <input
                value={form.village_city}
                onChange={(e) => setForm({ ...form, village_city: e.target.value })}
                placeholder="Village / City"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">District</label>
              <input
                value={form.district}
                onChange={(e) => setForm({ ...form, district: e.target.value })}
                placeholder="District"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">State</label>
              <input
                value={form.state}
                onChange={(e) => setForm({ ...form, state: e.target.value })}
                placeholder="State"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">PIN Code</label>
              <input
                value={form.pin_code}
                maxLength={6}
                onChange={(e) => setForm({ ...form, pin_code: e.target.value.replace(/\D/g, '') })}
                placeholder="PIN Code"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
          </div>

          {/* Business Owner Signature Section (always visible below business details) */}
          <div className="mt-7 pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-blue-50 text-[#0057d9] flex items-center justify-center shrink-0 mt-0.5">
                  <PenTool className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900">Business Owner Signature</h3>
                  <p className="text-xs text-slate-500">
                    Upload a signature photo or draw your signature below — shown automatically on every PDF bill.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sigEnabled}
                  onChange={(e) => {
                    setSigEnabled(e.target.checked);
                    setSigDirty(true);
                  }}
                  className="accent-[#0057d9] w-4 h-4"
                />
                Show on invoices
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Signature Label</label>
              <input
                value={sigLabel}
                onChange={(e) => {
                  setSigLabel(e.target.value);
                  setSigDirty(true);
                }}
                placeholder="Owner Signature"
                className="w-full max-w-xs px-3.5 py-2 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>

            {sigData && (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <img
                    src={sigData}
                    alt="Owner Signature Preview"
                    referrerPolicy="no-referrer"
                    className="h-14 max-w-[180px] object-contain bg-white border border-slate-200 rounded-lg px-3 py-1"
                  />
                  <div className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" />
                    Signature Ready (saved with business details)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSigData(null);
                    setRemoveSig(true);
                    setSigDirty(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 rounded-lg"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove
                </button>
              </div>
            )}

            <SignaturePad
              onAutoCapture={(url) => {
                if (url) {
                  setSigData(url);
                  setRemoveSig(false);
                  setSigDirty(true);
                }
              }}
              onSaveDataUrl={(url) => {
                setSigData(url);
                setRemoveSig(false);
                setSigDirty(true);
                onToast?.('Signature captured — click Save Business Details to save.');
              }}
              onError={(m) => setError(m)}
            />
          </div>

          <div className="mt-6">
            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-white font-semibold text-sm bg-[#0057d9] hover:bg-[#0044ad] disabled:opacity-60 transition-colors"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Business Details'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
