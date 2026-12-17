import { useState } from 'react';
import { ArrowRight, Check, CreditCard, Info, ShieldCheck } from 'lucide-react';
import {
  MEMBER_COURSE_DISCOUNT_PERCENT,
  type AuthUser,
  type Membership,
} from '../../shared/types';
import type { BilingualMessage } from '../../shared/messages';
import { ApiError, apiRequest, formatDateShort } from '../lib/api';
import { MembershipCardVisual } from '../components/MembershipCardVisual';
import { BilingualAlert } from '../components/BilingualAlert';
import type { PublicRoute } from '../components/TopBar';

interface MembershipInfoPageProps {
  user: AuthUser | null;
  onNavigate: (route: PublicRoute) => void;
}

export function MembershipInfoPage({ user, onNavigate }: MembershipInfoPageProps) {
  const sampleCard = {
    membershipCode: 'SSR-M-000123',
    holderName: user?.name || 'Ananya Reddy',
    purchaseDate: new Date().toISOString().slice(0, 10),
    validUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    remainingHours: 30,
    totalHours: 30,
    studentType: 'online' as const,
  };

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-12 pb-20 space-y-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-5 space-y-5">
          <p className="text-sm font-medium text-amber-800">
            SSR Technologies · Annual Computer Lab Pass
          </p>
          <h1
            className="font-display text-3xl sm:text-4xl font-bold text-slate-950 tracking-tight leading-tight"
            style={{ textWrap: 'balance' }}
          >
            Official Computer Lab Card for ₹500
          </h1>
          <p className="text-base text-slate-600 leading-relaxed">
            Built like a physical campus lab access card—complete with an auto-generated Member ID,
            automatic <span className="font-semibold text-slate-900">{MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees</span>,
            and 30 free computer lab usage hours. Note: The ₹500 card gives a discount on
            course fees and does not make courses free.
          </p>
          <p className="text-xs text-slate-500">
            సభ్యత్వ కార్డ్ ఉంటే కోర్సు ఫీజులో {MEMBER_COURSE_DISCOUNT_PERCENT}% తగ్గింపు వర్తిస్తుంది
            — ₹500 కార్డ్ తీసుకుంటే కోర్సులు ఉచితం కాదు.
          </p>

          <ul className="space-y-2.5 text-sm text-slate-700 pt-2">
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>{MEMBER_COURSE_DISCOUNT_PERCENT}% instant member discount on all course fees</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>Auto-generated sequential ID (e.g., SSR-M-000123)</span>
            </li>
            <li className="flex items-start gap-2.5">
              <Check className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0" />
              <span>30 complimentary computer lab hours + printable PNG card download</span>
            </li>
          </ul>

          <div className="pt-3 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  user?.role === 'student'
                    ? user.hasMembership
                      ? { name: 'membership-card' }
                      : { name: 'checkout' }
                    : { name: 'login' }
                )
              }
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg transition-colors"
            >
              {user?.hasMembership
                ? 'View My Membership Card'
                : user?.role === 'student'
                  ? 'Proceed to Checkout (₹500)'
                  : 'Sign In to Buy Membership'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-3">
            <p className="text-xs font-medium text-slate-500 text-center">
              Interactive Preview · Click “Flip to Back Side” to inspect the barcode &amp; terms
            </p>
            <MembershipCardVisual membership={sampleCard} allowDownload={false} />
          </div>
        </div>
      </div>
    </div>
  );
}

interface MembershipCheckoutPageProps {
  user: AuthUser;
  onMembershipCreated: (membership: Membership) => Promise<void>;
  onCancel: () => void;
}

