const express = require('express');
const { readStore, mutateStore, getOrCreateStudentRecord, getProblemsFromStore, getCohortsFromStore, getStudentCohort } = require('../store');
const {
  isMailerConfigured,
  sendRegistrationEmail,
  sendLevelUnlockedEmail,
  sendInterviewScheduledEmail,
  sendSelectionResultEmail
} = require('../mailer');
const { requireAuth, requireRole, hashPassword, isPrimaryTeacher, isValidRealEmail, hasValidMxRecord } = require('../auth');
const { calculateStudentProgress, formatTimestamp } = require('../progress');
const { INTERVIEW_CRITERIA } = require('../seed');

const router = express.Router();

const VALID_INTERVIEW_STATUSES = ['Not scheduled', 'Scheduled', 'Completed'];
const VALID_INTERVIEW_RESULTS = ['', 'Pass recommended', 'Further review', 'Not selected'];
const VALID_CRITERION_RATINGS = ['Strong', 'Developing', 'Needs support'];
const VALID_OVERRIDES = ['auto', 'open', 'locked'];

function escapeCsvCell(val) {
  let str = val == null ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function ensureCohortsArray(store) {
  if (!Array.isArray(store.cohorts) || store.cohorts.length === 0) {
    store.cohorts = JSON.parse(JSON.stringify(getCohortsFromStore(store)));
  }
  return store.cohorts;
}

function findCohortInStore(store, cohortId) {
  const cohorts = ensureCohortsArray(store);
  if (cohortId && cohortId !== 'all') {
    const found = cohorts.find((c) => c.id === cohortId);
    if (found) return found;
  }
  return cohorts[0];
}

function syncLegacyCohortMirror(store) {
  const cohorts = ensureCohortsArray(store);
  if (cohorts[0]) {
    store.cohort = {
      name: cohorts[0].name,
      currentDay: cohorts[0].currentDay,
      completedLectures: [...(cohorts[0].completedLectures || [])],
      levelOverrides: { ...(cohorts[0].levelOverrides || {}) }
    };
  }
}

function buildCohortRows(store, filterCohortId = '') {
  for (const user of store.users || []) {
    if (user.role === 'student') {
      getOrCreateStudentRecord(store, user.id, false);
    }
  }
  const cohorts = getCohortsFromStore(store);
  const activeProblems = getProblemsFromStore(store);
  const levelsMeta = (store.course && Array.isArray(store.course.levels)) ? store.course.levels : [];
  const levelTotals = new Map();
  for (const l of levelsMeta) {
    const countForLvl = activeProblems.filter((p) => p.level === l.level).length || 6;
    levelTotals.set(l.level, { level: l.level, title: l.title, completedStudents: 0, totalSolved: 0, totalPerLevel: countForLvl });
  }

  const countsByCohort = new Map();
  for (const c of cohorts) countsByCohort.set(c.id, 0);

  const allRows = Object.values(store.students || {}).map((stu) => {
    const stuCohort = getStudentCohort(store, stu);
    countsByCohort.set(stuCohort.id, (countsByCohort.get(stuCohort.id) || 0) + 1);
    const progress = calculateStudentProgress(stu, store.course, stuCohort, activeProblems);
    return {
      id: stu.id,
      name: stu.name,
      email: stu.email,
      cohortId: stuCohort.id,
      cohortName: stuCohort.name,
      cohortCode: stuCohort.code || '',
      levelsForAnalytics: progress.levels || [],
      progressPct: progress.progressPct,
      solvedProblems: progress.solvedProblems,
      totalProblems: progress.totalProblems,
      outcomesCompleted: progress.outcomesCompleted,
      totalOutcomes: progress.totalOutcomes,
      completedLevelsCount: progress.completedLevelsCount,
      xp: progress.xp,
      stars: progress.stars,
      maxStars: progress.maxStars,
      badgesCount: progress.badges.length,
      streak: progress.streak,
      tasksDoneThisWeek: progress.tasksDoneThisWeek,
      attendancePct: progress.attendancePct,
      attendancePresent: progress.attendancePresent,
      attendanceTotalDays: progress.attendanceTotalDays,
      lastActivity: stu.lastActivity,
      status: progress.status,
      attendance: stu.attendance,
      interview: stu.interview,
      commentsCount: (stu.facultyComments || []).length
    };
  });

  const normalizedFilter = filterCohortId && filterCohortId !== 'all' ? filterCohortId : 'all';
  const list = (normalizedFilter === 'all'
    ? allRows
    : allRows.filter((r) => r.cohortId === normalizedFilter)
  ).map((row) => {
    for (const lvl of row.levelsForAnalytics) {
      const entry = levelTotals.get(lvl.level);
      if (entry) {
        entry.totalSolved += lvl.done || 0;
        if (lvl.complete) entry.completedStudents += 1;
      }
    }
    const { levelsForAnalytics: _ignored, ...cleanRow } = row;
    return cleanRow;
  });

  const totalStudents = list.length;
  const avgProgress = totalStudents
    ? Math.round(list.reduce((s, r) => s + r.progressPct, 0) / totalStudents)
    : 0;
  const avgAttendance = totalStudents
    ? Math.round(list.reduce((s, r) => s + r.attendancePct, 0) / totalStudents)
    : 0;
  const avgXp = totalStudents
    ? Math.round(list.reduce((s, r) => s + r.xp, 0) / totalStudents)
    : 0;
  const avgStars = totalStudents
    ? Number((list.reduce((s, r) => s + r.stars, 0) / totalStudents).toFixed(1))
    : 0;
  const totalProblemsSolved = list.reduce((s, r) => s + r.solvedProblems, 0);
  const needingSupport = list.filter((r) => r.status !== 'On track').length;
  const levelStats = Array.from(levelTotals.values()).map((entry) => ({
    level: entry.level,
    title: entry.title,
    completedStudents: entry.completedStudents,
    avgSolved: totalStudents ? Number((entry.totalSolved / totalStudents).toFixed(1)) : 0,
    totalPerLevel: entry.totalPerLevel
  }));

  const selectedCohortObj =
    (normalizedFilter !== 'all' && cohorts.find((c) => c.id === normalizedFilter)) || cohorts[0] || store.cohort;

  return {
    cohort: selectedCohortObj,
    selectedCohortId: normalizedFilter,
    cohorts: cohorts.map((c) => ({
      ...c,
      studentCount: countsByCohort.get(c.id) || 0
    })),
    summary: {
      totalStudents,
      avgProgress,
      avgAttendance,
      avgXp,
      avgStars,
      totalProblemsSolved,
      needingSupport,
      levelStats
    },
    students: list
  };
}

router.use(requireAuth, requireRole('faculty'));

router.get('/students', (req, res) => {
  const store = readStore();
  const cohortFilter = typeof req.query.cohortId === 'string' ? req.query.cohortId.trim() : '';
  const payload = buildCohortRows(store, cohortFilter);

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const selectionFilter = typeof req.query.selection === 'string' ? req.query.selection.trim() : '';

  let filtered = payload.students;
  if (search) {
    filtered = filtered.filter(
      (s) => s.name.toLowerCase().includes(search) || s.email.toLowerCase().includes(search)
    );
  }
  if (statusFilter && ['On track', 'Needs support', 'Behind'].includes(statusFilter)) {
    filtered = filtered.filter((s) => s.status === statusFilter);
  }
  if (selectionFilter === 'pending') {
    filtered = filtered.filter((s) => !s.interview || !s.interview.result);
  } else if (selectionFilter && VALID_INTERVIEW_RESULTS.includes(selectionFilter)) {
    filtered = filtered.filter((s) => ((s.interview && s.interview.result) || '') === selectionFilter);
  }

  return res.json({
    cohort: payload.cohort,
    selectedCohortId: payload.selectedCohortId,
    cohorts: payload.cohorts,
    summary: payload.summary,
    students: filtered
  });
});

router.get('/students/export.csv', (req, res) => {
  const store = readStore();
  const cohortFilter = typeof req.query.cohortId === 'string' ? req.query.cohortId.trim() : '';
  const payload = buildCohortRows(store, cohortFilter);
  const header = [
    'Name',
    'Email',
    'Cohort',
    'Levels Complete',
    'Problems Solved',
    'XP',
    'Stars',
    'Progress %',
    'This Week Problems',
    'Attendance %',
    'Last Activity',
    'Status',
    'Interview Status',
    'Interview Date',
    'Interview Result'
  ];

  const lines = [header.map(escapeCsvCell).join(',')];
  for (const s of payload.students) {
    lines.push(
      [
        s.name,
        s.email,
        s.cohortName || '',
        `${s.completedLevelsCount}/10`,
        `${s.solvedProblems}/${s.totalProblems}`,
        s.xp,
        s.stars,
        `${s.progressPct}%`,
        s.tasksDoneThisWeek,
        `${s.attendancePct}%`,
        s.lastActivity,
        s.status,
        s.interview.status,
        s.interview.date || '',
        s.interview.result || ''
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="tensor-bridge-class-report.csv"');
  return res.send(lines.join('\n'));
});

router.put('/attendance', (req, res) => {
  const { day, records, markLectureCompleted } = req.body || {};
  const dayNum = Number(day);
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 10) {
    return res.status(400).json({ error: 'Day/Level must be an integer between 1 and 10.' });
  }
  if (!records || typeof records !== 'object' || Array.isArray(records)) {
    return res.status(400).json({ error: 'Attendance records object is required.' });
  }

  const entries = Object.entries(records);
  if (entries.length === 0) {
    return res.status(400).json({ error: 'Provide at least one student attendance entry.' });
  }

  const preStore = readStore();
  for (const [studentId, status] of entries) {
    if (!preStore.students[studentId]) {
      return res.status(400).json({ error: `Unknown student ID "${studentId}".` });
    }
    if (status !== 'present' && status !== 'absent') {
      return res.status(400).json({ error: `Attendance status must be "present" or "absent" (got "${status}").` });
    }
  }

  const { data } = mutateStore((store) => {
    for (const [studentId, status] of entries) {
      const stu = store.students[studentId];
      if (!stu.attendance) stu.attendance = {};
      stu.attendance[String(dayNum)] = status;
    }
    if (markLectureCompleted === true) {
      const set = new Set(store.cohort.completedLectures || []);
      set.add(dayNum);
      store.cohort.completedLectures = Array.from(set).sort((a, b) => a - b);
      if (dayNum > store.cohort.currentDay) {
        store.cohort.currentDay = dayNum;
      }
    }
  });

  return res.json(buildCohortRows(data));
});

function isNotifiableStudent(user) {
  return Boolean(
    user &&
      user.role === 'student' &&
      user.emailVerified !== false &&
      typeof user.email === 'string' &&
      user.email.trim() &&
      !user.email.trim().toLowerCase().endsWith('@tensorschool.org')
  );
}

async function notifyCohortLevelUnlock(store, targetCohort, { level = 1, levelTitle = '', allUnlocked = false } = {}) {
  if (!isMailerConfigured() || !targetCohort) return;
  const recipients = (store.users || []).filter(
    (u) => isNotifiableStudent(u) && getStudentCohort(store, u).id === targetCohort.id
  );
  if (recipients.length === 0) return;

  await Promise.allSettled(
    recipients.map((u) =>
      sendLevelUnlockedEmail({
        to: u.email,
        name: u.name,
        level,
        levelTitle,
        allUnlocked,
        cohortName: targetCohort.name || ''
      }).catch((err) => {
        console.error('Level unlock email failed:', err && err.message ? err.message : err);
      })
    )
  );
}

router.put('/lectures', async (req, res) => {
  const { level, lectureCompleted, override, cohortId } = req.body || {};
  const lvlNum = Number(level);
  if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10) {
    return res.status(400).json({ error: 'Level must be an integer from 1 to 10.' });
  }
  if (lectureCompleted !== undefined && typeof lectureCompleted !== 'boolean') {
    return res.status(400).json({ error: 'lectureCompleted must be true or false.' });
  }
  if (override !== undefined && !VALID_OVERRIDES.includes(override)) {
    return res.status(400).json({ error: 'Override must be auto, open, or locked.' });
  }

  let shouldNotifyUnlock = false;
  let resolvedCohort = null;
  let levelTitle = '';

  const { data } = mutateStore((store) => {
    const targetCohort = findCohortInStore(store, cohortId);
    if (!targetCohort.completedLectures) targetCohort.completedLectures = [];
    const wasDelivered = targetCohort.completedLectures.includes(lvlNum);
    const prevOverride = (targetCohort.levelOverrides && targetCohort.levelOverrides[String(lvlNum)]) || 'auto';

    const set = new Set(targetCohort.completedLectures);
    if (lectureCompleted === true) set.add(lvlNum);
    else if (lectureCompleted === false) set.delete(lvlNum);
    targetCohort.completedLectures = Array.from(set).sort((a, b) => a - b);

    targetCohort.currentDay =
      targetCohort.completedLectures.length > 0 ? Math.max(...targetCohort.completedLectures) : 1;

    if (!targetCohort.levelOverrides) targetCohort.levelOverrides = {};
    if (override === 'auto') {
      delete targetCohort.levelOverrides[String(lvlNum)];
    } else if (override) {
      targetCohort.levelOverrides[String(lvlNum)] = override;
    }
    syncLegacyCohortMirror(store);

    const newlyDelivered = lectureCompleted === true && !wasDelivered;
    const newlyOpened = override === 'open' && prevOverride !== 'open';
    shouldNotifyUnlock = newlyDelivered || newlyOpened;
    resolvedCohort = targetCohort;
    const lvlMeta = (store.course && Array.isArray(store.course.levels) ? store.course.levels : []).find(
      (l) => l.level === lvlNum
    );
    levelTitle = (lvlMeta && lvlMeta.title) || '';
  });

  if (shouldNotifyUnlock) {
    await notifyCohortLevelUnlock(data, resolvedCohort, { level: lvlNum, levelTitle });
  }

  return res.json(buildCohortRows(data, cohortId));
});

router.put('/lectures/unlock-all', async (req, res) => {
  const { cohortId } = req.body || {};
  let shouldNotifyAll = false;
  let resolvedCohort = null;

  const { data } = mutateStore((store) => {
    const targetCohort = findCohortInStore(store, cohortId);
    const prevDeliveredCount = Array.isArray(targetCohort.completedLectures)
      ? targetCohort.completedLectures.length
      : 0;
    const prevOverrides = targetCohort.levelOverrides || {};
    const alreadyAllOpen =
      prevDeliveredCount >= 10 && [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every((l) => prevOverrides[String(l)] === 'open');

    targetCohort.completedLectures = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    targetCohort.currentDay = 10;
    targetCohort.levelOverrides = {};
    for (let lvl = 1; lvl <= 10; lvl += 1) {
      targetCohort.levelOverrides[String(lvl)] = 'open';
    }
    syncLegacyCohortMirror(store);

    shouldNotifyAll = !alreadyAllOpen;
    resolvedCohort = targetCohort;
  });

  if (shouldNotifyAll) {
    await notifyCohortLevelUnlock(data, resolvedCohort, { allUnlocked: true });
  }

  return res.json(buildCohortRows(data, cohortId));
});

router.post('/students/:id/comments', (req, res) => {
  const { text } = req.body || {};
  if (typeof text !== 'string' || text.trim().length < 2) {
    return res.status(400).json({ error: 'Comment must be at least 2 characters long.' });
  }
  if (text.trim().length > 500) {
    return res.status(400).json({ error: 'Comment cannot exceed 500 characters.' });
  }

  const preStore = readStore();
  if (!preStore.students[req.params.id]) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const commentObj = {
    id: `cm_${Date.now()}`,
    author: req.user.name,
    text: text.trim(),
    createdAt: formatTimestamp().slice(0, 10)
  };

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (!stu.facultyComments) stu.facultyComments = [];
    stu.facultyComments.unshift(commentObj);
  });

  return res.status(201).json({
    comment: commentObj,
    facultyComments: data.students[req.params.id].facultyComments
  });
});

router.put('/students/:id/interview', async (req, res) => {
  const { status, date, result, criteria } = req.body || {};
  if (!VALID_INTERVIEW_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Interview status must be Not scheduled, Scheduled, or Completed.' });
  }

  const dateStr = typeof date === 'string' ? date.trim() : '';
  if (dateStr && !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return res.status(400).json({ error: 'Interview date must use YYYY-MM-DD format.' });
  }
  if (status === 'Scheduled' && !dateStr) {
    return res.status(400).json({ error: 'Please select an interview date when scheduling an interview.' });
  }

  const resultStr = typeof result === 'string' ? result.trim() : '';
  if (!VALID_INTERVIEW_RESULTS.includes(resultStr)) {
    return res.status(400).json({ error: 'Invalid interview result value.' });
  }

  if (!criteria || typeof criteria !== 'object') {
    return res.status(400).json({ error: 'Interview criteria evaluation object is required.' });
  }

  const sanitizedCriteria = {};
  for (const item of INTERVIEW_CRITERIA) {
    const entry = criteria[item.key];
    if (!entry || !VALID_CRITERION_RATINGS.includes(entry.rating)) {
      return res.status(400).json({
        error: `Select a valid rating (Strong, Developing, or Needs support) for "${item.label}".`
      });
    }
    const note = typeof entry.note === 'string' ? entry.note.trim() : '';
    if (note.length > 500) {
      return res.status(400).json({ error: `Note for "${item.label}" cannot exceed 500 characters.` });
    }
    sanitizedCriteria[item.key] = { rating: entry.rating, note };
  }

  const preStore = readStore();
  if (!preStore.students[req.params.id]) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const prevInterview = preStore.students[req.params.id].interview || {};
  const prevStatus = prevInterview.status || 'Not scheduled';
  const prevDate = prevInterview.date || '';
  const prevResult = prevInterview.result || '';

  const updatedInterview = {
    status,
    date: dateStr,
    result: resultStr,
    criteria: sanitizedCriteria
  };

  const { data } = mutateStore((store) => {
    store.students[req.params.id].interview = updatedInterview;
  });

  if (isMailerConfigured()) {
    const user = (data.users || []).find((u) => u.id === req.params.id);
    if (isNotifiableStudent(user)) {
      const mailTasks = [];
      if (status === 'Scheduled' && (prevStatus !== 'Scheduled' || prevDate !== dateStr)) {
        mailTasks.push(
          sendInterviewScheduledEmail({ to: user.email, name: user.name, status, date: dateStr }).catch((err) => {
            console.error('Interview scheduled email failed:', err && err.message ? err.message : err);
          })
        );
      }
      if (resultStr && resultStr !== prevResult) {
        mailTasks.push(
          sendSelectionResultEmail({ to: user.email, name: user.name, result: resultStr }).catch((err) => {
            console.error('Selection result email failed:', err && err.message ? err.message : err);
          })
        );
      }
      if (mailTasks.length > 0) {
        await Promise.allSettled(mailTasks);
      }
    }
  }

  return res.json({ interview: updatedInterview });
});

function normalizeSelectionResult(rawResult) {
  const trimmed = typeof rawResult === 'string' ? rawResult.trim() : '';
  if (trimmed === 'Selected') return 'Pass recommended';
  return VALID_INTERVIEW_RESULTS.includes(trimmed) ? trimmed : null;
}

function applySelectionToStudent(store, studentId, selectionResult) {
  const stu = getOrCreateStudentRecord(store, studentId, false);
  if (!stu) return { ok: false, changed: false };
  if (!stu.interview || typeof stu.interview !== 'object') {
    stu.interview = { status: 'Not scheduled', date: '', result: '', criteria: {} };
  }
  const prevResult = stu.interview.result || '';
  stu.interview.result = selectionResult;
  return { ok: true, changed: prevResult !== selectionResult };
}

async function notifySelectionUpdates(store, studentIds, selectionResult) {
  if (!isMailerConfigured() || !selectionResult || !Array.isArray(studentIds) || studentIds.length === 0) return;
  const idSet = new Set(studentIds);
  const recipients = (store.users || []).filter((u) => idSet.has(u.id) && isNotifiableStudent(u));
  if (recipients.length === 0) return;

  await Promise.allSettled(
    recipients.map((u) =>
      sendSelectionResultEmail({
        to: u.email,
        name: u.name,
        result: selectionResult
      }).catch((err) => {
        console.error('Selection email failed:', err && err.message ? err.message : err);
      })
    )
  );
}

router.put('/students/selection', async (req, res) => {
  const { studentIds, result, cohortId } = req.body || {};
  const normalizedResult = normalizeSelectionResult(result);
  if (normalizedResult === null) {
    return res.status(400).json({ error: 'Invalid selection outcome.' });
  }
  if (!Array.isArray(studentIds) || studentIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one student.' });
  }
  const uniqueIds = Array.from(
    new Set(studentIds.map((id) => (typeof id === 'string' ? id.trim() : '')).filter(Boolean))
  );
  if (uniqueIds.length === 0) {
    return res.status(400).json({ error: 'Select at least one valid student.' });
  }

  const preStore = readStore();
  for (const id of uniqueIds) {
    const hasStudent =
      Boolean(preStore.students && preStore.students[id]) ||
      Boolean((preStore.users || []).some((u) => u.id === id && u.role === 'student'));
    if (!hasStudent) {
      return res.status(404).json({ error: `Student "${id}" not found.` });
    }
  }

  const changedIds = [];
  const { data } = mutateStore((store) => {
    for (const id of uniqueIds) {
      const outcome = applySelectionToStudent(store, id, normalizedResult);
      if (outcome.changed) changedIds.push(id);
    }
  });

  await notifySelectionUpdates(data, changedIds, normalizedResult);

  return res.json({
    updatedCount: uniqueIds.length,
    result: normalizedResult,
    ...buildCohortRows(data, cohortId)
  });
});

router.put('/students/:id/selection', async (req, res) => {
  const { result, cohortId } = req.body || {};
  const normalizedResult = normalizeSelectionResult(result);
  if (normalizedResult === null) {
    return res.status(400).json({ error: 'Invalid selection outcome.' });
  }

  const preStore = readStore();
  const hasStudent =
    Boolean(preStore.students && preStore.students[req.params.id]) ||
    Boolean((preStore.users || []).some((u) => u.id === req.params.id && u.role === 'student'));
  if (!hasStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  let changed = false;
  const { data } = mutateStore((store) => {
    const outcome = applySelectionToStudent(store, req.params.id, normalizedResult);
    changed = outcome.changed;
  });

  if (changed) {
    await notifySelectionUpdates(data, [req.params.id], normalizedResult);
  }

  return res.json({
    studentId: req.params.id,
    result: normalizedResult,
    ...buildCohortRows(data, cohortId)
  });
});

router.put('/cohort', (req, res) => {
  const { currentDay, cohortId } = req.body || {};
  const dayNum = Number(currentDay);
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 10) {
    return res.status(400).json({ error: 'Cohort active day/lecture must be between 1 and 10.' });
  }

  const { data } = mutateStore((store) => {
    const targetCohort = findCohortInStore(store, cohortId);
    targetCohort.currentDay = dayNum;
    targetCohort.completedLectures = Array.from({ length: dayNum }, (_, i) => i + 1);
    syncLegacyCohortMirror(store);
  });

  return res.json(buildCohortRows(data, cohortId));
});

router.post('/cohorts', (req, res) => {
  const { name, code } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Cohort name must be at least 2 characters.' });
  }
  const cleanName = name.trim().slice(0, 80);
  const cleanCode =
    typeof code === 'string' && code.trim()
      ? code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24)
      : cleanName.toUpperCase().replace(/[^A-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'BATCH';

  const preStore = readStore();
  const existingCohorts = getCohortsFromStore(preStore);
  if (existingCohorts.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    return res.status(409).json({ error: 'A cohort with this name already exists.' });
  }

  const newCohort = {
    id: `cohort_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    code: cleanCode,
    currentDay: 1,
    completedLectures: [1],
    levelOverrides: {}
  };

  const { data } = mutateStore((store) => {
    const cohorts = ensureCohortsArray(store);
    cohorts.push(newCohort);
    syncLegacyCohortMirror(store);
  });

  return res.status(201).json(buildCohortRows(data, newCohort.id));
});

router.delete('/cohorts/:cohortId', (req, res) => {
  const targetId = req.params.cohortId;
  const preStore = readStore();
  const cohorts = getCohortsFromStore(preStore);
  if (cohorts.length <= 1) {
    return res.status(400).json({ error: 'At least one cohort must remain active.' });
  }
  if (!cohorts.some((c) => c.id === targetId)) {
    return res.status(404).json({ error: 'Cohort not found.' });
  }
  const hasStudents = Object.values(preStore.students || {}).some(
    (stu) => getStudentCohort(preStore, stu).id === targetId
  );
  if (hasStudents) {
    return res.status(400).json({ error: 'Move or remove all students in this cohort before deleting it.' });
  }

  const { data } = mutateStore((store) => {
    const arr = ensureCohortsArray(store);
    store.cohorts = arr.filter((c) => c.id !== targetId);
    syncLegacyCohortMirror(store);
  });

  return res.json(buildCohortRows(data, 'all'));
});

router.put('/students/:id/cohort', (req, res) => {
  const { cohortId } = req.body || {};
  const preStore = readStore();
  const cohorts = getCohortsFromStore(preStore);
  if (!cohorts.some((c) => c.id === cohortId)) {
    return res.status(400).json({ error: 'Target cohort not found.' });
  }
  if (!preStore.students || !preStore.students[req.params.id]) {
    return res.status(404).json({ error: 'Student not found.' });
  }

  const { data } = mutateStore((store) => {
    if (store.students && store.students[req.params.id]) {
      store.students[req.params.id].cohortId = cohortId;
    }
    const u = (store.users || []).find((x) => x.id === req.params.id);
    if (u) u.cohortId = cohortId;
  });

  return res.json(buildCohortRows(data, cohortId));
});

function listTeachersFromStore(store) {
  return (store.users || [])
    .filter((u) => u.role === 'faculty' && (isPrimaryTeacher(u) || u.approvedTeacher === true))
    .map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      isPrimary: isPrimaryTeacher(u)
    }));
}

router.get('/teachers', (req, res) => {
  if (!isPrimaryTeacher(req.user)) {
    return res.status(403).json({ error: 'Only the primary teacher can manage teacher accounts.' });
  }
  const store = readStore();
  return res.json({ teachers: listTeachersFromStore(store) });
});

router.post('/teachers', async (req, res) => {
  if (!isPrimaryTeacher(req.user)) {
    return res.status(403).json({ error: 'Only the primary teacher can register other teachers.' });
  }
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Teacher name must be at least 2 characters.' });
  }
  if (!isValidRealEmail(email)) {
    return res.status(400).json({
      error: 'Please enter a valid real teacher email address (e.g. name@gmail.com or name@university.edu).'
    });
  }
  const hasMx = await hasValidMxRecord(email);
  if (!hasMx) {
    return res.status(400).json({
      error: 'Teacher email domain has no valid mail server. Please use a real email address.'
    });
  }
  if (typeof password !== 'string' || password.length < 8) {
    return res.status(400).json({ error: 'Teacher password must be at least 8 characters.' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const cleanName = name.trim();
  const preStore = readStore();
  const duplicate = (preStore.users || []).find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  if (duplicate) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }

  const newTeacher = {
    id: `fac_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: cleanName,
    email: normalizedEmail,
    role: 'faculty',
    approvedTeacher: true,
    emailVerified: true,
    passwordHash: hashPassword(password)
  };

  const { data } = mutateStore((store) => {
    if (!Array.isArray(store.users)) store.users = [];
    store.users.push(newTeacher);
  });

  sendRegistrationEmail({
    to: newTeacher.email,
    name: newTeacher.name,
    role: 'faculty'
  }).catch((err) => {
    console.error('Teacher welcome email failed:', err && err.message ? err.message : err);
  });

  return res.status(201).json({
    teacher: {
      id: newTeacher.id,
      name: newTeacher.name,
      email: newTeacher.email,
      isPrimary: false
    },
    teachers: listTeachersFromStore(data)
  });
});

router.delete('/teachers/:teacherId', (req, res) => {
  if (!isPrimaryTeacher(req.user)) {
    return res.status(403).json({ error: 'Only the primary teacher can remove teachers.' });
  }
  const preStore = readStore();
  const target = (preStore.users || []).find(
    (u) => u.id === req.params.teacherId && u.role === 'faculty'
  );
  if (!target) {
    return res.status(404).json({ error: 'Teacher account not found.' });
  }
  if (isPrimaryTeacher(target)) {
    return res.status(400).json({ error: 'Cannot remove the primary teacher account.' });
  }

  const { data } = mutateStore((store) => {
    store.users = (store.users || []).filter((u) => u.id !== req.params.teacherId);
    if (store.sessions) {
      for (const [tok, sess] of Object.entries(store.sessions)) {
        if (sess && sess.userId === req.params.teacherId) {
          delete store.sessions[tok];
        }
      }
    }
  });

  return res.json({ teachers: listTeachersFromStore(data) });
});

const VALID_DIFFICULTIES = ['Easy', 'Medium', 'Difficult'];
const VALID_TYPES = ['mc', 'fill', 'fix', 'predict', 'write'];

function sanitizeCurriculumProblemInput(body, isNew = false) {
  const { level, difficulty, type, prompt, code, choices, answer, accepted, output, must, hint, explanation } = body || {};
  const lvlNum = Number(level);
  if (isNew && (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10)) {
    return { error: 'Level must be an integer from 1 to 10.' };
  }
  if (!VALID_DIFFICULTIES.includes(difficulty)) {
    return { error: 'Difficulty must be Easy, Medium, or Difficult.' };
  }
  if (!VALID_TYPES.includes(type)) {
    return { error: 'Question type must be mc, fill, fix, predict, or write.' };
  }
  if (typeof prompt !== 'string' || prompt.trim().length < 5) {
    return { error: 'Question prompt must be at least 5 characters.' };
  }

  const clean = {
    difficulty,
    type,
    prompt: prompt.trim(),
    code: typeof code === 'string' && code.trim() ? code : undefined,
    hint: typeof hint === 'string' ? hint.trim() : '',
    explanation: typeof explanation === 'string' ? explanation.trim() : ''
  };
  if (isNew) clean.level = lvlNum;

  if (type === 'mc') {
    const list = Array.isArray(choices) ? choices.map((c) => String(c).trim()).filter(Boolean) : [];
    if (list.length < 2) {
      return { error: 'Multiple choice questions need at least 2 options.' };
    }
    const ansIdx = Number(answer);
    if (!Number.isInteger(ansIdx) || ansIdx < 0 || ansIdx >= list.length) {
      return { error: `Correct option index must be between 0 and ${list.length - 1}.` };
    }
    clean.choices = list;
    clean.answer = ansIdx;
  } else if (type === 'fill' || type === 'fix') {
    const accList = Array.isArray(accepted) ? accepted.map((a) => String(a).trim()).filter(Boolean) : [];
    if (accList.length === 0) {
      return { error: 'Provide at least one accepted answer.' };
    }
    clean.accepted = accList;
  } else if (type === 'predict') {
    if (typeof output !== 'string' || !output.trim()) {
      return { error: 'Provide the expected output for Output Prediction questions.' };
    }
    clean.output = output.replace(/\r\n/g, '\n').trim();
  } else if (type === 'write') {
    const mustList = Array.isArray(must) ? must.map((m) => String(m).trim()).filter(Boolean) : [];
    if (mustList.length === 0) {
      return { error: 'Provide at least one required C++ pattern/keyword for Write Code questions.' };
    }
    clean.must = mustList;
  }

  return { data: clean };
}

router.get('/curriculum', (_req, res) => {
  const store = readStore();
  return res.json({
    levels: (store.course && store.course.levels) || [],
    problems: getProblemsFromStore(store)
  });
});

router.put('/levels/:level', (req, res) => {
  const lvlNum = Number(req.params.level);
  if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10) {
    return res.status(400).json({ error: 'Level must be an integer from 1 to 10.' });
  }
  const { title, summary } = req.body || {};
  if (typeof title !== 'string' || title.trim().length < 3) {
    return res.status(400).json({ error: 'Level title must be at least 3 characters.' });
  }
  if (typeof summary !== 'string' || summary.trim().length < 5) {
    return res.status(400).json({ error: 'Level summary must be at least 5 characters.' });
  }

  const { data } = mutateStore((store) => {
    const lvlObj = (store.course && store.course.levels || []).find((l) => l.level === lvlNum);
    if (lvlObj) {
      lvlObj.title = title.trim();
      lvlObj.summary = summary.trim();
    }
  });

  return res.json({
    levels: (data.course && data.course.levels) || [],
    problems: getProblemsFromStore(data)
  });
});

