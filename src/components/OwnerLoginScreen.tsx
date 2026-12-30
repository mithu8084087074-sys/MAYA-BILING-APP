import React, { useEffect, useState } from 'react';
import { Crown, Eye, EyeOff, ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../api';

interface OwnerLoginScreenProps {
  onSuccess: (token: string) => void;
  onBack: () => void;
}

export const OwnerLoginScreen: React.FC<OwnerLoginScreenProps> = ({ onSuccess, onBack }) => {
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiRequest('/api/owner/status', {}, 'owner')
      .then((res) => {
        if (res.authenticated) {
          onSuccess('');
        } else {
          setNeedsSetup(Boolean(res.needsSetup));
        }
      })
      .catch(() => setNeedsSetup(false));
  }, [onSuccess]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (needsSetup && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/owner/setup' : '/api/owner/login';
      const res = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({ password }),
      }, 'owner');
      onSuccess(res.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#071f4d] flex items-center justify-center p-5 relative overflow-hidden">
      <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-[#0057d9]/30 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-blue-200 hover:text-white mb-5 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Billing App
        </button>

        <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-7 sm:p-8 text-white shadow-2xl">
          <div className="flex flex-col items-center text-center mb-6">
            <div className="w-16 h-16 rounded-2xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center mb-3">
              <Crown className="w-9 h-9 text-amber-300" />
            </div>
            <h1 className="font-display font-extrabold text-2xl">
              {needsSetup ? 'Set Owner Password' : 'Owner Login'}
            </h1>
            <p className="text-sm text-blue-200 mt-1">
              MAYA BILLING APP · Super Admin Control Panel
            </p>
          </div>

          {needsSetup && (
            <div className="mb-5 px-4 py-3 rounded-xl bg-amber-400/15 border border-amber-300/30 text-amber-100 text-xs leading-relaxed">
              First-run setup: choose your Owner Admin password. It is stored securely on the server with salted hashing and can be changed anytime inside the dashboard.
            </div>
          )}

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-500/20 border border-red-400/40 text-red-100 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-blue-100 mb-1.5">
                {needsSetup ? 'Create Owner Password' : 'Owner Password'}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-blue-200 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
                <button
                  type="button"
                  onClick={() => setShowPass((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 p-1"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {needsSetup && (
              <div>
                <label className="block text-xs font-semibold text-blue-100 mb-1.5">Confirm Password</label>
                <input
                  type={showPass ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-4 py-3 rounded-xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-300"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={loading || needsSetup === null}
              className="w-full py-3 px-4 rounded-xl bg-[#0057d9] hover:bg-[#0066ff] disabled:opacity-60 text-white font-semibold text-sm transition-colors shadow-lg"
            >
              {loading ? 'Verifying...' : needsSetup ? 'Claim Owner Access' : 'Login to Owner Dashboard'}
            </button>
          </form>

          <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-center gap-2 text-xs text-blue-200">
            <ShieldCheck className="w-4 h-4 text-emerald-300" />
            <span>Protected server-side owner authentication</span>
          </div>
        </div>
      </div>
    </div>
  );
};
