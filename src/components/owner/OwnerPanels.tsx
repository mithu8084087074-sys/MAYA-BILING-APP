import React, { useEffect, useState } from 'react';
import {
  Save,
  Upload,
  Trash2,
  CheckCircle2,
  Download,
  RefreshCw,
  Plus,
  Lock,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { apiRequest, exportToCsv, formatDate, formatINR, readFileAsDataUrl } from '../../api';
import { SignaturePad } from '../SignaturePad';
import { DEFAULT_APP_LOGO } from '../MayaLogo';
import type { ActivityLog, OwnerSettings, Plan, QrSettings, SignatureRecord, Subscription } from '../../types';

// ==================== PDF & APP SETTINGS ====================
export const OwnerSettingsPanel: React.FC<{
  mode: 'pdf' | 'app';
  onSaved: (settings: OwnerSettings) => void;
  onToast: (msg: string) => void;
}> = ({ mode, onSaved, onToast }) => {
  const [form, setForm] = useState<OwnerSettings | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/api/owner/settings', {}, 'owner')
      .then((res) => {
        setForm(res.settings);
        setLogoPreview(res.settings?.app_logo_data || null);
      })
      .catch(() => {});
  }, []);

  if (!form) return <div className="p-8 text-sm text-slate-500">Loading settings...</div>;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/api/owner/settings', {
        method: 'PUT',
        body: JSON.stringify({
          ...form,
          app_logo_data: logoPreview && logoPreview !== form.app_logo_data ? logoPreview : undefined,
          remove_logo: removeLogo,
        }),
      }, 'owner');
      setForm(res.settings);
      onSaved(res.settings);
      onToast(mode === 'pdf' ? 'PDF settings saved.' : 'Application settings saved and applied.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/owner/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass }),
      }, 'owner');
      setCurPass('');
      setNewPass('');
      onToast('Owner password updated successfully.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Password change failed.');
    }
  };

  const handleLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setLogoPreview(await readFileAsDataUrl(file));
      setRemoveLogo(false);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid logo.');
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <form onSubmit={handleSave} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <h2 className="font-display font-bold text-xl text-slate-900">
          {mode === 'pdf' ? 'PDF Invoice Settings' : 'Application Settings'}
        </h2>

        {mode === 'app' ? (
          <>
            <div className="flex flex-wrap items-center gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <img src={logoPreview || DEFAULT_APP_LOGO} alt="App Logo" referrerPolicy="no-referrer" className="w-14 h-14 rounded-xl object-cover bg-white border" />
              <div className="flex-1 min-w-[160px]">
                <p className="text-sm font-semibold">Application Logo</p>
                <p className="text-xs text-slate-500">Shown on login screen and navigation</p>
              </div>
              <div className="flex items-center gap-2">
                <label className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0057d9] rounded-lg cursor-pointer inline-flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  Upload
                  <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleLogo} className="hidden" />
                </label>
                {logoPreview && (
                  <button type="button" onClick={() => { setLogoPreview(null); setRemoveLogo(true); }} className="p-2 text-red-600 hover:bg-red-50 rounded-lg">
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">App Name</label>
                <input value={form.app_name} onChange={(e) => setForm({ ...form, app_name: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">App Tagline</label>
                <input value={form.app_tagline} onChange={(e) => setForm({ ...form, app_tagline: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Primary Theme Color</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} className="w-11 h-10 rounded-lg border border-slate-300 cursor-pointer" />
                  <input value={form.primary_color} onChange={(e) => setForm({ ...form, primary_color: e.target.value })} className="flex-1 px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Default Theme</label>
                <select value={form.theme_mode} onChange={(e) => setForm({ ...form, theme_mode: e.target.value as 'light' | 'dark' })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white">
                  <option value="light">Clean Blue &amp; White (Light)</option>
                  <option value="dark">Deep Slate (Dark)</option>
                </select>
              </div>
            </div>
          </>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">PDF Footer Text</label>
              <input value={form.pdf_footer} onChange={(e) => setForm({ ...form, pdf_footer: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Number Prefix</label>
              <input value={form.invoice_prefix} onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value.toUpperCase() })} maxLength={8} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono uppercase" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Template</label>
              <select value={form.pdf_template} onChange={(e) => setForm({ ...form, pdf_template: e.target.value as OwnerSettings['pdf_template'] })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm bg-white">
                <option value="classic-blue">Classic Blue (Maya Default)</option>
                <option value="minimal-slate">Minimal Slate</option>
                <option value="emerald-pro">Emerald Pro</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">Invoice Terms &amp; Conditions</label>
              <textarea rows={3} value={form.terms_text} onChange={(e) => setForm({ ...form, terms_text: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.show_gst_label)} onChange={(e) => setForm({ ...form, show_gst_label: e.target.checked })} className="accent-[#0057d9] w-4 h-4" />
              Show GSTIN / Non-GST Label
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input type="checkbox" checked={Boolean(form.show_watermark)} onChange={(e) => setForm({ ...form, show_watermark: e.target.checked })} className="accent-[#0057d9] w-4 h-4" />
              Show Background Watermark
            </label>
          </div>
        )}

        <button type="submit" disabled={saving} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>

      {mode === 'app' && (
        <form onSubmit={handlePasswordChange} className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <h3 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0057d9]" />
            Change Owner Password
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Current Password</label>
              <input type="password" required value={curPass} onChange={(e) => setCurPass(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">New Password (min 6 chars)</label>
              <input type="password" required minLength={6} value={newPass} onChange={(e) => setNewPass(e.target.value)} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
            </div>
          </div>
          <button type="submit" className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold">
            Update Password
          </button>
        </form>
      )}
    </div>
  );
};

// ==================== OWNER SIGNATURE ====================
export const OwnerSignaturePanel: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const [sig, setSig] = useState<SignatureRecord | null>(null);
  const [label, setLabel] = useState('Owner Signature');
  const [enabled, setEnabled] = useState(true);

  const load = async () => {
    const res = await apiRequest('/api/owner/signature', {}, 'owner');
    setSig(res.signature);
    setLabel(res.signature?.label || 'Owner Signature');
    setEnabled(Boolean(res.signature?.is_enabled));
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const saveSig = async (dataUrl?: string | null, remove = false) => {
    try {
      const res = await apiRequest('/api/owner/signature', {
        method: 'PUT',
        body: JSON.stringify({
          signature_data: remove ? undefined : dataUrl,
          label,
          is_enabled: enabled,
          remove,
        }),
      }, 'owner');
      setSig(res.signature);
      onToast(remove ? 'Signature removed.' : 'Owner signature saved for all invoices.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Save failed.');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-xl text-slate-900">Owner Signature Settings</h2>
          <p className="text-xs text-slate-500">Automatically displayed on future PDF invoices when enabled.</p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="accent-[#0057d9] w-4 h-4"
          />
          Enable on Invoices
        </label>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Signature Label</label>
        <input value={label} onChange={(e) => setLabel(e.target.value)} className="w-full max-w-xs px-3.5 py-2 border border-slate-300 rounded-xl text-sm" />
      </div>

      {sig?.signature_data && (
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={sig.signature_data} alt="Owner signature preview" referrerPolicy="no-referrer" className="h-16 bg-white border border-slate-200 rounded-lg px-4 py-1 object-contain" />
            <span className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              Active Preview
            </span>
          </div>
          <button type="button" onClick={() => saveSig(null, true)} className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100">
            Remove
          </button>
        </div>
      )}

      <SignaturePad
        onSaveDataUrl={(url) => saveSig(url, false)}
        onError={(m) => onToast(m)}
      />

      <button type="button" onClick={() => saveSig(undefined, false)} className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm">
        <Save className="w-4 h-4" />
        Save Signature Settings
      </button>
    </div>
  );
};

// ==================== QR CODE PAYMENT SETTINGS ====================
export const OwnerQrPanel: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const [qr, setQr] = useState<QrSettings | null>(null);
  const [pendingQr, setPendingQr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest('/api/owner/qr', {}, 'owner')
      .then((res) => setQr(res.qr))
      .catch(() => {});
  }, []);

  if (!qr) return <div className="p-8 text-sm text-slate-500">Loading QR settings...</div>;

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file);
      setPendingQr(dataUrl);
      setQr({ ...qr, qr_image_data: dataUrl });
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Invalid QR image.');
    }
    e.target.value = '';
  };

  const handleSave = async (remove = false) => {
    setSaving(true);
    try {
      const res = await apiRequest('/api/owner/qr', {
        method: 'PUT',
        body: JSON.stringify({
          qr_image_data: !remove && pendingQr ? pendingQr : undefined,
          upi_id: qr.upi_id,
          payment_instructions: qr.payment_instructions,
          plan_price_label: qr.plan_price_label,
          is_active: Boolean(qr.is_active),
          remove,
        }),
      }, 'owner');
      setQr(res.qr);
      setPendingQr(null);
      onToast(remove ? 'QR code removed.' : 'QR Code updated successfully.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save QR settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="flex flex-col items-center text-center space-y-4">
        <h2 className="font-display font-bold text-lg text-slate-900">My QR Code Payment Settings</h2>
        {qr.qr_image_data ? (
          <img src={qr.qr_image_data} alt="Payment QR" referrerPolicy="no-referrer" className="w-56 h-56 object-contain border border-slate-200 rounded-2xl p-2 bg-white shadow-sm" />
        ) : (
          <div className="w-56 h-56 rounded-2xl border-2 border-dashed border-slate-300 flex items-center justify-center text-sm text-slate-400">
            No QR uploaded
          </div>
        )}
        <div className="flex flex-wrap justify-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white text-xs font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            {qr.qr_image_data ? 'Change QR Code' : 'Upload QR Code'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleUpload} className="hidden" />
          </label>
          {qr.qr_image_data && (
            <button type="button" onClick={() => handleSave(true)} className="px-4 py-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-semibold">
              Remove QR
            </button>
          )}
        </div>
        <p className="text-xs font-semibold text-emerald-700">
          {qr.is_active ? 'QR Code Active on Upgrade Screen' : 'QR Code Hidden'}
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">UPI ID</label>
          <input value={qr.upi_id} onChange={(e) => setQr({ ...qr, upi_id: e.target.value })} placeholder="UPI ID" className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Plan Price Display</label>
          <input value={qr.plan_price_label} onChange={(e) => setQr({ ...qr, plan_price_label: e.target.value })} placeholder="₹499 / Year" className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Payment Instructions</label>
          <textarea rows={3} value={qr.payment_instructions} onChange={(e) => setQr({ ...qr, payment_instructions: e.target.value })} className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm" />
        </div>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
          <input type="checkbox" checked={Boolean(qr.is_active)} onChange={(e) => setQr({ ...qr, is_active: e.target.checked })} className="accent-[#0057d9] w-4 h-4" />
          Show QR Code to Users
        </label>
        <button type="button" disabled={saving} onClick={() => handleSave(false)} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save QR Settings'}
        </button>
      </div>
    </div>
  );
};

// ==================== SUBSCRIPTIONS & PLANS ====================
export const OwnerPlansPanel: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [newPlan, setNewPlan] = useState({ name: '', price: '999', duration_days: '365', duration_label: 'Year', max_products: '-1', features: 'All Features\nPriority Support' });

  const load = async () => {
    const [p, s] = await Promise.all([
      apiRequest('/api/owner/plans', {}, 'owner'),
      apiRequest('/api/owner/subscriptions', {}, 'owner'),
    ]);
    setPlans(p.plans || []);
    setSubs(s.subscriptions || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const updatePlan = async (plan: Plan, patch: Partial<Plan>) => {
    try {
      const res = await apiRequest(`/api/owner/plans/${plan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...plan, ...patch }),
      }, 'owner');
      setPlans(res.plans);
      onToast('Plan updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiRequest('/api/owner/plans', {
        method: 'POST',
        body: JSON.stringify({
          name: newPlan.name,
          price: Number(newPlan.price),
          duration_days: Number(newPlan.duration_days),
          duration_label: newPlan.duration_label,
          max_products: Number(newPlan.max_products),
          features: newPlan.features.split('\n').map((x) => x.trim()).filter(Boolean),
        }),
      }, 'owner');
      setPlans(res.plans);
      setNewPlan({ name: '', price: '999', duration_days: '365', duration_label: 'Year', max_products: '-1', features: '' });
      onToast('New plan created.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Create failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {plans.map((p) => (
          <div key={p.id} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <input
                value={p.name}
                onChange={(e) => setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)))}
                className="font-display font-bold text-lg text-slate-900 border-b border-transparent focus:border-[#0057d9] outline-none flex-1"
              />
              <button
                type="button"
                onClick={() => updatePlan(p, { is_active: !p.is_active })}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${p.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
              >
                {p.is_active ? 'Enabled' : 'Disabled'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="text-slate-500">Price (₹)</label>
                <input type="number" value={p.price} onChange={(e) => setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, price: Number(e.target.value) } : x)))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums mt-0.5" />
              </div>
              <div>
                <label className="text-slate-500">Duration</label>
                <input value={p.duration_label} onChange={(e) => setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, duration_label: e.target.value } : x)))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg mt-0.5" />
              </div>
              <div>
                <label className="text-slate-500">Days</label>
                <input type="number" value={p.duration_days} onChange={(e) => setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, duration_days: Number(e.target.value) } : x)))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums mt-0.5" />
              </div>
            </div>
            <textarea
              rows={3}
              value={p.features.join('\n')}
              onChange={(e) => setPlans((prev) => prev.map((x) => (x.id === p.id ? { ...x, features: e.target.value.split('\n') } : x)))}
              className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs"
            />
            <div className="flex items-center justify-between">
              <button type="button" onClick={() => updatePlan(p, {})} className="px-4 py-1.5 rounded-lg bg-[#0057d9] text-white text-xs font-semibold">
                Save Plan
              </button>
              {p.id !== 'plan_free' && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiRequest(`/api/owner/plans/${p.id}`, { method: 'DELETE' }, 'owner');
                    setPlans(res.plans);
                    onToast('Plan deleted.');
                  }}
                  className="text-xs font-semibold text-red-600 hover:underline"
                >
                  Delete
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Create New Plan */}
      <form onSubmit={createPlan} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 max-w-2xl">
        <h3 className="font-display font-bold text-base flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-[#0057d9]" />
          Create Custom Plan
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <input required placeholder="Plan Name" value={newPlan.name} onChange={(e) => setNewPlan({ ...newPlan, name: e.target.value })} className="col-span-2 px-3 py-2 border border-slate-300 rounded-xl text-sm" />
          <input required type="number" placeholder="Price" value={newPlan.price} onChange={(e) => setNewPlan({ ...newPlan, price: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-xl text-sm tabular-nums" />
          <input required placeholder="Label (e.g. Year)" value={newPlan.duration_label} onChange={(e) => setNewPlan({ ...newPlan, duration_label: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-xl text-sm" />
        </div>
        <textarea rows={2} placeholder="Features (one per line)" value={newPlan.features} onChange={(e) => setNewPlan({ ...newPlan, features: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs" />
        <button type="submit" className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">Add Plan</button>
      </form>

      {/* Active Subscriptions */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-display font-bold text-base">Active Subscriptions</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 text-left">User</th>
                <th className="py-2.5 px-4 text-left">Business</th>
                <th className="py-2.5 px-4 text-left">Plan</th>
                <th className="py-2.5 px-4 text-right">Price</th>
                <th className="py-2.5 px-4 text-left">Expires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {subs.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 px-4 font-medium">{s.user_name || '—'}</td>
                  <td className="py-2.5 px-4 text-slate-600">{s.business_name || '—'}</td>
                  <td className="py-2.5 px-4 font-semibold text-[#0057d9]">{s.plan_name}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums">{formatINR(s.price)}</td>
                  <td className="py-2.5 px-4 text-slate-500">{s.expires_at ? formatDate(s.expires_at) : 'Lifetime'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

// ==================== REPORTS, BACKUP, LOGS ====================
export const OwnerReportsPanel: React.FC = () => {
  const [data, setData] = useState<{
    dailyBilling: Array<{ date: string; volume: number; invoices: number }>;
    planBreakdown: Array<{ plan: string; users: number }>;
  } | null>(null);

  useEffect(() => {
    apiRequest('/api/owner/reports', {}, 'owner').then(setData).catch(() => {});
  }, []);

  if (!data) return <div className="p-8 text-sm text-slate-500">Loading analytics...</div>;

  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <h2 className="font-display font-bold text-xl text-slate-900">Platform Reports &amp; Analytics</h2>
        <button type="button" onClick={() => exportToCsv('maya_platform_billing.csv', data.dailyBilling)} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-semibold">
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h3 className="font-display font-bold text-sm mb-4">Daily Billing Volume</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.dailyBilling}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} tickFormatter={(v) => String(v).slice(5)} />
                <YAxis tick={{ fontSize: 11 }} width={52} />
                <Tooltip formatter={(val) => formatINR(Number(val))} />
                <Bar dataKey="volume" fill="#0057d9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-5">
          <h3 className="font-display font-bold text-sm mb-4">Users by Plan</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.planBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="plan" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="users" fill="#16a34a" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export const OwnerBackupPanel: React.FC<{ onToast: (msg: string) => void }> = ({ onToast }) => {
  const [busy, setBusy] = useState(false);

  const handleExport = async () => {
    setBusy(true);
    try {
      const dump = await apiRequest('/api/owner/backup', {}, 'owner');
      const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `maya_billing_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      onToast('Backup JSON exported successfully.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await apiRequest('/api/owner/restore', {
        method: 'POST',
        body: JSON.stringify(parsed),
      }, 'owner');
      onToast(`Restored ${res.restored} configuration records.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Restore failed — invalid JSON backup.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 max-w-2xl space-y-5">
      <h2 className="font-display font-bold text-xl text-slate-900">Backup &amp; Restore</h2>
      <p className="text-sm text-slate-600">
        Export a full JSON snapshot of all database tables (users, businesses, products, customers, invoices, payments, plans, settings, signatures, logs), or restore configuration settings from a saved backup.
      </p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={busy} onClick={handleExport} className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-semibold text-sm">
          <Download className="w-4 h-4" />
          Download Full Backup (JSON)
        </button>
        <label className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm cursor-pointer">
          <RefreshCw className="w-4 h-4" />
          Restore Config Backup
          <input type="file" accept="application/json" onChange={handleRestore} className="hidden" />
        </label>
      </div>
    </div>
  );
};

export const OwnerLogsPanel: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  useEffect(() => {
    apiRequest('/api/owner/logs', {}, 'owner').then((r) => setLogs(r.logs || [])).catch(() => {});
  }, []);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-100">
        <h2 className="font-display font-bold text-lg text-slate-900">Activity Logs</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
            <tr>
              <th className="py-2.5 px-4 text-left">Time</th>
              <th className="py-2.5 px-4 text-left">Actor</th>
              <th className="py-2.5 px-4 text-left">Action</th>
              <th className="py-2.5 px-4 text-left">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="py-2.5 px-4 text-xs text-slate-500 whitespace-nowrap font-mono">{new Date(l.created_at).toLocaleString('en-IN')}</td>
                <td className="py-2.5 px-4 font-medium whitespace-nowrap">{l.actor_name}</td>
                <td className="py-2.5 px-4 font-mono text-xs text-[#0057d9] whitespace-nowrap">{l.action}</td>
                <td className="py-2.5 px-4 text-slate-600">{l.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