router.post('/problems', (req, res) => {
  const parsed = sanitizeCurriculumProblemInput(req.body, true);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const { data } = mutateStore((store) => {
    if (!Array.isArray(store.problems) || store.problems.length === 0) {
      store.problems = JSON.parse(JSON.stringify(getProblemsFromStore(store)));
    }
    const existingForLevel = store.problems.filter((p) => p.level === parsed.data.level);
    const nextNumber = existingForLevel.length + 1;
    const newId = `l${parsed.data.level}_p${Date.now()}`;
    store.problems.push({
      id: newId,
      number: nextNumber,
      ...parsed.data
    });
  });

  return res.status(201).json({
    levels: (data.course && data.course.levels) || [],
    problems: getProblemsFromStore(data)
  });
});

router.put('/problems/:problemId', (req, res) => {
  const parsed = sanitizeCurriculumProblemInput(req.body, false);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  const preStore = readStore();
  const activeProblems = getProblemsFromStore(preStore);
  if (!activeProblems.some((p) => p.id === req.params.problemId)) {
    return res.status(404).json({ error: 'Question not found.' });
  }

  const { data } = mutateStore((store) => {
    if (!Array.isArray(store.problems) || store.problems.length === 0) {
      store.problems = JSON.parse(JSON.stringify(getProblemsFromStore(store)));
    }
    const idx = store.problems.findIndex((p) => p.id === req.params.problemId);
    if (idx !== -1) {
      const prev = store.problems[idx];
      store.problems[idx] = {
        id: prev.id,
        level: prev.level,
        number: prev.number,
        ...(prev.practicalExerciseId ? { practicalExerciseId: prev.practicalExerciseId } : {}),
        ...parsed.data
      };
    }
  });

  return res.json({
    levels: (data.course && data.course.levels) || [],
    problems: getProblemsFromStore(data)
  });
});

