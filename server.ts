import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import {
  db,
  initDatabase,
  generateNextMembershipCode,
  addOneYear,
  getTodayIso,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  verifyAdminPassword,
  getEnvAdminPassword,
  signSessionToken,
  verifySessionToken,
  normalizePhone,
  isValidEmail,
  isValidPhone,
  isValidIsoDate,
} from './server/auth.ts';
import { getBilingualMessage } from './shared/messages.ts';
import type {
  AuthUser,
  Course,
  CourseMode,
  Membership,
  MembershipHoursEntry,
  PaymentStatus,
  StudentType,
  SyllabusModule,
  UserRole,
} from './shared/types.ts';
import { calculateCourseFee } from './shared/types.ts';

initDatabase();

interface AuthedRequest extends Request {
  authUser?: {
    id: number;
    role: UserRole;
    tokenId: string;
  };
}

function getActiveSessionCutoffIso(): string {
  return new Date(Date.now() - 12 * 60 * 60 * 1000).toISOString();
}

function createStudentSession(userId: number, tokenId: string): void {
  const nowIso = new Date().toISOString();
  db.prepare(
    `INSERT INTO student_sessions (token_id, user_id, logged_in_at, last_active_at, is_active)
     VALUES (?, ?, ?, ?, 1)`
  ).run(tokenId, userId, nowIso, nowIso);
}

function touchStudentSession(tokenId: string): void {
  db.prepare(
    `UPDATE student_sessions SET last_active_at = ? WHERE token_id = ? AND is_active = 1`
  ).run(new Date().toISOString(), tokenId);
}

function sendError(res: Response, status: number, code: string) {
  return res.status(status).json({ error: getBilingualMessage(code) });
}

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

interface CourseRow {
  id: number;
  slug: string;
  name: string;
  description: string;
  duration: string;
  fee: number;
  mode: CourseMode;
  image_url: string;
  instructor: string;
  syllabus_json: string;
  highlights_json: string;
  created_at: string;
  enrolled_count?: number;
}

function mapCourseRow(row: CourseRow): Course {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    duration: row.duration,
    fee: row.fee,
    mode: row.mode,
    imageUrl: row.image_url,
    instructor: row.instructor,
    syllabus: safeJsonParse<SyllabusModule[]>(row.syllabus_json, []),
    highlights: safeJsonParse<string[]>(row.highlights_json, []),
    enrolledCount: typeof row.enrolled_count === 'number' ? row.enrolled_count : undefined,
    createdAt: row.created_at,
  };
}

interface MembershipJoinRow {
  id: number;
  membership_code: string;
  user_id: number;
  holder_name: string;
  holder_email?: string;
  holder_phone?: string;
  student_type?: StudentType | null;
  purchase_date: string;
  valid_until: string;
  payment_status: PaymentStatus;
  total_hours: number;
  remaining_hours: number;
  created_at: string;
}

function getMembershipByUserId(userId: number, includeLog = false): Membership | null {
  const row = db
    .prepare(
      `SELECT m.*, u.name as holder_name, u.email as holder_email, u.phone as holder_phone, u.student_type
       FROM memberships m
       JOIN users u ON u.id = m.user_id
       WHERE m.user_id = ?`
    )
    .get(userId) as MembershipJoinRow | undefined;

  if (!row) return null;

  const hoursLog = includeLog
    ? (db
        .prepare(
          `SELECT id, delta_hours, balance_after, reason, created_at
           FROM membership_hours_log
           WHERE membership_id = ?
           ORDER BY id DESC
           LIMIT 30`
        )
        .all(row.id) as {
        id: number;
        delta_hours: number;
        balance_after: number;
        reason: string;
        created_at: string;
      }[]).map(
        (entry): MembershipHoursEntry => ({
          id: entry.id,
          deltaHours: entry.delta_hours,
          balanceAfter: entry.balance_after,
          reason: entry.reason,
          createdAt: entry.created_at,
        })
      )
    : undefined;

  return {
    id: row.id,
    membershipCode: row.membership_code,
    userId: row.user_id,
    holderName: row.holder_name,
    holderEmail: row.holder_email,
    holderPhone: row.holder_phone,
    studentType: row.student_type ?? undefined,
    purchaseDate: row.purchase_date,
    validUntil: row.valid_until,
    paymentStatus: row.payment_status,
    totalHours: row.total_hours,
    remainingHours: row.remaining_hours,
    createdAt: row.created_at,
    hoursLog,
  };
}

