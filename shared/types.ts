export type UserRole = 'student' | 'admin';
export type StudentType = 'online' | 'in-person';
export type CourseMode = 'in-person' | 'online' | 'both';
export type PaymentStatus = 'paid' | 'pending' | 'refunded';

export interface SyllabusModule {
  module: string;
  weeks: string;
  topics: string[];
}

export interface Course {
  id: number;
  slug: string;
  name: string;
  description: string;
  duration: string;
  fee: number;
  mode: CourseMode;
  imageUrl: string;
  instructor: string;
  syllabus: SyllabusModule[];
  highlights: string[];
  enrolledCount?: number;
  createdAt: string;
}

export interface MembershipHoursEntry {
  id: number;
  deltaHours: number;
  balanceAfter: number;
  reason: string;
  createdAt: string;
}

export interface Membership {
  id: number;
  membershipCode: string;
  userId: number;
  holderName: string;
  holderEmail?: string;
  holderPhone?: string;
  studentType?: StudentType;
  purchaseDate: string;
  validUntil: string;
  paymentStatus: PaymentStatus;
  totalHours: number;
  remainingHours: number;
  createdAt: string;
  hoursLog?: MembershipHoursEntry[];
}

export const MEMBER_COURSE_DISCOUNT_PERCENT = 10;

export function calculateCourseFee(courseFee: number, hasActiveMembership: boolean) {
  const originalFee = Math.max(0, Math.round(courseFee));
  const discountAmount = hasActiveMembership
    ? Math.round((originalFee * MEMBER_COURSE_DISCOUNT_PERCENT) / 100)
    : 0;
  const payableFee = Math.max(0, originalFee - discountAmount);
  return {
    originalFee,
    discountPercent: hasActiveMembership ? MEMBER_COURSE_DISCOUNT_PERCENT : 0,
    discountAmount,
    payableFee,
  };
}

export interface Enrollment {
  id: number;
  courseId: number;
  courseName: string;
  courseMode: CourseMode;
  courseDuration: string;
  courseFee: number;
  originalFee: number;
  discountAmount: number;
  payableFee: number;
  courseImageUrl: string;
  instructor: string;
  progress: number;
  enrolledAt: string;
}

export interface PaymentRecord {
  id: number;
  amount: number;
  currency: string;
  provider: string;
  providerReference: string;
  status: string;
  createdAt: string;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  studentType: StudentType | null;
  joinDate: string;
  hasMembership: boolean;
  membership: Membership | null;
}

export interface StudentDashboardData {
  user: AuthUser;
  enrollments: Enrollment[];
  membership: Membership | null;
  payments: PaymentRecord[];
}

export interface AdminStudentRecord {
  id: number;
  name: string;
  email: string;
  phone: string;
  studentType: StudentType;
  joinDate: string;
  isLoggedIn: boolean;
  lastLoginAt: string | null;
  courses: { id: number; name: string; progress: number }[];
  membership: {
    id: number;
    membershipCode: string;
    paymentStatus: PaymentStatus;
    remainingHours: number;
    validUntil: string;
  } | null;
}

export interface LoggedInStudentSession {
  sessionId: number;
  userId: number;
  name: string;
  email: string;
  phone: string;
  studentType: StudentType;
  membershipCode: string | null;
  enrolledCoursesCount: number;
  loggedInAt: string;
  lastActiveAt: string;
  loggedOutAt: string | null;
  isActive: boolean;
}

export interface AdminSummary {
  totalStudents: number;
  onlineStudents: number;
  inPersonStudents: number;
  newJoinsThisMonth: number;
  activeLoggedInStudents: number;
  memberCount: number;
  membershipRevenue: number;
  mostPopularCourse: {
    id: number;
    name: string;
    enrollments: number;
  } | null;
  totalCourses: number;
}

export interface SampleStudentHint {
  name: string;
  email: string;
  phone: string;
  studentType: StudentType;
  needsSetup: boolean;
}
