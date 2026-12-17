/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { BilingualMessage } from '../shared/messages';
import type { AuthUser, Course, StudentDashboardData } from '../shared/types';
import { apiRequest, setAuthToken } from './lib/api';
import { BrandMark } from './components/BrandMark';
import { TopBar, type PublicRoute } from './components/TopBar';
import { PortalLoginGate } from './pages/PortalLoginGate';
import { CatalogPage } from './pages/CatalogPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import {
  PostLoginMembershipOffer,
  StudentRegisterPage,
} from './pages/AuthPages';
import {
  MembershipCardPage,
  MembershipCheckoutPage,
  MembershipInfoPage,
} from './pages/MembershipPages';
import { StudentDashboardPage } from './pages/StudentDashboardPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function parsePathToRoute(pathname: string): PublicRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin' || clean === '/admin/login') return { name: 'admin-login' };
  if (clean === '/admin/dashboard') return { name: 'admin-dashboard' };
  if (clean === '/login') return { name: 'login' };
  if (clean === '/register') return { name: 'register' };
  if (clean === '/membership') return { name: 'membership-info' };
  if (clean === '/membership-offer') return { name: 'membership-offer' };
  if (clean === '/checkout') return { name: 'checkout' };
  if (clean === '/dashboard') return { name: 'dashboard' };
  if (clean === '/membership-card') return { name: 'membership-card' };
  const courseMatch = clean.match(/^\/courses\/(\d+)$/);
  if (courseMatch) {
    return { name: 'course', courseId: Number(courseMatch[1]) };
  }
  return { name: 'catalog' };
}

function routeToPath(route: PublicRoute): string {
  switch (route.name) {
    case 'catalog':
      return '/';
    case 'course':
      return `/courses/${route.courseId}`;
    case 'membership-info':
      return '/membership';
    case 'login':
      return '/login';
    case 'register':
      return '/register';
    case 'membership-offer':
      return '/membership-offer';
    case 'checkout':
      return '/checkout';
    case 'dashboard':
      return '/dashboard';
    case 'membership-card':
      return '/membership-card';
    case 'admin-login':
      return '/admin';
    case 'admin-dashboard':
      return '/admin/dashboard';
  }
}

