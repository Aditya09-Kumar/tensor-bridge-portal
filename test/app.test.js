const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

process.env.SKIP_MX_CHECK = 'true';

const { PROBLEMS } = require('../src/problems');
const { COURSE_DATA } = require('../src/seed');
const {
  calculateStudentProgress,
  determineStatus,
  expectedProgressForLevel,
  isLevelUnlocked
} = require('../src/progress');

async function startTestServer() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tensor-portal-quest-test-'));
  process.env.STORE_PATH = path.join(tmpDir, 'store.json');
  const { createApp } = require('../server');
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  return { server, baseUrl, tmpDir, storePath: process.env.STORE_PATH };
}

async function stopTestServer({ server, tmpDir }) {
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie') || '';
  return setCookie.split(';')[0];
}

test('Course has 10 levels with 6 problems each: exactly 2 Easy, 2 Medium, 2 Difficult (Hard) per level', () => {
  assert.equal(COURSE_DATA.levels.length, 10);
  assert.equal(PROBLEMS.length, 60);

  for (let lvl = 1; lvl <= 10; lvl += 1) {
    const probs = PROBLEMS.filter((p) => p.level === lvl);
    assert.equal(probs.length, 6, `Level ${lvl} must have 6 problems`);
    const easy = probs.filter((p) => p.difficulty === 'Easy').length;
    const mid = probs.filter((p) => p.difficulty === 'Medium').length;
    const diff = probs.filter((p) => p.difficulty === 'Difficult').length;
    assert.equal(easy, 2, `Level ${lvl} must have 2 Easy problems`);
    assert.equal(mid, 2, `Level ${lvl} must have 2 Medium problems`);
    assert.equal(diff, 2, `Level ${lvl} must have 2 Difficult problems`);
  }
});

test('Progress calculation computes exact percentages, XP, stars, badges, weekly count, and attendance', () => {
  const cohort6 = { currentDay: 6, completedLectures: [1, 2, 3, 4, 5, 6], levelOverrides: {} };

  const emptyStudent = {
    problemProgress: {},
    completedOutcomeIds: [],
    attendance: {},
    activityDates: []
  };
  const res0 = calculateStudentProgress(emptyStudent, COURSE_DATA, cohort6);
  assert.equal(res0.progressPct, 0);
  assert.equal(res0.xp, 0);
  assert.equal(res0.stars, 0);
  assert.equal(res0.levels[0].unlocked, true);
  assert.equal(res0.levels[1].unlocked, false);

  // Solve all problems in Levels 1..6 (36) first try + 3 learning outcomes => 39/66 = 59%
  const solved1to6 = {};
  for (const p of PROBLEMS) {
    if (p.level <= 6) {
      solved1to6[p.id] = { attempts: 1, correct: true, firstTry: true, hintsUsed: 0 };
    }
  }
  const midStudent = {
    problemProgress: solved1to6,
    completedOutcomeIds: ['lo1', 'lo2', 'lo3'],
    attendance: { 1: 'present', 2: 'present', 3: 'present', 4: 'absent', 5: 'present', 6: 'present' },
    activityDates: []
  };
  const resMid = calculateStudentProgress(midStudent, COURSE_DATA, cohort6);
  assert.equal(resMid.solvedProblems, 36);
  assert.equal(resMid.progressPct, 59);
  assert.equal(resMid.xp, 1080); // 36 * (20 + 10)
  assert.equal(resMid.stars, 18); // 6 * 3
  assert.equal(resMid.tasksDoneThisWeek, 6); // Level 6 is in Week 2
  assert.equal(resMid.attendancePct, 83);
  assert.equal(resMid.levels[6].unlocked, false); // Level 7 lecture not yet completed
});

test('Status rules and lecture-unlock gating work cleanly', () => {
  assert.equal(expectedProgressForLevel(6), 59);
  assert.equal(expectedProgressForLevel(4), 39);
  assert.equal(determineStatus(59, 6), 'On track');
  assert.equal(determineStatus(75, 6), 'On track');
  assert.equal(determineStatus(58, 6), 'Needs support');
  assert.equal(determineStatus(39, 6), 'Needs support');
  assert.equal(determineStatus(38, 6), 'Behind');

  assert.equal(
    isLevelUnlocked(7, { prevComplete: true, lectureCompleted: false, override: 'auto' }),
    false
  );
  assert.equal(
    isLevelUnlocked(7, { prevComplete: true, lectureCompleted: true, override: 'auto' }),
    true
  );
  assert.equal(
    isLevelUnlocked(7, { prevComplete: false, lectureCompleted: true, override: 'auto' }),
    false
  );
  assert.equal(
    isLevelUnlocked(7, { prevComplete: false, lectureCompleted: false, override: 'open' }),
    true
  );
});

