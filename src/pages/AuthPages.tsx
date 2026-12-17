import { useEffect, useState } from 'react';
import { ArrowRight, KeyRound, ShieldCheck } from 'lucide-react';
import { MESSAGES, type BilingualMessage } from '../../shared/messages';
import {
  MEMBER_COURSE_DISCOUNT_PERCENT,
  type AuthUser,
  type SampleStudentHint,
  type StudentType,
} from '../../shared/types';
import {
  ApiError,
  apiRequest,
  isValidEmailClient,
  isValidPhoneClient,
} from '../lib/api';
import { BilingualAlert } from '../components/BilingualAlert';
import type { PublicRoute } from '../components/TopBar';

interface StudentLoginPageProps {
  onLoginSuccess: (token: string, user: AuthUser) => void;
  onNavigate: (route: PublicRoute) => void;
}

export function StudentLoginPage({ onLoginSuccess, onNavigate }: StudentLoginPageProps) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  // Sample account activation helper (for preview when SEED_STUDENT_PASSWORD is unset)
  const [samples, setSamples] = useState<SampleStudentHint[]>([]);
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimIdentifier, setClaimIdentifier] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimSubmitting, setClaimSubmitting] = useState(false);
  const [claimError, setClaimError] = useState<BilingualMessage | null>(null);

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
        // Ignore non-critical hint fetch
      });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = identifier.trim();
    if (!trimmed) {
      setError(MESSAGES.IDENTIFIER_REQUIRED);
      return;
    }
    if (password.length < 8) {
      setError(MESSAGES.PASSWORD_TOO_SHORT);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: { identifier: trimmed, password },
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.bilingual);
        if (err.bilingual.code === 'ACCOUNT_NEEDS_ACTIVATION') {
          setClaimOpen(true);
          setClaimIdentifier(trimmed);
        }
      }
    } finally {
      setSubmitting(false);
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
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setClaimError(err.bilingual);
      }
    } finally {
      setClaimSubmitting(false);
    }
  };

  const unclaimedSamples = samples.filter((s) => s.needsSetup);

  return (
    <div className="max-w-[520px] mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-indigo-900">SSR Technologies · Student Portal</p>
          <h1 className="font-display text-2xl font-bold text-slate-950">Student Sign In</h1>
          <p className="text-sm text-slate-600">
            Sign in with your registered email address or 10-digit mobile number.
          </p>
        </div>

        <BilingualAlert message={error} variant="error" />

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-800">
              Email or Mobile Number
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="name@example.com or 9848011223"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-sm font-medium text-slate-800">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
          <span className="text-slate-600">New online student?</span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'register' })}
            className="font-medium text-indigo-900 hover:underline"
          >
            Create Online Account
          </button>
        </div>
      </div>

      {/* Seeded sample students helper (only shown if unclaimed sample accounts exist) */}
      {unclaimedSamples.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-0.5">
              <p className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-900" aria-hidden="true" />
                Seeded Sample Student Accounts
              </p>
              <p className="text-xs text-slate-600">
                Set a password once to explore the seeded student dashboards (Online member &amp;
                In-person non-member).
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
            <form onSubmit={handleClaimSample} className="space-y-3 pt-2 border-t border-slate-100">
              <BilingualAlert message={claimError} variant="error" />
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Choose Sample Student
                </label>
                <select
                  value={claimIdentifier}
                  onChange={(e) => setClaimIdentifier(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                >
                  {unclaimedSamples.map((s) => (
                    <option key={s.email} value={s.email}>
                      {s.name} ({s.studentType}) — {s.email} / {s.phone}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  Choose a Password (min. 8 characters)
                </label>
                <input
                  type="password"
                  value={claimPassword}
                  onChange={(e) => setClaimPassword(e.target.value)}
                  placeholder="Set password for this sample student"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                />
              </div>
              <button
                type="submit"
                disabled={claimSubmitting}
                className="w-full py-2 px-4 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors"
              >
                {claimSubmitting ? 'Activating...' : 'Set Password & Sign In'}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}

interface StudentRegisterPageProps {
  onRegisterSuccess: (registeredEmail: string) => void;
  onNavigate: (route: PublicRoute) => void;
}

export function StudentRegisterPage({
  onRegisterSuccess,
  onNavigate,
}: StudentRegisterPageProps) {
  const [studentType, setStudentType] = useState<StudentType>('online');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (studentType === 'in-person') {
      setError(MESSAGES.IN_PERSON_SELF_REGISTER_BLOCKED);
      return;
    }
    if (name.trim().length < 2) {
      setError(MESSAGES.NAME_REQUIRED);
      return;
    }
    if (!isValidEmailClient(email)) {
      setError(MESSAGES.EMAIL_INVALID);
      return;
    }
    if (!isValidPhoneClient(phone)) {
      setError(MESSAGES.PHONE_INVALID);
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
      await apiRequest<{ ok: boolean; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: {
          name: name.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password,
          studentType: 'online',
        },
      });
      onRegisterSuccess(email.trim().toLowerCase());
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.bilingual);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[540px] mx-auto px-4 sm:px-6 py-12 sm:py-16">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-indigo-900">SSR Technologies · Admissions</p>
          <h1 className="font-display text-2xl font-bold text-slate-950">Student Registration</h1>
          <p className="text-sm text-slate-600">
            Online students can create their own portal account below. In-person campus students are
            enrolled directly by SSR Technologies administration.
          </p>
        </div>

        {/* Enrollment Type Toggle */}
        <div className="space-y-2">
          <span className="block text-sm font-medium text-slate-800">Learning Track</span>
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setStudentType('online');
                setError(null);
              }}
              className={`py-2 px-3 text-sm font-medium rounded-md transition-colors ${
                studentType === 'online'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Online Student
            </button>
            <button
              type="button"
              onClick={() => {
                setStudentType('in-person');
                setError(null);
              }}
              className={`py-2 px-3 text-sm font-medium rounded-md transition-colors ${
                studentType === 'in-person'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              In-person Student
            </button>
          </div>
        </div>

        {studentType === 'in-person' ? (
          <div className="space-y-4">
            <BilingualAlert
              message={MESSAGES.IN_PERSON_SELF_REGISTER_BLOCKED}
              variant="info"
            />
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 space-y-1.5">
              <p className="font-medium text-slate-900">Campus Admissions Desk</p>
              <p>SSR Technologies Main Campus, Ameerpet, Hyderabad</p>
              <p className="font-mono text-xs text-slate-600">
                Mon–Sat · 9:00 AM – 7:00 PM · +91 40 2374 8800
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'login' })}
              className="w-full py-2.5 px-4 text-sm font-medium text-indigo-900 border border-indigo-200 hover:bg-indigo-50 rounded-lg transition-colors"
            >
              Already Added by Admin? Sign In
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <BilingualAlert message={error} variant="error" />

            <div className="space-y-1.5">
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-800">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Sai Kiran Varma"
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-800">
                  Email Address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-800">
                  Mobile Number (10 digits)
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9848012345"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 font-mono focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="reg-pass" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  id="reg-pass"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 8 characters"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-800">
                  Confirm Password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-950 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
            >
              {submitting ? 'Creating Account...' : 'Register as Online Student'}
            </button>
          </form>
        )}

        <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-sm">
          <span className="text-slate-600">Already have an account?</span>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'login' })}
            className="font-medium text-indigo-900 hover:underline"
          >
            Sign In
          </button>
        </div>
      </div>
    </div>
  );
}