function buildAuthUser(userId: number): AuthUser | null {
  const row = db
    .prepare(
      `SELECT id, name, email, phone, role, student_type, join_date
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: number;
        name: string;
        email: string;
        phone: string;
        role: UserRole;
        student_type: StudentType | null;
        join_date: string;
      }
    | undefined;

  if (!row) return null;
  const membership = row.role === 'student' ? getMembershipByUserId(row.id, true) : null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    role: row.role,
    studentType: row.student_type,
    joinDate: row.join_date,
    hasMembership: membership !== null,
    membership,
  };
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    return sendError(res, 401, 'UNAUTHORIZED');
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return sendError(res, 401, 'UNAUTHORIZED');
  }
  const dbUser = db
    .prepare('SELECT id, role FROM users WHERE id = ?')
    .get(payload.userId) as { id: number; role: UserRole } | undefined;

  if (!dbUser || dbUser.role !== payload.role) {
    return sendError(res, 401, 'UNAUTHORIZED');
  }
  if (dbUser.role === 'student') {
    const sess = db
      .prepare('SELECT is_active FROM student_sessions WHERE token_id = ?')
      .get(payload.jti) as { is_active: number } | undefined;
    if (sess && sess.is_active === 0) {
      return sendError(res, 401, 'UNAUTHORIZED');
    }
    if (sess) {
      touchStudentSession(payload.jti);
    }
  }
  req.authUser = { ...dbUser, tokenId: payload.jti };
  next();
}

function requireStudent(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'student') {
      return sendError(res, 403, 'STUDENT_ONLY');
    }
    next();
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  requireAuth(req, res, () => {
    if (req.authUser?.role !== 'admin') {
      return sendError(res, 403, 'ADMIN_ONLY');
    }
    next();
  });
}

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  return `${base || 'course'}-${Date.now().toString(36).slice(-4)}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // =========================================================================
  // PUBLIC COURSE ROUTES
  // =========================================================================

  app.get('/api/courses', (req, res) => {
    const mode = typeof req.query.mode === 'string' ? req.query.mode.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let sql = `
      SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as enrolled_count
      FROM courses c
      WHERE 1 = 1
    `;
    const params: (string | number)[] = [];

    if (mode === 'in-person' || mode === 'online' || mode === 'both') {
      sql += ' AND (c.mode = ? OR c.mode = ?)';
      params.push(mode, mode === 'both' ? 'both' : 'both');
    }
    if (q) {
      sql += ' AND (LOWER(c.name) LIKE ? OR LOWER(c.description) LIKE ?)';
      params.push(`%${q}%`, `%${q}%`);
    }
    sql += ' ORDER BY c.id ASC';

    const rows = db.prepare(sql).all(...params) as unknown as CourseRow[];
    res.json({ courses: rows.map(mapCourseRow) });
  });

  app.get('/api/courses/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, 404, 'COURSE_NOT_FOUND');
    }
    const row = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as enrolled_count
         FROM courses c WHERE c.id = ?`
      )
      .get(id) as CourseRow | undefined;

    if (!row) {
      return sendError(res, 404, 'COURSE_NOT_FOUND');
    }
    res.json({ course: mapCourseRow(row) });
  });

  // =========================================================================
  // STUDENT AUTHENTICATION ROUTES
  // =========================================================================

  app.get('/api/auth/sample-accounts', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT name, email, phone, student_type, password_hash
         FROM users
         WHERE role = 'student' AND email LIKE '%@ssrtech.demo'
         ORDER BY id ASC`
      )
      .all() as {
      name: string;
      email: string;
      phone: string;
      student_type: StudentType;
      password_hash: string;
    }[];

    res.json({
      samples: rows.map((r) => ({
        name: r.name,
        email: r.email,
        phone: r.phone,
        studentType: r.student_type,
        needsSetup: !r.password_hash,
      })),
    });
  });

  app.post('/api/auth/claim-sample', (req, res) => {
    const identifier = String(req.body?.identifier ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!identifier) {
      return sendError(res, 400, 'IDENTIFIER_REQUIRED');
    }
    if (password.length < 8) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const phone = normalizePhone(identifier);
    const row = db
      .prepare(
        `SELECT id, password_hash FROM users
         WHERE role = 'student' AND email LIKE '%@ssrtech.demo'
         AND (LOWER(email) = ? OR phone = ?)`
      )
      .get(identifier, phone) as { id: number; password_hash: string } | undefined;

    if (!row) {
      return sendError(res, 404, 'STUDENT_NOT_FOUND');
    }
    if (row.password_hash) {
      return sendError(res, 409, 'INVALID_CREDENTIALS');
    }

    const hashed = hashPassword(password);
    db.prepare(`UPDATE users SET password_hash = ? WHERE id = ? AND password_hash = ''`).run(
      hashed,
      row.id
    );

    const { token, jti } = signSessionToken(row.id, 'student');
    createStudentSession(row.id, jti);
    const user = buildAuthUser(row.id);
    return res.json({ token, user });
  });

  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');
    const requestedType = String(req.body?.studentType ?? 'online').trim().toLowerCase();

    if (requestedType === 'in-person') {
      return sendError(res, 403, 'IN_PERSON_SELF_REGISTER_BLOCKED');
    }
    if (requestedType !== 'online') {
      return sendError(res, 400, 'INVALID_STUDENT_TYPE');
    }
    if (name.length < 2) {
      return sendError(res, 400, 'NAME_REQUIRED');
    }
    if (!isValidEmail(email)) {
      return sendError(res, 400, 'EMAIL_INVALID');
    }
    if (!isValidPhone(rawPhone)) {
      return sendError(res, 400, 'PHONE_INVALID');
    }
    if (password.length < 8) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const phone = normalizePhone(rawPhone);
    const existing = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR phone = ?')
      .get(email, phone) as { id: number } | undefined;

    if (existing) {
      return sendError(res, 409, 'DUPLICATE_CONTACT');
    }

    const nowIso = new Date().toISOString();
    const today = getTodayIso();
    const hashed = hashPassword(password);

    const result = db
      .prepare(
        `INSERT INTO users (name, email, phone, password_hash, role, student_type, join_date, created_at)
         VALUES (?, ?, ?, ?, 'student', 'online', ?, ?)`
      )
      .run(name, email, phone, hashed, today, nowIso);

    const userId = Number(result.lastInsertRowid);
    const user = buildAuthUser(userId);
    res.status(201).json({ ok: true, user });
  });

  app.post('/api/auth/login', (req, res) => {
    const identifier = String(req.body?.identifier ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!identifier) {
      return sendError(res, 400, 'IDENTIFIER_REQUIRED');
    }
    if (!password) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const phone = normalizePhone(identifier);
    const row = db
      .prepare(
        `SELECT id, password_hash, role FROM users
         WHERE LOWER(email) = ? OR phone = ?`
      )
      .get(identifier, phone) as
      | { id: number; password_hash: string; role: UserRole }
      | undefined;

    if (!row || row.role !== 'student') {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    if (!row.password_hash) {
      return sendError(res, 409, 'ACCOUNT_NEEDS_ACTIVATION');
    }

    if (!verifyPassword(password, row.password_hash)) {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    const { token, jti } = signSessionToken(row.id, 'student');
    createStudentSession(row.id, jti);
    const user = buildAuthUser(row.id);
    res.json({ token, user });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.authUser?.role === 'student' && req.authUser.tokenId) {
      db.prepare(
        `UPDATE student_sessions
         SET is_active = 0, logged_out_at = ?
         WHERE token_id = ? AND user_id = ?`
      ).run(new Date().toISOString(), req.authUser.tokenId, req.authUser.id);
    }
    res.json({ ok: true });
  });

  app.post('/api/auth/heartbeat', requireAuth, (req: AuthedRequest, res) => {
    if (req.authUser?.role === 'student' && req.authUser.tokenId) {
      touchStudentSession(req.authUser.tokenId);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const user = buildAuthUser(req.authUser!.id);
    if (!user) {
      return sendError(res, 401, 'UNAUTHORIZED');
    }
    res.json({ user });
  });

  // =========================================================================
  // STUDENT PORTAL ROUTES (STUDENT ROLE ONLY)
  // =========================================================================

  app.get('/api/student/dashboard', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const user = buildAuthUser(userId);
    if (!user) {
      return sendError(res, 401, 'UNAUTHORIZED');
    }

    const enrollments = db
      .prepare(
        `SELECT e.id, e.course_id, e.progress, e.enrolled_at,
                e.original_fee, e.discount_amount, e.payable_fee,
                c.name as course_name, c.mode as course_mode, c.duration as course_duration,
                c.fee as course_fee, c.image_url as course_image_url, c.instructor
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE e.user_id = ?
         ORDER BY e.id DESC`
      )
      .all(userId) as unknown as {
      id: number;
      course_id: number;
      progress: number;
      enrolled_at: string;
      original_fee: number;
      discount_amount: number;
      payable_fee: number;
      course_name: string;
      course_mode: CourseMode;
      course_duration: string;
      course_fee: number;
      course_image_url: string;
      instructor: string;
    }[];

    const payments = db
      .prepare(
        `SELECT id, amount, currency, provider, provider_reference, status, created_at
         FROM payments
         WHERE user_id = ?
         ORDER BY id DESC`
      )
      .all(userId) as unknown as {
      id: number;
      amount: number;
      currency: string;
      provider: string;
      provider_reference: string;
      status: string;
      created_at: string;
    }[];

    res.json({
      user,
      enrollments: enrollments.map((e) => ({
        id: e.id,
        courseId: e.course_id,
        courseName: e.course_name,
        courseMode: e.course_mode,
        courseDuration: e.course_duration,
        courseFee: e.course_fee,
        originalFee: e.original_fee || e.course_fee,
        discountAmount: e.discount_amount || 0,
        payableFee: e.payable_fee || e.course_fee,
        courseImageUrl: e.course_image_url,
        instructor: e.instructor,
        progress: e.progress,
        enrolledAt: e.enrolled_at,
      })),
      membership: user.membership,
      payments: payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        provider: p.provider,
        providerReference: p.provider_reference,
        status: p.status,
        createdAt: p.created_at,
      })),
    });
  });

  app.post('/api/student/enroll', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const courseId = Number(req.body?.courseId);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      return sendError(res, 404, 'COURSE_NOT_FOUND');
    }

    const course = db
      .prepare('SELECT id, fee FROM courses WHERE id = ?')
      .get(courseId) as { id: number; fee: number } | undefined;
    if (!course) {
      return sendError(res, 404, 'COURSE_NOT_FOUND');
    }

    const existing = db
      .prepare('SELECT id FROM enrollments WHERE user_id = ? AND course_id = ?')
      .get(userId, courseId);
    if (existing) {
      return sendError(res, 409, 'ALREADY_ENROLLED');
    }

    // Active paid membership card applies a 10% course fee discount (courses are NOT free)
    const activeMembership = db
      .prepare(`SELECT id FROM memberships WHERE user_id = ? AND payment_status = 'paid'`)
      .get(userId) as { id: number } | undefined;

    const pricing = calculateCourseFee(course.fee, Boolean(activeMembership));
    const today = getTodayIso();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO enrollments (user_id, course_id, progress, original_fee, discount_amount, payable_fee, enrolled_at)
       VALUES (?, ?, 0, ?, ?, ?, ?)`
    ).run(
      userId,
      courseId,
      pricing.originalFee,
      pricing.discountAmount,
      pricing.payableFee,
      today
    );

    db.prepare(
      `INSERT INTO payments (user_id, membership_id, amount, currency, provider, provider_reference, status, created_at)
       VALUES (?, NULL, ?, 'INR', 'course_enrollment', ?, 'captured', ?)`
    ).run(
      userId,
      pricing.payableFee,
      `course_${courseId}_${Date.now().toString(36).toUpperCase()}`,
      nowIso
    );

    res.status(201).json({
      ok: true,
      courseId,
      ...pricing,
      discountApplied: pricing.discountAmount > 0,
    });
  });

  app.patch('/api/student/enrollments/:courseId/progress', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const courseId = Number(req.params.courseId);
    const progress = Number(req.body?.progress);

    if (!Number.isInteger(courseId) || !Number.isFinite(progress) || progress < 0 || progress > 100) {
      return sendError(res, 400, 'INVALID_COURSE_DATA');
    }

    const updated = db
      .prepare('UPDATE enrollments SET progress = ? WHERE user_id = ? AND course_id = ?')
      .run(Math.round(progress), userId, courseId);

    if (updated.changes === 0) {
      return sendError(res, 404, 'COURSE_NOT_FOUND');
    }

    res.json({ ok: true, courseId, progress: Math.round(progress) });
  });

  app.post('/api/student/membership/checkout', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const existing = db.prepare('SELECT id FROM memberships WHERE user_id = ?').get(userId);
    if (existing) {
      return sendError(res, 409, 'ALREADY_MEMBER');
    }

    const method = String(req.body?.paymentMethod ?? 'upi').trim().toLowerCase();
    const allowedMethod = ['upi', 'card', 'netbanking'].includes(method) ? method : 'upi';

    const nowIso = new Date().toISOString();
    const purchaseDate = getTodayIso();
    const validUntil = addOneYear(purchaseDate);
    const membershipCode = generateNextMembershipCode();
    const providerRef = `pay_mock_rzp_${allowedMethod}_${Date.now().toString(36).toUpperCase()}`;

    const memRes = db
      .prepare(
        `INSERT INTO memberships (membership_code, user_id, purchase_date, valid_until, payment_status, total_hours, remaining_hours, created_at)
         VALUES (?, ?, ?, ?, 'paid', 30, 30, ?)`
      )
      .run(membershipCode, userId, purchaseDate, validUntil, nowIso);
    const membershipId = Number(memRes.lastInsertRowid);

    db.prepare(
      `INSERT INTO payments (user_id, membership_id, amount, currency, provider, provider_reference, status, created_at)
       VALUES (?, ?, 500, 'INR', 'mock_razorpay', ?, 'captured', ?)`
    ).run(userId, membershipId, providerRef, nowIso);

    db.prepare(
      `INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
       VALUES (?, 30, 30, 'Initial Membership Purchase (₹500 · 30 Free Hours)', ?, ?)`
    ).run(membershipId, userId, nowIso);

    const membership = getMembershipByUserId(userId, true);
    res.status(201).json({ membership, paymentReference: providerRef });
  });

  app.post('/api/student/membership/log-session', requireStudent, (req: AuthedRequest, res) => {
    const userId = req.authUser!.id;
    const hours = Number(req.body?.hours);
    const note = String(req.body?.note ?? 'Computer Lab Workstation Session').trim().slice(0, 120);

    if (!Number.isFinite(hours) || hours <= 0 || hours > 12) {
      return sendError(res, 400, 'INVALID_HOURS');
    }

    const mem = db
      .prepare('SELECT id, remaining_hours FROM memberships WHERE user_id = ?')
      .get(userId) as { id: number; remaining_hours: number } | undefined;

    if (!mem) {
      return sendError(res, 404, 'MEMBER_NOT_FOUND');
    }
    if (mem.remaining_hours < hours) {
      return sendError(res, 400, 'INSUFFICIENT_HOURS');
    }

    const nextBalance = Math.round((mem.remaining_hours - hours) * 100) / 100;
    const nowIso = new Date().toISOString();

    db.prepare('UPDATE memberships SET remaining_hours = ? WHERE id = ?').run(nextBalance, mem.id);
    db.prepare(
      `INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(mem.id, -hours, nextBalance, note || 'Computer Lab Session', userId, nowIso);

    res.json({ membership: getMembershipByUserId(userId, true) });
  });

  // =========================================================================
  // SEPARATE SECURE ADMIN AUTH ROUTES
  // =========================================================================

  app.get('/api/admin/auth/status', (_req, res) => {
    const admin = db
      .prepare(`SELECT password_hash FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as { password_hash: string } | undefined;

    const envManaged = getEnvAdminPassword() !== null;
    const configured = envManaged || Boolean(admin?.password_hash);
    res.json({
      configured,
      envManaged,
    });
  });

  app.post('/api/admin/auth/claim', (req, res) => {
    if (getEnvAdminPassword() !== null) {
      return sendError(res, 403, 'ADMIN_ALREADY_CONFIGURED');
    }

    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');
    if (!isValidEmail(email)) {
      return sendError(res, 400, 'EMAIL_INVALID');
    }
    if (password.length < 8) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const admin = db
      .prepare(`SELECT id, password_hash FROM users WHERE role = 'admin' LIMIT 1`)
      .get() as { id: number; password_hash: string } | undefined;

    if (!admin) {
      return sendError(res, 500, 'SERVER_ERROR');
    }
    if (admin.password_hash) {
      return sendError(res, 403, 'ADMIN_ALREADY_CONFIGURED');
    }

    const emailConflict = db
      .prepare(`SELECT id FROM users WHERE LOWER(email) = ? AND id != ?`)
      .get(email, admin.id);
    if (emailConflict) {
      return sendError(res, 409, 'DUPLICATE_CONTACT');
    }

    const hashed = hashPassword(password);
    const updated = db
      .prepare(`UPDATE users SET email = ?, password_hash = ? WHERE id = ? AND password_hash = ''`)
      .run(email, hashed, admin.id);

    if (updated.changes === 0) {
      return sendError(res, 403, 'ADMIN_ALREADY_CONFIGURED');
    }

    const { token } = signSessionToken(admin.id, 'admin');
    const user = buildAuthUser(admin.id);
    res.status(201).json({ token, user });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const password = String(req.body?.password ?? '');

    if (!isValidEmail(email)) {
      return sendError(res, 400, 'EMAIL_INVALID');
    }
    if (!password) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const admin = db
      .prepare(`SELECT id, email, password_hash FROM users WHERE role = 'admin' AND LOWER(email) = ?`)
      .get(email) as { id: number; email: string; password_hash: string } | undefined;

    if (!admin) {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    const envManaged = getEnvAdminPassword() !== null;
    if (!envManaged && !admin.password_hash) {
      return sendError(res, 403, 'ADMIN_NOT_CONFIGURED');
    }

    if (!verifyAdminPassword(password, admin.password_hash)) {
      return sendError(res, 401, 'INVALID_CREDENTIALS');
    }

    const { token } = signSessionToken(admin.id, 'admin');
    const user = buildAuthUser(admin.id);
    res.json({ token, user });
  });

  // =========================================================================
  // ADMIN PROTECTED ROUTES (ENFORCED SERVER-SIDE WITH requireAdmin)
  // =========================================================================

  app.get('/api/admin/summary', requireAdmin, (_req, res) => {
    const currentMonthPrefix = getTodayIso().slice(0, 7);

    const totals = db
      .prepare(
        `SELECT
           COUNT(*) as total_students,
           SUM(CASE WHEN student_type = 'online' THEN 1 ELSE 0 END) as online_students,
           SUM(CASE WHEN student_type = 'in-person' THEN 1 ELSE 0 END) as in_person_students,
           SUM(CASE WHEN substr(join_date, 1, 7) = ? THEN 1 ELSE 0 END) as new_joins_this_month
         FROM users
         WHERE role = 'student'`
      )
      .get(currentMonthPrefix) as {
      total_students: number;
      online_students: number | null;
      in_person_students: number | null;
      new_joins_this_month: number | null;
    };

    const memStats = db
      .prepare(`SELECT COUNT(*) as member_count FROM memberships`)
      .get() as { member_count: number };

    const revenueRow = db
      .prepare(
        `SELECT COALESCE(SUM(amount), 0) as total_revenue
         FROM payments
         WHERE status = 'captured' AND membership_id IS NOT NULL`
      )
      .get() as { total_revenue: number };

    const paidMemCount = db
      .prepare(`SELECT COUNT(*) as count FROM memberships WHERE payment_status = 'paid'`)
      .get() as { count: number };

    const membershipRevenue = Math.max(revenueRow.total_revenue, paidMemCount.count * 500);

    const popularRow = db
      .prepare(
        `SELECT c.id, c.name, COUNT(e.id) as enrollments
         FROM courses c
         LEFT JOIN enrollments e ON e.course_id = c.id
         GROUP BY c.id
         ORDER BY enrollments DESC, c.id ASC
         LIMIT 1`
      )
      .get() as { id: number; name: string; enrollments: number } | undefined;

    const totalCoursesRow = db
      .prepare('SELECT COUNT(*) as count FROM courses')
      .get() as { count: number };

    const activeLoggedInRow = db
      .prepare(
        `SELECT COUNT(DISTINCT user_id) as count
         FROM student_sessions
         WHERE is_active = 1 AND last_active_at >= ?`
      )
      .get(getActiveSessionCutoffIso()) as { count: number };

    res.json({
      summary: {
        totalStudents: totals.total_students ?? 0,
        onlineStudents: totals.online_students ?? 0,
        inPersonStudents: totals.in_person_students ?? 0,
        newJoinsThisMonth: totals.new_joins_this_month ?? 0,
        activeLoggedInStudents: activeLoggedInRow.count ?? 0,
        memberCount: memStats.member_count ?? 0,
        membershipRevenue,
        mostPopularCourse: popularRow
          ? { id: popularRow.id, name: popularRow.name, enrollments: popularRow.enrollments }
          : null,
        totalCourses: totalCoursesRow.count ?? 0,
      },
    });
  });

  // --- Admin: Logged-in Students & Session Activity ---
  app.get('/api/admin/logged-in-students', requireAdmin, (_req, res) => {
    const cutoffIso = getActiveSessionCutoffIso();

    const activeRows = db
      .prepare(
        `SELECT s.id as session_id, s.user_id, s.logged_in_at, s.last_active_at, s.logged_out_at, s.is_active,
                u.name, u.email, u.phone, u.student_type,
                m.membership_code,
                (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) as courses_count
         FROM student_sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN memberships m ON m.user_id = u.id
         WHERE s.is_active = 1 AND s.last_active_at >= ?
         ORDER BY s.last_active_at DESC`
      )
      .all(cutoffIso) as unknown as {
      session_id: number;
      user_id: number;
      logged_in_at: string;
      last_active_at: string;
      logged_out_at: string | null;
      is_active: number;
      name: string;
      email: string;
      phone: string;
      student_type: StudentType;
      membership_code: string | null;
      courses_count: number;
    }[];

    const historyRows = db
      .prepare(
        `SELECT s.id as session_id, s.user_id, s.logged_in_at, s.last_active_at, s.logged_out_at, s.is_active,
                u.name, u.email, u.phone, u.student_type,
                m.membership_code,
                (SELECT COUNT(*) FROM enrollments e WHERE e.user_id = u.id) as courses_count
         FROM student_sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN memberships m ON m.user_id = u.id
         ORDER BY s.id DESC
         LIMIT 40`
      )
      .all() as unknown as typeof activeRows;

    const mapRow = (r: (typeof activeRows)[number]) => ({
      sessionId: r.session_id,
      userId: r.user_id,
      name: r.name,
      email: r.email,
      phone: r.phone,
      studentType: r.student_type,
      membershipCode: r.membership_code,
      enrolledCoursesCount: r.courses_count,
      loggedInAt: r.logged_in_at,
      lastActiveAt: r.last_active_at,
      loggedOutAt: r.logged_out_at,
      isActive: r.is_active === 1 && r.last_active_at >= cutoffIso,
    });

    res.json({
      currentlyLoggedIn: activeRows.map(mapRow),
      loginHistory: historyRows.map(mapRow),
    });
  });

  // --- Admin: Students ---
  app.get('/api/admin/students', requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const type = typeof req.query.type === 'string' ? req.query.type.trim() : '';
    const courseId = Number(req.query.courseId || 0);
    const membershipFilter = typeof req.query.membership === 'string' ? req.query.membership.trim() : '';
    const joinDateFrom = typeof req.query.joinDateFrom === 'string' ? req.query.joinDateFrom.trim() : '';
    const joinDateTo = typeof req.query.joinDateTo === 'string' ? req.query.joinDateTo.trim() : '';

    let sql = `
      SELECT u.id, u.name, u.email, u.phone, u.student_type, u.join_date,
             m.id as mem_id, m.membership_code, m.payment_status, m.remaining_hours, m.valid_until
      FROM users u
      LEFT JOIN memberships m ON m.user_id = u.id
      WHERE u.role = 'student'
    `;
    const params: (string | number)[] = [];

    if (q) {
      sql += ' AND (LOWER(u.name) LIKE ? OR LOWER(u.email) LIKE ? OR u.phone LIKE ?)';
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (type === 'online' || type === 'in-person') {
      sql += ' AND u.student_type = ?';
      params.push(type);
    }
    if (Number.isInteger(courseId) && courseId > 0) {
      sql += ' AND EXISTS (SELECT 1 FROM enrollments e WHERE e.user_id = u.id AND e.course_id = ?)';
      params.push(courseId);
    }
    if (membershipFilter === 'member') {
      sql += ' AND m.id IS NOT NULL';
    } else if (membershipFilter === 'non-member') {
      sql += ' AND m.id IS NULL';
    }
    if (joinDateFrom && isValidIsoDate(joinDateFrom)) {
      sql += ' AND u.join_date >= ?';
      params.push(joinDateFrom);
    }
    if (joinDateTo && isValidIsoDate(joinDateTo)) {
      sql += ' AND u.join_date <= ?';
      params.push(joinDateTo);
    }

    sql += ' ORDER BY u.join_date DESC, u.id DESC';

    const rows = db.prepare(sql).all(...params) as {
      id: number;
      name: string;
      email: string;
      phone: string;
      student_type: StudentType;
      join_date: string;
      mem_id: number | null;
      membership_code: string | null;
      payment_status: PaymentStatus | null;
      remaining_hours: number | null;
      valid_until: string | null;
    }[];

    const getCoursesStmt = db.prepare(`
      SELECT c.id, c.name, e.progress
      FROM enrollments e
      JOIN courses c ON c.id = e.course_id
      WHERE e.user_id = ?
      ORDER BY c.name ASC
    `);

    const cutoffIso = getActiveSessionCutoffIso();
    const getLoginStmt = db.prepare(`
      SELECT
        EXISTS(
          SELECT 1 FROM student_sessions s
          WHERE s.user_id = ? AND s.is_active = 1 AND s.last_active_at >= ?
        ) as is_logged_in,
        (
          SELECT MAX(logged_in_at) FROM student_sessions s WHERE s.user_id = ?
        ) as last_login_at
    `);

    const students = rows.map((r) => {
      const loginInfo = getLoginStmt.get(r.id, cutoffIso, r.id) as {
        is_logged_in: number;
        last_login_at: string | null;
      };
      return {
        id: r.id,
        name: r.name,
        email: r.email,
        phone: r.phone,
        studentType: r.student_type,
        joinDate: r.join_date,
        isLoggedIn: loginInfo.is_logged_in === 1,
        lastLoginAt: loginInfo.last_login_at,
        courses: getCoursesStmt.all(r.id) as { id: number; name: string; progress: number }[],
        membership: r.mem_id
          ? {
              id: r.mem_id,
              membershipCode: r.membership_code!,
              paymentStatus: r.payment_status!,
              remainingHours: r.remaining_hours!,
              validUntil: r.valid_until!,
            }
          : null,
      };
    });

    res.json({ students });
  });

  app.post('/api/admin/students', requireAdmin, (req: AuthedRequest, res) => {
    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone ?? '').trim();
    const password = String(req.body?.password ?? '');
    const studentType = String(req.body?.studentType ?? '').trim().toLowerCase();
    const joinDate = String(req.body?.joinDate ?? getTodayIso()).trim();
    const courseIds: number[] = Array.isArray(req.body?.courseIds)
      ? req.body.courseIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : [];
    const issueMembership = Boolean(req.body?.issueMembership);

    if (name.length < 2) return sendError(res, 400, 'NAME_REQUIRED');
    if (!isValidEmail(email)) return sendError(res, 400, 'EMAIL_INVALID');
    if (!isValidPhone(rawPhone)) return sendError(res, 400, 'PHONE_INVALID');
    if (studentType !== 'online' && studentType !== 'in-person') {
      return sendError(res, 400, 'INVALID_STUDENT_TYPE');
    }
    if (!isValidIsoDate(joinDate)) return sendError(res, 400, 'INVALID_DATE');
    if (password.length < 8) return sendError(res, 400, 'PASSWORD_TOO_SHORT');

    const phone = normalizePhone(rawPhone);
    const duplicate = db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR phone = ?')
      .get(email, phone);
    if (duplicate) {
      return sendError(res, 409, 'DUPLICATE_CONTACT');
    }

    const nowIso = new Date().toISOString();
    const hashed = hashPassword(password);
    const inserted = db
      .prepare(
        `INSERT INTO users (name, email, phone, password_hash, role, student_type, join_date, created_at)
         VALUES (?, ?, ?, ?, 'student', ?, ?, ?)`
      )
      .run(name, email, phone, hashed, studentType, joinDate, nowIso);
    const studentId = Number(inserted.lastInsertRowid);

    const enrollStmt = db.prepare(
      `INSERT OR IGNORE INTO enrollments (user_id, course_id, progress, enrolled_at) VALUES (?, ?, 0, ?)`
    );
    for (const cid of courseIds) {
      const exists = db.prepare('SELECT id FROM courses WHERE id = ?').get(cid);
      if (exists) {
        enrollStmt.run(studentId, cid, joinDate);
      }
    }

    if (issueMembership) {
      const code = generateNextMembershipCode();
      const validUntil = addOneYear(joinDate);
      const memRes = db
        .prepare(
          `INSERT INTO memberships (membership_code, user_id, purchase_date, valid_until, payment_status, total_hours, remaining_hours, created_at)
           VALUES (?, ?, ?, ?, 'paid', 30, 30, ?)`
        )
        .run(code, studentId, joinDate, validUntil, nowIso);
      const memId = Number(memRes.lastInsertRowid);

      db.prepare(
        `INSERT INTO payments (user_id, membership_id, amount, currency, provider, provider_reference, status, created_at)
         VALUES (?, ?, 500, 'INR', 'campus_admin', ?, 'captured', ?)`
      ).run(studentId, memId, `pay_admin_${Date.now().toString(36).toUpperCase()}`, nowIso);

      db.prepare(
        `INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
         VALUES (?, 30, 30, 'Issued by Admin (30 Free Hours)', ?, ?)`
      ).run(memId, req.authUser!.id, nowIso);
    }

    res.status(201).json({ ok: true, id: studentId });
  });

  app.put('/api/admin/students/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'STUDENT_NOT_FOUND');

    const existing = db
      .prepare(`SELECT id FROM users WHERE id = ? AND role = 'student'`)
      .get(id);
    if (!existing) return sendError(res, 404, 'STUDENT_NOT_FOUND');

    const name = String(req.body?.name ?? '').trim();
    const email = String(req.body?.email ?? '').trim().toLowerCase();
    const rawPhone = String(req.body?.phone ?? '').trim();
    const studentType = String(req.body?.studentType ?? '').trim().toLowerCase();
    const joinDate = String(req.body?.joinDate ?? '').trim();
    const newPassword = String(req.body?.password ?? '');
    const courseIds: number[] | null = Array.isArray(req.body?.courseIds)
      ? req.body.courseIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)
      : null;

    if (name.length < 2) return sendError(res, 400, 'NAME_REQUIRED');
    if (!isValidEmail(email)) return sendError(res, 400, 'EMAIL_INVALID');
    if (!isValidPhone(rawPhone)) return sendError(res, 400, 'PHONE_INVALID');
    if (studentType !== 'online' && studentType !== 'in-person') {
      return sendError(res, 400, 'INVALID_STUDENT_TYPE');
    }
    if (!isValidIsoDate(joinDate)) return sendError(res, 400, 'INVALID_DATE');
    if (newPassword && newPassword.length < 8) {
      return sendError(res, 400, 'PASSWORD_TOO_SHORT');
    }

    const phone = normalizePhone(rawPhone);
    const conflict = db
      .prepare('SELECT id FROM users WHERE (LOWER(email) = ? OR phone = ?) AND id != ?')
      .get(email, phone, id);
    if (conflict) return sendError(res, 409, 'DUPLICATE_CONTACT');

    if (newPassword) {
      db.prepare(
        `UPDATE users SET name = ?, email = ?, phone = ?, student_type = ?, join_date = ?, password_hash = ?
         WHERE id = ? AND role = 'student'`
      ).run(name, email, phone, studentType, joinDate, hashPassword(newPassword), id);
    } else {
      db.prepare(
        `UPDATE users SET name = ?, email = ?, phone = ?, student_type = ?, join_date = ?
         WHERE id = ? AND role = 'student'`
      ).run(name, email, phone, studentType, joinDate, id);
    }

    if (courseIds !== null) {
      const currentRows = db
        .prepare('SELECT course_id FROM enrollments WHERE user_id = ?')
        .all(id) as { course_id: number }[];
      const currentSet = new Set(currentRows.map((r) => r.course_id));
      const targetSet = new Set(courseIds);

      const delStmt = db.prepare('DELETE FROM enrollments WHERE user_id = ? AND course_id = ?');
      for (const cid of currentSet) {
        if (!targetSet.has(cid)) {
          delStmt.run(id, cid);
        }
      }

      const insStmt = db.prepare(
        `INSERT OR IGNORE INTO enrollments (user_id, course_id, progress, enrolled_at) VALUES (?, ?, 0, ?)`
      );
      for (const cid of targetSet) {
        if (!currentSet.has(cid)) {
          const exists = db.prepare('SELECT id FROM courses WHERE id = ?').get(cid);
          if (exists) {
            insStmt.run(id, cid, getTodayIso());
          }
        }
      }
    }

    res.json({ ok: true });
  });

  app.delete('/api/admin/students/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'STUDENT_NOT_FOUND');

    const result = db
      .prepare(`DELETE FROM users WHERE id = ? AND role = 'student'`)
      .run(id);
    if (result.changes === 0) return sendError(res, 404, 'STUDENT_NOT_FOUND');

    res.json({ ok: true });
  });

  // --- Admin: Members ---
  app.get('/api/admin/members', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT m.*, u.name as holder_name, u.email as holder_email, u.phone as holder_phone, u.student_type
         FROM memberships m
         JOIN users u ON u.id = m.user_id
         ORDER BY m.id DESC`
      )
      .all() as unknown as MembershipJoinRow[];

    const logStmt = db.prepare(
      `SELECT id, delta_hours, balance_after, reason, created_at
       FROM membership_hours_log
       WHERE membership_id = ?
       ORDER BY id DESC
       LIMIT 10`
    );

    const members: Membership[] = rows.map((row) => {
      const logRows = logStmt.all(row.id) as {
        id: number;
        delta_hours: number;
        balance_after: number;
        reason: string;
        created_at: string;
      }[];
      return {
        id: row.id,
        membershipCode: row.membership_code,
        userId: row.user_id,
        holderName: row.holder_name,
        holderEmail: row.holder_email,
        holderPhone: row.holder_phone,
        studentType: row.student_type ?? undefined,
        purchaseDate: row.purchase_date,
        validUntil: row.valid_until,
        paymentStatus: row.payment_status,
        totalHours: row.total_hours,
        remainingHours: row.remaining_hours,
        createdAt: row.created_at,
        hoursLog: logRows.map((entry) => ({
          id: entry.id,
          deltaHours: entry.delta_hours,
          balanceAfter: entry.balance_after,
          reason: entry.reason,
          createdAt: entry.created_at,
        })),
      };
    });

    res.json({ members });
  });

  app.post('/api/admin/members', requireAdmin, (req: AuthedRequest, res) => {
    const userId = Number(req.body?.userId);
    const paymentStatus = String(req.body?.paymentStatus ?? 'paid').trim().toLowerCase();
    const purchaseDate = String(req.body?.purchaseDate ?? getTodayIso()).trim();
    const remainingHours = Number(req.body?.remainingHours ?? 30);

    if (!Number.isInteger(userId) || userId <= 0) {
      return sendError(res, 404, 'STUDENT_NOT_FOUND');
    }
    const student = db
      .prepare(`SELECT id FROM users WHERE id = ? AND role = 'student'`)
      .get(userId);
    if (!student) return sendError(res, 404, 'STUDENT_NOT_FOUND');

    const existing = db.prepare('SELECT id FROM memberships WHERE user_id = ?').get(userId);
    if (existing) return sendError(res, 409, 'ALREADY_MEMBER');

    if (paymentStatus !== 'paid' && paymentStatus !== 'pending' && paymentStatus !== 'refunded') {
      return sendError(res, 400, 'INVALID_PAYMENT_STATUS');
    }
    if (!isValidIsoDate(purchaseDate)) return sendError(res, 400, 'INVALID_DATE');
    if (!Number.isFinite(remainingHours) || remainingHours < 0 || remainingHours > 500) {
      return sendError(res, 400, 'INVALID_HOURS');
    }

    const nowIso = new Date().toISOString();
    const code = generateNextMembershipCode();
    const validUntil = addOneYear(purchaseDate);

    const memRes = db
      .prepare(
        `INSERT INTO memberships (membership_code, user_id, purchase_date, valid_until, payment_status, total_hours, remaining_hours, created_at)
         VALUES (?, ?, ?, ?, ?, 30, ?, ?)`
      )
      .run(code, userId, purchaseDate, validUntil, paymentStatus, remainingHours, nowIso);
    const memId = Number(memRes.lastInsertRowid);

    if (paymentStatus === 'paid') {
      db.prepare(
        `INSERT INTO payments (user_id, membership_id, amount, currency, provider, provider_reference, status, created_at)
         VALUES (?, ?, 500, 'INR', 'campus_admin', ?, 'captured', ?)`
      ).run(userId, memId, `pay_admin_${Date.now().toString(36).toUpperCase()}`, nowIso);
    }

    db.prepare(
      `INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
       VALUES (?, ?, ?, 'Membership Created by Admin', ?, ?)`
    ).run(memId, remainingHours, remainingHours, req.authUser!.id, nowIso);

    res.status(201).json({ ok: true, id: memId, membershipCode: code });
  });

  app.put('/api/admin/members/:id', requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'MEMBER_NOT_FOUND');

    const existing = db
      .prepare('SELECT id, user_id, remaining_hours, payment_status, valid_until FROM memberships WHERE id = ?')
      .get(id) as
      | {
          id: number;
          user_id: number;
          remaining_hours: number;
          payment_status: PaymentStatus;
          valid_until: string;
        }
      | undefined;

    if (!existing) return sendError(res, 404, 'MEMBER_NOT_FOUND');

    const paymentStatus = String(req.body?.paymentStatus ?? existing.payment_status).trim().toLowerCase();
    const remainingHours = Number(req.body?.remainingHours ?? existing.remaining_hours);
    const validUntil = String(req.body?.validUntil ?? existing.valid_until).trim();
    const reason = String(req.body?.reason ?? 'Manual Admin Hours Adjustment').trim().slice(0, 140);

    if (paymentStatus !== 'paid' && paymentStatus !== 'pending' && paymentStatus !== 'refunded') {
      return sendError(res, 400, 'INVALID_PAYMENT_STATUS');
    }
    if (!Number.isFinite(remainingHours) || remainingHours < 0 || remainingHours > 500) {
      return sendError(res, 400, 'INVALID_HOURS');
    }
    if (!isValidIsoDate(validUntil)) return sendError(res, 400, 'INVALID_DATE');

    const roundedHours = Math.round(remainingHours * 100) / 100;
    const delta = Math.round((roundedHours - existing.remaining_hours) * 100) / 100;

    db.prepare(
      `UPDATE memberships SET payment_status = ?, remaining_hours = ?, valid_until = ? WHERE id = ?`
    ).run(paymentStatus, roundedHours, validUntil, id);

    if (delta !== 0) {
      db.prepare(
        `INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        delta,
        roundedHours,
        reason || 'Manual Admin Hours Adjustment',
        req.authUser!.id,
        new Date().toISOString()
      );
    }

    res.json({ ok: true });
  });

  app.delete('/api/admin/members/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'MEMBER_NOT_FOUND');

    const result = db.prepare('DELETE FROM memberships WHERE id = ?').run(id);
    if (result.changes === 0) return sendError(res, 404, 'MEMBER_NOT_FOUND');

    res.json({ ok: true });
  });

  // --- Admin: Courses ---
  app.get('/api/admin/courses', requireAdmin, (_req, res) => {
    const rows = db
      .prepare(
        `SELECT c.*, (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id) as enrolled_count
         FROM courses c
         ORDER BY c.id ASC`
      )
      .all() as unknown as CourseRow[];

    res.json({ courses: rows.map(mapCourseRow) });
  });

  app.post('/api/admin/courses', requireAdmin, (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const duration = String(req.body?.duration ?? '').trim();
    const fee = Number(req.body?.fee);
    const mode = String(req.body?.mode ?? '').trim().toLowerCase();
    const instructor = String(req.body?.instructor ?? 'SSR Technologies Faculty').trim();
    const imageUrl =
      typeof req.body?.imageUrl === 'string' && req.body.imageUrl.startsWith('/src/assets/images/')
        ? req.body.imageUrl
        : '/src/assets/images/course_fullstack_1797328251994.jpg';

    if (
      name.length < 3 ||
      description.length < 10 ||
      duration.length < 2 ||
      !Number.isFinite(fee) ||
      fee < 0 ||
      (mode !== 'in-person' && mode !== 'online' && mode !== 'both')
    ) {
      return sendError(res, 400, 'INVALID_COURSE_DATA');
    }

    const syllabus: SyllabusModule[] = Array.isArray(req.body?.syllabus) && req.body.syllabus.length > 0
      ? req.body.syllabus
      : [
          {
            module: '01. Core Foundations & Tooling',
            weeks: 'Phase 1',
            topics: ['Structured concepts and hands-on lab setup', 'Guided studio exercises'],
          },
          {
            module: '02. Applied Project & Assessment',
            weeks: 'Phase 2',
            topics: ['Real-world engineering implementation', 'Mentor review and certification'],
          },
        ];

    const highlights: string[] = Array.isArray(req.body?.highlights) && req.body.highlights.length > 0
      ? req.body.highlights
      : ['Instructor-led hands-on curriculum', 'Practical assessments & project reviews'];

    const nowIso = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO courses (slug, name, description, duration, fee, mode, image_url, instructor, syllabus_json, highlights_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        slugify(name),
        name,
        description,
        duration,
        Math.round(fee),
        mode,
        imageUrl,
        instructor || 'SSR Technologies Faculty',
        JSON.stringify(syllabus),
        JSON.stringify(highlights),
        nowIso
      );

    res.status(201).json({ ok: true, id: Number(result.lastInsertRowid) });
  });

  app.put('/api/admin/courses/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'COURSE_NOT_FOUND');

    const existing = db.prepare('SELECT * FROM courses WHERE id = ?').get(id) as CourseRow | undefined;
    if (!existing) return sendError(res, 404, 'COURSE_NOT_FOUND');

    const name = String(req.body?.name ?? '').trim();
    const description = String(req.body?.description ?? '').trim();
    const duration = String(req.body?.duration ?? '').trim();
    const fee = Number(req.body?.fee);
    const mode = String(req.body?.mode ?? '').trim().toLowerCase();
    const instructor = String(req.body?.instructor ?? existing.instructor).trim();

    if (
      name.length < 3 ||
      description.length < 10 ||
      duration.length < 2 ||
      !Number.isFinite(fee) ||
      fee < 0 ||
      (mode !== 'in-person' && mode !== 'online' && mode !== 'both')
    ) {
      return sendError(res, 400, 'INVALID_COURSE_DATA');
    }

    const syllabusJson =
      Array.isArray(req.body?.syllabus) && req.body.syllabus.length > 0
        ? JSON.stringify(req.body.syllabus)
        : existing.syllabus_json;

    db.prepare(
      `UPDATE courses SET name = ?, description = ?, duration = ?, fee = ?, mode = ?, instructor = ?, syllabus_json = ?
       WHERE id = ?`
    ).run(name, description, duration, Math.round(fee), mode, instructor || existing.instructor, syllabusJson, id);

    res.json({ ok: true });
  });

  app.delete('/api/admin/courses/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, 404, 'COURSE_NOT_FOUND');

    const result = db.prepare('DELETE FROM courses WHERE id = ?').run(id);
    if (result.changes === 0) return sendError(res, 404, 'COURSE_NOT_FOUND');

    res.json({ ok: true });
  });

  // Catch-all 404 for unknown API routes
  app.use('/api', (_req, res) => {
    sendError(res, 404, 'SERVER_ERROR');
  });

  // =========================================================================
  // VITE DEV MIDDLEWARE / PRODUCTION STATIC ASSETS
  // =========================================================================
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`SSR Technologies server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SSR Technologies server:', err);
  process.exit(1);
});
