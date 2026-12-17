import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BookOpen,
  CreditCard,
  Eye,
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminStudentRecord,
  AdminSummary,
  AuthUser,
  Course,
  CourseMode,
  LoggedInStudentSession,
  Membership,
  PaymentStatus,
  StudentType,
} from '../../shared/types';
import type { BilingualMessage } from '../../shared/messages';
import {
  ApiError,
  apiRequest,
  formatDateShort,
  formatDateTimeShort,
  formatINR,
  formatModeLabel,
} from '../lib/api';
import { BilingualAlert } from '../components/BilingualAlert';
import { BrandMark } from '../components/BrandMark';
import { CatalogPage } from './CatalogPage';
import { CourseDetailPage } from './CourseDetailPage';

type AdminTab = 'overview' | 'students' | 'logins' | 'members' | 'courses' | 'course-views';

interface AdminDashboardPageProps {
  adminUser: AuthUser;
  onLogout: () => void;
  onCoursesMutated: () => Promise<void>;
}

const COURSE_IMAGE_OPTIONS = [
  { label: 'Full-Stack Studio', value: '/src/assets/images/course_fullstack_1797328251994.jpg' },
  { label: 'Data Science Station', value: '/src/assets/images/course_data_ai_1797328251249.jpg' },
  { label: 'Cloud & Server Lab', value: '/src/assets/images/course_cloud_devops_1797328252674.jpg' },
  { label: 'Embedded & IoT Bench', value: '/src/assets/images/course_embedded_iot_1797328252975.jpg' },
];