test('Auth, RBAC (403 isolation), answer stripping, interactive grading, and unlock after lecture API', async () => {
  const ctx = await startTestServer();
  try {
    // Passwords must stay hashed with bcrypt
    const rawStore = fs.readFileSync(ctx.storePath, 'utf8');
    assert.equal(rawStore.includes('Faculty@123'), false);
    assert.equal(rawStore.includes('Student@123'), false);

    // Reject fake/demo/invalid emails on login and registration
    for (const badEmail of ['notanemail', 'user@localhost', 'student01@demo.local', 'fake@test.com', 'bad@example.com']) {
      const badEmailLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: badEmail, password: 'Student@123' })
      });
      assert.equal(badEmailLogin.status, 400, `Login should reject non-real email: ${badEmail}`);

      const badEmailReg = await fetch(`${ctx.baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'Test User', email: badEmail, password: 'StrongPassword123' })
      });
      assert.equal(badEmailReg.status, 400, `Register should reject non-real email: ${badEmail}`);
    }

    // Bad login -> 401
    const badLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@tensorschool.org', password: 'WrongPassword!' })
    });
    assert.equal(badLogin.status, 401);

    // Student01 logs in
    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@tensorschool.org', password: 'Student@123' })
    });
    assert.equal(stuLogin.status, 200);
    const stuCookie = extractCookie(stuLogin);

    // Student cannot inspect another student's data -> 403
    const otherRes = await fetch(`${ctx.baseUrl}/api/students/stu02`, {
      headers: { Cookie: stuCookie }
    });
    assert.equal(otherRes.status, 403);

    // Student cannot access faculty endpoints -> 403
    const stuFac = await fetch(`${ctx.baseUrl}/api/faculty/students`, {
      headers: { Cookie: stuCookie }
    });
    assert.equal(stuFac.status, 403);

    // GET /api/students/stu01/levels/6 strips all answers & explanations of unsolved questions
    const lvl6Res = await fetch(`${ctx.baseUrl}/api/students/stu01/levels/6`, {
      headers: { Cookie: stuCookie }
    });
    assert.equal(lvl6Res.status, 200);
    const lvl6Json = await lvl6Res.json();
    assert.equal(lvl6Json.problems.length, 6);
    const p4 = lvl6Json.problems.find((p) => p.id === 'l6_p4');
    assert.equal(p4.answer, undefined);
    assert.equal(p4.accepted, undefined);
    assert.equal(p4.output, undefined);
    assert.equal(p4.explanation, null);

    // Submit correct answer to l6_p4 (fill) and l6_p5 (write simulated check)
    const sub4 = await fetch(`${ctx.baseUrl}/api/students/stu01/problems/l6_p4/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ answer: 'i % 3 == 0' })
    });
    assert.equal(sub4.status, 200);
    const sub4Json = await sub4.json();
    assert.equal(sub4Json.correct, true);
    assert.ok(sub4Json.explanation);

    const sub5 = await fetch(`${ctx.baseUrl}/api/students/stu01/problems/l6_p5/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({
        answer: '#include <iostream>\nusing namespace std;\nint main() { int n, sum = 0; cin >> n; for (int i = 1; i <= n; i++) sum = sum + i; cout << sum; return 0; }'
      })
    });
    assert.equal(sub5.status, 200);
    const sub5Json = await sub5.json();
    assert.equal(sub5Json.correct, true);
    assert.equal(sub5Json.levelCompletedNow, false);

    const sub6 = await fetch(`${ctx.baseUrl}/api/students/stu01/problems/l6_p6/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({
        answer: '#include <iostream>\nusing namespace std;\nint main() { int n, count = 0; cin >> n; for (int i = 1; i <= n; i++) if (i % 2 == 0) count++; cout << count; return 0; }'
      })
    });
    assert.equal(sub6.status, 200);
    const sub6Json = await sub6.json();
    assert.equal(sub6Json.correct, true);
    assert.equal(sub6Json.levelCompletedNow, true);

    // Level 7 is STILL locked until Faculty marks Level 7 lecture delivered!
    const blockedL7 = await fetch(`${ctx.baseUrl}/api/students/stu01/problems/l7_p1/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ answer: '1' })
    });
    assert.equal(blockedL7.status, 403);

    // Only authorized teacher email bandaleaditya04567@gmail.com logs in as faculty
    const oldFacLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'faculty@tensorschool.org', password: 'Faculty@123' })
    });
    assert.equal(oldFacLogin.status, 401);

    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);

    const rosterRes = await fetch(`${ctx.baseUrl}/api/faculty/students`, {
      headers: { Cookie: facCookie }
    });
    assert.equal(rosterRes.status, 200);
    const rosterJson = await rosterRes.json();
    assert.equal(rosterJson.students.length, 12);

    const lecUnlock = await fetch(`${ctx.baseUrl}/api/faculty/lectures`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ level: 7, lectureCompleted: true })
    });
    assert.equal(lecUnlock.status, 200);

    // Now Level 7 IS unlocked for stu01 (who finished Level 6), so l7_p1 accepts submission!
    const unlockedL7 = await fetch(`${ctx.baseUrl}/api/students/stu01/problems/l7_p1/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ answer: '1' })
    });
    assert.equal(unlockedL7.status, 200);
    const unlockedJson = await unlockedL7.json();
    assert.equal(unlockedJson.correct, true);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Regression: brand-new student with no progress record, self-registration, and legacy schemas work cleanly', async () => {
  const nullStudentRes = calculateStudentProgress(null, COURSE_DATA, {
    currentDay: 1,
    completedLectures: [1],
    levelOverrides: {}
  });
  assert.equal(nullStudentRes.progressPct, 0);
  assert.equal(nullStudentRes.xp, 0);
  assert.equal(nullStudentRes.levels.length, 10);
  assert.equal(nullStudentRes.levels[0].unlocked, true);

  const legacyCourseRes = calculateStudentProgress({}, { days: [] }, {});
  assert.equal(legacyCourseRes.progressPct, 0);
  assert.equal(legacyCourseRes.levels.length, 0);

  const { setMailTransport } = require('../src/mailer');
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  setMailTransport(null);

  const ctx = await startTestServer();
  try {
    // Registration requires configured mailer so real OTP emails can be delivered
    const noMailerRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aditi Sharma',
        email: 'aditi@university.edu',
        password: 'StrongPassword123'
      })
    });
    assert.equal(noMailerRes.status, 503);

    // Attach mock mail transport to capture OTP and welcome emails
    const sentEmails = [];
    setMailTransport({
      sendMail: async (payload) => {
        sentEmails.push(payload);
        return { messageId: `mock-${sentEmails.length}` };
      }
    });

    // Student self-registration creates pending account & sends 6-digit OTP
    const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aditi Sharma',
        email: 'aditi@university.edu',
        password: 'StrongPassword123'
      })
    });
    assert.equal(regRes.status, 201);
    const regJson = await regRes.json();
    assert.equal(regJson.requiresVerification, true);
    assert.equal(regJson.email, 'aditi@university.edu');
    assert.equal(sentEmails.length, 1);
    const otpMatch = String(sentEmails[0].text).match(/\b(\d{6})\b/);
    assert.ok(otpMatch, 'Expected 6-digit OTP in verification email');
    const otpCode = otpMatch[1];

    // Login before OTP verification is blocked with 403
    const unverifiedLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aditi@university.edu',
        password: 'StrongPassword123'
      })
    });
    assert.equal(unverifiedLogin.status, 403);
    const unverifiedJson = await unverifiedLogin.json();
    assert.equal(unverifiedJson.requiresVerification, true);

    // Invalid OTP returns 400
    const badOtpRes = await fetch(`${ctx.baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aditi@university.edu',
        code: '000000'
      })
    });
    assert.equal(badOtpRes.status, 400);

    // Valid OTP verifies account, sets session cookie, and sends welcome email
    const verifyRes = await fetch(`${ctx.baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'aditi@university.edu',
        code: otpCode
      })
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = await verifyRes.json();
    assert.equal(verifyJson.user.role, 'student');
    const regCookie = extractCookie(verifyRes);
    assert.ok(regCookie, 'Expected session cookie after OTP verification');
    assert.equal(sentEmails.length, 2);

    // Duplicate registration returns 409
    const dupRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Aditi Duplicate',
        email: 'aditi@university.edu',
        password: 'StrongPassword123'
      })
    });
    assert.equal(dupRes.status, 409);

    const questMapRes = await fetch(`${ctx.baseUrl}/api/students/${verifyJson.user.id}`, {
      headers: { Cookie: regCookie }
    });
    assert.equal(questMapRes.status, 200);
    const questMapJson = await questMapRes.json();
    assert.equal(questMapJson.progress.progressPct, 0);
    assert.equal(questMapJson.progress.levels[0].unlocked, true);

    const otherStuRes = await fetch(`${ctx.baseUrl}/api/students/stu02`, {
      headers: { Cookie: regCookie }
    });
    assert.equal(otherStuRes.status, 403);
    const facRes = await fetch(`${ctx.baseUrl}/api/faculty/students`, {
      headers: { Cookie: regCookie }
    });
    assert.equal(facRes.status, 403);
  } finally {
    setMailTransport(null);
    if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
    if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;
    await stopTestServer(ctx);
  }
});