export default function App() {
  const [route, setRoute] = useState<PublicRoute>(() =>
    parsePathToRoute(window.location.pathname)
  );
  const [user, setUser] = useState<AuthUser | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(true);
  const [dashboardData, setDashboardData] = useState<StudentDashboardData | null>(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [prefillStudentEmail, setPrefillStudentEmail] = useState('');
  const [registrationNotice, setRegistrationNotice] = useState<BilingualMessage | null>(null);

  const navigate = useCallback((next: PublicRoute, replace = false) => {
    setRoute(next);
    const nextPath = routeToPath(next);
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePathToRoute(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const loadCourses = useCallback(async () => {
    try {
      const res = await apiRequest<{ courses: Course[] }>('/api/courses');
      setCourses(res.courses);
    } catch {
      // Handled gracefully in UI
    } finally {
      setCoursesLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const loadStudentDashboard = useCallback(async () => {
    setDashboardLoading(true);
    try {
      const res = await apiRequest<StudentDashboardData>('/api/student/dashboard');
      setDashboardData(res);
      setUser(res.user);
    } catch {
      // Token may be invalid
    } finally {
      setDashboardLoading(false);
    }
  }, []);

  // Keep student active session heartbeat fresh while signed in
  useEffect(() => {
    if (user?.role !== 'student') return;
    const interval = window.setInterval(() => {
      apiRequest('/api/auth/heartbeat', { method: 'POST' }).catch(() => {
        // Ignore transient network errors
      });
    }, 30000);
    return () => window.clearInterval(interval);
  }, [user?.role]);

  // Enforce strict role separation on route changes
  useEffect(() => {
    // Students NEVER view admin pages
    if (
      user?.role === 'student' &&
      (route.name === 'admin-login' || route.name === 'admin-dashboard')
    ) {
      navigate({ name: 'catalog' }, true);
    }
  }, [route, user, navigate]);

  const enrolledCourseIds = useMemo(
    () => new Set((dashboardData?.enrollments ?? []).map((e) => e.courseId)),
    [dashboardData]
  );

  const handleStudentAuthenticated = async (token: string, authedUser: AuthUser) => {
    setAuthToken(token);
    setUser(authedUser);
    await Promise.all([loadStudentDashboard(), loadCourses()]);

    // Show post-login "Buy membership (₹500)?" offer screen when student doesn't have membership yet
    if (!authedUser.hasMembership) {
      navigate({ name: 'membership-offer' });
    } else {
      navigate({ name: 'catalog' });
    }
  };

  const handleAdminAuthenticated = (token: string, adminUser: AuthUser) => {
    setAuthToken(token);
    setUser(adminUser);
    navigate({ name: 'admin-dashboard' });
  };

  const handleLogout = async () => {
    const wasAdmin = user?.role === 'admin';
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed with local sign-out even if request fails
    }
    setAuthToken(null);
    setUser(null);
    setDashboardData(null);
    navigate(wasAdmin ? { name: 'admin-login' } : { name: 'login' });
  };

  const handleStudentRegistered = (registeredEmail: string) => {
    setPrefillStudentEmail(registeredEmail);
    setRegistrationNotice({
      code: 'REGISTERED_OK',
      en: 'Registration successful! Sign in below with your email and password to continue.',
      te: 'నమోదు పూర్తయింది! కొనసాగడానికి క్రింద మీ ఇమెయిల్ మరియు పాస్‌వర్డ్‌తో లాగిన్ చేయండి.',
    });
    navigate({ name: 'login' });
  };

  // =========================================================================
  // STEP-WISE PUBLIC & AUTH FLOW: LANDING (/) -> REGISTER (/register) -> LOGIN (/login)
  // =========================================================================
  if (!user) {
    if (route.name === 'login' || route.name === 'admin-login' || route.name === 'admin-dashboard') {
      return (
        <PortalLoginGate
          initialRole={
            route.name === 'admin-login' || route.name === 'admin-dashboard'
              ? 'admin'
              : 'student'
          }
          initialIdentifier={prefillStudentEmail}
          registrationNotice={registrationNotice}
          onStudentLoginSuccess={(token, authedUser) => {
            setRegistrationNotice(null);
            handleStudentAuthenticated(token, authedUser);
          }}
          onAdminLoginSuccess={(token, adminUser) => {
            setRegistrationNotice(null);
            handleAdminAuthenticated(token, adminUser);
          }}
          onOpenRegister={() => {
            setRegistrationNotice(null);
            navigate({ name: 'register' });
          }}
          onBackToLanding={() => {
            setRegistrationNotice(null);
            navigate({ name: 'catalog' });
          }}
        />
      );
    }

    return (
      <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
        <TopBar
          route={route}
          user={null}
          onNavigate={(r) => {
            if (r.name === 'login') setRegistrationNotice(null);
            navigate(r);
          }}
          onLogout={handleLogout}
        />

        <main className="flex-1">
          {route.name === 'register' && (
            <StudentRegisterPage
              onRegisterSuccess={handleStudentRegistered}
              onNavigate={(r) => navigate(r)}
            />
          )}

          {route.name === 'course' && (
            <CourseDetailPage
              courseId={route.courseId}
              cachedCourse={courses.find((c) => c.id === route.courseId)}
              user={null}
              isEnrolled={false}
              onNavigate={(r) => navigate(r)}
              onRequireLoginForEnroll={() => navigate({ name: 'login' })}
              onEnrolledSuccess={async () => {}}
            />
          )}

          {route.name === 'membership-info' && (
            <MembershipInfoPage user={null} onNavigate={(r) => navigate(r)} />
          )}

          {(route.name === 'catalog' ||
            route.name === 'dashboard' ||
            route.name === 'checkout' ||
            route.name === 'membership-offer' ||
            route.name === 'membership-card') && (
            <CatalogPage
              courses={courses}
              loading={coursesLoading}
              user={null}
              enrolledCourseIds={enrolledCourseIds}
              onNavigate={(r) => navigate(r)}
            />
          )}
        </main>

        {/* Quiet public footer — never links Admin routes in public/student navigation */}
        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <div className="space-y-2">
              <BrandMark height={34} />
              <p>Ameerpet Campus, Hyderabad · In-person Labs &amp; Live Online Cohorts</p>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => navigate({ name: 'catalog' })}
                className="hover:text-slate-900 transition-colors"
              >
                Home &amp; Courses
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'register' })}
                className="hover:text-slate-900 transition-colors"
              >
                Register Online
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'login' })}
                className="hover:text-slate-900 transition-colors"
              >
                Portal Sign In
              </button>
              <button
                type="button"
                onClick={() => navigate({ name: 'membership-info' })}
                className="hover:text-slate-900 transition-colors"
              >
                Lab Membership
              </button>
            </div>
          </div>
        </footer>
      </div>
    );
  }

  // =========================================================================
  // ADMIN VIEW: FULL ACCESS TO ALL VIEWS (ADMIN CONSOLE + LIVE LOGINS + COURSES)
  // =========================================================================
  if (user.role === 'admin') {
    return (
      <AdminDashboardPage
        adminUser={user}
        onLogout={handleLogout}
        onCoursesMutated={loadCourses}
      />
    );
  }

  // =========================================================================
  // STUDENT VIEW: COURSE-RELATED & STUDENT PORTAL VIEWS ONLY (NO ADMIN LINKS)
  // =========================================================================
  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <TopBar
        route={route}
        user={user}
        onNavigate={(r) => navigate(r)}
        onLogout={handleLogout}
      />

      <main className="flex-1">
        {(route.name === 'catalog' || route.name === 'login' || route.name === 'register') && (
          <CatalogPage
            courses={courses}
            loading={coursesLoading}
            user={user}
            enrolledCourseIds={enrolledCourseIds}
            onNavigate={(r) => navigate(r)}
          />
        )}

        {route.name === 'course' && (
          <CourseDetailPage
            courseId={route.courseId}
            cachedCourse={courses.find((c) => c.id === route.courseId)}
            user={user}
            isEnrolled={enrolledCourseIds.has(route.courseId)}
            onNavigate={(r) => navigate(r)}
            onRequireLoginForEnroll={() => navigate({ name: 'login' })}
            onEnrolledSuccess={async () => {
              await Promise.all([loadStudentDashboard(), loadCourses()]);
            }}
          />
        )}

        {route.name === 'membership-info' && (
          <MembershipInfoPage user={user} onNavigate={(r) => navigate(r)} />
        )}

        {route.name === 'membership-offer' && (
          <PostLoginMembershipOffer
            user={user}
            onYesBuy={() => navigate({ name: 'checkout' })}
            onNoContinue={() => navigate({ name: 'catalog' })}
          />
        )}

        {route.name === 'checkout' && (
          <MembershipCheckoutPage
            user={user}
            onMembershipCreated={async () => {
              await loadStudentDashboard();
              navigate({ name: 'membership-card' });
            }}
            onCancel={() => navigate({ name: 'dashboard' })}
          />
        )}

        {route.name === 'dashboard' && (
          <StudentDashboardPage
            data={dashboardData}
            loading={dashboardLoading}
            onRefresh={loadStudentDashboard}
            onNavigate={(r) => navigate(r)}
          />
        )}

        {route.name === 'membership-card' && (
          <MembershipCardPage
            membership={dashboardData?.membership ?? user.membership}
            onNavigate={(r) => navigate(r)}
          />
        )}
      </main>

      {/* Clean institutional footer — NEVER shows Admin links to students */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div className="space-y-2">
            <BrandMark height={34} />
            <p>Ameerpet Campus, Hyderabad · In-person Labs &amp; Live Online Cohorts</p>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <button
              type="button"
              onClick={() => navigate({ name: 'catalog' })}
              className="hover:text-slate-900 transition-colors"
            >
              Course Catalog
            </button>
            <button
              type="button"
              onClick={() => navigate({ name: 'dashboard' })}
              className="hover:text-slate-900 transition-colors"
            >
              Student Dashboard
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  user.hasMembership
                    ? { name: 'membership-card' }
                    : { name: 'checkout' }
                )
              }
              className="hover:text-slate-900 transition-colors"
            >
              Lab Membership
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