interface PostLoginMembershipOfferProps {
  user: AuthUser;
  onYesBuy: () => void;
  onNoContinue: () => void;
}

export function PostLoginMembershipOffer({
  user,
  onYesBuy,
  onNoContinue,
}: PostLoginMembershipOfferProps) {
  return (
    <div className="max-w-[580px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <div className="rounded-xl border border-slate-200 bg-white p-7 sm:p-10 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-amber-800">
            Welcome back, {user.name} · Optional Add-On
          </p>
          <h1
            className="font-display text-2xl sm:text-3xl font-bold text-slate-950"
            style={{ textWrap: 'balance' }}
          >
            Buy membership (₹500)?
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Unlock your official SSR Technologies Computer Lab Membership Card for a{' '}
            <span className="font-semibold text-slate-900">
              {MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees
            </span>{' '}
            and 30 complimentary lab hours. Note: Courses are paid separately after applying your
            member discount—buying the ₹500 card does not make courses free.
          </p>
          <p className="text-xs text-slate-500">
            ₹500 సభ్యత్వ కార్డ్‌తో కోర్సు ఫీజులో {MEMBER_COURSE_DISCOUNT_PERCENT}% తగ్గింపు మరియు 30
            ల్యాబ్ గంటలు లభిస్తాయి — కోర్సులు ఉచితం కాదు.
          </p>
        </div>

        <ul className="space-y-2.5 text-sm text-slate-700 border-y border-slate-200 py-5">
          <li className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-900 shrink-0" aria-hidden="true" />
            <span>
              Automatic {MEMBER_COURSE_DISCOUNT_PERCENT}% member discount applied to every course fee
            </span>
          </li>
          <li className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-900 shrink-0" aria-hidden="true" />
            <span>Unique Member ID (e.g., SSR-M-000102) &amp; 1-year validity</span>
          </li>
          <li className="flex items-center gap-2.5">
            <ShieldCheck className="w-4 h-4 text-indigo-900 shrink-0" aria-hidden="true" />
            <span>30 complimentary campus computer lab hours + PNG card download</span>
          </li>
        </ul>

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onYesBuy}
            className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-5 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg transition-colors"
          >
            Yes, Buy Membership (₹500)
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onNoContinue}
            className="flex-1 py-3 px-5 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
          >
            No, continue
          </button>
        </div>
      </div>
    </div>
  );
}
