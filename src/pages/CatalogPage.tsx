import { useMemo, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import {
  calculateCourseFee,
  MEMBER_COURSE_DISCOUNT_PERCENT,
  type AuthUser,
  type Course,
  type CourseMode,
} from '../../shared/types';
import { formatINR, formatModeLabel } from '../lib/api';
import { ResilientImage } from '../components/ResilientImage';
import type { PublicRoute } from '../components/TopBar';

interface CatalogPageProps {
  courses: Course[];
  loading: boolean;
  user: AuthUser | null;
  enrolledCourseIds: Set<number>;
  onNavigate: (route: PublicRoute) => void;
}

const MODE_FILTERS: { id: 'all' | CourseMode; label: string }[] = [
  { id: 'all', label: 'All Tracks' },
  { id: 'in-person', label: 'In-person' },
  { id: 'online', label: 'Online' },
  { id: 'both', label: 'Hybrid (Both)' },
];

export function CatalogPage({
  courses,
  loading,
  user,
  enrolledCourseIds,
  onNavigate,
}: CatalogPageProps) {
  const [modeFilter, setModeFilter] = useState<'all' | CourseMode>('all');
  const [search, setSearch] = useState('');

  const filteredCourses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return courses.filter((c) => {
      const matchesMode =
        modeFilter === 'all' ||
        c.mode === modeFilter ||
        (modeFilter !== 'both' && c.mode === 'both');
      const matchesQuery =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.instructor.toLowerCase().includes(q);
      return matchesMode && matchesQuery;
    });
  }, [courses, modeFilter, search]);

  return (
    <div className="space-y-16 pb-20">
      {/* Editorial Split Hero */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between space-y-8 py-2">
              <div className="space-y-5">
                <p className="text-sm font-medium text-indigo-900">
                  SSR Technologies · Campus &amp; Live Online Institute
                </p>
                <h1
                  className="font-display text-3xl sm:text-4xl lg:text-[2.85rem] font-bold tracking-tight text-slate-950 leading-[1.12] max-w-xl"
                  style={{ textWrap: 'balance' }}
                >
                  Practical engineering cohorts built for working labs and live classrooms.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-lg">
                  Master Full Stack Development, Web Designing, Digital Marketing, Python, React JS,
                  Angular JS, C, C++, Tally, MS Office, Canva, Computer Basics, and Hardware &amp;
                  Networking with structured syllabi and a 30-hour lab pass.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {!user ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'register' })}
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-indigo-900 rounded-lg hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      Register Online
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate({ name: 'login' })}
                      className="inline-flex items-center px-5 py-3 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Sign In (Student / Admin)
                    </button>
                  </>
                ) : (
                  <>
                    <a
                      href="#course-catalog"
                      className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-indigo-900 rounded-lg hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0"
                    >
                      Browse Courses
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </a>
                    <button
                      type="button"
                      onClick={() =>
                        onNavigate(
                          user.role === 'student'
                            ? user.hasMembership
                              ? { name: 'membership-card' }
                              : { name: 'checkout' }
                            : { name: 'membership-info' }
                        )
                      }
                      className="inline-flex items-center px-5 py-3 text-sm font-medium text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      {user.hasMembership ? 'View My Membership Card' : 'Lab Membership · ₹500'}
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <ResilientImage
                  src="/src/assets/images/hero_ssr_campus_1797328250065.jpg"
                  alt="Students collaborating inside the SSR Technologies computer engineering lab"
                  className="w-full h-full object-cover"
                  fallbackTitle="SSR Technologies Engineering Lab"
                />
              </div>
            </div>
          </div>

          {/* 4-column overview strip below hero split */}
          <div className="mt-12 pt-8 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {courses.length || 13}
              </p>
              <p className="mt-1 text-sm text-slate-600">Courses Offered at SSR</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                {MEMBER_COURSE_DISCOUNT_PERCENT}% Off + 30 hrs
              </p>
              <p className="mt-1 text-sm text-slate-600">Course Fee Discount &amp; Lab Pass (₹500)</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                2 Modes
              </p>
              <p className="mt-1 text-sm text-slate-600">In-person Campus &amp; Live Online</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-slate-950 tabular-nums">
                EN / తెలుగు
              </p>
              <p className="mt-1 text-sm text-slate-600">Bilingual Portal Guidance</p>
            </div>
          </div>
        </div>
      </section>

      {/* Step-by-Step Portal Journey (Public Landing Flow) */}
      {!user && (
        <section className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <h2 className="font-display text-2xl font-bold tracking-tight text-slate-950">
                How Admissions &amp; Portal Access Work
              </h2>
              <p className="text-sm text-slate-600">
                Step-by-step path from registration to courses, lab membership, and progress tracking.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ name: 'register' })}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-900 hover:underline whitespace-nowrap shrink-0"
            >
              Start Step 1: Register
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-950">
                01. Register Account
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Online students self-register with email and mobile number. In-person campus students are added by Admin.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-950">
                02. Role-Based Sign In
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Choose Student or Admin at sign in. Each role opens strictly verified portal views backed by the server.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-950">
                03. Optional ₹500 Pass
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Unlock your printable Membership Card for {MEMBER_COURSE_DISCOUNT_PERCENT}% off course fees plus 30 lab hours.
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
              <h3 className="font-display text-base font-semibold text-slate-950">
                04. Enroll &amp; Learn
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Enroll in any track, inspect module syllabi, and monitor course progress from your dashboard.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Course Catalog */}
      <section id="course-catalog" className="max-w-[1200px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950">
              Course Catalog
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Inspect full module syllabi, duration, fees, and learning modes before enrolling.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search courses..."
                aria-label="Search courses"
                className="w-full sm:w-56 pl-10 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-900/20 focus:border-indigo-900"
              />
            </div>

            <div
              role="group"
              aria-label="Filter courses by mode"
              className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto"
            >
              {MODE_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setModeFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    modeFilter === f.id
                      ? 'bg-white text-slate-950 shadow-sm'
                      : 'text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div
                key={n}
                className="rounded-xl border border-slate-200 bg-white overflow-hidden animate-pulse"
              >
                <div className="aspect-[4/3] bg-slate-100" />
                <div className="p-6 space-y-3">
                  <div className="h-3 w-40 bg-slate-200 rounded" />
                  <div className="h-6 w-64 bg-slate-200 rounded" />
                  <div className="h-12 w-full bg-slate-100 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredCourses.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center space-y-3">
            <p className="font-display text-lg font-semibold text-slate-900">
              No matching courses found
            </p>
            <p className="text-sm text-slate-600">
              Try clearing your search term or switching the delivery mode filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setModeFilter('all');
              }}
              className="mt-2 inline-flex px-4 py-2 text-sm font-medium text-indigo-900 border border-indigo-200 rounded-lg hover:bg-indigo-50"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCourses.map((course) => {
              const isEnrolled = enrolledCourseIds.has(course.id);
              return (
                <article
                  key={course.id}
                  className="group rounded-xl border border-slate-200 bg-white overflow-hidden flex flex-col hover:border-slate-300 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate({ name: 'course', courseId: course.id })}
                    className="block text-left aspect-[4/3] w-full overflow-hidden bg-slate-100 border-b border-slate-100"
                  >
                    <ResilientImage
                      src={course.imageUrl}
                      alt={course.name}
                      fallbackTitle={course.name}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  </button>

                  <div className="p-6 flex-1 flex flex-col justify-between gap-6">
                    <div className="space-y-3">
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
                        <span className="text-indigo-900">{formatModeLabel(course.mode)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{course.duration}</span>
                        {isEnrolled && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-700 font-semibold">Enrolled</span>
                          </>
                        )}
                      </div>

                      <h3 className="font-display text-xl font-bold text-slate-950 tracking-tight">
                        <button
                          type="button"
                          onClick={() => onNavigate({ name: 'course', courseId: course.id })}
                          className="text-left hover:text-indigo-900 transition-colors"
                        >
                          {course.name}
                        </button>
                      </h3>

                      <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                        {course.description}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                      <div>
                        {user?.hasMembership && user.membership?.paymentStatus === 'paid' ? (
                          (() => {
                            const pricing = calculateCourseFee(course.fee, true);
                            return (
                              <>
                                <p className="text-xs text-emerald-800 font-medium">
                                  Member Price ({MEMBER_COURSE_DISCOUNT_PERCENT}% off)
                                </p>
                                <div className="flex items-baseline gap-2">
                                  <p className="font-mono text-lg font-semibold text-slate-950 tabular-nums">
                                    {formatINR(pricing.payableFee)}
                                  </p>
                                  <span className="font-mono text-xs text-slate-400 line-through tabular-nums">
                                    {formatINR(pricing.originalFee)}
                                  </span>
                                </div>
                              </>
                            );
                          })()
                        ) : (
                          <>
                            <p className="text-xs text-slate-500">Program Fee</p>
                            <p className="font-mono text-lg font-semibold text-slate-950 tabular-nums">
                              {formatINR(course.fee)}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {MEMBER_COURSE_DISCOUNT_PERCENT}% off with ₹500 Membership Card
                            </p>
                          </>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigate({ name: 'course', courseId: course.id })}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-indigo-950 bg-slate-100 hover:bg-indigo-900 hover:text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        View Syllabus
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Computer Lab Membership Spotlight */}
      <section className="max-w-[1200px] mx-auto px-4 sm:px-6">
        <div className="rounded-xl border border-slate-200 bg-white p-8 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-medium text-amber-800">
              SSR Computer Lab Pass · Valid 12 Months
            </p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-950"
              style={{ textWrap: 'balance' }}
            >
              Save {MEMBER_COURSE_DISCOUNT_PERCENT}% on course fees and get 30 free computer lab
              hours with your ₹500 card.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every member receives an official SSR Technologies digital &amp; printable computer
              lab card with a unique ID (<span className="font-mono text-slate-900">SSR-M-000101</span>),
              an automatic {MEMBER_COURSE_DISCOUNT_PERCENT}% discount on course fees, and 30 free
              computer lab hours. Note: Courses are paid separately after applying your membership
              discount—the ₹500 card does not make courses free.
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-5 lg:border-l lg:border-slate-200 lg:pl-8">
            <div className="lg:text-right">
              <p className="text-xs text-slate-500">One-time Annual Membership</p>
              <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums">₹500</p>
              <p className="text-xs text-slate-600 mt-1">Includes 30 complimentary practice hours</p>
            </div>
            <button
              type="button"
              onClick={() =>
                onNavigate(
                  user?.role === 'student'
                    ? user.hasMembership
                      ? { name: 'membership-card' }
                      : { name: 'checkout' }
                    : { name: 'membership-info' }
                )
              }
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-medium text-white bg-indigo-900 rounded-lg hover:bg-indigo-950 transition-colors whitespace-nowrap shrink-0"
            >
              {user?.hasMembership ? 'Open My Card' : 'Learn More & Get Card'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
