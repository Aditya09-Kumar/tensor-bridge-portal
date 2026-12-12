const express = require('express');
const { readStore, mutateStore, getOrCreateStudentRecord } = require('../store');
const { requireAuth, requireRole, hashPassword, isPrimaryTeacher } = require('../auth');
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

function buildCohortRows(store) {
  for (const user of store.users || []) {
    if (user.role === 'student') {
      getOrCreateStudentRecord(store, user.id, false);
    }
  }
  const list = Object.values(store.students || {}).map((stu) => {
    const progress = calculateStudentProgress(stu, store.course, store.cohort);
    return {
      id: stu.id,
      name: stu.name,
      email: stu.email,
      progressPct: progress.progressPct,
      solvedProblems: progress.solvedProblems,
      totalProblems: progress.totalProblems,
      completedLevelsCount: progress.completedLevelsCount,
      xp: progress.xp,
      stars: progress.stars,
      badgesCount: progress.badges.length,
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

  const totalStudents = list.length;
  const avgProgress = totalStudents
    ? Math.round(list.reduce((s, r) => s + r.progressPct, 0) / totalStudents)
    : 0;
  const avgAttendance = totalStudents
    ? Math.round(list.reduce((s, r) => s + r.attendancePct, 0) / totalStudents)
    : 0;
  const needingSupport = list.filter((r) => r.status !== 'On track').length;

  return {
    cohort: store.cohort,
    summary: {
      totalStudents,
      avgProgress,
      avgAttendance,
      needingSupport
    },
    students: list
  };
}

router.use(requireAuth, requireRole('faculty'));

router.get('/students', (req, res) => {
  const store = readStore();
  const payload = buildCohortRows(store);

  const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
  const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

  let filtered = payload.students;
  if (search) {
    filtered = filtered.filter(
      (s) => s.name.toLowerCase().includes(search) || s.email.toLowerCase().includes(search)
    );
  }
  if (statusFilter && ['On track', 'Needs support', 'Behind'].includes(statusFilter)) {
    filtered = filtered.filter((s) => s.status === statusFilter);
  }

  return res.json({
    cohort: payload.cohort,
    summary: payload.summary,
    students: filtered
  });
});

router.get('/students/export.csv', (_req, res) => {
  const store = readStore();
  const payload = buildCohortRows(store);
  const header = [
    'Name',
    'Email',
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

router.put('/lectures', (req, res) => {
  const { level, lectureCompleted, override } = req.body || {};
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

  const { data } = mutateStore((store) => {
    if (!store.cohort.completedLectures) store.cohort.completedLectures = [];
    const set = new Set(store.cohort.completedLectures);
    if (lectureCompleted === true) set.add(lvlNum);
    else if (lectureCompleted === false) set.delete(lvlNum);
    store.cohort.completedLectures = Array.from(set).sort((a, b) => a - b);

    if (store.cohort.completedLectures.length > 0) {
      store.cohort.currentDay = Math.max(...store.cohort.completedLectures);
    }

    if (!store.cohort.levelOverrides) store.cohort.levelOverrides = {};
    if (override === 'auto') {
      delete store.cohort.levelOverrides[String(lvlNum)];
    } else if (override) {
      store.cohort.levelOverrides[String(lvlNum)] = override;
    }
  });

  return res.json(buildCohortRows(data));
});

router.put('/lectures/unlock-all', (_req, res) => {
  const { data } = mutateStore((store) => {
    store.cohort.completedLectures = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    store.cohort.currentDay = 10;
    store.cohort.levelOverrides = {};
    for (let lvl = 1; lvl <= 10; lvl += 1) {
      store.cohort.levelOverrides[String(lvl)] = 'open';
    }
  });
  return res.json(buildCohortRows(data));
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

router.put('/students/:id/interview', (req, res) => {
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

  const updatedInterview = {
    status,
    date: dateStr,
    result: resultStr,
    criteria: sanitizedCriteria
  };

  mutateStore((store) => {
    store.students[req.params.id].interview = updatedInterview;
  });

  return res.json({ interview: updatedInterview });
});

router.put('/cohort', (req, res) => {
  const { currentDay } = req.body || {};
  const dayNum = Number(currentDay);
  if (!Number.isInteger(dayNum) || dayNum < 1 || dayNum > 10) {
    return res.status(400).json({ error: 'Cohort active day/lecture must be between 1 and 10.' });
  }

  const { data } = mutateStore((store) => {
    store.cohort.currentDay = dayNum;
    store.cohort.completedLectures = Array.from({ length: dayNum }, (_, i) => i + 1);
  });

  return res.json(buildCohortRows(data));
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

router.post('/teachers', (req, res) => {
  if (!isPrimaryTeacher(req.user)) {
    return res.status(403).json({ error: 'Only the primary teacher can register other teachers.' });
  }
  const { name, email, password } = req.body || {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    return res.status(400).json({ error: 'Teacher name must be at least 2 characters.' });
  }
  if (typeof email !== 'string' || !email.trim() || !email.includes('@')) {
    return res.status(400).json({ error: 'Please enter a valid teacher email address.' });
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
    passwordHash: hashPassword(password)
  };

  const { data } = mutateStore((store) => {
    if (!Array.isArray(store.users)) store.users = [];
    store.users.push(newTeacher);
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

module.exports = router;
