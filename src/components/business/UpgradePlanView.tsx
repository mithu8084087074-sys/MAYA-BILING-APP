import React, { useEffect, useState } from 'react';
import { Crown, Check, Upload, CheckCircle2, Clock, QrCode, ArrowLeft } from 'lucide-react';
import { apiRequest, formatDate, formatINR, readFileAsDataUrl } from '../../api';
import type { Plan, QrSettings, Subscription, UpgradeRequest } from '../../types';

interface UpgradePlanViewProps {
  onBack: () => void;
  onToast: (msg: string) => void;
}

export const UpgradePlanView: React.FC<UpgradePlanViewProps> = ({ onBack, onToast }) => {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [qr, setQr] = useState<QrSettings | null>(null);
  const [currentPlanId, setCurrentPlanId] = useState('plan_free');
  const [planExpiry, setPlanExpiry] = useState<string | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [requests, setRequests] = useState<UpgradeRequest[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [txRef, setTxRef] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    const res = await apiRequest('/api/upgrade/info');
    setPlans(res.plans || []);
    setQr(res.qr || null);
    setCurrentPlanId(res.currentPlanId || 'plan_free');
    setPlanExpiry(res.planExpiry || null);
    setSubscription(res.subscription || null);
    setRequests(res.requests || []);
  };

  useEffect(() => {
    load().catch(() => {});
  }, []);

  const handleScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setScreenshot(await readFileAsDataUrl(file));
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid screenshot.');
    }
    e.target.value = '';
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setError('');
    if (!txRef.trim() || txRef.trim().length < 4) {
      setError('Enter your UPI transaction / UTR reference number.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/upgrade/request', {
        method: 'POST',
        body: JSON.stringify({
          plan_id: selectedPlan.id,
          transaction_ref: txRef.trim(),
          screenshot_data: screenshot || undefined,
        }),
      });
      setSubmitted(true);
      setTxRef('');
      setScreenshot(null);
      await load();
      onToast('Upgrade request submitted for Owner verification.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit upgrade request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center shadow-sm space-y-4">
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h2 className="font-display font-extrabold text-2xl text-slate-900">Upgrade Request Submitted!</h2>
        <p className="text-sm text-slate-600 leading-relaxed">
          Your payment reference is <strong>Pending Approval</strong>. Once the Owner verifies your payment, your Premium Plan will be activated automatically.
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => {
              setSubmitted(false);
              setSelectedPlan(null);
            }}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold"
          >
            View Requests
          </button>
          <button
            type="button"
            onClick={onBack}
            className="px-5 py-2.5 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white text-sm font-semibold"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">Upgrade Plan</h1>
          <p className="text-sm text-slate-500">
            Active: <strong>{plans.find((p) => p.id === currentPlanId)?.name || 'Free Plan'}</strong>
            {planExpiry ? ` · Expires ${formatDate(planExpiry)}` : ' · Lifetime'}
            {subscription?.status ? ` · ${subscription.status}` : ''}
          </p>
        </div>
        {selectedPlan && (
          <button
            type="button"
            onClick={() => setSelectedPlan(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="w-4 h-4" />
            All Plans
          </button>
        )}
      </div>

      {!selectedPlan ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {plans.map((plan) => {
            const isCurrent = plan.id === currentPlanId;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-6 border flex flex-col justify-between ${
                  plan.is_popular
                    ? 'bg-gradient-to-b from-amber-50 to-white border-amber-300 shadow-md'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="font-display font-extrabold text-xl text-slate-900 flex items-center gap-2">
                      {plan.is_popular && <Crown className="w-5 h-5 text-amber-500" />}
                      {plan.name}
                    </h2>
                    {plan.is_popular && (
                      <span className="text-xs font-bold text-amber-800">Most Popular</span>
                    )}
                  </div>
                  <div className="mb-5">
                    <span className="font-display font-extrabold text-3xl text-slate-900 tabular-nums">
                      {formatINR(plan.price)}
                    </span>
                    <span className="text-sm text-slate-500 ml-1">/ {plan.duration_label}</span>
                  </div>
                  <ul className="space-y-2.5 text-sm text-slate-700 mb-6">
                    {plan.features.map((feat, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {isCurrent ? (
                  <div className="w-full py-2.5 text-center rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold">
                    Current Plan
                  </div>
                ) : plan.price === 0 ? (
                  <div className="w-full py-2.5 text-center rounded-xl bg-slate-100 text-slate-600 text-sm font-semibold">
                    Default Free Tier
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSelectedPlan(plan)}
                    className="w-full py-3 rounded-xl bg-[#0057d9] hover:bg-[#0044ad] text-white font-bold text-sm transition-colors"
                  >
                    Upgrade Now
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* QR Payment & Verification Submission */
        <form onSubmit={handleSubmitRequest} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="flex flex-col items-center text-center space-y-4">
            <h2 className="font-display font-bold text-lg text-slate-900 flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#0057d9]" />
              Pay via UPI QR Code
            </h2>
            {qr?.qr_image_data && qr.is_active ? (
              <img
                src={qr.qr_image_data}
                alt="Owner UPI QR Code"
                referrerPolicy="no-referrer"
                className="w-56 h-56 object-contain border border-slate-200 rounded-2xl p-2 bg-white shadow-sm"
              />
            ) : (
              <div className="w-56 h-56 rounded-2xl border-2 border-dashed border-slate-300 flex items-center justify-center text-sm text-slate-400 p-4">
                Owner has not uploaded a QR code yet.
              </div>
            )}
            <div className="space-y-1 text-sm">
              <p className="font-mono font-bold text-[#0057d9]">{qr?.upi_id || 'UPI not set'}</p>
              <p className="text-slate-600 text-xs max-w-xs">{qr?.payment_instructions}</p>
            </div>
            <div className="px-4 py-2 rounded-xl bg-blue-50 text-[#0057d9] font-bold text-sm tabular-nums">
              {selectedPlan.name}: {formatINR(selectedPlan.price)} / {selectedPlan.duration_label}
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="font-display font-bold text-lg text-slate-900">Submit Payment Details</h3>
            <p className="text-xs text-slate-500">
              After paying, enter your UTR / Transaction Reference and optionally upload a screenshot. Access unlocks after manual Owner verification.
            </p>
            {error && <div className="px-3.5 py-2.5 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Transaction / UTR Reference Number *</label>
              <input
                required
                value={txRef}
                onChange={(e) => setTxRef(e.target.value)}
                placeholder="Transaction / UTR Reference"
                className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Payment Screenshot (Optional)</label>
              <label className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-blue-50 hover:bg-blue-100 text-[#0057d9] font-semibold text-sm cursor-pointer border border-blue-200">
                <Upload className="w-4 h-4" />
                {screenshot ? 'Screenshot Attached · Change' : 'Upload Payment Screenshot'}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleScreenshot} className="hidden" />
              </label>
              {screenshot && (
                <img
                  src={screenshot}
                  alt="Payment screenshot preview"
                  referrerPolicy="no-referrer"
                  className="mt-2 h-28 rounded-lg object-contain border border-slate-200 bg-slate-50 p-1"
                />
              )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm"
            >
              {submitting ? 'Submitting...' : 'Submit Upgrade Request'}
            </button>
          </div>
        </form>
      )}

      {/* User's Upgrade Request History */}
      {requests.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center gap-2">
            <Clock className="w-4 h-4 text-slate-500" />
            <h3 className="font-display font-bold text-base text-slate-900">Your Upgrade Requests</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 text-left font-semibold">Date</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Plan</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Ref / UTR</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Amount</th>
                  <th className="py-2.5 px-4 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((r) => (
                  <tr key={r.id}>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{formatDate(r.created_at)}</td>
                    <td className="py-3 px-4 font-semibold">{r.plan_name}</td>
                    <td className="py-3 px-4 font-mono text-xs">{r.transaction_ref}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatINR(r.amount)}</td>
                    <td className="py-3 px-4 capitalize font-semibold">
                      <span className={r.status === 'approved' ? 'text-emerald-700' : r.status === 'rejected' ? 'text-red-600' : 'text-amber-700'}>
                        {r.status === 'pending' ? 'Pending Approval' : r.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