router.delete('/problems/:problemId', (req, res) => {
  const preStore = readStore();
  const activeProblems = getProblemsFromStore(preStore);
  const target = activeProblems.find((p) => p.id === req.params.problemId);
  if (!target) {
    return res.status(404).json({ error: 'Question not found.' });
  }

  const { data } = mutateStore((store) => {
    if (!Array.isArray(store.problems) || store.problems.length === 0) {
      store.problems = JSON.parse(JSON.stringify(getProblemsFromStore(store)));
    }
    store.problems = store.problems.filter((p) => p.id !== req.params.problemId);
    let num = 1;
    for (const p of store.problems) {
      if (p.level === target.level) {
        p.number = num;
        num += 1;
      }
    }
  });

  return res.json({
    levels: (data.course && data.course.levels) || [],
    problems: getProblemsFromStore(data)
  });
});

router.delete('/students/:id', (req, res) => {
  const studentId = req.params.id;
  const preStore = readStore();
  const targetUser = (preStore.users || []).find((u) => u.id === studentId && u.role === 'student');
  const targetRecord = preStore.students && preStore.students[studentId];
  if (!targetUser && !targetRecord) {
    return res.status(404).json({ error: 'Student not found.' });
  }

  const { data } = mutateStore((store) => {
    store.users = (store.users || []).filter((u) => !(u.id === studentId && u.role === 'student'));
    if (store.students && store.students[studentId]) {
      delete store.students[studentId];
    }
    if (store.sessions) {
      for (const [token, sess] of Object.entries(store.sessions)) {
        if (sess && sess.userId === studentId) {
          delete store.sessions[token];
        }
      }
    }
  });

  return res.json(buildCohortRows(data));
});

router.post('/students/remove-demo', (req, res) => {
  const { cohortId } = req.body || {};
  const { data } = mutateStore((store) => {
    const demoIds = new Set(
      (store.users || [])
        .filter(
          (u) =>
            u.role === 'student' &&
            typeof u.email === 'string' &&
            u.email.toLowerCase().endsWith('@tensorschool.org')
        )
        .map((u) => u.id)
    );
    store.users = (store.users || []).filter((u) => !demoIds.has(u.id));
    if (store.students) {
      for (const id of demoIds) {
        delete store.students[id];
      }
    }
    if (store.sessions) {
      for (const [token, sess] of Object.entries(store.sessions)) {
        if (sess && demoIds.has(sess.userId)) {
          delete store.sessions[token];
        }
      }
    }
  });

  return res.json(buildCohortRows(data, cohortId || 'all'));
});

module.exports = router;
