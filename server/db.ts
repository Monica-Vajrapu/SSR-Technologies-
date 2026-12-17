import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './auth.ts';
import type { CourseMode, PaymentStatus, StudentType, SyllabusModule } from '../shared/types.ts';
import { calculateCourseFee } from '../shared/types.ts';

const dbFilePath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(process.cwd(), 'data', 'ssr_technologies.db');

fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });

export const db = new DatabaseSync(dbFilePath);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL CHECK (role IN ('student', 'admin')),
      student_type TEXT CHECK (student_type IN ('online', 'in-person')),
      join_date TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS courses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      duration TEXT NOT NULL,
      fee INTEGER NOT NULL CHECK (fee >= 0),
      mode TEXT NOT NULL CHECK (mode IN ('in-person', 'online', 'both')),
      image_url TEXT NOT NULL,
      instructor TEXT NOT NULL,
      syllabus_json TEXT NOT NULL,
      highlights_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS enrollments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
      progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
      original_fee INTEGER NOT NULL DEFAULT 0,
      discount_amount INTEGER NOT NULL DEFAULT 0,
      payable_fee INTEGER NOT NULL DEFAULT 0,
      enrolled_at TEXT NOT NULL,
      UNIQUE(user_id, course_id)
    );

    CREATE TABLE IF NOT EXISTS memberships (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      membership_code TEXT UNIQUE NOT NULL,
      user_id INTEGER UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purchase_date TEXT NOT NULL,
      valid_until TEXT NOT NULL,
      payment_status TEXT NOT NULL CHECK (payment_status IN ('paid', 'pending', 'refunded')),
      total_hours REAL NOT NULL DEFAULT 30,
      remaining_hours REAL NOT NULL DEFAULT 30 CHECK (remaining_hours >= 0),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS membership_hours_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      membership_id INTEGER NOT NULL REFERENCES memberships(id) ON DELETE CASCADE,
      delta_hours REAL NOT NULL,
      balance_after REAL NOT NULL,
      reason TEXT NOT NULL,
      adjusted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      membership_id INTEGER REFERENCES memberships(id) ON DELETE SET NULL,
      amount INTEGER NOT NULL CHECK (amount >= 0),
      currency TEXT NOT NULL DEFAULT 'INR',
      provider TEXT NOT NULL DEFAULT 'mock_razorpay',
      provider_reference TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('captured', 'pending', 'failed', 'refunded')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS student_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      token_id TEXT UNIQUE NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      logged_in_at TEXT NOT NULL,
      last_active_at TEXT NOT NULL,
      logged_out_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
    );
  `);

  ensureEnrollmentFeeColumns();
  seedInitialData();
}

function ensureEnrollmentFeeColumns(): void {
  const cols = db
    .prepare(`PRAGMA table_info(enrollments)`)
    .all() as unknown as { name: string }[];
  const names = new Set(cols.map((c) => c.name));
  if (!names.has('original_fee')) {
    db.exec('ALTER TABLE enrollments ADD COLUMN original_fee INTEGER NOT NULL DEFAULT 0');
  }
  if (!names.has('discount_amount')) {
    db.exec('ALTER TABLE enrollments ADD COLUMN discount_amount INTEGER NOT NULL DEFAULT 0');
  }
  if (!names.has('payable_fee')) {
    db.exec('ALTER TABLE enrollments ADD COLUMN payable_fee INTEGER NOT NULL DEFAULT 0');
  }

  // Backfill any pre-existing enrollments that had 0 fees recorded
  const stale = db
    .prepare(
      `SELECT e.id, e.user_id, c.fee,
              EXISTS(SELECT 1 FROM memberships m WHERE m.user_id = e.user_id AND m.payment_status = 'paid') as is_member
       FROM enrollments e
       JOIN courses c ON c.id = e.course_id
       WHERE e.original_fee = 0 AND c.fee > 0`
    )
    .all() as unknown as { id: number; user_id: number; fee: number; is_member: number }[];

  if (stale.length > 0) {
    const upd = db.prepare(
      `UPDATE enrollments SET original_fee = ?, discount_amount = ?, payable_fee = ? WHERE id = ?`
    );
    for (const row of stale) {
      const pricing = calculateCourseFee(row.fee, row.is_member === 1);
      upd.run(pricing.originalFee, pricing.discountAmount, pricing.payableFee, row.id);
    }
  }
}

export function generateNextMembershipCode(): string {
  const row = db
    .prepare(
      `SELECT membership_code FROM memberships ORDER BY id DESC LIMIT 1`
    )
    .get() as { membership_code?: string } | undefined;

  let nextNum = 101;
  if (row?.membership_code) {
    const match = row.membership_code.match(/(\d+)$/);
    if (match) {
      nextNum = Math.max(nextNum, Number.parseInt(match[1], 10) + 1);
    }
  }
  return `SSR-M-${String(nextNum).padStart(6, '0')}`;
}

export function addOneYear(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface SeedCourseInput {
  slug: string;
  name: string;
  description: string;
  duration: string;
  fee: number;
  mode: CourseMode;
  imageUrl: string;
  instructor: string;
  highlights: string[];
  syllabus: SyllabusModule[];
}

function seedInitialData(): void {
  const nowIso = new Date().toISOString();
  const today = getTodayIso();
  const currentYearMonth = today.slice(0, 7);

  // 1. Official 13 courses taught at SSR Technologies
  const officialCourses: SeedCourseInput[] = [
    {
      slug: 'full-stack-development',
      name: 'Full Stack Development',
      description:
        'Build complete end-to-end web applications covering HTML, CSS, JavaScript, React, Node.js, Express, and SQL databases with live projects.',
      duration: '16 Weeks',
      fee: 18500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_fullstack_1797328251994.jpg',
      instructor: 'Raghavendra Prasad, Lead Architect',
      highlights: [
        'Frontend + Backend + Database live project architecture',
        'Mentor code reviews & GitHub portfolio deployment',
        'Dedicated campus lab workstations & online recordings',
        'Mock technical interviews & placement support',
      ],
      syllabus: [
        {
          module: '01. Web Foundations: HTML5, CSS3 & Modern JavaScript',
          weeks: 'Weeks 1–4',
          topics: [
            'Semantic HTML, Flexbox, CSS Grid, and responsive layouts',
            'JavaScript ES6+, DOM manipulation, async/await, and Fetch API',
            'Git version control and collaborative workflows',
          ],
        },
        {
          module: '02. Frontend Engineering with React JS',
          weeks: 'Weeks 5–8',
          topics: [
            'Components, props, hooks, routing, and client state',
            'Form validation, API integration, and UI performance',
            'Frontend project: Interactive Institute & Commerce App',
          ],
        },
        {
          module: '03. Backend APIs with Node.js, Express & Databases',
          weeks: 'Weeks 9–12',
          topics: [
            'RESTful route design, middleware, and authentication',
            'SQL schema design, joins, indexing, and parameterized queries',
            'Password hashing, role-based access control, and validation',
          ],
        },
        {
          module: '04. Cloud Deployment & Final Capstone',
          weeks: 'Weeks 13–16',
          topics: [
            'Environment configuration, production builds, and hosting',
            'Security checks and debugging live production apps',
            'End-to-end full-stack capstone presentation',
          ],
        },
      ],
    },
    {
      slug: 'web-designing',
      name: 'Web Designing',
      description:
        'Design responsive, accessible websites from wireframes to clean HTML5, CSS3, Bootstrap/Tailwind, and interactive UI layouts.',
      duration: '8 Weeks',
      fee: 9500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_web_design_1797485468939.jpg',
      instructor: 'Sravani Deshmukh, Senior UI Designer',
      highlights: [
        'Mobile-first responsive layout grids',
        'Typography, color contrast, and clean UI composition',
        'Build 4 real business landing pages & portfolios',
        'Practical lab practice with design critiques',
      ],
      syllabus: [
        {
          module: '01. UI Principles, Typography & HTML5 Structure',
          weeks: 'Weeks 1–2',
          topics: [
            'Visual hierarchy, spacing scales, and color systems',
            'Semantic HTML5 tags, forms, tables, and media embedding',
          ],
        },
        {
          module: '02. CSS3 Layouts, Flexbox & Grid Systems',
          weeks: 'Weeks 3–5',
          topics: [
            'Box model, positioning, Flexbox, and CSS Grid mastery',
            'Media queries for mobile, tablet, and desktop breakpoints',
          ],
        },
        {
          module: '03. Modern Frameworks & Hosting',
          weeks: 'Weeks 6–8',
          topics: [
            'Rapid styling with Tailwind CSS / Bootstrap components',
            'Cross-browser testing and publishing live static sites',
          ],
        },
      ],
    },
    {
      slug: 'digital-marketing',
      name: 'Digital Marketing',
      description:
        'Master SEO, Google Ads, Meta social media campaigns, content strategy, email automation, and GA4 analytics for real business growth.',
      duration: '10 Weeks',
      fee: 12000,
      mode: 'both',
      imageUrl: '/src/assets/images/course_digital_marketing_1797485469248.jpg',
      instructor: 'Harish Varma, Growth Strategist',
      highlights: [
        'Live Google Search Console & GA4 tracking setup',
        'Hands-on keyword research and ad budget simulation',
        'Instagram, LinkedIn & YouTube campaign workflows',
        'Portfolio audit on a real local business case study',
      ],
      syllabus: [
        {
          module: '01. Search Engine Optimization (SEO)',
          weeks: 'Weeks 1–3',
          topics: [
            'Keyword research, on-page structure, and technical SEO',
            'Google Business Profile and local search ranking',
          ],
        },
        {
          module: '02. Paid Advertising: Google Ads & Meta Ads',
          weeks: 'Weeks 4–6',
          topics: [
            'Search, Display, and YouTube campaign structuring',
            'Audience targeting, ad creatives, and ROAS optimization',
          ],
        },
        {
          module: '03. Social Media, Content & Analytics',
          weeks: 'Weeks 7–10',
          topics: [
            'Content calendars, email funnels, and conversion tracking',
            'GA4 dashboards and client campaign reporting',
          ],
        },
      ],
    },
    {
      slug: 'computer-basics',
      name: 'Computer Basics',
      description:
        'Essential hands-on computer literacy covering Windows operations, file organization, safe internet browsing, email etiquette, and typing fluency.',
      duration: '4 Weeks',
      fee: 3500,
      mode: 'in-person',
      imageUrl: '/src/assets/images/hero_ssr_campus_1797328250065.jpg',
      instructor: 'Prashanth Kumar, Foundation Lab Trainer',
      highlights: [
        '1-on-1 campus lab workstation practice',
        'English & Telugu step-by-step lab guidance',
        'Keyboard speed & accuracy drills',
        'Safe online banking, email & cloud file storage',
      ],
      syllabus: [
        {
          module: '01. Hardware Parts, Windows & File Management',
          weeks: 'Weeks 1–2',
          topics: [
            'CPU, RAM, storage, peripherals, and desktop setup',
            'Creating folders, shortcuts, USB backups, and PDF tools',
          ],
        },
        {
          module: '02. Internet, Email & Digital Safety',
          weeks: 'Weeks 3–4',
          topics: [
            'Web browsers, search skills, and Google Drive sharing',
            'Professional email writing, attachments, and cyber safety',
          ],
        },
      ],
    },
    {
      slug: 'ms-office',
      name: 'MS Office',
      description:
        'Practical workplace mastery of Microsoft Word, Excel formulas & pivot tables, PowerPoint presentations, and Outlook productivity workflows.',
      duration: '6 Weeks',
      fee: 4500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_data_ai_1797328251249.jpg',
      instructor: 'Lakshmi Narayana, Office Automation Mentor',
      highlights: [
        'Real-world Excel formulas: VLOOKUP, XLOOKUP, IF, Pivot Tables',
        'Professional resumes, letters & mail merge in MS Word',
        'Executive slide decks and charts in PowerPoint',
        'Daily office assignment worksheets in lab',
      ],
      syllabus: [
        {
          module: '01. Microsoft Word & Document Formatting',
          weeks: 'Weeks 1–2',
          topics: [
            'Page layouts, styles, headers, tables, and mail merge',
            'Generating reports and exporting print-ready PDFs',
          ],
        },
        {
          module: '02. Microsoft Excel Data & Formulas',
          weeks: 'Weeks 3–4',
          topics: [
            'SUMIF, COUNTIF, VLOOKUP/XLOOKUP, and data validation',
            'Conditional formatting, charts, and Pivot Table summaries',
          ],
        },
        {
          module: '03. Microsoft PowerPoint & Office Integration',
          weeks: 'Weeks 5–6',
          topics: [
            'Slide masters, clean visuals, transitions, and presenter view',
            'Linking Excel charts into Word reports and decks',
          ],
        },
      ],
    },
    {
      slug: 'tally',
      name: 'Tally',
      description:
        'Complete computerized accounting with TallyPrime: ledgers, vouchers, inventory management, GST billing, e-Way bills, TDS, and balance sheets.',
      duration: '8 Weeks',
      fee: 6500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_tally_1797485469576.jpg',
      instructor: 'Madhavi Latha, Chartered Accounting Trainer',
      highlights: [
        'Practical GST invoicing, GSTR-1 & GSTR-3B preparation',
        'Day-to-day voucher entries, bank reconciliation & payroll',
        'Inventory stock groups, godowns & batch tracking',
        'Real company accounting case studies',
      ],
      syllabus: [
        {
          module: '01. Accounting Fundamentals & Company Creation',
          weeks: 'Weeks 1–2',
          topics: [
            'Golden rules of accounting, ledgers, and chart of accounts',
            'Payment, receipt, contra, sales, and purchase vouchers',
          ],
        },
        {
          module: '02. Inventory, Banking & Financial Reports',
          weeks: 'Weeks 3–5',
          topics: [
            'Stock items, units, pricing, and bank reconciliation (BRS)',
            'Trial balance, Profit & Loss account, and Balance Sheet',
          ],
        },
        {
          module: '03. GST Compliance, TDS & Payroll',
          weeks: 'Weeks 6–8',
          topics: [
            'CGST, SGST, IGST billing, e-Invoicing, and GST returns',
            'TDS deductions, employee payroll, and audit backups',
          ],
        },
      ],
    },
    {
      slug: 'hardware-and-networking',
      name: 'Hardware and Networking',
      description:
        'Hands-on PC assembly, OS installation, troubleshooting, LAN cabling, IP addressing, router/switch configuration, and network security.',
      duration: '12 Weeks',
      fee: 14000,
      mode: 'in-person',
      imageUrl: '/src/assets/images/course_cloud_devops_1797328252674.jpg',
      instructor: 'Venkatesh Murthy, Systems & Network Engineer',
      highlights: [
        'Physical desktop/laptop assembly & BIOS diagnostics on lab benches',
        'RJ45 crimping, LAN setup & Wi-Fi router configuration',
        'IPv4 subnetting, DHCP, DNS, and Windows/Linux troubleshooting',
        '30-hour campus lab practice pass compatible',
      ],
      syllabus: [
        {
          module: '01. Computer Hardware Architecture & Assembly',
          weeks: 'Weeks 1–4',
          topics: [
            'Motherboards, CPUs, RAM, SMPS, NVMe drives, and cooling',
            'Complete PC assembly, POST error codes, and BIOS/UEFI setup',
          ],
        },
        {
          module: '02. OS Deployment, Drivers & Troubleshooting',
          weeks: 'Weeks 5–7',
          topics: [
            'Disk partitioning, Windows/Linux dual-boot & recovery',
            'Backup strategies, malware removal, and hardware diagnostics',
          ],
        },
        {
          module: '03. Networking Fundamentals & Server Administration',
          weeks: 'Weeks 8–12',
          topics: [
            'OSI model, TCP/IP, subnetting, switches, and crimping',
            'Configuring DHCP, DNS, VLANs, and firewall rules',
          ],
        },
      ],
    },
    {
      slug: 'c-programming',
      name: 'C',
      description:
        'Build rock-solid programming logic with C syntax, control flow, arrays, functions, pointers, structures, and dynamic memory allocation.',
      duration: '6 Weeks',
      fee: 5000,
      mode: 'both',
      imageUrl: '/src/assets/images/course_embedded_iot_1797328252975.jpg',
      instructor: 'Srinivasulu Naidu, Core Systems Trainer',
      highlights: [
        'Strong algorithmic problem-solving from day one',
        'Deep understanding of memory, pointers, and strings',
        '80+ guided coding lab exercises for college & placements',
        'Foundation for C++, Java, Python, and Embedded Systems',
      ],
      syllabus: [
        {
          module: '01. Variables, Operators & Control Statements',
          weeks: 'Weeks 1–2',
          topics: [
            'Data types, loops, conditionals, and flowcharts',
            'Pattern printing and number logic programs',
          ],
        },
        {
          module: '02. Arrays, Strings & Functions',
          weeks: 'Weeks 3–4',
          topics: [
            '1D/2D arrays, string handling, and recursion',
            'Modular code design and storage classes',
          ],
        },
        {
          module: '03. Pointers, Structures & File Handling',
          weeks: 'Weeks 5–6',
          topics: [
            'Pointer arithmetic, malloc/calloc, and structs',
            'Reading and writing structured files in C',
          ],
        },
      ],
    },
    {
      slug: 'cpp-programming',
      name: 'C++',
      description:
        'Master Object-Oriented Programming (OOP) in C++, classes, inheritance, polymorphism, templates, and the Standard Template Library (STL).',
      duration: '6 Weeks',
      fee: 5500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_embedded_iot_1797328252975.jpg',
      instructor: 'Srinivasulu Naidu, Core Systems Trainer',
      highlights: [
        'Complete OOP mastery: encapsulation, inheritance & polymorphism',
        'STL containers (vector, map, set) & sorting algorithms',
        'Placement coding interview practice sets',
        'Mini project using file streams and OOP design',
      ],
      syllabus: [
        {
          module: '01. Transition from C to Modern C++',
          weeks: 'Weeks 1–2',
          topics: [
            'Namespaces, references, function overloading, and I/O streams',
            'Memory management with constructors and destructors',
          ],
        },
        {
          module: '02. Object-Oriented Programming Pillars',
          weeks: 'Weeks 3–4',
          topics: [
            'Classes, operator overloading, inheritance, and virtual functions',
            'Exception handling and clean class hierarchies',
          ],
        },
        {
          module: '03. Templates & Standard Template Library (STL)',
          weeks: 'Weeks 5–6',
          topics: [
            'Generic functions, classes, vectors, maps, and iterators',
            'Data structures & placement problem-solving drills',
          ],
        },
      ],
    },
    {
      slug: 'python',
      name: 'Python',
      description:
        'Learn Python programming from scratch through automation scripts, object-oriented design, file/API handling, SQL connectivity, and data libraries.',
      duration: '10 Weeks',
      fee: 11000,
      mode: 'both',
      imageUrl: '/src/assets/images/course_data_ai_1797328251249.jpg',
      instructor: 'Dr. Kavitha Subramanian, Python & Data Lead',
      highlights: [
        'Clean Pythonic syntax, functions, modules, and OOP',
        'Working with JSON APIs, CSV/Excel automation & SQLite',
        'Introductory NumPy & Pandas data workflows',
        '3 real automation and backend mini-projects',
      ],
      syllabus: [
        {
          module: '01. Core Python & Data Structures',
          weeks: 'Weeks 1–3',
          topics: [
            'Lists, tuples, dictionaries, sets, and comprehensions',
            'Functions, lambdas, modules, and virtual environments',
          ],
        },
        {
          module: '02. OOP, Exceptions & File Automation',
          weeks: 'Weeks 4–6',
          topics: [
            'Classes, inheritance, decorators, and error handling',
            'Automating CSV, Excel spreadsheets, and REST APIs',
          ],
        },
        {
          module: '03. Databases & Data Libraries',
          weeks: 'Weeks 7–10',
          topics: [
            'SQL database CRUD operations using Python',
            'Data manipulation with Pandas and capstone project',
          ],
        },
      ],
    },
    {
      slug: 'angular-js',
      name: 'Angular JS',
      description:
        'Build structured single-page web applications using Angular JS controllers, two-way data binding, directives, services, routing, and REST APIs.',
      duration: '8 Weeks',
      fee: 9500,
      mode: 'online',
      imageUrl: '/src/assets/images/course_fullstack_1797328251994.jpg',
      instructor: 'Raghavendra Prasad, Lead Architect',
      highlights: [
        'MVC/MVVM architecture & two-way data binding mastery',
        'Custom directives, filters, and dependency injection',
        'Client-side routing and REST API consumption',
        'Real-time SPA dashboard capstone project',
      ],
      syllabus: [
        {
          module: '01. Angular JS Architecture & Expressions',
          weeks: 'Weeks 1–2',
          topics: [
            'Modules, controllers, $scope, and two-way binding',
            'Built-in directives (ng-repeat, ng-if, ng-model) and filters',
          ],
        },
        {
          module: '02. Services, Routing & Form Validation',
          weeks: 'Weeks 3–5',
          topics: [
            'Custom services, factories, and dependency injection',
            'SPA navigation with ngRoute / UI-Router and validated forms',
          ],
        },
        {
          module: '03. REST API Integration & Project',
          weeks: 'Weeks 6–8',
          topics: [
            'Working with $http, promises, and JSON APIs',
            'Building and deploying a complete Angular JS portal',
          ],
        },
      ],
    },
    {
      slug: 'react-js',
      name: 'React JS',
      description:
        'Create fast, interactive user interfaces with React JS, JSX, hooks, state management, React Router, Tailwind CSS, and REST API integration.',
      duration: '8 Weeks',
      fee: 10500,
      mode: 'both',
      imageUrl: '/src/assets/images/course_web_design_1797485468939.jpg',
      instructor: 'Raghavendra Prasad, Lead Architect',
      highlights: [
        'Modern functional components & Hooks (useState, useEffect, useMemo)',
        'Reusable UI architecture with Tailwind CSS',
        'Connecting live REST APIs with loading & error handling',
        'Deployable React portfolio application',
      ],
      syllabus: [
        {
          module: '01. JSX, Components & Core Hooks',
          weeks: 'Weeks 1–3',
          topics: [
            'Component composition, props, conditional rendering, and lists',
            'useState, controlled forms, and lifting state cleanly',
          ],
        },
        {
          module: '02. Side Effects, Routing & Context',
          weeks: 'Weeks 4–6',
          topics: [
            'useEffect data fetching, cleanup, and custom hooks',
            'Multi-view routing and Context API state sharing',
          ],
        },
        {
          module: '03. Production Optimization & Capstone',
          weeks: 'Weeks 7–8',
          topics: [
            'Memoization, error states, and responsive UI polish',
            'Building and deploying a complete React dashboard app',
          ],
        },
      ],
    },
    {
      slug: 'canva',
      name: 'Canva',
      description:
        'Design eye-catching social media posts, business flyers, resumes, YouTube thumbnails, brand kits, and short video reels in Canva.',
      duration: '4 Weeks',
      fee: 4000,
      mode: 'both',
      imageUrl: '/src/assets/images/course_canva_1797485469598.jpg',
      instructor: 'Sravani Deshmukh, Visual Design Trainer',
      highlights: [
        'Social media creatives for Instagram, Facebook & LinkedIn',
        'Print-ready brochures, visiting cards, banners & certificates',
        'Brand kits, font pairing, and quick video reel editing',
        'Freelancing tips & client deliverable exports',
      ],
      syllabus: [
        {
          module: '01. Canva Workspace, Typography & Brand Kits',
          weeks: 'Weeks 1–2',
          topics: [
            'Canvas sizing, grids, color palettes, and font hierarchy',
            'Working with frames, cutouts, shadows, and brand logos',
          ],
        },
        {
          module: '02. Marketing Creatives, Reels & Print Exports',
          weeks: 'Weeks 3–4',
          topics: [
            'Designing event posters, ads, YouTube thumbnails & decks',
            'Short promotional videos and CMYK print-ready PDFs',
          ],
        },
      ],
    },
  ];

  // Replace legacy 4-course starter demo catalog if still present, preserving enrollments cleanly
  const legacySlugs = [
    'full-stack-web-engineering',
    'applied-data-science-python',
    'cloud-devops-engineering',
    'embedded-systems-iot-lab',
  ];
  const hasLegacyCourses = db
    .prepare(
      `SELECT COUNT(*) as count FROM courses WHERE slug IN (?, ?, ?, ?)`
    )
    .get(...legacySlugs) as { count: number };

  const upsertOfficialCourse = db.prepare(`
    INSERT INTO courses (slug, name, description, duration, fee, mode, image_url, instructor, syllabus_json, highlights_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO NOTHING
  `);

  if (hasLegacyCourses.count > 0) {
    const updateSlugStmt = db.prepare(`
      UPDATE courses
      SET slug = ?, name = ?, description = ?, duration = ?, fee = ?, mode = ?, image_url = ?, instructor = ?, syllabus_json = ?, highlights_json = ?
      WHERE slug = ?
    `);
    const mapOldToNew: Record<string, string> = {
      'full-stack-web-engineering': 'full-stack-development',
      'applied-data-science-python': 'python',
      'embedded-systems-iot-lab': 'hardware-and-networking',
    };

    for (const [oldSlug, newSlug] of Object.entries(mapOldToNew)) {
      const target = officialCourses.find((c) => c.slug === newSlug);
      const conflictNew = db
        .prepare(`SELECT id FROM courses WHERE slug = ?`)
        .get(newSlug);
      if (target && !conflictNew) {
        updateSlugStmt.run(
          target.slug,
          target.name,
          target.description,
          target.duration,
          target.fee,
          target.mode,
          target.imageUrl,
          target.instructor,
          JSON.stringify(target.syllabus),
          JSON.stringify(target.highlights),
          oldSlug
        );
      }
    }

    // Remove unused legacy cloud-devops-engineering starter if no enrollments reference it
    const legacyCloud = db
      .prepare(`SELECT id FROM courses WHERE slug = 'cloud-devops-engineering'`)
      .get() as { id: number } | undefined;
    if (legacyCloud) {
      const refCount = db
        .prepare(`SELECT COUNT(*) as count FROM enrollments WHERE course_id = ?`)
        .get(legacyCloud.id) as { count: number };
      if (refCount.count === 0) {
        db.prepare(`DELETE FROM courses WHERE id = ?`).run(legacyCloud.id);
      }
    }

    for (const c of officialCourses) {
      upsertOfficialCourse.run(
        c.slug,
        c.name,
        c.description,
        c.duration,
        c.fee,
        c.mode,
        c.imageUrl,
        c.instructor,
        JSON.stringify(c.syllabus),
        JSON.stringify(c.highlights),
        nowIso
      );
    }
  } else {
    const courseCountRow = db
      .prepare('SELECT COUNT(*) as count FROM courses')
      .get() as { count: number };
    if (courseCountRow.count === 0) {
      for (const c of officialCourses) {
        upsertOfficialCourse.run(
          c.slug,
          c.name,
          c.description,
          c.duration,
          c.fee,
          c.mode,
          c.imageUrl,
          c.instructor,
          JSON.stringify(c.syllabus),
          JSON.stringify(c.highlights),
          nowIso
        );
      }
    }
  }

  // 2. Seed 1 Admin account if no admin exists
  const adminEmail = (process.env.ADMIN_EMAIL?.trim() || 'admin@ssrtechnologies.in').toLowerCase();
  const adminRow = db.prepare(`SELECT id FROM users WHERE role = 'admin' LIMIT 1`).get() as
    | { id: number }
    | undefined;

  if (!adminRow) {
    const envAdminPass = process.env.ADMIN_PASSWORD?.trim();
    const initialAdminHash = envAdminPass ? hashPassword(envAdminPass) : '';
    db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, student_type, join_date, created_at)
      VALUES (?, ?, ?, ?, 'admin', NULL, ?, ?)
    `).run('SSR Institute Admin', adminEmail, '9000000001', initialAdminHash, today, nowIso);
  }

  // 3. Seed 2 sample students if no students exist
  const studentCountRow = db
    .prepare(`SELECT COUNT(*) as count FROM users WHERE role = 'student'`)
    .get() as { count: number };

  if (studentCountRow.count === 0) {
    const envStudentPass = process.env.SEED_STUDENT_PASSWORD?.trim();
    const studentHash = envStudentPass ? hashPassword(envStudentPass) : '';

    const joinThisMonth = `${currentYearMonth}-03`;
    const prevMonthDate = new Date();
    prevMonthDate.setUTCMonth(prevMonthDate.getUTCMonth() - 1);
    const joinLastMonth = `${prevMonthDate.toISOString().slice(0, 7)}-18`;

    const insertStudent = db.prepare(`
      INSERT INTO users (name, email, phone, password_hash, role, student_type, join_date, created_at)
      VALUES (?, ?, ?, ?, 'student', ?, ?, ?)
    `);

    const s1 = insertStudent.run(
      'Ananya Reddy',
      'ananya.reddy@ssrtech.demo',
      '9848011223',
      studentHash,
      'online' satisfies StudentType,
      joinThisMonth,
      nowIso
    );
    const ananyaId = Number(s1.lastInsertRowid);

    const s2 = insertStudent.run(
      'Karthik Rao',
      'karthik.rao@ssrtech.demo',
      '9848044556',
      studentHash,
      'in-person' satisfies StudentType,
      joinLastMonth,
      nowIso
    );
    const karthikId = Number(s2.lastInsertRowid);

    const courses = db
      .prepare('SELECT id, slug, fee FROM courses')
      .all() as unknown as { id: number; slug: string; fee: number }[];
    const bySlug = new Map(courses.map((c) => [c.slug, c]));

    const fsCourse = bySlug.get('full-stack-development');
    const dsCourse = bySlug.get('python');
    const embCourse = bySlug.get('hardware-and-networking');

    const insertEnroll = db.prepare(`
      INSERT INTO enrollments (user_id, course_id, progress, original_fee, discount_amount, payable_fee, enrolled_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    if (fsCourse) {
      const p1 = calculateCourseFee(fsCourse.fee, true);
      insertEnroll.run(ananyaId, fsCourse.id, 65, p1.originalFee, p1.discountAmount, p1.payableFee, joinThisMonth);
      const p2 = calculateCourseFee(fsCourse.fee, false);
      insertEnroll.run(karthikId, fsCourse.id, 50, p2.originalFee, p2.discountAmount, p2.payableFee, joinLastMonth);
    }
    if (dsCourse) {
      const p = calculateCourseFee(dsCourse.fee, true);
      insertEnroll.run(ananyaId, dsCourse.id, 30, p.originalFee, p.discountAmount, p.payableFee, joinThisMonth);
    }
    if (embCourse) {
      const p = calculateCourseFee(embCourse.fee, false);
      insertEnroll.run(karthikId, embCourse.id, 45, p.originalFee, p.discountAmount, p.payableFee, joinLastMonth);
    }

    // Seed active membership for Ananya Reddy (SSR-M-000101, 24.5 remaining hours)
    const code = 'SSR-M-000101';
    const validUntil = addOneYear(joinThisMonth);
    const memRes = db
      .prepare(`
        INSERT INTO memberships (membership_code, user_id, purchase_date, valid_until, payment_status, total_hours, remaining_hours, created_at)
        VALUES (?, ?, ?, ?, ?, 30, 24.5, ?)
      `)
      .run(code, ananyaId, joinThisMonth, validUntil, 'paid' satisfies PaymentStatus, nowIso);
    const memId = Number(memRes.lastInsertRowid);

    db.prepare(`
      INSERT INTO payments (user_id, membership_id, amount, currency, provider, provider_reference, status, created_at)
      VALUES (?, ?, 500, 'INR', 'mock_razorpay', 'pay_mock_SSR101001', 'captured', ?)
    `).run(ananyaId, memId, nowIso);

    const insertLog = db.prepare(`
      INSERT INTO membership_hours_log (membership_id, delta_hours, balance_after, reason, adjusted_by, created_at)
      VALUES (?, ?, ?, ?, NULL, ?)
    `);
    insertLog.run(memId, 30, 30, 'Initial Membership Allocation (30 Free Hours)', nowIso);
    insertLog.run(memId, -5.5, 24.5, 'Campus Computer Lab Usage', nowIso);
  }
}