export function MembershipCheckoutPage({
  user,
  onMembershipCreated,
  onCancel,
}: MembershipCheckoutPageProps) {
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setProcessing(true);
    try {
      const res = await apiRequest<{ membership: Membership; paymentReference: string }>(
        '/api/student/membership/checkout',
        {
          method: 'POST',
          body: { paymentMethod },
        }
      );
      await onMembershipCreated(res.membership);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.bilingual);
      }
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-[760px] mx-auto px-4 sm:px-6 py-12 pb-20 space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 pb-5 border-b border-slate-200">
          <p className="text-xs font-medium text-indigo-900">SSR Technologies · Membership Checkout</p>
          <h1 className="font-display text-2xl font-bold text-slate-950">
            Computer Lab Membership — ₹500
          </h1>
          <p className="text-sm text-slate-600">
            Issuing card for <span className="font-medium text-slate-900">{user.name}</span> (
            {user.email})
          </p>
        </div>

        {/* Razorpay Integration Note */}
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs sm:text-sm text-amber-950 flex items-start gap-3">
          <Info className="w-4 h-4 text-amber-800 mt-0.5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">Simulated Payment Mode (Razorpay Ready)</p>
            <p className="text-amber-900/90">
              This checkout uses a mock payment processor to immediately record a captured ₹500
              payment and generate your membership card. To accept live INR payments, connect
              Razorpay Orders &amp; Signature Verification using{' '}
              <span className="font-mono">RAZORPAY_KEY_ID</span> and{' '}
              <span className="font-mono">RAZORPAY_KEY_SECRET</span> (see README).
            </p>
          </div>
        </div>

        <BilingualAlert message={error} variant="error" />

        <form onSubmit={handlePay} className="space-y-6">
          <div className="space-y-2.5">
            <p className="text-sm font-medium text-slate-800">Select Mock Payment Method</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { id: 'upi', title: 'UPI / QR', sub: 'GPay, PhonePe, Paytm' },
                { id: 'card', title: 'Debit / Credit Card', sub: 'Visa, RuPay, Mastercard' },
                { id: 'netbanking', title: 'NetBanking', sub: 'SBI, HDFC, ICICI & more' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPaymentMethod(m.id as 'upi' | 'card' | 'netbanking')}
                  className={`text-left p-4 rounded-lg border transition-colors ${
                    paymentMethod === m.id
                      ? 'border-indigo-900 bg-indigo-50/60'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-950">{m.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{m.sub}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
            <div className="flex items-center justify-between text-slate-600">
              <span>Annual Computer Lab Membership (30 Free Hours)</span>
              <span className="font-mono tabular-nums text-slate-900">₹500</span>
            </div>
            <div className="flex items-center justify-between text-slate-600">
              <span>Course Fee Benefit ({MEMBER_COURSE_DISCOUNT_PERCENT}% Discount on Enrollments)</span>
              <span className="font-mono tabular-nums text-emerald-800">Included</span>
            </div>
            <p className="text-xs text-slate-500 pt-1">
              Note: Membership applies a {MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees;
              courses are paid separately (not free).
            </p>
            <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-semibold text-slate-950">
              <span>Total Payable Now</span>
              <span className="font-mono text-lg tabular-nums">₹500</span>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="px-5 py-2.5 text-sm font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancel &amp; Go to Dashboard
            </button>
            <button
              type="submit"
              disabled={processing}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
            >
              <CreditCard className="w-4 h-4" aria-hidden="true" />
              {processing ? 'Processing Payment...' : 'Pay ₹500 & Generate Card'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface MembershipCardPageProps {
  membership: Membership | null;
  onNavigate: (route: PublicRoute) => void;
}

export function MembershipCardPage({ membership, onNavigate }: MembershipCardPageProps) {
  if (!membership) {
    return (
      <div className="max-w-[600px] mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-950">
          No Membership Card Yet
        </h1>
        <p className="text-sm text-slate-600">
          Purchase your ₹500 SSR Technologies Computer Lab Membership to receive your unique ID
          and 30 free usage hours.
        </p>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'checkout' })}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg"
        >
          Buy Membership (₹500)
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1000px] mx-auto px-4 sm:px-6 py-10 pb-20 space-y-10">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-emerald-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Active SSR Technologies Member · {membership.membershipCode}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            Your Computer Lab Membership Card
          </h1>
        </div>

        <button
          type="button"
          onClick={() => onNavigate({ name: 'dashboard' })}
          className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 bg-white hover:bg-slate-50 rounded-lg self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          Back to Dashboard
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
        <MembershipCardVisual membership={membership} allowDownload />
      </div>

      {/* Hours Balance & History */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-4 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-950">Membership Summary</h2>
          <dl className="space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-slate-500">Member ID</dt>
              <dd className="font-mono font-semibold text-slate-950">{membership.membershipCode}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Payment Status</dt>
              <dd className="font-medium capitalize text-emerald-800">{membership.paymentStatus}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Purchased</dt>
              <dd className="font-mono text-slate-900">{formatDateShort(membership.purchaseDate)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-slate-500">Valid Thru</dt>
              <dd className="font-mono text-slate-900">{formatDateShort(membership.validUntil)}</dd>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-between items-baseline">
              <dt className="text-slate-600 font-medium">Remaining Hours</dt>
              <dd className="font-mono text-2xl font-bold text-indigo-950 tabular-nums">
                {membership.remainingHours} hrs
              </dd>
            </div>
          </dl>
        </div>

        <div className="md:col-span-8 rounded-xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-950">Hours Ledger</h2>
          {membership.hoursLog && membership.hoursLog.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                    <th className="pb-2.5 font-medium">Activity</th>
                    <th className="pb-2.5 font-medium text-right">Change</th>
                    <th className="pb-2.5 font-medium text-right">Balance</th>
                    <th className="pb-2.5 font-medium text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {membership.hoursLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 pr-4 text-slate-800">{entry.reason}</td>
                      <td
                        className={`py-2.5 px-2 text-right font-mono tabular-nums font-medium ${
                          entry.deltaHours >= 0 ? 'text-emerald-700' : 'text-amber-800'
                        }`}
                      >
                        {entry.deltaHours > 0 ? `+${entry.deltaHours}` : entry.deltaHours} hrs
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-900">
                        {entry.balanceAfter} hrs
                      </td>
                      <td className="py-2.5 pl-2 text-right font-mono text-xs text-slate-500 whitespace-nowrap">
                        {formatDateShort(entry.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No hours activity logged yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
