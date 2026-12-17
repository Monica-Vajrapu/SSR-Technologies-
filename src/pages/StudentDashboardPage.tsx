import { useState } from 'react';
import { ArrowRight, Clock, CreditCard } from 'lucide-react';
import {
  MEMBER_COURSE_DISCOUNT_PERCENT,
  type StudentDashboardData,
} from '../../shared/types';
import type { BilingualMessage } from '../../shared/messages';
import { ApiError, apiRequest, formatDateShort, formatINR, formatModeLabel } from '../lib/api';
import { ResilientImage } from '../components/ResilientImage';
import { BilingualAlert } from '../components/BilingualAlert';
import type { PublicRoute } from '../components/TopBar';

interface StudentDashboardPageProps {
  data: StudentDashboardData | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (route: PublicRoute) => void;
}

export function StudentDashboardPage({
  data,
  loading,
  onRefresh,
  onNavigate,
}: StudentDashboardPageProps) {
  const [updatingCourseId, setUpdatingCourseId] = useState<number | null>(null);
  const [sessionHours, setSessionHours] = useState('1');
  const [sessionNote, setSessionNote] = useState('');
  const [loggingSession, setLoggingSession] = useState(false);
  const [feedback, setFeedback] = useState<{
    variant: 'error' | 'success';
    msg: BilingualMessage;
  } | null>(null);

  if (loading || !data) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse">
        <div className="h-8 w-64 bg-slate-200 rounded" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  const { user, enrollments, membership } = data;
  const avgProgress =
    enrollments.length > 0
      ? Math.round(enrollments.reduce((acc, e) => acc + e.progress, 0) / enrollments.length)
      : 0;

  const handleProgressUpdate = async (courseId: number, nextProgress: number) => {
    setFeedback(null);
    setUpdatingCourseId(courseId);
    try {
      await apiRequest(`/api/student/enrollments/${courseId}/progress`, {
        method: 'PATCH',
        body: { progress: nextProgress },
      });
      await onRefresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ variant: 'error', msg: err.bilingual });
      }
    } finally {
      setUpdatingCourseId(null);
    }
  };

  const handleLogSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const parsed = Number(sessionHours);
    setLoggingSession(true);
    try {
      await apiRequest('/api/student/membership/log-session', {
        method: 'POST',
        body: {
          hours: parsed,
          note: sessionNote.trim() || 'Campus Computer Lab Practice',
        },
      });
      setSessionNote('');
      await onRefresh();
      setFeedback({
        variant: 'success',
        msg: {
          code: 'SESSION_LOGGED',
          en: `Logged ${parsed} hr lab session. Remaining balance updated.`,
          te: `${parsed} గంటల ల్యాబ్ సెషన్ నమోదైంది. మిగిలిన గంటలు అప్‌డేట్ చేయబడ్డాయి.`,
        },
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ variant: 'error', msg: err.bilingual });
      }
    } finally {
      setLoggingSession(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 pb-20 space-y-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-6">
        <div className="space-y-1">
          <p className="text-xs font-medium text-indigo-900 capitalize">
            Student Dashboard · {user.studentType} Track · Joined {formatDateShort(user.joinDate)}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-950">
            Welcome, {user.name}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => onNavigate({ name: 'catalog' })}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-indigo-950 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          Explore More Courses
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {feedback && <BilingualAlert message={feedback.msg} variant={feedback.variant} />}

      {/* 4-column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Enrolled Courses</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {enrollments.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Average Progress</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-slate-950 tabular-nums">
            {avgProgress}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Membership Status</p>
          <p
            className={`mt-1.5 font-display text-lg font-bold ${
              membership ? 'text-emerald-800' : 'text-slate-700'
            }`}
          >
            {membership ? 'Active Member' : 'Not Active'}
          </p>
          {membership && (
            <p className="font-mono text-xs text-slate-500 mt-0.5">{membership.membershipCode}</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs text-slate-500">Remaining Lab Hours</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-indigo-950 tabular-nums">
            {membership ? `${membership.remainingHours} hrs` : '0 hrs'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {membership ? `of ${membership.totalHours} free hours` : 'Included with ₹500 pass'}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Enrolled Courses */}
        <section className="lg:col-span-8 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-950">My Enrolled Courses</h2>

          {enrollments.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
              <p className="font-display text-base font-semibold text-slate-900">
                You haven’t enrolled in a course yet
              </p>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Browse the SSR Technologies course catalog to inspect syllabi and start your first
                cohort.
              </p>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'catalog' })}
                className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg"
              >
                Browse Course Catalog
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {enrollments.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-white overflow-hidden grid grid-cols-1 sm:grid-cols-12"
                >
                  <div className="sm:col-span-4 aspect-[4/3] sm:aspect-auto bg-slate-100">
                    <ResilientImage
                      src={item.courseImageUrl}
                      alt={item.courseName}
                      fallbackTitle={item.courseName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="sm:col-span-8 p-5 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <p className="text-xs text-slate-500">
                        <span className="text-indigo-900 font-medium">
                          {formatModeLabel(item.courseMode)}
                        </span>{' '}
                        · {item.courseDuration} · Enrolled {formatDateShort(item.enrolledAt)}
                      </p>
                      <h3 className="font-display text-lg font-bold text-slate-950">
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'course', courseId: item.courseId })}
                          className="text-left hover:text-indigo-900 transition-colors"
                        >
                          {item.courseName}
                        </button>
                      </h3>
                      <p className="text-xs text-slate-500">{item.instructor}</p>
                      <p className="text-xs text-slate-600 font-mono tabular-nums">
                        Course Fee: <span className="font-semibold text-slate-900">{formatINR(item.payableFee)}</span>
                        {item.discountAmount > 0 && (
                          <span className="text-emerald-800 font-sans ml-1.5">
                            (Saved {formatINR(item.discountAmount)} with Membership)
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-600 font-medium">Course Progress</span>
                        <span className="font-mono font-semibold text-slate-950 tabular-nums">
                          {item.progress}%
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-indigo-900 rounded-full transition-all duration-300"
                          style={{ width: `${item.progress}%` }}
                        />
                      </div>

                      <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={updatingCourseId === item.courseId || item.progress >= 100}
                            onClick={() =>
                              handleProgressUpdate(item.courseId, Math.min(100, item.progress + 10))
                            }
                            className="px-3 py-1.5 text-xs font-medium text-indigo-950 bg-slate-100 hover:bg-indigo-100 disabled:opacity-50 rounded-md transition-colors"
                          >
                            Mark +10% Complete
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'course', courseId: item.courseId })}
                          className="text-xs font-medium text-indigo-900 hover:underline"
                        >
                          View Syllabus
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Membership Status & Hours Panel */}
        <aside className="lg:col-span-4 space-y-4">
          <h2 className="font-display text-xl font-bold text-slate-950">Lab Membership</h2>

          {membership ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="space-y-1 pb-4 border-b border-slate-200">
                <p className="text-xs text-emerald-800 font-medium">Verified Membership Card</p>
                <p className="font-mono text-xl font-bold text-indigo-950">
                  {membership.membershipCode}
                </p>
                <p className="text-xs text-slate-500">
                  Valid thru {formatDateShort(membership.validUntil)}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium text-slate-600">Free Usage Hours Left</span>
                  <span className="font-mono text-lg font-bold text-slate-950 tabular-nums">
                    {membership.remainingHours} / {membership.totalHours} hrs
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-emerald-700 rounded-full transition-all"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((membership.remainingHours / Math.max(1, membership.totalHours)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate({ name: 'membership-card' })}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg transition-colors"
              >
                <CreditCard className="w-4 h-4" aria-hidden="true" />
                View &amp; Download Card
              </button>

              {/* Quick Lab Check-in */}
              <form
                onSubmit={handleLogSession}
                className="pt-4 border-t border-slate-200 space-y-3"
              >
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-indigo-900" aria-hidden="true" />
                  Log a Computer Lab Session
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    aria-label="Session duration in hours"
                    value={sessionHours}
                    onChange={(e) => setSessionHours(e.target.value)}
                    className="col-span-1 px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                  >
                    <option value="0.5">0.5 hr</option>
                    <option value="1">1 hr</option>
                    <option value="2">2 hrs</option>
                    <option value="3">3 hrs</option>
                  </select>
                  <input
                    type="text"
                    value={sessionNote}
                    onChange={(e) => setSessionNote(e.target.value)}
                    placeholder="Optional note..."
                    className="col-span-2 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loggingSession || membership.remainingHours <= 0}
                  className="w-full py-2 px-3 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 rounded-lg transition-colors"
                >
                  {loggingSession ? 'Logging...' : 'Deduct Lab Session Hours'}
                </button>
              </form>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-amber-800">Not Yet a Member</p>
                <h3 className="font-display text-lg font-bold text-slate-950">
                  Save {MEMBER_COURSE_DISCOUNT_PERCENT}% on Courses + 30 Lab Hours
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Buy your ₹500 SSR Technologies Membership Card to unlock{' '}
                  {MEMBER_COURSE_DISCOUNT_PERCENT}% off course fees and 30 free lab hours (courses
                  are discounted, not free).
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'checkout' })}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg transition-colors"
              >
                Buy Membership (₹500)
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
