import { useEffect, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  calculateCourseFee,
  MEMBER_COURSE_DISCOUNT_PERCENT,
  type AuthUser,
  type Course,
} from '../../shared/types';
import type { BilingualMessage } from '../../shared/messages';
import { ApiError, apiRequest, formatINR, formatModeLabel } from '../lib/api';
import { ResilientImage } from '../components/ResilientImage';
import { BilingualAlert } from '../components/BilingualAlert';
import type { PublicRoute } from '../components/TopBar';

interface CourseDetailPageProps {
  courseId: number;
  cachedCourse?: Course;
  user: AuthUser | null;
  isEnrolled: boolean;
  onNavigate: (route: PublicRoute) => void;
  onRequireLoginForEnroll: (courseId: number) => void;
  onEnrolledSuccess: () => Promise<void>;
}

export function CourseDetailPage({
  courseId,
  cachedCourse,
  user,
  isEnrolled,
  onNavigate,
  onRequireLoginForEnroll,
  onEnrolledSuccess,
}: CourseDetailPageProps) {
  const [course, setCourse] = useState<Course | null>(cachedCourse ?? null);
  const [loading, setLoading] = useState(!cachedCourse);
  const [enrolling, setEnrolling] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);
  const [successMsg, setSuccessMsg] = useState<BilingualMessage | null>(null);
  const [openModuleIdx, setOpenModuleIdx] = useState<number>(0);

  useEffect(() => {
    let active = true;
    setLoading(!cachedCourse);
    setError(null);
    apiRequest<{ course: Course }>(`/api/courses/${courseId}`)
      .then((res) => {
        if (active) setCourse(res.course);
      })
      .catch((err) => {
        if (active && err instanceof ApiError) setError(err.bilingual);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [courseId, cachedCourse]);

  const handleEnroll = async () => {
    setError(null);
    setSuccessMsg(null);

    if (!user || user.role !== 'student') {
      onRequireLoginForEnroll(courseId);
      return;
    }

    setEnrolling(true);
    try {
      const res = await apiRequest<{
        ok: boolean;
        originalFee: number;
        discountAmount: number;
        payableFee: number;
        discountApplied: boolean;
      }>('/api/student/enroll', {
        method: 'POST',
        body: { courseId },
      });
      await onEnrolledSuccess();
      setSuccessMsg(
        res.discountApplied
          ? {
              code: 'ENROLLED_OK',
              en: `Enrollment confirmed! Membership discount of ${formatINR(res.discountAmount)} (${MEMBER_COURSE_DISCOUNT_PERCENT}%) applied. Course fee payable: ${formatINR(res.payableFee)}.`,
              te: `నమోదు పూర్తయింది! సభ్యత్వ కార్డ్ ద్వారా ${formatINR(res.discountAmount)} (${MEMBER_COURSE_DISCOUNT_PERCENT}%) తగ్గింపు వర్తింపజేయబడింది. చెల్లించాల్సిన కోర్సు ఫీజు: ${formatINR(res.payableFee)}.`,
            }
          : {
              code: 'ENROLLED_OK',
              en: `Enrollment confirmed! Course fee recorded: ${formatINR(res.payableFee)}.`,
              te: `నమోదు పూర్తయింది! కోర్సు ఫీజు: ${formatINR(res.payableFee)}.`,
            }
      );
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.bilingual);
      }
    } finally {
      setEnrolling(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 space-y-6 animate-pulse">
        <div className="h-4 w-32 bg-slate-200 rounded" />
        <div className="h-10 w-2/3 bg-slate-200 rounded" />
        <div className="h-64 w-full bg-slate-100 rounded-xl" />
      </div>
    );
  }

  if (!course) {
    return (
      <div className="max-w-[720px] mx-auto px-4 sm:px-6 py-16 space-y-6">
        <BilingualAlert message={error} />
        <button
          type="button"
          onClick={() => onNavigate({ name: 'catalog' })}
          className="inline-flex items-center gap-2 text-sm font-medium text-indigo-900 hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Course Catalog
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-10 pb-20 space-y-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm text-slate-500">
        <button
          type="button"
          onClick={() => onNavigate({ name: 'catalog' })}
          className="inline-flex items-center gap-1.5 text-slate-600 hover:text-indigo-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Courses
        </button>
        <span aria-hidden="true">/</span>
        <span className="text-slate-900 font-medium truncate">{course.name}</span>
      </nav>

      {/* Header Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-7 space-y-6">
          <div className="space-y-3">
            <p className="text-sm font-medium text-indigo-900">
              {formatModeLabel(course.mode)} · {course.duration} · Led by {course.instructor}
            </p>
            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 leading-tight"
              style={{ textWrap: 'balance' }}
            >
              {course.name}
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">{course.description}</p>
          </div>

          <div className="aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
            <ResilientImage
              src={course.imageUrl}
              alt={course.name}
              fallbackTitle={course.name}
              className="w-full h-full object-cover"
            />
          </div>

          {/* Syllabus */}
          <section className="pt-4 space-y-5">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold text-slate-950">Course Syllabus</h2>
              <p className="text-sm text-slate-600">
                Complete module-by-module breakdown for {course.duration}.
              </p>
            </div>

            <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
              {course.syllabus.map((mod, idx) => {
                const isOpen = openModuleIdx === idx;
                return (
                  <div key={mod.module}>
                    <button
                      type="button"
                      onClick={() => setOpenModuleIdx(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50 transition-colors"
                    >
                      <div className="space-y-0.5">
                        <h3 className="font-display text-base font-semibold text-slate-950">
                          {mod.module}
                        </h3>
                        <p className="text-xs font-mono text-slate-500">{mod.weeks}</p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-6 pb-5 pt-1 bg-slate-50/50">
                        <ul className="space-y-2.5 text-sm text-slate-700">
                          {mod.topics.map((topic) => (
                            <li key={topic} className="flex items-start gap-2.5">
                              <Check
                                className="w-4 h-4 text-indigo-900 mt-0.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span>{topic}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Enrollment Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          {(() => {
            const hasPaidMembership = Boolean(
              user?.role === 'student' && user.membership?.paymentStatus === 'paid'
            );
            const pricing = calculateCourseFee(course.fee, hasPaidMembership);
            const potentialMemberPricing = calculateCourseFee(course.fee, true);

            return (
              <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-6">
                <div className="space-y-3 pb-5 border-b border-slate-200">
                  <p className="text-xs font-medium text-slate-500">Course Fee Breakdown</p>

                  {hasPaidMembership ? (
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="font-mono text-3xl font-bold text-slate-950 tabular-nums">
                          {formatINR(pricing.payableFee)}
                        </span>
                        <span className="font-mono text-sm text-slate-400 line-through tabular-nums">
                          {formatINR(pricing.originalFee)}
                        </span>
                      </div>
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 space-y-1">
                        <div className="flex items-center justify-between font-medium">
                          <span>
                            Membership Discount ({MEMBER_COURSE_DISCOUNT_PERCENT}% ·{' '}
                            <span className="font-mono">{user?.membership?.membershipCode}</span>)
                          </span>
                          <span className="font-mono tabular-nums">
                            - {formatINR(pricing.discountAmount)}
                          </span>
                        </div>
                        <p className="text-emerald-900/90">
                          Membership applies a {MEMBER_COURSE_DISCOUNT_PERCENT}% fee discount
                          (courses are not free with the ₹500 card).
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums">
                        {formatINR(pricing.originalFee)}
                      </p>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                        <p className="font-medium text-slate-900">
                          Save {formatINR(potentialMemberPricing.discountAmount)} (
                          {MEMBER_COURSE_DISCOUNT_PERCENT}% off) with the ₹500 Membership Card
                        </p>
                        <p className="text-slate-600">
                          Member fee: <span className="font-mono font-semibold text-slate-900">{formatINR(potentialMemberPricing.payableFee)}</span>.
                          Note: The ₹500 membership card gives a course fee discount + 30 lab
                          hours—courses are not free.
                        </p>
                        <p className="text-[11px] text-slate-500">
                          ₹500 సభ్యత్వ కార్డ్‌తో కోర్సు ఫీజులో {MEMBER_COURSE_DISCOUNT_PERCENT}%
                          తగ్గింపు మాత్రమే లభిస్తుంది — కోర్సు ఉచితం కాదు.
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-slate-500">Duration</dt>
                    <dd className="font-medium text-slate-950 mt-0.5">{course.duration}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500">Learning Mode</dt>
                    <dd className="font-medium text-slate-950 mt-0.5">
                      {formatModeLabel(course.mode)}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-xs text-slate-500">Lead Instructor</dt>
                    <dd className="font-medium text-slate-950 mt-0.5">{course.instructor}</dd>
                  </div>
                </dl>

                <BilingualAlert message={error} variant="error" />
                <BilingualAlert message={successMsg} variant="success" />

                {isEnrolled ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium text-emerald-800">
                      You are enrolled in this course.
                    </p>
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'dashboard' })}
                      className="w-full py-3 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg transition-colors"
                    >
                      Go to Student Dashboard
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <button
                      type="button"
                      disabled={enrolling}
                      onClick={handleEnroll}
                      className="w-full py-3 px-4 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg transition-colors"
                    >
                      {enrolling
                        ? 'Enrolling...'
                        : user?.role === 'student'
                          ? `Enroll Now · ${formatINR(pricing.payableFee)}`
                          : user?.role === 'admin'
                            ? 'Add / Enroll a Student (Admin)'
                            : `Sign In to Enroll · ${formatINR(pricing.originalFee)}`}
                    </button>
                    {user?.role === 'student' && !hasPaidMembership && (
                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'checkout' })}
                        className="w-full py-2.5 px-4 text-xs font-medium text-indigo-900 border border-indigo-200 hover:bg-indigo-50 rounded-lg transition-colors"
                      >
                        Buy ₹500 Membership First to Save {formatINR(potentialMemberPricing.discountAmount)}
                      </button>
                    )}
                    {!user && (
                      <p className="text-xs text-slate-500 text-center">
                        Online learners can register directly. In-person learners are registered at
                        campus admissions.
                      </p>
                    )}
                  </div>
                )}

                {course.highlights.length > 0 && (
                  <div className="pt-5 border-t border-slate-200 space-y-3">
                    <h3 className="text-xs font-semibold text-slate-900">What’s Included</h3>
                    <ul className="space-y-2 text-sm text-slate-600">
                      {course.highlights.map((h) => (
                        <li key={h} className="flex items-start gap-2.5">
                          <Check
                            className="w-4 h-4 text-emerald-700 mt-0.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}
        </aside>
      </div>
    </div>
  );
}
