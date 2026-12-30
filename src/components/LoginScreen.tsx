import React, { useState } from 'react';
import { Crown, Mail, Phone, UserCheck, ArrowRight, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api';
import { MayaLogo } from './MayaLogo';
import type { Business, OwnerSettings, User } from '../types';

interface LoginScreenProps {
  settings: OwnerSettings | null;
  onLoginSuccess: (token: string, user: User, business: Business | null) => void;
  onOpenOwnerLogin: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ settings, onLoginSuccess, onOpenOwnerLogin }) => {
  const [mode, setMode] = useState<'mobile' | 'google'>('mobile');
  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [smsProviderName, setSmsProviderName] = useState<string | null>(null);
  const [otpMessage, setOtpMessage] = useState('');
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [resendTimer, setResendTimer] = useState(0);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  React.useEffect(() => {
    if (resendTimer <= 0) return;
    const t = setTimeout(() => setResendTimer((v) => v - 1), 1000);
    return () => clearTimeout(t);
  }, [resendTimer]);

  const appName = settings?.app_name || 'MAYA BILLING APP';
  const tagline = settings?.app_tagline || 'Smart Billing, Smart Business';
  const primary = settings?.primary_color || '#0057d9';

  const normalizeMobileInput = (raw: string) => {
    let digits = raw.replace(/\D/g, '');
    if (digits.length >= 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    return digits.slice(0, 10);
  };

  const requestOtp = async () => {
    setError('');
    const digits = normalizeMobileInput(mobile);
    if (digits.length !== 10 || !/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    setMobile(digits);
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/otp/send', {
        method: 'POST',
        body: JSON.stringify({ mobile: digits }),
      }, 'public');
      if (res.sent) {
        setOtpSent(true);
        setSmsProviderName(res.deliveryMode === 'sms' ? (res.provider || 'SMS') : null);
        setPreviewOtp(res.previewCode || null);
        setOtpMessage(res.message || `OTP generated for +91 ${digits}.`);
        setResendTimer(30);
      } else {
        setError(res.error || 'Failed to send OTP.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await requestOtp();
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setError('Enter the 6-digit OTP code received on your mobile SMS.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/otp/verify', {
        method: 'POST',
        body: JSON.stringify({ mobile: normalizeMobileInput(mobile), otp: cleanOtp }),
      }, 'public');
      onLoginSuccess(res.token, res.user, res.business);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Please enter your Gmail or Google email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/google', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), name: name.trim() }),
      }, 'public');
      onLoginSuccess(res.token, res.user, res.business);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/demo', { method: 'POST' }, 'public');
      onLoginSuccess(res.token, res.user, res.business);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f4f7fb] flex flex-col lg:flex-row">
      {/* Left Royal Blue Branding Hero */}
      <div
        className="lg:w-[48%] text-white flex flex-col justify-between p-8 sm:p-12 lg:p-16 relative overflow-hidden"
        style={{ background: `linear-gradient(155deg, ${primary} 0%, #003a9b 100%)` }}
      >
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MayaLogo logoData={settings?.app_logo_data} size="md" inverted />
            <span className="font-display font-extrabold text-lg tracking-tight">{appName}</span>
          </div>
          <button
            type="button"
            onClick={onOpenOwnerLogin}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-200 bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
          >
            <Crown className="w-3.5 h-3.5" />
            Owner Login
          </button>
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-md">
          <div className="inline-flex items-center gap-2 mb-5">
            <MayaLogo logoData={settings?.app_logo_data} size="lg" inverted />
          </div>
          <h1 className="font-display font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight tracking-tight" style={{ textWrap: 'balance' }}>
            {tagline}
          </h1>
          <p className="mt-4 text-blue-100 text-base leading-relaxed">
            Create GST &amp; Non-GST invoices in seconds, share PDFs on WhatsApp, track customer dues, and manage your entire shop from phone or desktop.
          </p>
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-blue-50">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Instant PDF Tax Invoices</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Digital Owner Signature</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Customer Due Ledger</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              <span>Sales &amp; Payment Reports</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-blue-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Secure business data isolation · Android, Tablet &amp; Desktop ready</span>
        </div>

        {/* Subtle geometric wave background */}
        <svg className="absolute -bottom-12 -right-12 w-96 h-96 text-white/10 pointer-events-none" viewBox="0 0 200 200" fill="currentColor" aria-hidden="true">
          <circle cx="140" cy="140" r="100" />
        </svg>
      </div>

      {/* Right Authentication Form */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-lg border border-slate-200/80 p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-display font-bold text-2xl text-slate-900">Sign in to your shop</h2>
            <p className="text-sm text-slate-500 mt-1">
              First-time users will complete Business Registration after login.
            </p>
          </div>

          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-5">
            <button
              type="button"
              onClick={() => {
                setMode('mobile');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'mobile' ? 'bg-[#0057d9] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Phone className="w-4 h-4" />
              Mobile Login
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('google');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mode === 'google' ? 'bg-[#0057d9] text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Mail className="w-4 h-4" />
              Google / Gmail
            </button>
          </div>

          {error && (
            <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          {mode === 'mobile' ? (
            !otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Mobile Number</label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3.5 text-sm font-semibold text-slate-500 select-none">+91</span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      value={mobile}
                      onChange={(e) => setMobile(normalizeMobileInput(e.target.value))}
                      placeholder="Enter 10-digit mobile number"
                      className="w-full pl-12 pr-4 py-3 border border-slate-300 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0057d9] focus:border-[#0057d9]"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl text-white font-semibold text-sm bg-[#0057d9] hover:bg-[#0044ad] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
                >
                  {loading ? 'Sending OTP...' : 'Send OTP'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-4">
                <div className={`px-4 py-3.5 rounded-xl border text-sm ${
                  previewOtp
                    ? 'bg-blue-50 border-blue-200 text-blue-950'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                }`}>
                  {previewOtp ? (
                    <div className="space-y-2">
                      <p className="font-semibold">Your OTP for +91 {mobile}</p>
                      <div className="flex items-center justify-between gap-3 bg-white border border-blue-200 rounded-lg px-3.5 py-2.5">
                        <span className="font-mono font-bold text-xl tracking-[0.25em] text-[#0057d9]">
                          {previewOtp}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOtp(previewOtp)}
                          className="px-3 py-1.5 rounded-lg bg-[#0057d9] hover:bg-[#0044ad] text-white text-xs font-semibold whitespace-nowrap"
                        >
                          Auto-Fill OTP
                        </button>
                      </div>
                      <p className="text-xs opacity-75">{otpMessage}</p>
                    </div>
                  ) : (
                    <>
                      <p className="font-semibold">
                        OTP sent via {smsProviderName} SMS to +91 {mobile}
                      </p>
                      <p className="text-xs mt-1 opacity-85">{otpMessage}</p>
                    </>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Enter 6-Digit OTP</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                    placeholder="••••••"
                    className="w-full px-4 py-3 border border-slate-300 rounded-xl text-center font-mono text-lg tracking-[0.3em] focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 rounded-xl text-white font-semibold text-sm bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                >
                  {loading ? 'Verifying...' : 'Verify OTP & Login'}
                </button>
                <div className="flex items-center justify-between text-xs pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setOtpSent(false);
                      setOtp('');
                      setError('');
                    }}
                    className="text-slate-500 hover:text-slate-800"
                  >
                    Change number
                  </button>
                  <button
                    type="button"
                    disabled={resendTimer > 0 || loading}
                    onClick={requestOtp}
                    className="font-semibold text-[#0057d9] hover:underline disabled:text-slate-400 disabled:no-underline"
                  >
                    {resendTimer > 0 ? `Resend OTP in ${resendTimer}s` : 'Resend OTP'}
                  </button>
                </div>
              </form>
            )
          ) : (
            <form onSubmit={handleGoogleLogin} className="space-y-3.5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Gmail / Google Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Gmail / Google Email"
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Your Name (optional)</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Full name"
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#0057d9]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-4 rounded-xl text-white font-semibold text-sm bg-[#0057d9] hover:bg-[#0044ad] disabled:opacity-60 transition-colors flex items-center justify-center gap-2"
              >
                <Mail className="w-4 h-4" />
                {loading ? 'Signing in...' : 'Continue with Google'}
              </button>
            </form>
          )}

          <div className="my-5 flex items-center gap-3">
            <div className="h-px bg-slate-200 flex-1" />
            <span className="text-xs text-slate-400 font-medium">OR</span>
            <div className="h-px bg-slate-200 flex-1" />
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={handleDemoLogin}
            className="w-full py-3 px-4 rounded-xl text-[#0057d9] font-semibold text-sm bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors flex items-center justify-center gap-2"
          >
            <UserCheck className="w-4 h-4" />
            Demo Login (Maya Electronics)
          </button>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
            <span>By continuing, you agree to our Terms</span>
            <button
              type="button"
              onClick={onOpenOwnerLogin}
              className="text-slate-700 hover:text-[#0057d9] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Crown className="w-3.5 h-3.5 text-amber-500" />
              Super Owner
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