export function AdminDashboardPage({
  adminUser,
  onLogout,
  onCoursesMutated,
}: AdminDashboardPageProps) {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [students, setStudents] = useState<AdminStudentRecord[]>([]);
  const [allStudentsForPicker, setAllStudentsForPicker] = useState<AdminStudentRecord[]>([]);
  const [members, setMembers] = useState<Membership[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loggedInNow, setLoggedInNow] = useState<LoggedInStudentSession[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoggedInStudentSession[]>([]);
  const [refreshingLogins, setRefreshingLogins] = useState(false);
  const [previewCourseId, setPreviewCourseId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [globalError, setGlobalError] = useState<BilingualMessage | null>(null);
  const [toast, setToast] = useState<BilingualMessage | null>(null);

  // Student search & filters
  const [studentQuery, setStudentQuery] = useState('');
  const [studentCourseFilter, setStudentCourseFilter] = useState('');
  const [studentTypeFilter, setStudentTypeFilter] = useState('');
  const [studentMembershipFilter, setStudentMembershipFilter] = useState('');
  const [studentDateFrom, setStudentDateFrom] = useState('');
  const [studentDateTo, setStudentDateTo] = useState('');

  // Modals state
  const [studentModal, setStudentModal] = useState<{
    mode: 'add' | 'edit';
    record?: AdminStudentRecord;
  } | null>(null);
  const [memberAddModal, setMemberAddModal] = useState(false);
  const [memberEditModal, setMemberEditModal] = useState<Membership | null>(null);
  const [courseModal, setCourseModal] = useState<{
    mode: 'add' | 'edit';
    record?: Course;
  } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'student' | 'member' | 'course';
    id: number;
    label: string;
  } | null>(null);

  const loadLoggedInStudents = useCallback(async () => {
    setRefreshingLogins(true);
    try {
      const res = await apiRequest<{
        currentlyLoggedIn: LoggedInStudentSession[];
        loginHistory: LoggedInStudentSession[];
      }>('/api/admin/logged-in-students');
      setLoggedInNow(res.currentlyLoggedIn);
      setLoginHistory(res.loginHistory);
    } catch (err) {
      if (err instanceof ApiError) setGlobalError(err.bilingual);
    } finally {
      setRefreshingLogins(false);
    }
  }, []);

  const loadCoreData = useCallback(async () => {
    setGlobalError(null);
    try {
      const [sumRes, memRes, courseRes, allStuRes, loginsRes] = await Promise.all([
        apiRequest<{ summary: AdminSummary }>('/api/admin/summary'),
        apiRequest<{ members: Membership[] }>('/api/admin/members'),
        apiRequest<{ courses: Course[] }>('/api/admin/courses'),
        apiRequest<{ students: AdminStudentRecord[] }>('/api/admin/students'),
        apiRequest<{
          currentlyLoggedIn: LoggedInStudentSession[];
          loginHistory: LoggedInStudentSession[];
        }>('/api/admin/logged-in-students'),
      ]);
      setSummary(sumRes.summary);
      setMembers(memRes.members);
      setCourses(courseRes.courses);
      setAllStudentsForPicker(allStuRes.students);
      setLoggedInNow(loginsRes.currentlyLoggedIn);
      setLoginHistory(loginsRes.loginHistory);
    } catch (err) {
      if (err instanceof ApiError) setGlobalError(err.bilingual);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFilteredStudents = useCallback(async () => {
    const params = new URLSearchParams();
    if (studentQuery.trim()) params.set('q', studentQuery.trim());
    if (studentCourseFilter) params.set('courseId', studentCourseFilter);
    if (studentTypeFilter) params.set('type', studentTypeFilter);
    if (studentMembershipFilter) params.set('membership', studentMembershipFilter);
    if (studentDateFrom) params.set('joinDateFrom', studentDateFrom);
    if (studentDateTo) params.set('joinDateTo', studentDateTo);

    try {
      const res = await apiRequest<{ students: AdminStudentRecord[] }>(
        `/api/admin/students?${params.toString()}`
      );
      setStudents(res.students);
    } catch (err) {
      if (err instanceof ApiError) setGlobalError(err.bilingual);
    }
  }, [
    studentQuery,
    studentCourseFilter,
    studentTypeFilter,
    studentMembershipFilter,
    studentDateFrom,
    studentDateTo,
  ]);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData]);

  useEffect(() => {
    loadFilteredStudents();
  }, [loadFilteredStudents]);

  // Periodically refresh logged-in student activity while viewing Overview or Logged-in Students
  useEffect(() => {
    if (tab !== 'logins' && tab !== 'overview') return;
    const id = window.setInterval(() => {
      loadLoggedInStudents();
    }, 15000);
    return () => window.clearInterval(id);
  }, [tab, loadLoggedInStudents]);

  const refreshAll = async (successToast?: BilingualMessage) => {
    await Promise.all([loadCoreData(), loadFilteredStudents(), onCoursesMutated()]);
    if (successToast) {
      setToast(successToast);
      setTimeout(() => setToast(null), 4000);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirm) return;
    setGlobalError(null);
    const { kind, id } = deleteConfirm;
    const endpoint =
      kind === 'student'
        ? `/api/admin/students/${id}`
        : kind === 'member'
          ? `/api/admin/members/${id}`
          : `/api/admin/courses/${id}`;
    try {
      await apiRequest(endpoint, { method: 'DELETE' });
      setDeleteConfirm(null);
      await refreshAll({
        code: 'DELETED',
        en: `${kind[0].toUpperCase() + kind.slice(1)} deleted successfully.`,
        te: 'రికార్డు విజయవంతంగా తొలగించబడింది.',
      });
    } catch (err) {
      if (err instanceof ApiError) setGlobalError(err.bilingual);
    }
  };

  const navItems: { id: AdminTab; label: string; icon: typeof BarChart3; count?: number }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'students', label: 'Students', icon: Users },
    {
      id: 'logins',
      label: 'Logged-in Students',
      icon: Activity,
      count: loggedInNow.length,
    },
    { id: 'members', label: 'Members', icon: CreditCard },
    { id: 'courses', label: 'Courses', icon: BookOpen },
    { id: 'course-views', label: 'All Course Views', icon: Eye },
  ];

  const tabTitles: Record<AdminTab, string> = {
    overview: 'Institute Summary',
    students: 'Student Directory',
    logins: 'Students Logged In to Website',
    members: 'Computer Lab Members',
    courses: 'Course Catalog Management',
    'course-views': 'Course Catalog & Syllabus Views',
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="lg:w-64 shrink-0 bg-[#0F172A] text-slate-200 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800">
        <div>
          <div className="px-4 h-16 flex items-center justify-between border-b border-slate-800">
            <div className="flex items-center gap-2.5 min-w-0">
              <BrandMark height={28} inverted />
              <span className="font-display text-xs font-semibold text-slate-300 tracking-wide uppercase shrink-0">
                Admin
              </span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="lg:hidden p-2 text-slate-300 hover:text-white"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          <nav
            aria-label="Admin sections"
            className="p-3 flex lg:flex-col gap-1 overflow-x-auto"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    if (item.id === 'course-views') setPreviewCourseId(null);
                  }}
                  className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-indigo-900 text-white'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span className="font-mono text-xs text-slate-300 tabular-nums">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="hidden lg:block p-4 border-t border-slate-800 space-y-3">
          <div className="text-xs">
            <p className="font-medium text-white truncate">{adminUser.name}</p>
            <p className="text-slate-400 truncate font-mono">{adminUser.email}</p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="text-slate-500 hidden sm:inline">Admin Console</span>
            <span className="text-slate-300 hidden sm:inline">/</span>
            <h1 className="font-display text-base sm:text-lg font-bold text-slate-950 truncate">
              {tabTitles[tab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(tab === 'overview' || tab === 'students' || tab === 'logins') && (
              <button
                type="button"
                onClick={() => setStudentModal({ mode: 'add' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Student
              </button>
            )}
            {tab === 'logins' && (
              <button
                type="button"
                onClick={() => loadLoggedInStudents()}
                disabled={refreshingLogins}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 ${refreshingLogins ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                Refresh
              </button>
            )}
            {tab === 'members' && (
              <button
                type="button"
                onClick={() => setMemberAddModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Member
              </button>
            )}
            {tab === 'courses' && (
              <button
                type="button"
                onClick={() => setCourseModal({ mode: 'add' })}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                Add Course
              </button>
            )}
          </div>
        </header>

        <main className="p-4 sm:p-8 space-y-6 max-w-[1280px] w-full">
          <BilingualAlert message={globalError} variant="error" />
          <BilingualAlert message={toast} variant="success" />

          {/* ================= TAB 1: OVERVIEW SUMMARY ================= */}
          {tab === 'overview' && (
            <div className="space-y-8">
              {loading || !summary ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 animate-pulse">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl" />
                  ))}
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Total Students</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-slate-950 tabular-nums">
                        {summary.totalStudents}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {summary.onlineStudents} online · {summary.inPersonStudents} in-person
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setTab('logins')}
                      className="text-left rounded-xl border border-slate-200 bg-white hover:border-indigo-300 transition-colors p-5"
                    >
                      <p className="text-xs text-slate-500">Logged-in Now</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-emerald-800 tabular-nums">
                        {loggedInNow.length}
                      </p>
                      <p className="mt-1 text-xs text-indigo-900 font-medium">
                        View active sessions →
                      </p>
                    </button>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">New Joins This Month</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-indigo-950 tabular-nums">
                        {summary.newJoinsThisMonth}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Current calendar month</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Member Count</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-emerald-800 tabular-nums">
                        {summary.memberCount}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">Active computer lab cards</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Membership Revenue</p>
                      <p className="mt-2 font-mono text-2xl font-bold text-slate-950 tabular-nums">
                        {formatINR(summary.membershipRevenue)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">₹500 annual pass receipts</p>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5">
                      <p className="text-xs text-slate-500">Most Popular Course</p>
                      <p className="mt-2 font-display text-sm font-bold text-slate-950 leading-snug">
                        {summary.mostPopularCourse?.name || '—'}
                      </p>
                      <p className="mt-1 font-mono text-xs text-slate-500 tabular-nums">
                        {summary.mostPopularCourse
                          ? `${summary.mostPopularCourse.enrollments} enrolled`
                          : 'No enrollments yet'}
                      </p>
                    </div>
                  </div>

                  {/* Quick Management Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-slate-950">
                        Enroll In-person Students
                      </h2>
                      <p className="text-sm text-slate-600">
                        In-person students cannot self-register. Add them directly with courses and
                        initial credentials.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTab('students');
                          setStudentModal({ mode: 'add' });
                        }}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-900 hover:underline"
                      >
                        <Plus className="w-4 h-4" />
                        Add New Student
                      </button>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-slate-950">
                        Adjust Membership Hours
                      </h2>
                      <p className="text-sm text-slate-600">
                        Update lab hours manually, verify payments, or issue new SSR-M cards.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('members')}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-900 hover:underline"
                      >
                        Manage {summary.memberCount} Members
                      </button>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
                      <h2 className="font-display text-base font-bold text-slate-950">
                        Update Course Offerings
                      </h2>
                      <p className="text-sm text-slate-600">
                        Maintain fees, duration, delivery mode, and syllabi for{' '}
                        {summary.totalCourses} active tracks.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('courses')}
                        className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-900 hover:underline"
                      >
                        Manage Courses
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* ================= TAB 2: STUDENTS ================= */}
          {tab === 'students' && (
            <div className="space-y-4">
              {/* Filter Bar */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="relative lg:col-span-2">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={studentQuery}
                    onChange={(e) => setStudentQuery(e.target.value)}
                    placeholder="Search name, email, phone..."
                    className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                </div>

                <select
                  aria-label="Filter by course"
                  value={studentCourseFilter}
                  onChange={(e) => setStudentCourseFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by student type"
                  value={studentTypeFilter}
                  onChange={(e) => setStudentTypeFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Types</option>
                  <option value="online">Online</option>
                  <option value="in-person">In-person</option>
                </select>

                <select
                  aria-label="Filter by membership"
                  value={studentMembershipFilter}
                  onChange={(e) => setStudentMembershipFilter(e.target.value)}
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Membership</option>
                  <option value="member">Member</option>
                  <option value="non-member">Non-member</option>
                </select>

                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    aria-label="Joined from date"
                    value={studentDateFrom}
                    onChange={(e) => setStudentDateFrom(e.target.value)}
                    className="w-full px-2 py-2 text-xs border border-slate-300 rounded-lg font-mono"
                  />
                  {(studentQuery ||
                    studentCourseFilter ||
                    studentTypeFilter ||
                    studentMembershipFilter ||
                    studentDateFrom ||
                    studentDateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentQuery('');
                        setStudentCourseFilter('');
                        setStudentTypeFilter('');
                        setStudentMembershipFilter('');
                        setStudentDateFrom('');
                        setStudentDateTo('');
                      }}
                      className="text-xs font-medium text-indigo-900 hover:underline whitespace-nowrap shrink-0"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Students Table */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Courses</th>
                        <th className="py-3 px-4">Join Date</th>
                        <th className="py-3 px-4">Website Login</th>
                        <th className="py-3 px-4">Membership</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {students.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-slate-500">
                            No students match the current filters.
                          </td>
                        </tr>
                      ) : (
                        students.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-medium text-slate-950 whitespace-nowrap">
                              {s.name}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              <div>{s.email}</div>
                              <div className="font-mono text-slate-500">{s.phone}</div>
                            </td>
                            <td className="py-3 px-4 text-xs capitalize text-slate-700 whitespace-nowrap">
                              {s.studentType}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 max-w-[200px]">
                              {s.courses.length > 0
                                ? s.courses.map((c) => c.name).join(', ')
                                : 'None assigned'}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateShort(s.joinDate)}
                            </td>
                            <td className="py-3 px-4 text-xs whitespace-nowrap">
                              {s.isLoggedIn ? (
                                <span className="font-semibold text-emerald-800">Logged in now</span>
                              ) : s.lastLoginAt ? (
                                <span className="text-slate-500 font-mono tabular-nums">
                                  Last: {formatDateTimeShort(s.lastLoginAt)}
                                </span>
                              ) : (
                                <span className="text-slate-400">Not yet logged in</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs whitespace-nowrap">
                              {s.membership ? (
                                <div>
                                  <span className="font-mono font-semibold text-emerald-800">
                                    {s.membership.membershipCode}
                                  </span>
                                  <div className="font-mono text-slate-500 tabular-nums">
                                    {s.membership.remainingHours} hrs left
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-400">Non-member</span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setStudentModal({ mode: 'edit', record: s })}
                                  aria-label={`Edit ${s.name}`}
                                  className="p-2 text-slate-600 hover:text-indigo-900 hover:bg-indigo-50 rounded-md"
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDeleteConfirm({ kind: 'student', id: s.id, label: s.name })
                                  }
                                  aria-label={`Delete ${s.name}`}
                                  className="p-2 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 2B: LOGGED-IN STUDENTS ================= */}
          {tab === 'logins' && (
            <div className="space-y-6">
              {/* Active sessions */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-950">
                      Currently Logged-in Students ({loggedInNow.length})
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Students with an active website session right now. Updates automatically every
                      15 seconds.
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Membership</th>
                        <th className="py-3 px-4">Signed In</th>
                        <th className="py-3 px-4">Last Active</th>
                        <th className="py-3 px-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loggedInNow.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-slate-500">
                            No students are currently logged in. When a student signs in on the
                            portal, their active session appears here automatically.
                          </td>
                        </tr>
                      ) : (
                        loggedInNow.map((s) => (
                          <tr key={s.sessionId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-medium text-slate-950 whitespace-nowrap">
                              {s.name}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              <div>{s.email}</div>
                              <div className="font-mono text-slate-500">{s.phone}</div>
                            </td>
                            <td className="py-3 px-4 text-xs capitalize text-slate-700 whitespace-nowrap">
                              {s.studentType}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                              {s.membershipCode || 'Non-member'}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateTimeShort(s.loggedInAt)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateTimeShort(s.lastActiveAt)}
                            </td>
                            <td className="py-3 px-4 text-right text-xs font-semibold text-emerald-800 whitespace-nowrap">
                              Active Now
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Login History */}
              <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-bold text-slate-950">
                    Recent Student Sign-In History
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Audit log of students who logged in to or signed out of SSR Technologies.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Type</th>
                        <th className="py-3 px-4">Logged In</th>
                        <th className="py-3 px-4">Logged Out</th>
                        <th className="py-3 px-4 text-right">Session Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loginHistory.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-500">
                            No student sign-in events recorded yet.
                          </td>
                        </tr>
                      ) : (
                        loginHistory.map((h) => (
                          <tr key={h.sessionId} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="font-medium text-slate-950">{h.name}</div>
                              <div className="text-xs text-slate-500">{h.email}</div>
                            </td>
                            <td className="py-3 px-4 text-xs capitalize text-slate-700 whitespace-nowrap">
                              {h.studentType}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {formatDateTimeShort(h.loggedInAt)}
                            </td>
                            <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                              {h.loggedOutAt ? formatDateTimeShort(h.loggedOutAt) : '—'}
                            </td>
                            <td className="py-3 px-4 text-right text-xs font-medium whitespace-nowrap">
                              {h.isActive ? (
                                <span className="text-emerald-800 font-semibold">Active Now</span>
                              ) : (
                                <span className="text-slate-500">Signed Out</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ================= TAB 3: MEMBERS ================= */}
          {tab === 'members' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Member ID</th>
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Purchase Date</th>
                      <th className="py-3 px-4">Payment Status</th>
                      <th className="py-3 px-4 text-right">Remaining Hours</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {members.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-slate-500">
                          No membership cards issued yet.
                        </td>
                      </tr>
                    ) : (
                      members.map((m) => (
                        <tr key={m.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono font-semibold text-indigo-950 whitespace-nowrap">
                            {m.membershipCode}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-950">{m.holderName}</div>
                            <div className="text-xs text-slate-500">{m.holderEmail}</div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap tabular-nums">
                            {formatDateShort(m.purchaseDate)}
                          </td>
                          <td className="py-3 px-4 text-xs font-medium capitalize whitespace-nowrap">
                            <span
                              className={
                                m.paymentStatus === 'paid'
                                  ? 'text-emerald-800'
                                  : m.paymentStatus === 'pending'
                                    ? 'text-amber-800'
                                    : 'text-rose-700'
                              }
                            >
                              {m.paymentStatus}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold text-slate-950 tabular-nums whitespace-nowrap">
                            {m.remainingHours} / {m.totalHours} hrs
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setMemberEditModal(m)}
                                className="px-2.5 py-1.5 text-xs font-medium text-indigo-900 bg-indigo-50 hover:bg-indigo-100 rounded-md"
                              >
                                Adjust / Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteConfirm({
                                    kind: 'member',
                                    id: m.id,
                                    label: `${m.membershipCode} (${m.holderName})`,
                                  })
                                }
                                aria-label={`Delete membership ${m.membershipCode}`}
                                className="p-2 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 4: COURSES ================= */}
          {tab === 'courses' && (
            <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Course</th>
                      <th className="py-3 px-4">Mode</th>
                      <th className="py-3 px-4">Duration</th>
                      <th className="py-3 px-4 text-right">Fee</th>
                      <th className="py-3 px-4 text-right">Enrolled</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {courses.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 max-w-[320px]">
                          <div className="font-medium text-slate-950">{c.name}</div>
                          <div className="text-xs text-slate-500 truncate">{c.description}</div>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {formatModeLabel(c.mode)}
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {c.duration}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-medium text-slate-950 tabular-nums whitespace-nowrap">
                          {formatINR(c.fee)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-slate-700 tabular-nums">
                          {c.enrolledCount ?? 0}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setCourseModal({ mode: 'edit', record: c })}
                              aria-label={`Edit ${c.name}`}
                              className="p-2 text-slate-600 hover:text-indigo-900 hover:bg-indigo-50 rounded-md"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteConfirm({ kind: 'course', id: c.id, label: c.name })
                              }
                              aria-label={`Delete ${c.name}`}
                              className="p-2 text-slate-600 hover:text-rose-700 hover:bg-rose-50 rounded-md"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= TAB 5: ALL COURSE VIEWS (CATALOG & SYLLABUS PREVIEW) ================= */}
          {tab === 'course-views' && (
            <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] overflow-hidden">
              {previewCourseId ? (
                <CourseDetailPage
                  courseId={previewCourseId}
                  cachedCourse={courses.find((c) => c.id === previewCourseId)}
                  user={adminUser}
                  isEnrolled={false}
                  onNavigate={(r) => {
                    if (r.name === 'catalog') setPreviewCourseId(null);
                    else if (r.name === 'course') setPreviewCourseId(r.courseId);
                  }}
                  onRequireLoginForEnroll={() => {
                    setTab('students');
                    setStudentModal({ mode: 'add' });
                  }}
                  onEnrolledSuccess={async () => {}}
                />
              ) : (
                <CatalogPage
                  courses={courses}
                  loading={loading}
                  user={adminUser}
                  enrolledCourseIds={new Set()}
                  onNavigate={(r) => {
                    if (r.name === 'course') setPreviewCourseId(r.courseId);
                    else if (r.name === 'membership-info' || r.name === 'checkout') setTab('members');
                  }}
                />
              )}
            </div>
          )}
        </main>
      </div>

      {/* ================= MODALS ================= */}
      {studentModal && (
        <StudentFormModal
          mode={studentModal.mode}
          record={studentModal.record}
          courses={courses}
          onClose={() => setStudentModal(null)}
          onSaved={async () => {
            setStudentModal(null);
            await refreshAll({
              code: 'SAVED',
              en: 'Student record saved successfully.',
              te: 'విద్యార్థి వివరాలు విజయవంతంగా సేవ్ చేయబడ్డాయి.',
            });
          }}
        />
      )}

      {memberAddModal && (
        <MemberAddModal
          eligibleStudents={allStudentsForPicker.filter((s) => !s.membership)}
          onClose={() => setMemberAddModal(false)}
          onSaved={async () => {
            setMemberAddModal(false);
            await refreshAll({
              code: 'MEMBER_CREATED',
              en: 'Membership card created and assigned.',
              te: 'సభ్యత్వ కార్డ్ విజయవంతంగా సృష్టించబడింది.',
            });
          }}
        />
      )}

      {memberEditModal && (
        <MemberEditModal
          member={memberEditModal}
          onClose={() => setMemberEditModal(null)}
          onSaved={async () => {
            setMemberEditModal(null);
            await refreshAll({
              code: 'MEMBER_UPDATED',
              en: 'Membership details and remaining hours updated.',
              te: 'సభ్యత్వ వివరాలు మరియు మిగిలిన గంటలు అప్‌డేట్ చేయబడ్డాయి.',
            });
          }}
        />
      )}

      {courseModal && (
        <CourseFormModal
          mode={courseModal.mode}
          record={courseModal.record}
          onClose={() => setCourseModal(null)}
          onSaved={async () => {
            setCourseModal(null);
            await refreshAll({
              code: 'COURSE_SAVED',
              en: 'Course saved to catalog.',
              te: 'కోర్సు విజయవంతంగా సేవ్ చేయబడింది.',
            });
          }}
        />
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-slate-950">Confirm Deletion</h2>
              <p className="text-sm text-slate-600">
                Are you sure you want to permanently delete{' '}
                <span className="font-semibold text-slate-950">{deleteConfirm.label}</span>? This
                action cannot be undone.
              </p>
              <p className="text-xs text-slate-500">
                ఈ రికార్డును శాశ్వతంగా తొలగించాలనుకుంటున్నారా? దీన్ని తిరిగి పొందలేరు.
              </p>
            </div>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 text-sm font-medium text-white bg-rose-700 hover:bg-rose-800 rounded-lg"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Sub-Modals ---------------- */

function StudentFormModal({
  mode,
  record,
  courses,
  onClose,
  onSaved,
}: {
  mode: 'add' | 'edit';
  record?: AdminStudentRecord;
  courses: Course[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(record?.name ?? '');
  const [email, setEmail] = useState(record?.email ?? '');
  const [phone, setPhone] = useState(record?.phone ?? '');
  const [studentType, setStudentType] = useState<StudentType>(record?.studentType ?? 'in-person');
  const [joinDate, setJoinDate] = useState(
    record?.joinDate ?? new Date().toISOString().slice(0, 10)
  );
  const [password, setPassword] = useState('');
  const [selectedCourses, setSelectedCourses] = useState<number[]>(
    record?.courses.map((c) => c.id) ?? []
  );
  const [issueMembership, setIssueMembership] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const toggleCourse = (id: number) => {
    setSelectedCourses((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      if (mode === 'add') {
        await apiRequest('/api/admin/students', {
          method: 'POST',
          body: {
            name,
            email,
            phone,
            studentType,
            joinDate,
            password,
            courseIds: selectedCourses,
            issueMembership,
          },
        });
      } else if (record) {
        await apiRequest(`/api/admin/students/${record.id}`, {
          method: 'PUT',
          body: {
            name,
            email,
            phone,
            studentType,
            joinDate,
            password: password || undefined,
            courseIds: selectedCourses,
          },
        });
      }
      await onSaved();
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-5 my-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-950">
            {mode === 'add' ? 'Add New Student' : 'Edit Student Record'}
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>

        <BilingualAlert message={error} variant="error" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Mobile (10 digits)</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Student Type</label>
              <select
                value={studentType}
                onChange={(e) => setStudentType(e.target.value as StudentType)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="in-person">In-person</option>
                <option value="online">Online</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Join Date</label>
              <input
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              {mode === 'add' ? 'Initial Password (min. 8 chars)' : 'Reset Password (optional)'}
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'add' ? 'Required for student login' : 'Leave blank to keep existing'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">Assigned Courses</span>
            <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-3 space-y-2">
              {courses.map((c) => (
                <label key={c.id} className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedCourses.includes(c.id)}
                    onChange={() => toggleCourse(c.id)}
                    className="rounded border-slate-300 text-indigo-900"
                  />
                  <span>{c.name}</span>
                </label>
              ))}
            </div>
          </div>

          {mode === 'add' && (
            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={issueMembership}
                onChange={(e) => setIssueMembership(e.target.checked)}
                className="rounded border-slate-300 text-indigo-900"
              />
              <span>Issue ₹500 Computer Lab Membership Card (30 Free Hours)</span>
            </label>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 disabled:opacity-60 rounded-lg"
            >
              {saving ? 'Saving...' : mode === 'add' ? 'Add Student' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MemberAddModal({
  eligibleStudents,
  onClose,
  onSaved,
}: {
  eligibleStudents: AdminStudentRecord[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [userId, setUserId] = useState(eligibleStudents[0]?.id ? String(eligibleStudents[0].id) : '');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>('paid');
  const [remainingHours, setRemainingHours] = useState('30');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest('/api/admin/members', {
        method: 'POST',
        body: {
          userId: Number(userId),
          purchaseDate,
          paymentStatus,
          remainingHours: Number(remainingHours),
        },
      });
      await onSaved();
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-md w-full p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-950">Issue Membership Card</h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>

        <BilingualAlert message={error} variant="error" />

        {eligibleStudents.length === 0 ? (
          <p className="text-sm text-slate-600">
            All current students already hold an active membership card. Add a new student first to
            issue another membership.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Student</label>
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                {eligibleStudents.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.email})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Payment Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="paid">Paid (₹500)</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Initial Free Hours</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="500"
                value={remainingHours}
                onChange={(e) => setRemainingHours(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg"
              >
                {saving ? 'Issuing...' : 'Create Membership'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function MemberEditModal({
  member,
  onClose,
  onSaved,
}: {
  member: Membership;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>(member.paymentStatus);
  const [remainingHours, setRemainingHours] = useState(String(member.remainingHours));
  const [validUntil, setValidUntil] = useState(member.validUntil);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const nudgeHours = (delta: number) => {
    const current = Number(remainingHours) || 0;
    const next = Math.max(0, Math.min(500, Math.round((current + delta) * 100) / 100));
    setRemainingHours(String(next));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await apiRequest(`/api/admin/members/${member.id}`, {
        method: 'PUT',
        body: {
          paymentStatus,
          remainingHours: Number(remainingHours),
          validUntil,
          reason: reason.trim() || 'Manual Admin Hours Adjustment',
        },
      });
      await onSaved();
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-5 my-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-xs text-indigo-900 font-semibold">
              {member.membershipCode}
            </p>
            <h2 className="font-display text-lg font-bold text-slate-950">{member.holderName}</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>

        <BilingualAlert message={error} variant="error" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => setPaymentStatus(e.target.value as PaymentStatus)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="paid">Paid</option>
                <option value="pending">Pending</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Valid Thru</label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700">
              Remaining Hours (Manual Adjustment)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                step="0.5"
                min="0"
                max="500"
                value={remainingHours}
                onChange={(e) => setRemainingHours(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono font-semibold"
              />
              <button
                type="button"
                onClick={() => nudgeHours(-1)}
                className="px-2.5 py-2 text-xs font-mono font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                -1h
              </button>
              <button
                type="button"
                onClick={() => nudgeHours(1)}
                className="px-2.5 py-2 text-xs font-mono font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                +1h
              </button>
              <button
                type="button"
                onClick={() => nudgeHours(5)}
                className="px-2.5 py-2 text-xs font-mono font-medium bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                +5h
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">
              Adjustment Reason (logged in history)
            </label>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Campus lab attendance check-in or bonus hours"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          {member.hoursLog && member.hoursLog.length > 0 && (
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <p className="text-xs font-semibold text-slate-700">Recent Hours Log</p>
              <div className="max-h-28 overflow-y-auto space-y-1.5 text-xs">
                {member.hoursLog.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex justify-between gap-2 text-slate-600">
                    <span className="truncate">{entry.reason}</span>
                    <span className="font-mono shrink-0 tabular-nums">
                      {entry.deltaHours > 0 ? `+${entry.deltaHours}` : entry.deltaHours}h →{' '}
                      {entry.balanceAfter}h
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg"
            >
              {saving ? 'Updating...' : 'Save Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CourseFormModal({
  mode,
  record,
  onClose,
  onSaved,
}: {
  mode: 'add' | 'edit';
  record?: Course;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [name, setName] = useState(record?.name ?? '');
  const [description, setDescription] = useState(record?.description ?? '');
  const [duration, setDuration] = useState(record?.duration ?? '12 Weeks');
  const [fee, setFee] = useState(String(record?.fee ?? 15000));
  const [courseMode, setCourseMode] = useState<CourseMode>(record?.mode ?? 'both');
  const [instructor, setInstructor] = useState(record?.instructor ?? 'SSR Technologies Faculty');
  const [imageUrl, setImageUrl] = useState(
    record?.imageUrl ?? COURSE_IMAGE_OPTIONS[0].value
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<BilingualMessage | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const body = {
        name,
        description,
        duration,
        fee: Number(fee),
        mode: courseMode,
        instructor,
        imageUrl,
      };
      if (mode === 'add') {
        await apiRequest('/api/admin/courses', { method: 'POST', body });
      } else if (record) {
        await apiRequest(`/api/admin/courses/${record.id}`, { method: 'PUT', body });
      }
      await onSaved();
    } catch (err) {
      if (err instanceof ApiError) setError(err.bilingual);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white rounded-xl border border-slate-200 max-w-lg w-full p-6 space-y-5 my-8">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-bold text-slate-950">
            {mode === 'add' ? 'Add Course' : 'Edit Course'}
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 hover:text-slate-900">
            <X className="w-5 h-5" />
          </button>
        </div>

        <BilingualAlert message={error} variant="error" />

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">Course Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Fee (₹ INR)</label>
              <input
                type="number"
                min="0"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Duration</label>
              <input
                type="text"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="e.g., 12 Weeks"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Mode</label>
              <select
                value={courseMode}
                onChange={(e) => setCourseMode(e.target.value as CourseMode)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="in-person">In-person</option>
                <option value="online">Online</option>
                <option value="both">Both</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium text-slate-700">Lead Instructor</label>
              <input
                type="text"
                value={instructor}
                onChange={(e) => setInstructor(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            {mode === 'add' && (
              <div className="space-y-1">
                <label className="block text-xs font-medium text-slate-700">Cover Image</label>
                <select
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  {COURSE_IMAGE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-indigo-900 hover:bg-indigo-950 rounded-lg"
            >
              {saving ? 'Saving...' : mode === 'add' ? 'Add Course' : 'Save Course'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
