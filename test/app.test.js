const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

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

test('Course has 10 levels with 5 problems each: exactly 2 Easy, 2 Medium, 1 Difficult per level', () => {
  assert.equal(COURSE_DATA.levels.length, 10);
  assert.equal(PROBLEMS.length, 50);

  for (let lvl = 1; lvl <= 10; lvl += 1) {
    const probs = PROBLEMS.filter((p) => p.level === lvl);
    assert.equal(probs.length, 5, `Level ${lvl} must have 5 problems`);
    const easy = probs.filter((p) => p.difficulty === 'Easy').length;
    const mid = probs.filter((p) => p.difficulty === 'Medium').length;
    const diff = probs.filter((p) => p.difficulty === 'Difficult').length;
    assert.equal(easy, 2, `Level ${lvl} must have 2 Easy problems`);
    assert.equal(mid, 2, `Level ${lvl} must have 2 Medium problems`);
    assert.equal(diff, 1, `Level ${lvl} must have 1 Difficult problem`);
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

  // Solve all problems in Levels 1..6 (30) first try + 3 learning outcomes => 33/56 = 59%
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
  assert.equal(resMid.solvedProblems, 30);
  assert.equal(resMid.progressPct, 59);
  assert.equal(resMid.xp, 900); // 30 * (20 + 10)
  assert.equal(resMid.stars, 18); // 6 * 3
  assert.equal(resMid.tasksDoneThisWeek, 5); // Level 6 is in Week 2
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

    // Bad login -> 401
    const badLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@demo.local', password: 'WrongPassword!' })
    });
    assert.equal(badLogin.status, 401);

    // Student01 logs in
    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@demo.local', password: 'Student@123' })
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
    assert.equal(lvl6Json.problems.length, 5);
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
    assert.equal(sub5Json.levelCompletedNow, true);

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
      body: JSON.stringify({ email: 'faculty@demo.local', password: 'Faculty@123' })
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

  const ctx = await startTestServer();
  try {
    // Student self-registration creates real account & initializes 0% progress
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
    assert.equal(regJson.user.role, 'student');
    const regCookie = extractCookie(regRes);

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

    const questMapRes = await fetch(`${ctx.baseUrl}/api/students/${regJson.user.id}`, {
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
    await stopTestServer(ctx);
  }
});

test('Level view omits Classroom Schedule card, spans checklist full width, and submits Level 3 answers', async () => {
  const ctx = await startTestServer();
  try {
    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student04@demo.local', password: 'Student@123' })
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
    assert.equal(lvl3Json.problems.length, 5);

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
    assert.equal(html.includes('data-copy-code'), true);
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
    assert.equal(homeHtml.includes('Student Support &amp; Faculty Contact'), false);
    assert.equal(homeHtml.includes('<th>Duration</th>'), false);
    assert.equal(homeHtml.includes('#15 competitive programming'), true);
    assert.equal(homeHtml.includes('Hyderabad and Bengaluru'), true);
    assert.equal(loginHtml.includes('bandaleaditya04567@gmail.com'), true);
    assert.equal(loginHtml.includes('7569939909'), true);

    const stuLogin = await fetch(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'student01@demo.local', password: 'Student@123' })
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
