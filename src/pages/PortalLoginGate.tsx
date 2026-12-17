import { useEffect, useState } from 'react';
import { GraduationCap, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { MESSAGES, type BilingualMessage } from '../../shared/messages';
import type { AuthUser, SampleStudentHint } from '../../shared/types';
import { ApiError, apiRequest, isValidEmailClient } from '../lib/api';
import { BilingualAlert } from '../components/BilingualAlert';
import { BrandMark } from '../components/BrandMark';
import { ResilientImage } from '../components/ResilientImage';

interface PortalLoginGateProps {
  initialRole?: 'student' | 'admin';
  initialIdentifier?: string;
  registrationNotice?: BilingualMessage | null;
  onStudentLoginSuccess: (token: string, user: AuthUser) => void;
  onAdminLoginSuccess: (token: string, user: AuthUser) => void;
  onOpenRegister: () => void;
  onBackToLanding: () => void;
}

interface AdminAuthStatus {
  configured: boolean;
  envManaged: boolean;
}

export function PortalLoginGate({
  initialRole = 'student',
  initialIdentifier = '',
  registrationNotice = null,
  onStudentLoginSuccess,
  onAdminLoginSuccess,
  onOpenRegister,
  onBackToLanding,
}: PortalLoginGateProps) {
  const [roleTab, setRoleTab] = useState<'student' | 'admin'>(initialRole);

  // Student login state
  const [identifier, setIdentifier] = useState(initialIdentifier);
  const [studentPassword, setStudentPassword] = useState('');
  const [studentSubmitting, setStudentSubmitting] = useState(false);
  const [studentError, setStudentError] = useState<BilingualMessage | null>(null);

  // Sample student activation state
  const [samples, setSamples] = useState<SampleStudentHint[]>([]);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimIdentifier, setClaimIdentifier] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<BilingualMessage | null>(null);

  // Admin login / claim state
  const [adminStatus, setAdminStatus] = useState<AdminAuthStatus | null>(null);
  const [adminStatusLoading, setAdminStatusLoading] = useState(true);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminSubmitting, setAdminSubmitting] = useState(false);
  const [adminError, setAdminError] = useState<BilingualMessage | null>(null);

  useEffect(() => {
    setRoleTab(initialRole);
  }, [initialRole]);

  useEffect(() => {
    if (initialIdentifier) {
      setIdentifier(initialIdentifier);
    }
  }, [initialIdentifier]);

  useEffect(() => {
    apiRequest<{ samples: SampleStudentHint[] }>('/api/auth/sample-accounts')
      .then((res) => {
        setSamples(res.samples);
        const firstUnclaimed = res.samples.find((s) => s.needsSetup);
        if (firstUnclaimed) {
          setClaimIdentifier(firstUnclaimed.email);
        }
      })
      .catch(() => {
        // Non-critical hint fetch
      });

    apiRequest<AdminAuthStatus>('/api/admin/auth/status')
      .then((res) => {
        setAdminStatus(res);
      })
      .catch((err) => {
        if (err instanceof ApiError) setAdminError(err.bilingual);
      })
      .finally(() => setAdminStatusLoading(false));
  }, []);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStudentError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setStudentError(MESSAGES.IDENTIFIER_REQUIRED);
      return;
    }
    if (studentPassword.length < 8) {
      setStudentError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }

    setStudentSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: { identifier: trimmed, password: studentPassword },
      });
      onStudentLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setStudentError(err.bilingual);
        if (err.bilingual.code === 'ACCOUNT_NEEDS_ACTIVATION') {
          setClaimOpen(true);
          setClaimIdentifier(trimmed);
        }
      }
    } finally {
      setStudentSubmitting(false);
    }
  };

  const handleClaimSample = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaimError(null);
    if (!claimIdentifier.trim()) {
      setClaimError(MESSAGES.IDENTIFIER_REQUIRED);
      return;
    }
    if (claimPassword.length < 8) {
      setClaimError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }

    setClaimSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/claim-sample', {
        method: 'POST',
        body: { identifier: claimIdentifier.trim(), password: claimPassword },
      });
      onStudentLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setClaimError(err.bilingual);
    } finally {
      setClaimSubmitting(false);
    }
  };

  const handleAdminClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!isValidEmailClient(adminEmail)) {
      setAdminError(MESSAGES.EMAIL_INVALID);
      return;
    }
    if (adminPassword.length < 8) {
      setAdminError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setAdminError(MESSAGES.PASSWORD_MISMATCH);
      return;
    }

    setAdminSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/admin/auth/claim', {
        method: 'POST',
        body: { email: adminEmail.trim(), password: adminPassword },
      });
      onAdminLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setAdminError(err.bilingual);
    } finally {
      setAdminSubmitting(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    if (!isValidEmailClient(adminEmail)) {
      setAdminError(MESSAGES.EMAIL_INVALID);
      return;
    }
    if (adminPassword.length < 8) {
      setAdminError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }

    setAdminSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/admin/auth/login', {
        method: 'POST',
        body: { email: adminEmail.trim(), password: adminPassword },
      });
      onAdminLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) setAdminError(err.bilingual);
    } finally {
      setAdminSubmitting(false);
    }
  };

  const unclaimedSamples = samples.filter((s) => s.needsSetup);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Minimal Single-Row Header */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToLanding}
            aria-label="Back to SSR Technologies Home"
            className="flex items-center shrink-0"
          >
            <BrandMark height={40} />
          </button>
          <div className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              onClick={onBackToLanding}
              className="text-xs sm:text-sm font-medium text-slate-600 hover:text-slate-950 whitespace-nowrap"
            >
              Back to Home
            </button>
            <button
              type="button"
              onClick={onOpenRegister}
              className="px-3.5 py-1.5 text-xs sm:text-sm font-medium text-indigo-900 border border-indigo-200 hover:bg-indigo-50 rounded-lg whitespace-nowrap"
            >
              Register Online
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Portal Gate */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left: Institute Context & Campus Visual */}
        <section className="lg:col-span-6 space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-medium text-indigo-900">
              SSR Technologies · In-Person Labs &amp; Online Cohorts
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 leading-[1.15]"
              style={{ textWrap: 'balance' }}
            >
              Sign in as Student or Administrator to continue.
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-lg">
              Select your role to access the SSR Technologies learning portal. Students receive
              course catalog, syllabus, progress, and membership views; administrators have full
              access to institute management and all course views.
            </p>
          </div>

          <div className="aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <ResilientImage
              src="/src/assets/images/hero_ssr_campus_1797328250065.jpg"
              alt="SSR Technologies campus engineering lab"
              fallbackTitle="SSR Technologies Campus Lab"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="grid grid-cols-2 gap-6 pt-2 border-t border-slate-200 text-sm">
            <div>
              <p className="font-display font-semibold text-slate-950">Student Access</p>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Course catalog, detailed syllabi, enrollment, progress tracking, and ₹500
                membership card (10% fee discount + 30 lab hours).
              </p>
            </div>
            <div>
              <p className="font-display font-semibold text-slate-950">Administrator Access</p>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Full access to all views, adding &amp; managing students, live logged-in students
                monitor, membership hours, and courses.
              </p>
            </div>
          </div>
        </section>

        {/* Right: Role Choice + Sign-In Form */}
        <section className="lg:col-span-6 w-full max-w-[500px] lg:ml-auto space-y-5">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
            {/* Explicit Role Selector: Student vs Admin */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-600">
                Choose your account type · మీ ఖాతా రకాన్ని ఎంచుకోండి
              </p>
              <div
                role="tablist"
                aria-label="Select sign-in role"
                className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-lg"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'student'}
                  onClick={() => setRoleTab('student')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                    roleTab === 'student'
                      ? 'bg-white text-indigo-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Student</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={roleTab === 'admin'}
                  onClick={() => setRoleTab('admin')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 text-sm font-semibold rounded-md transition-colors whitespace-nowrap ${
                    roleTab === 'admin'
                      ? 'bg-white text-indigo-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Admin</span>
                </button>
              </div>
            </div>

            {/* ================= STUDENT SIGN-IN FORM ================= */}
            {roleTab === 'student' ? (
              <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="font-display text-xl font-bold text-slate-950">Student Sign In</h2>
                  <p className="text-sm text-slate-600">
                    Sign in with your email address or 10-digit mobile number to view courses and
                    your dashboard.
                  </p>
                </div>

                <BilingualAlert message={registrationNotice} variant="success" />
                <BilingualAlert message={studentError} variant="error" />

                <form onSubmit={handleStudentSubmit} className="space-y-4" noValidate>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-student-id"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Email or Mobile Number
                    </label>
                    <input
                      id="portal-student-id"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="name@example.com or 9848011223"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="portal-student-pw"
                      className="block text-sm font-medium text-slate-800"
                    >
                      Password
                    </label>
                    <input
                      id="portal-student-pw"
                      type="password"
                      autoComplete="current-password"
                      value={studentPassword}
                      onChange={(e) => setStudentPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={studentSubmitting}
                    className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    {studentSubmitting ? 'Signing In...' : 'Sign In as Student'}
                  </button>
                </form>

                <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
                  <span className="text-slate-600">New online student?</span>
                  <button
                    type="button"
                    onClick={onOpenRegister}
                    className="font-medium text-indigo-900 hover:underline"
                  >
                    Register Online Account
                  </button>
                </div>
              </div>
            ) : (
              /* ================= ADMIN SIGN-IN / FIRST-RUN SETUP FORM ================= */
              <div className="space-y-5">
                {adminStatusLoading ? (
                  <div className="space-y-3 animate-pulse">
                    <div className="h-5 w-44 bg-slate-200 rounded" />
                    <div className="h-10 w-full bg-slate-100 rounded" />
                    <div className="h-10 w-full bg-slate-100 rounded" />
                  </div>
                ) : adminStatus && !adminStatus.configured ? (
                  <>
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-indigo-900 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        First-Run Administrator Setup
                      </p>
                      <h2 className="font-display text-xl font-bold text-slate-950">
                        Claim Admin Account
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                        Enter your administrator email and choose an initial password. Your
                        password is salted and hashed on the server.
                      </p>
                    </div>

                    <BilingualAlert message={adminError} variant="error" />

                    <form onSubmit={handleAdminClaim} className="space-y-4" noValidate>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="gate-claim-admin-email"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Admin Email
                        </label>
                        <input
                          id="gate-claim-admin-email"
                          type="email"
                          autoComplete="username"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder="Enter your administrator email"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="gate-claim-admin-pw"
                          className="block text-sm font-medium text-slate-800"
                        >
                          New Admin Password
                        </label>
                        <input
                          id="gate-claim-admin-pw"
                          type="password"
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Minimum 8 characters"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="gate-claim-admin-pw2"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Confirm Admin Password
                        </label>
                        <input
                          id="gate-claim-admin-pw2"
                          type="password"
                          value={adminConfirmPassword}
                          onChange={(e) => setAdminConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={adminSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
                      >
                        {adminSubmitting ? 'Securing Admin Account...' : 'Set Password & Enter Admin Portal'}
                      </button>
                    </form>
                  </>
                ) : (
                  <>
                    <div className="space-y-1">
                      <h2 className="font-display text-xl font-bold text-slate-950">
                        Administrator Sign In
                      </h2>
                      <p className="text-sm text-slate-600">
                        Full access to students, live logged-in users, memberships, and all course
                        views.
                      </p>
                    </div>

                    <BilingualAlert message={adminError} variant="error" />

                    <form onSubmit={handleAdminLogin} className="space-y-4" noValidate>
                      <div className="space-y-1.5">
                        <label
                          htmlFor="gate-admin-email"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Admin Email
                        </label>
                        <input
                          id="gate-admin-email"
                          type="email"
                          autoComplete="username"
                          value={adminEmail}
                          onChange={(e) => setAdminEmail(e.target.value)}
                          placeholder="Enter administrator email"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="gate-admin-pw"
                          className="block text-sm font-medium text-slate-800"
                        >
                          Password
                        </label>
                        <input
                          id="gate-admin-pw"
                          type="password"
                          autoComplete="current-password"
                          value={adminPassword}
                          onChange={(e) => setAdminPassword(e.target.value)}
                          placeholder="Enter administrator password"
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={adminSubmitting}
                        className="w-full py-2.5 px-4 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors"
                      >
                        {adminSubmitting ? 'Verifying...' : 'Sign In as Admin'}
                      </button>
                    </form>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Seeded sample student activation helper (Student tab only, when unclaimed) */}
          {roleTab === 'student' && unclaimedSamples.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-indigo-900" aria-hidden="true" />
                    Seeded Sample Student Accounts
                  </p>
                  <p className="text-xs text-slate-600">
                    Activate a seeded student once to test the student portal immediately.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setClaimOpen((v) => !v)}
                  className="text-xs font-medium text-indigo-900 hover:underline whitespace-nowrap shrink-0"
                >
                  {claimOpen ? 'Hide' : 'Activate'}
                </button>
              </div>

              {claimOpen && (
                <form
                  onSubmit={handleClaimSample}
                  className="space-y-3 pt-2 border-t border-slate-100"
                >
                  <BilingualAlert message={claimError} variant="error" />
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Sample Student
                    </label>
                    <select
                      value={claimIdentifier}
                      onChange={(e) => setClaimIdentifier(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                    >
                      {unclaimedSamples.map((s) => (
                        <option key={s.email} value={s.email}>
                          {s.name} ({s.studentType}) — {s.email}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Choose a Password (min. 8 characters)
                    </label>
                    <input
                      type="password"
                      value={claimPassword}
                      onChange={(e) => setClaimPassword(e.target.value)}
                      placeholder="Set password for sample student"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={claimSubmitting}
                    className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg"
                  >
                    {claimSubmitting ? 'Activating...' : 'Set Password & Sign In'}
                  </button>
                </form>
              )}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>SSR Technologies · Ameerpet Campus, Hyderabad</span>
          <span>Role-Based Access · Bilingual EN / తెలుగు</span>
        </div>
      </footer>
    </div>
  );
}