test('Level view omits Classroom Schedule card, spans checklist full width, and submits Level 3 answers', async () => {
  const ctx = await startTestServer();
  try {
    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student04@tensorschool.org', password: 'Student@123' })
    });
    assert.equal(stuLogin.status, 200);
    const stuCookie = extractCookie(stuLogin);

    const [stuRes, lvl3Res] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/students/stu04`, { headers: { Cookie: stuCookie } }),
      fetch(`${ctx.baseUrl}/api/students/stu04/levels/3`, { headers: { Cookie: stuCookie } })
    ]);
    assert.equal(stuRes.status, 200);
    assert.equal(lvl3Res.status, 200);
    const stuJson = await stuRes.json();
    const lvl3Json = await lvl3Res.json();

    assert.equal(lvl3Json.unlocked, true);
    assert.equal(lvl3Json.problems.length, 6);

    const studentViewCode = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'studentView.js'),
      'utf8'
    );
    const sandbox = {
      window: {
        PortalApi: {
          escapeHtml: (s) => String(s ?? ''),
          statusBadgeHtml: (s) => `<span>${String(s ?? '')}</span>`,
          difficultyBadgeHtml: (d) => `<span>${String(d ?? '')}</span>`
        },
        PortalCharts: { renderProblemsPerLevelChart: () => '' }
      }
    };
    vm.runInNewContext(studentViewCode, sandbox);
    const html = sandbox.window.PortalStudentView.renderStudentLevel(lvl3Json, stuJson);

    assert.equal(html.includes('Classroom Schedule'), false);
    assert.equal(html.includes('Concept explanation'), false);
    assert.equal(html.includes('Logical Thinking 5-Step Checklist'), true);
    assert.equal(html.includes('Level 3 Challenges'), true);
    assert.equal(html.includes('<div class="grid-2">'), false);
    assert.equal(html.includes('data-copy-code'), false);
    assert.equal(html.includes('protected-arena'), true);
    assert.equal(html.includes('data-load-template'), true);

    const subRes = await fetch(`${ctx.baseUrl}/api/students/stu04/problems/l3_p2/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ answer: '3 2' })
    });
    assert.equal(subRes.status, 200);
    const subJson = await subRes.json();
    assert.equal(subJson.correct, true);
    assert.equal(subJson.xpDelta, 30);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Production UI polish: fonts, theme toggle, zero prototype/attendance/emblem/handbook clutter, and level unlock APIs', async () => {
  const pubDir = path.join(__dirname, '..', 'public');
  const indexHtml = fs.readFileSync(path.join(pubDir, 'index.html'), 'utf8');
  const publicViewCode = fs.readFileSync(path.join(pubDir, 'js', 'publicView.js'), 'utf8');
  const studentViewCode = fs.readFileSync(path.join(pubDir, 'js', 'studentView.js'), 'utf8');
  const facultyViewCode = fs.readFileSync(path.join(pubDir, 'js', 'facultyView.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(pubDir, 'js', 'app.js'), 'utf8');
  const themeCode = fs.readFileSync(path.join(pubDir, 'js', 'theme.js'), 'utf8');
  const cssCode = fs.readFileSync(path.join(pubDir, 'css', 'styles.css'), 'utf8');

  assert.equal(indexHtml.includes('/assets/logo-lockup.png'), true);
  assert.equal(indexHtml.includes('/assets/logo-mark.png'), true);
  assert.equal(indexHtml.includes('/assets/favicon.png'), true);
  assert.equal(indexHtml.includes('/js/theme.js'), true);
  assert.equal(indexHtml.includes('DM+Sans'), true);
  assert.equal(indexHtml.includes('Fira+Code'), true);
  assert.equal(indexHtml.includes('Prototype'), false);
  assert.equal(cssCode.includes('DM Sans'), true);
  assert.equal(cssCode.includes(':root[data-theme="dark"]'), true);
  assert.equal(appCode.includes('id="theme-toggle-btn"'), true);

  const attrs = {};
  const storage = new Map();
  const themeCtx = {
    document: {
      documentElement: {
        setAttribute: (k, v) => { attrs[k] = v; },
        getAttribute: (k) => attrs[k] || null
      }
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, v)
    }
  };
  themeCtx.window = themeCtx;
  vm.runInNewContext(themeCode, themeCtx);
  assert.equal(themeCtx.window.PortalTheme.getTheme(), 'bright');
  assert.equal(themeCtx.window.PortalTheme.toggleTheme(), 'dark');
  assert.equal(attrs['data-theme'], 'dark');

  const viewSandbox = {
    window: {
      PortalApi: {
        escapeHtml: (s) => String(s ?? ''),
        statusBadgeHtml: (s) => `<span>${String(s ?? '')}</span>`,
        difficultyBadgeHtml: (d) => `<span>${String(d ?? '')}</span>`
      },
      PortalCharts: { renderProblemsPerLevelChart: () => '<svg></svg>' }
    }
  };
  vm.runInNewContext(publicViewCode, viewSandbox);
  vm.runInNewContext(studentViewCode, viewSandbox);
  vm.runInNewContext(facultyViewCode, viewSandbox);

  const ctx = await startTestServer();
  try {
    const courseJson = await (await fetch(`${ctx.baseUrl}/api/course`)).json();
    const homeHtml = viewSandbox.window.PortalPublicView.renderHome(courseJson, null);
    const loginHtml = viewSandbox.window.PortalPublicView.renderAuthPage('login');
    const regHtml = viewSandbox.window.PortalPublicView.renderAuthPage('register');

    assert.equal(homeHtml.includes('Brand Emblem'), false);
    assert.equal(homeHtml.includes('hero-mark.jpg'), false);
    assert.equal(homeHtml.includes('handbook-cover.jpg'), false);
    assert.equal(homeHtml.includes('data-roadmap-level="10"'), true);
    assert.equal(loginHtml.includes('Demo Accounts'), false);
    assert.equal(loginHtml.includes('hero-mark.jpg'), false);
    assert.equal(indexHtml.includes('bandaleaditya04567@gmail.com'), true);
    assert.equal(indexHtml.includes('7569939909'), true);
    assert.equal(cssCode.includes('background: transparent;'), true);
    assert.equal(loginHtml.includes('/assets/logo-lockup.png'), true);
    assert.equal(regHtml.includes('id="register-form"'), true);
    assert.equal(homeHtml.includes('Your First Step into Programming'), true);
    assert.equal(homeHtml.includes('Selection Policy:'), true);
    assert.equal(homeHtml.includes('Level 3 — Arithmetic Operations'), true);
    assert.equal(homeHtml.includes('Need Help? Student Support'), true);
    assert.equal(homeHtml.includes('<th>Duration</th>'), false);
    assert.equal(homeHtml.includes('<th>Unlock Rule</th>'), false);
    assert.equal(homeHtml.includes('<th>Daily Schedule</th>'), false);
    assert.equal(homeHtml.includes('#15 competitive programming'), true);
    assert.equal(homeHtml.includes('Hyderabad and Bengaluru'), true);
    assert.equal(loginHtml.includes('bandaleaditya04567@gmail.com'), true);
    assert.equal(loginHtml.includes('7569939909'), true);

    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@tensorschool.org', password: 'Student@123' })
    });
    const stuCookie = extractCookie(stuLogin);
    const stuJson = await (
      await fetch(`${ctx.baseUrl}/api/students/stu01`, { headers: { Cookie: stuCookie } })
    ).json();
    const stuDashHtml = viewSandbox.window.PortalStudentView.renderStudentDashboard(stuJson, courseJson);
    assert.equal(stuDashHtml.includes('Attendance Count'), false);
    assert.equal(stuDashHtml.includes('class="grid-3"'), true);
    assert.equal(stuDashHtml.includes('bandaleaditya04567@gmail.com'), true);
    assert.equal(stuDashHtml.includes('7569939909'), true);

    const stuUnlockAll = await fetch(`${ctx.baseUrl}/api/students/stu01/unlock`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({ all: true })
    });
    assert.equal(stuUnlockAll.status, 200);
    const stuUnlockJson = await stuUnlockAll.json();
    assert.equal(stuUnlockJson.progress.levels.every((l) => l.unlocked), true);

    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);
    const facStudentsJson = await (
      await fetch(`${ctx.baseUrl}/api/faculty/students`, { headers: { Cookie: facCookie } })
    ).json();
    const facDashHtml = viewSandbox.window.PortalFacultyView.renderFacultyDashboard(
      facStudentsJson,
      courseJson,
      {},
      { id: 'fac01', name: 'Bandale Aditya', email: 'bandaleaditya04567@gmail.com', role: 'faculty', isPrimaryTeacher: true },
      [{ id: 'fac01', name: 'Bandale Aditya', email: 'bandaleaditya04567@gmail.com', isPrimary: true }]
    );
    assert.equal(facDashHtml.includes('Average Attendance'), false);
    assert.equal(facDashHtml.includes('Mark Class Attendance'), false);
    assert.equal(facDashHtml.includes('unlock-all-lectures-btn'), true);
    assert.equal(facDashHtml.includes('All-Students Stats by Level (Levels 1–10)'), true);
    assert.equal(facDashHtml.includes('Outcomes &amp; Badges'), true);
    assert.equal(facStudentsJson.summary.levelStats.length, 10);
    assert.equal(facDashHtml.includes('change-password-form'), true);
    assert.equal(facDashHtml.includes('register-teacher-form'), true);

    // Primary teacher registers another teacher who can sign in & view faculty dashboard, but cannot manage teachers
    const addTeacherRes = await fetch(`${ctx.baseUrl}/api/faculty/teachers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({
        name: 'Prof. Guest Teacher',
        email: 'guest.teacher@university.edu',
        password: 'GuestTeacher99!'
      })
    });
    assert.equal(addTeacherRes.status, 201);
    const addTeacherJson = await addTeacherRes.json();
    assert.equal(addTeacherJson.teachers.length, 2);

    const newTeacherLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'guest.teacher@university.edu',
        password: 'GuestTeacher99!'
      })
    });
    assert.equal(newTeacherLogin.status, 200);
    const newTeacherCookie = extractCookie(newTeacherLogin);

    const guestFacStudents = await fetch(`${ctx.baseUrl}/api/faculty/students`, {
      headers: { Cookie: newTeacherCookie }
    });
    assert.equal(guestFacStudents.status, 200);

    const guestManageTeachers = await fetch(`${ctx.baseUrl}/api/faculty/teachers`, {
      headers: { Cookie: newTeacherCookie }
    });
    assert.equal(guestManageTeachers.status, 403);

    // Any authorized teacher can add/edit/delete questions; students get 403
    const stuCreateProb = await fetch(`${ctx.baseUrl}/api/faculty/problems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: stuCookie },
      body: JSON.stringify({
        level: 1,
        difficulty: 'Easy',
        type: 'mc',
        prompt: 'Unauthorized question test',
        choices: ['A', 'B'],
        answer: 0
      })
    });
    assert.equal(stuCreateProb.status, 403);

    const addProbRes = await fetch(`${ctx.baseUrl}/api/faculty/problems`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: newTeacherCookie },
      body: JSON.stringify({
        level: 1,
        difficulty: 'Easy',
        type: 'mc',
        prompt: 'Which header enables cout in C++?',
        choices: ['<stdio.h>', '<iostream>', '<math.h>'],
        answer: 1,
        hint: 'Think input/output stream.',
        explanation: '<iostream> defines cout and cin.'
      })
    });
    assert.equal(addProbRes.status, 201);
    const addProbJson = await addProbRes.json();
    const createdProb = addProbJson.problems.find((p) => p.prompt.includes('Which header enables cout'));
    assert.ok(createdProb);
    assert.equal(createdProb.level, 1);

    const lvl1AfterAdd = await (
      await fetch(`${ctx.baseUrl}/api/students/stu01/levels/1`, { headers: { Cookie: stuCookie } })
    ).json();
    assert.equal(lvl1AfterAdd.problems.length, 7);
    const createdForStu = lvl1AfterAdd.problems.find((p) => p.id === createdProb.id);
    assert.ok(createdForStu);
    assert.equal(createdForStu.answer, undefined);

    const delProbRes = await fetch(`${ctx.baseUrl}/api/faculty/problems/${createdProb.id}`, {
      method: 'DELETE',
      headers: { Cookie: newTeacherCookie }
    });
    assert.equal(delProbRes.status, 200);

    const delTeacherRes = await fetch(
      `${ctx.baseUrl}/api/faculty/teachers/${addTeacherJson.teacher.id}`,
      { method: 'DELETE', headers: { Cookie: facCookie } }
    );
    assert.equal(delTeacherRes.status, 200);

    const pwRes = await fetch(`${ctx.baseUrl}/api/auth/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ currentPassword: 'Faculty@123', newPassword: 'NewTeacherPass99!' })
    });
    assert.equal(pwRes.status, 200);

    const facUnlockAll = await fetch(`${ctx.baseUrl}/api/faculty/lectures/unlock-all`, {
      method: 'PUT',
      headers: { Cookie: facCookie }
    });
    assert.equal(facUnlockAll.status, 200);
    const facUnlockJson = await facUnlockAll.json();
    assert.equal(facUnlockJson.cohort.completedLectures.length, 10);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Registration confirmation email builds message and handles configured vs unconfigured SMTP safely', async () => {
  const { isMailerConfigured, buildRegistrationEmail, sendRegistrationEmail } = require('../src/mailer');

  const mail = buildRegistrationEmail({
    to: 'student@university.edu',
    name: 'Riya Verma',
    role: 'student'
  });
  assert.equal(mail.to, 'student@university.edu');
  assert.equal(mail.subject.includes('Tensor School'), true);
  assert.equal(mail.text.includes('You have successfully registered to the Tensor School'), true);
  assert.equal(mail.html.includes('Riya Verma'), true);

  // When SMTP env vars are unset, mailer skips cleanly without breaking registration
  const prevUser = process.env.SMTP_USER;
  const prevPass = process.env.SMTP_PASS;
  delete process.env.SMTP_USER;
  delete process.env.SMTP_PASS;
  assert.equal(isMailerConfigured(), false);
  const skipped = await sendRegistrationEmail({ to: 'student@university.edu', name: 'Riya' });
  assert.equal(skipped.sent, false);
  assert.equal(skipped.skipped, true);

  // With a mock transport, confirmation email dispatches cleanly
  const sentPayloads = [];
  const mockTransport = {
    sendMail: async (payload) => {
      sentPayloads.push(payload);
      return { messageId: 'mock-msg-1' };
    }
  };
  const dispatched = await sendRegistrationEmail(
    { to: 'student@university.edu', name: 'Riya Verma', role: 'student' },
    mockTransport
  );
  assert.equal(dispatched.sent, true);
  assert.equal(dispatched.messageId, 'mock-msg-1');
  assert.equal(sentPayloads.length, 1);
  assert.equal(sentPayloads[0].to, 'student@university.edu');

  if (prevUser !== undefined) process.env.SMTP_USER = prevUser;
  if (prevPass !== undefined) process.env.SMTP_PASS = prevPass;

  // Verify DNS MX record validation and OTP verification UI rendering
  const { hasValidMxRecord } = require('../src/auth');
  const prevSkipMx = process.env.SKIP_MX_CHECK;
  delete process.env.SKIP_MX_CHECK;
  try {
    const validMx = await hasValidMxRecord('student@gmail.com');
    const invalidMx = await hasValidMxRecord('student@nonexistent-domain-99999.com');
    assert.equal(validMx, true);
    assert.equal(invalidMx, false);
  } finally {
    if (prevSkipMx !== undefined) process.env.SKIP_MX_CHECK = prevSkipMx;
  }

  const pvSrc = fs.readFileSync(
    path.join(__dirname, '..', 'public', 'js', 'publicView.js'),
    'utf8'
  );
  const pvCtx = {
    window: {
      PortalApi: { escapeHtml: (s) => String(s ?? '') }
    }
  };
  vm.runInNewContext(pvSrc, pvCtx);
  const verifyHtml = pvCtx.window.PortalPublicView.renderAuthPage('verify', '', 'a@gmail.com');
  assert.equal(verifyHtml.includes('id="verify-otp-form"'), true);
  assert.equal(verifyHtml.includes('id="otp-code"'), true);
  assert.equal(verifyHtml.includes('id="resend-otp-btn"'), true);
});

test('Security hardening: CSP/headers, CSRF origin check, auth rate limiting, and anti-copy arena', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Security headers present and x-powered-by stripped
    const homeRes = await fetch(`${ctx.baseUrl}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-powered-by'), null);
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(homeRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.ok((homeRes.headers.get('content-security-policy') || '').includes("script-src 'self'"));

    // 2. Cross-origin POST blocked with 403
    const csrfRes = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil.example'
      },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'wrong' })
    });
    assert.equal(csrfRes.status, 403);

    // 3. Rate limiter triggers 429 after 30 auth attempts
    let lastStatus = 0;
    for (let i = 0; i < 31; i += 1) {
      const r = await fetch(`${ctx.baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'wrongpassword' })
      });
      lastStatus = r.status;
    }
    assert.equal(lastStatus, 429);

    // 4. Anti-copy arena and watermark rendered without Copy Code button
    const svSrc = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'studentView.js'),
      'utf8'
    );
    assert.equal(svSrc.includes('protected-arena'), true);
    assert.equal(svSrc.includes('arena-watermark'), true);
    assert.equal(svSrc.includes('data-copy-code'), false);

    const appProtectionSrc = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'js', 'app.js'),
      'utf8'
    );
    const cssProtectionSrc = fs.readFileSync(
      path.join(__dirname, '..', 'public', 'css', 'styles.css'),
      'utf8'
    );
    assert.equal(appProtectionSrc.includes('is-screen-shielded'), true);
    assert.equal(appProtectionSrc.includes('printscreen'), true);
    assert.equal(cssProtectionSrc.includes('is-screen-shielded'), true);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Faculty can remove a student while students are blocked with 403', async () => {
  const ctx = await startTestServer();
  try {
    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@tensorschool.org', password: 'Student@123' })
    });
    assert.equal(stuLogin.status, 200);
    const stuCookie = extractCookie(stuLogin);

    // Student cannot delete students (403)
    const stuDel = await fetch(`${ctx.baseUrl}/api/faculty/students/stu02`, {
      method: 'DELETE',
      headers: { Cookie: stuCookie }
    });
    assert.equal(stuDel.status, 403);

    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);

    const facDel = await fetch(`${ctx.baseUrl}/api/faculty/students/stu02`, {
      method: 'DELETE',
      headers: { Cookie: facCookie }
    });
    assert.equal(facDel.status, 200);
    const facDelJson = await facDel.json();
    assert.equal(facDelJson.students.some((s) => s.id === 'stu02'), false);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Multi-cohort support: create cohorts, assign students, independent lecture unlocks, move and delete', async () => {
  const { setMailTransport } = require('../src/mailer');
  const sentEmails = [];
  setMailTransport({
    sendMail: async (payload) => {
      sentEmails.push(payload);
      return { messageId: `mc-${sentEmails.length}` };
    }
  });

  const ctx = await startTestServer();
  try {
    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);

    // Create Batch B
    const createRes = await fetch(`${ctx.baseUrl}/api/faculty/cohorts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ name: 'AI-Camp · Batch B', code: 'BATCH-B' })
    });
    assert.equal(createRes.status, 201);
    const createJson = await createRes.json();
    const batchB = createJson.cohorts.find((c) => c.code === 'BATCH-B');
    assert.ok(batchB, 'Expected Batch B cohort');
    assert.equal(batchB.studentCount, 0);

    // Student registers into Batch B
    const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Batch B Student',
        email: 'batchb@university.edu',
        password: 'StrongPassword123',
        cohortId: batchB.id
      })
    });
    assert.equal(regRes.status, 201);
    const otpCode = String(sentEmails[0].text).match(/\b(\d{6})\b/)[1];
    const verRes = await fetch(`${ctx.baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'batchb@university.edu', code: otpCode })
    });
    assert.equal(verRes.status, 200);
    const verJson = await verRes.json();
    const stuCookie = extractCookie(verRes);

    // Filter faculty roster by Batch B -> only 1 student
    const filterRes = await fetch(`${ctx.baseUrl}/api/faculty/students?cohortId=${encodeURIComponent(batchB.id)}`, {
      headers: { Cookie: facCookie }
    });
    assert.equal(filterRes.status, 200);
    const filterJson = await filterRes.json();
    assert.equal(filterJson.students.length, 1);
    assert.equal(filterJson.students[0].cohortId, batchB.id);

    // Unlock Level 8 ONLY for Batch B via override 'open'
    const lecRes = await fetch(`${ctx.baseUrl}/api/faculty/lectures`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ level: 8, override: 'open', cohortId: batchB.id })
    });
    assert.equal(lecRes.status, 200);

    // Batch B student sees Level 8 unlocked, while Batch A student (stu01) still sees Level 8 locked
    const bLvl8 = await fetch(`${ctx.baseUrl}/api/students/${verJson.user.id}/levels/8`, {
      headers: { Cookie: stuCookie }
    });
    assert.equal((await bLvl8.json()).unlocked, true);

    const stu01Login = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@tensorschool.org', password: 'Student@123' })
    });
    const stu01Cookie = extractCookie(stu01Login);
    const aLvl8 = await fetch(`${ctx.baseUrl}/api/students/stu01/levels/8`, {
      headers: { Cookie: stu01Cookie }
    });
    assert.equal((await aLvl8.json()).unlocked, false);

    // Cannot delete non-empty Batch B
    const delFail = await fetch(`${ctx.baseUrl}/api/faculty/cohorts/${batchB.id}`, {
      method: 'DELETE',
      headers: { Cookie: facCookie }
    });
    assert.equal(delFail.status, 400);

    // Move student to cohort_default, then delete empty Batch B
    const moveRes = await fetch(`${ctx.baseUrl}/api/faculty/students/${verJson.user.id}/cohort`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ cohortId: 'cohort_default' })
    });
    assert.equal(moveRes.status, 200);

    const delOk = await fetch(`${ctx.baseUrl}/api/faculty/cohorts/${batchB.id}`, {
      method: 'DELETE',
      headers: { Cookie: facCookie }
    });
    assert.equal(delOk.status, 200);
  } finally {
    setMailTransport(null);
    await stopTestServer(ctx);
  }
});

test('Netlify adapter: Upstash Redis per-entity atomic pipeline hydrate/flush works cleanly', async () => {
  const storeMod = require('../src/store');
  const netlifyFn = require('../netlify/functions/api');
  assert.equal(typeof netlifyFn.handler, 'function');

  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = 'https://mock-upstash.example';
  process.env.UPSTASH_REDIS_REST_TOKEN = 'mock-token';
  storeMod.resetRemoteCacheForTest();

  const kv = new Map();
  const hashes = new Map();
  const recordedPipelines = [];

  const mockFetch = async (url, opts = {}) => {
    assert.ok(url.endsWith('/pipeline'));
    const cmds = JSON.parse(opts.body);
    recordedPipelines.push(cmds);
    const results = cmds.map((cmd) => {
      const [op, key, field, val] = cmd;
      if (op === 'GET') return { result: kv.get(key) ?? null };
      if (op === 'SET') { kv.set(key, field); return { result: 'OK' }; }
      if (op === 'INCR') {
        const next = (Number(kv.get(key)) || 0) + 1;
        kv.set(key, String(next));
        return { result: next };
      }
      if (op === 'HGET') {
        const h = hashes.get(key);
        return { result: h ? (h.get(field) ?? null) : null };
      }
      if (op === 'HGETALL') {
        const h = hashes.get(key);
        if (!h) return { result: [] };
        const flat = [];
        for (const [k, v] of h.entries()) flat.push(k, v);
        return { result: flat };
      }
      if (op === 'HSET') {
        if (!hashes.has(key)) hashes.set(key, new Map());
        hashes.get(key).set(field, val);
        return { result: 1 };
      }
      if (op === 'HDEL') {
        if (hashes.has(key)) hashes.get(key).delete(field);
        return { result: 1 };
      }
      throw new Error(`Unsupported mock Redis op: ${op}`);
    });
    return {
      ok: true,
      status: 200,
      json: async () => results
    };
  };

  try {
    assert.equal(storeMod.isRemoteStoreConfigured(), true);
    await storeMod.hydrateStoreFromRemote(mockFetch);
    assert.equal(storeMod.readStore(), null);

    storeMod.ensureStore(() => ({
      cohort: { name: 'Test', currentDay: 1, completedLectures: [1], levelOverrides: {} },
      cohorts: [{ id: 'cohort_default', name: 'Test', code: 'A', currentDay: 1, completedLectures: [1], levelOverrides: {} }],
      course: { levels: [], interviewCriteria: [] },
      problems: [{ id: 'p1' }],
      users: [{ id: 'stuA', name: 'A', email: 'a@gmail.com', role: 'student' }],
      students: {
        stuA: { id: 'stuA', name: 'A', email: 'a@gmail.com', problemProgress: {} },
        stuB: { id: 'stuB', name: 'B', email: 'b@gmail.com', problemProgress: {} }
      },
      sessions: {}
    }));
    const flushed = await storeMod.flushStoreToRemote(mockFetch);
    assert.equal(flushed, true);

    // Mutate ONLY stuA and verify flush emits ONLY HSET tb:students stuA (zero overwrite on stuB!)
    recordedPipelines.length = 0;
    storeMod.mutateStore((s) => {
      s.students.stuA.problemProgress.l1_p1 = { status: 'correct' };
    });
    const flushedDiff = await storeMod.flushStoreToRemote(mockFetch);
    assert.equal(flushedDiff, true);
    assert.equal(recordedPipelines.length, 1);
    assert.equal(recordedPipelines[0].length, 1);
    assert.equal(recordedPipelines[0][0][0], 'HSET');
    assert.equal(recordedPipelines[0][0][1], 'tb:students');
    assert.equal(recordedPipelines[0][0][2], 'stuA');

    storeMod.resetRemoteCacheForTest();
    const rehydrated = await storeMod.hydrateStoreFromRemote(mockFetch);
    assert.equal(rehydrated.cohort.name, 'Test');
    assert.equal(rehydrated.students.stuA.problemProgress.l1_p1.status, 'correct');
    assert.equal(rehydrated.students.stuB.name, 'B');

    // Warm student-scoped hydration skips tb:meta and fetches only stuA
    recordedPipelines.length = 0;
    const stuScoped = await storeMod.hydrateStoreFromRemote(mockFetch, { scope: 'student', studentId: 'stuA' });
    assert.equal(stuScoped.students.stuA.problemProgress.l1_p1.status, 'correct');
    assert.equal(stuScoped.students.stuB, undefined);
    assert.equal(recordedPipelines[0].some((c) => c[0] === 'GET' && c[1] === 'tb:meta'), false);

    // Cold-start auth-scoped hydration: ensureStore must NOT wipe existing students,
    // and newly registered users MUST flush to tb:users and tb:students.
    storeMod.resetRemoteCacheForTest();
    await storeMod.hydrateStoreFromRemote(mockFetch, { scope: 'auth' });
    storeMod.ensureStore(() => ({
      cohort: { name: 'Test', currentDay: 1, completedLectures: [1], levelOverrides: {} },
      cohorts: [{ id: 'cohort_default', name: 'Test', code: 'A', currentDay: 1, completedLectures: [1], levelOverrides: {} }],
      course: { levels: [], interviewCriteria: [] },
      problems: [],
      users: [],
      students: {},
      sessions: {}
    }));
    recordedPipelines.length = 0;
    const authColdFlushed = await storeMod.flushStoreToRemote(mockFetch);
    assert.equal(authColdFlushed, false, 'ensureStore in auth scope must not mark blank student records dirty');
    assert.deepEqual(storeMod.readStore().students, {});

    storeMod.mutateStore((s) => {
      s.users.push({
        id: 'stuC',
        name: 'C',
        email: 'c@university.edu',
        role: 'student',
        emailVerified: false
      });
      s.students.stuC = storeMod.createBlankStudentRecord({ id: 'stuC', name: 'C', email: 'c@university.edu' });
    });
    const authRegFlushed = await storeMod.flushStoreToRemote(mockFetch);
    assert.equal(authRegFlushed, true);
    assert.equal(
      recordedPipelines.some((cmds) => cmds.some((c) => c[0] === 'HSET' && c[1] === 'tb:users' && c[2] === 'stuC')),
      true,
      'auth scope must flush newly registered user to tb:users'
    );
    assert.equal(
      recordedPipelines.some((cmds) => cmds.some((c) => c[0] === 'HSET' && c[1] === 'tb:students' && c[2] === 'stuC')),
      true,
      'auth scope must flush newly registered student to tb:students'
    );

    // Rehydrate and verify stuB progress is intact and stuC persists & can verify email in auth scope
    storeMod.resetRemoteCacheForTest();
    await storeMod.hydrateStoreFromRemote(mockFetch, { scope: 'auth' });
    const pendingC = storeMod.readStore().users.find((u) => u.id === 'stuC');
    assert.ok(pendingC, 'stuC must persist in tb:users after registration');
    assert.equal(pendingC.emailVerified, false);

    storeMod.mutateStore((s) => {
      const target = s.users.find((u) => u.id === 'stuC');
      target.emailVerified = true;
    });
    await storeMod.flushStoreToRemote(mockFetch);

    storeMod.resetRemoteCacheForTest();
    const fullAfterAuth = await storeMod.hydrateStoreFromRemote(mockFetch);
    assert.equal(fullAfterAuth.users.find((u) => u.id === 'stuC').emailVerified, true);
    assert.equal(fullAfterAuth.students.stuA.problemProgress.l1_p1.status, 'correct');
    assert.equal(fullAfterAuth.students.stuB.name, 'B');
  } finally {
    storeMod.resetRemoteCacheForTest();
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  }
});

test('hasValidMxRecord accepts MX-only student domains without A records and rejects nonexistent/null-MX domains', async () => {
  const { hasValidMxRecord } = require('../src/auth');
  const prevSkip = process.env.SKIP_MX_CHECK;
  delete process.env.SKIP_MX_CHECK;

  try {
    // Domain with MX records but no A/AAAA record (common for university student subdomains)
    const mxOnlyValid = await hasValidMxRecord('student@vitstudent.ac.in', {
      resolveMx: async () => [{ exchange: 'aspmx.l.google.com', priority: 1 }],
      lookup: async () => {
        const err = new Error('ENODATA');
        err.code = 'ENODATA';
        throw err;
      }
    });
    assert.equal(mxOnlyValid, true);

    // Domain with no MX (ENODATA) but valid A record fallback
    const aFallbackValid = await hasValidMxRecord('student@campus.edu', {
      resolveMx: async () => {
        const err = new Error('ENODATA');
        err.code = 'ENODATA';
        throw err;
      },
      lookup: async () => ({ address: '93.184.216.34', family: 4 })
    });
    assert.equal(aFallbackValid, true);

    // Nonexistent domain (ENOTFOUND)
    const missingDomain = await hasValidMxRecord('student@does-not-exist-xyz123.edu', {
      resolveMx: async () => {
        const err = new Error('ENOTFOUND');
        err.code = 'ENOTFOUND';
        throw err;
      },
      lookup: async () => {
        const err = new Error('ENOTFOUND');
        err.code = 'ENOTFOUND';
        throw err;
      }
    });
    assert.equal(missingDomain, false);

    // RFC 7505 Null MX (exchange '.')
    const nullMx = await hasValidMxRecord('student@no-mail.org', {
      resolveMx: async () => [{ exchange: '.', priority: 0 }],
      lookup: async () => ({ address: '93.184.216.34', family: 4 })
    });
    assert.equal(nullMx, false);

    // Transient DNS timeout should not block valid student registration
    const transientTimeout = await hasValidMxRecord('student@slow-dns.edu', {
      resolveMx: async () => {
        const err = new Error('ETIMEOUT');
        err.code = 'ETIMEOUT';
        throw err;
      },
      lookup: async () => {
        const err = new Error('ETIMEOUT');
        err.code = 'ETIMEOUT';
        throw err;
      }
    });
    assert.equal(transientTimeout, true);
  } finally {
    if (prevSkip !== undefined) process.env.SKIP_MX_CHECK = prevSkip;
    else delete process.env.SKIP_MX_CHECK;
  }
});

test('Student dashboard hides Behind/Needs support pace badges while faculty retains status and student selection access', async () => {
  const studentViewCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'studentView.js'), 'utf8');
  const facultyViewCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'facultyView.js'), 'utf8');
  const appCode = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'app.js'), 'utf8');

  const viewSandbox = {
    window: {
      PortalApi: {
        escapeHtml: (s) => String(s ?? ''),
        statusBadgeHtml: (s) => `<span>${String(s ?? '')}</span>`,
        difficultyBadgeHtml: (d) => `<span>${String(d ?? '')}</span>`
      },
      PortalCharts: { renderProblemsPerLevelChart: () => '<svg></svg>' }
    }
  };
  vm.runInNewContext(studentViewCode, viewSandbox);
  vm.runInNewContext(facultyViewCode, viewSandbox);

  const ctx = await startTestServer();
  try {
    const courseJson = await (await fetch(`${ctx.baseUrl}/api/course`)).json();

    // Student stu04 has 'Behind' progress status in seed data, but student dashboard must hide pace badges
    const stu04Login = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student04@tensorschool.org', password: 'Student@123' })
    });
    assert.equal(stu04Login.status, 200);
    const stu04Cookie = extractCookie(stu04Login);
    const stu04Json = await (
      await fetch(`${ctx.baseUrl}/api/students/stu04`, { headers: { Cookie: stu04Cookie } })
    ).json();
    assert.equal(stu04Json.progress.status, 'Behind');
    assert.equal(stu04Json.student.interview.criteria, undefined);

    const stu04Html = viewSandbox.window.PortalStudentView.renderStudentDashboard(stu04Json, courseJson);
    assert.equal(stu04Html.includes('Behind'), false);
    assert.equal(stu04Html.includes('Needs support'), false);
    assert.equal(stu04Html.includes('On track'), false);

    // Student cannot call faculty selection endpoints (403)
    const stuSelBlocked = await fetch(`${ctx.baseUrl}/api/faculty/students/stu01/selection`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: stu04Cookie },
      body: JSON.stringify({ result: 'Pass recommended' })
    });
    assert.equal(stuSelBlocked.status, 403);

    const stuBulkBlocked = await fetch(`${ctx.baseUrl}/api/faculty/students/selection`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: stu04Cookie },
      body: JSON.stringify({ studentIds: ['stu01'], result: 'Pass recommended' })
    });
    assert.equal(stuBulkBlocked.status, 403);

    // Faculty retains Behind / Needs support visibility AND student selection controls
    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);

    const singleSelRes = await fetch(`${ctx.baseUrl}/api/faculty/students/stu01/selection`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ result: 'Pass recommended' })
    });
    assert.equal(singleSelRes.status, 200);
    const singleSelJson = await singleSelRes.json();
    assert.equal(singleSelJson.students.find((s) => s.id === 'stu01').interview.result, 'Pass recommended');

    const bulkSelRes = await fetch(`${ctx.baseUrl}/api/faculty/students/selection`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ studentIds: ['stu03', 'stu04'], result: 'Further review' })
    });
    assert.equal(bulkSelRes.status, 200);
    const bulkSelJson = await bulkSelRes.json();
    assert.equal(bulkSelJson.updatedCount, 2);
    assert.equal(bulkSelJson.students.find((s) => s.id === 'stu03').interview.result, 'Further review');
    assert.equal(bulkSelJson.students.find((s) => s.id === 'stu04').interview.result, 'Further review');

    // Student sees selection outcome on their dashboard while private faculty criteria remain hidden
    const stu04After = await (
      await fetch(`${ctx.baseUrl}/api/students/stu04`, { headers: { Cookie: stu04Cookie } })
    ).json();
    assert.equal(stu04After.student.interview.result, 'Further review');
    assert.equal(stu04After.student.interview.criteria, undefined);

    const stu01SelectedPayload = {
      ...stu04After,
      student: { ...stu04After.student, interview: { status: 'Not scheduled', date: '', result: 'Pass recommended' } }
    };
    const stu01SelectedHtml = viewSandbox.window.PortalStudentView.renderStudentDashboard(
      stu01SelectedPayload,
      courseJson
    );
    assert.equal(stu01SelectedHtml.includes('Selected'), true);
    assert.equal(stu01SelectedHtml.includes('Behind'), false);

    const facHtml = viewSandbox.window.PortalFacultyView.renderFacultyDashboard(
      bulkSelJson,
      courseJson,
      {},
      { id: 'fac01', name: 'Bandale Aditya', email: 'bandaleaditya04567@gmail.com', role: 'faculty', isPrimaryTeacher: true },
      [],
      ['stu01']
    );
    assert.equal(facHtml.includes('Behind'), true);
    assert.equal(facHtml.includes('Needs support'), true);
    assert.equal(facHtml.includes('data-student-selection="stu01"'), true);
    assert.equal(facHtml.includes('id="bulk-selection-apply"'), true);
    assert.equal(facHtml.includes('id="faculty-selection-filter"'), true);

    // Faculty student detail page includes dedicated Selected / Not Selected section
    const stu01FacDetail = await (
      await fetch(`${ctx.baseUrl}/api/students/stu01`, { headers: { Cookie: facCookie } })
    ).json();
    const detailHtml = viewSandbox.window.PortalFacultyView.renderFacultyStudentDetail(
      stu01FacDetail,
      courseJson,
      {}
    );
    assert.equal(detailHtml.includes('Student Selection (Selected / Not Selected)'), true);
    assert.equal(detailHtml.includes('data-detail-selection="Pass recommended"'), true);
    assert.equal(detailHtml.includes('data-detail-selection="Not selected"'), true);

    // Ensure interview form bindings and lecture toggle attribute in app.js match facultyView.js
    assert.equal(appCode.includes("getElementById('int-status')"), true);
    assert.equal(appCode.includes("getElementById('int-date')"), true);
    assert.equal(appCode.includes("getElementById('int-result')"), true);
    assert.equal(appCode.includes('crit_rating_${c.key}'), true);
    assert.equal(appCode.includes('crit_note_${c.key}'), true);
    assert.equal(appCode.includes("getAttribute('data-delivered')"), true);
    assert.equal(appCode.includes('data-lecture-state'), false);

    // Lecture status toggles cleanly between Delivered (true) and Mark Delivered (false)
    const undeliverRes = await fetch(`${ctx.baseUrl}/api/faculty/lectures`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ level: 6, lectureCompleted: false })
    });
    assert.equal(undeliverRes.status, 200);
    const undeliverJson = await undeliverRes.json();
    assert.equal(undeliverJson.cohort.completedLectures.includes(6), false);

    const redeliverRes = await fetch(`${ctx.baseUrl}/api/faculty/lectures`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ level: 6, lectureCompleted: true })
    });
    assert.equal(redeliverRes.status, 200);
    const redeliverJson = await redeliverRes.json();
    assert.equal(redeliverJson.cohort.completedLectures.includes(6), true);
  } finally {
    await stopTestServer(ctx);
  }
});

test('Faculty actions send student reminder emails on level unlock, interview schedule, and selection', async () => {
  const { setMailTransport } = require('../src/mailer');
  const sentEmails = [];
  setMailTransport({
    sendMail: async (payload) => {
      sentEmails.push(payload);
      return { messageId: `notify-${sentEmails.length}` };
    }
  });

  const ctx = await startTestServer();
  try {
    // Register & verify a real student
    const regRes = await fetch(`${ctx.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Mitra Student',
        email: 'mitra.notify@gmail.com',
        password: 'StrongPassword123'
      })
    });
    assert.equal(regRes.status, 201);
    const otpCode = String(sentEmails[0].text).match(/\b(\d{6})\b/)[1];
    const verRes = await fetch(`${ctx.baseUrl}/api/auth/verify-otp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'mitra.notify@gmail.com', code: otpCode })
    });
    assert.equal(verRes.status, 200);
    const verJson = await verRes.json();
    const stuId = verJson.user.id;

    const facLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'bandaleaditya04567@gmail.com', password: 'Faculty@123' })
    });
    assert.equal(facLogin.status, 200);
    const facCookie = extractCookie(facLogin);

    // 1. Unlock Level 7 -> sends reminder email ONLY to real verified student (skips @tensorschool.org)
    sentEmails.length = 0;
    const lecRes = await fetch(`${ctx.baseUrl}/api/faculty/lectures`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ level: 7, lectureCompleted: true })
    });
    assert.equal(lecRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'mitra.notify@gmail.com');
    assert.equal(sentEmails[0].subject.includes('Level 7 Unlocked'), true);

    // 2. Schedule interview -> sends interview scheduled email
    sentEmails.length = 0;
    const intRes = await fetch(`${ctx.baseUrl}/api/faculty/students/${stuId}/interview`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({
        status: 'Scheduled',
        date: '2026-12-20',
        result: '',
        criteria: {
          cppFundamentals: { rating: 'Developing', note: '' },
          logicalThinking: { rating: 'Developing', note: '' },
          conceptUnderstanding: { rating: 'Developing', note: '' },
          programExplanation: { rating: 'Developing', note: '' },
          learningAttitude: { rating: 'Developing', note: '' }
        }
      })
    });
    assert.equal(intRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'mitra.notify@gmail.com');
    assert.equal(sentEmails[0].subject.includes('Personal Interview Scheduled'), true);
    assert.equal(sentEmails[0].text.includes('2026-12-20'), true);

    // 3. Mark Selected -> sends selection notification email
    sentEmails.length = 0;
    const selRes = await fetch(`${ctx.baseUrl}/api/faculty/students/${stuId}/selection`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({ result: 'Pass recommended' })
    });
    assert.equal(selRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].to, 'mitra.notify@gmail.com');
    assert.equal(sentEmails[0].subject.includes('Selected'), true);

    // 4. Unlock all levels -> sends 1 summary email
    sentEmails.length = 0;
    const allRes = await fetch(`${ctx.baseUrl}/api/faculty/lectures/unlock-all`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Cookie: facCookie },
      body: JSON.stringify({})
    });
    assert.equal(allRes.status, 200);
    assert.equal(sentEmails.length, 1);
    assert.equal(sentEmails[0].subject.includes('All 10 C++ Quest Levels Unlocked'), true);
  } finally {
    setMailTransport(null);
    await stopTestServer(ctx);
  }
});
