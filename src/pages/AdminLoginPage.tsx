import { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { MESSAGES, type BilingualMessage } from '../../shared/messages';
import type { AuthUser } from '../../shared/types';
import { ApiError, apiRequest, isValidEmailClient } from '../lib/api';
import { BilingualAlert } from '../components/BilingualAlert';
import { BrandMark } from '../components/BrandMark';

interface AdminLoginPageProps {
  onAdminLoginSuccess: (token: string, user: AuthUser) => void;
  onBackToSite: () => void;
}

interface AdminAuthStatus {
  configured: boolean;
  envManaged: boolean;
}

export function AdminLoginPage({
  onAdminLoginSuccess,
  onBackToSite,
}: AdminLoginPageProps) {
  const [status, setStatus] = useState<AdminAuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  useEffect(() => {
    apiRequest<AdminAuthStatus>('/api/admin/auth/status')
      .then((res) => {
        setStatus(res);
      })
      .catch((err) => {
        if (err instanceof ApiError) setError(err.bilingual);
      })
      .finally(() => setLoadingStatus(false));
  }, []);

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmailClient(email)) {
      setError(MESSAGES.EMAIL_INVALID);
      return;
    }
    if (password.length < 8) {
      setError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }
    if (password !== confirmPassword) {
      setError(MESSAGES.PASSWORD_MISMATCH);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/admin/auth/claim', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      onAdminLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmailClient(email)) {
      setError(MESSAGES.EMAIL_INVALID);
      return;
    }
    if (password.length < 8) {
      setError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/admin/auth/login', {
        method: 'POST',
        body: { email: email.trim(), password },
      });
      onAdminLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F172A] text-slate-100 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-[1200px] w-full mx-auto flex items-center justify-between">
        <BrandMark height={32} inverted />

        <button
          type="button"
          onClick={onBackToSite}
          className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Back to Public Site
        </button>
      </div>

      <main className="w-full max-w-[460px] mx-auto my-12">
        <div className="rounded-xl border border-slate-800 bg-white text-slate-950 p-6 sm:p-8 space-y-6">
          {loadingStatus ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-6 w-48 bg-slate-200 rounded" />
              <div className="h-10 w-full bg-slate-100 rounded" />
              <div className="h-10 w-full bg-slate-100 rounded" />
            </div>
          ) : status && !status.configured ? (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-indigo-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  First-Run Administrator Setup
                </p>
                <h1 className="font-display text-2xl font-bold text-slate-950">
                  Claim Admin Account
                </h1>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Enter your administrator email and choose an initial password. It will be salted
                  and hashed in the database.
                </p>
              </div>

              <BilingualAlert message={error} variant="error" />

              <form onSubmit={handleClaim} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="claim-admin-email" className="block text-sm font-medium text-slate-800">
                    Admin Email
                  </label>
                  <input
                    id="claim-admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your administrator email"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="claim-admin-pw" className="block text-sm font-medium text-slate-800">
                    New Admin Password
                  </label>
                  <input
                    id="claim-admin-pw"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="claim-admin-pw2" className="block text-sm font-medium text-slate-800">
                    Confirm Admin Password
                  </label>
                  <input
                    id="claim-admin-pw2"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {submitting ? 'Securing Admin Account...' : 'Set Admin Password & Continue'}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-indigo-900 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  Restricted Institute Console
                </p>
                <h1 className="font-display text-2xl font-bold text-slate-950">
                  Administrator Sign In
                </h1>
                <p className="text-sm text-slate-600">
                  Separate secure login for SSR Technologies staff and administrators only.
                </p>
              </div>

              <BilingualAlert message={error} variant="error" />

              <form onSubmit={handleLogin} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="admin-email" className="block text-sm font-medium text-slate-800">
                    Admin Email
                  </label>
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter administrator email"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-pw" className="block text-sm font-medium text-slate-800">
                    Password
                  </label>
                  <input
                    id="admin-pw"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter administrator password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
                >
                  {submitting ? 'Verifying...' : 'Sign In to Admin Dashboard'}
                </button>
              </form>
            </>
          )}
        </div>
      </main>

      <footer className="max-w-[1200px] w-full mx-auto text-xs text-slate-400 text-center">
        SSR Technologies · Role-Based Administration Portal
      </footer>
    </div>
  );
}
