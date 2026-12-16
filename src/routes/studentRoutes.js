const express = require('express');
const { readStore, mutateStore, getOrCreateStudentRecord, getProblemsFromStore, getStudentCohort } = require('../store');
const { requireAuth, requireRole, requireSelfOrFaculty } = require('../auth');
const { PROBLEMS } = require('../problems');
const {
  localToday,
  formatTimestamp,
  checkProblemAnswer,
  sanitizeProblemForClient,
  problemsOfLevel,
  calculateStudentProgress
} = require('../progress');

const router = express.Router();

function buildStudentResponse(student, store, viewerRole) {
  const activeProblems = getProblemsFromStore(store);
  const studentCohort = getStudentCohort(store, student);
  const progress = calculateStudentProgress(student, store.course, studentCohort, activeProblems);
  const interviewForRole =
    viewerRole === 'faculty'
      ? student.interview
      : {
          status: student.interview ? student.interview.status : 'Not scheduled',
          date: student.interview ? student.interview.date : '',
          result: student.interview ? student.interview.result || '' : ''
        };

  return {
    cohort: studentCohort,
    student: {
      id: student.id,
      name: student.name,
      email: student.email,
      cohortId: studentCohort.id,
      problemProgress: student.problemProgress || {},
      completedOutcomeIds: student.completedOutcomeIds || [],
      programExplanations: student.programExplanations || {},
      attendance: student.attendance || {},
      selfPacedUnlock: Boolean(student.selfPacedUnlock),
      unlockedLevels: Array.isArray(student.unlockedLevels) ? student.unlockedLevels : [],
      lastActivity: student.lastActivity,
      facultyComments: student.facultyComments || [],
      interview: interviewForRole
    },
    progress
  };
}

router.use(requireAuth);

router.get('/:id', requireSelfOrFaculty, (req, res) => {
  const store = readStore();
  const student = getOrCreateStudentRecord(store, req.params.id, true);
  if (!student) {
    return res.status(404).json({ error: 'Student record not found.' });
  }
  return res.json(buildStudentResponse(student, store, req.user.role));
});

router.get('/:id/levels/:level', requireSelfOrFaculty, (req, res) => {
  const lvlNum = Number(req.params.level);
  if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10) {
    return res.status(400).json({ error: 'Level must be an integer from 1 to 10.' });
  }

  const store = readStore();
  const student = getOrCreateStudentRecord(store, req.params.id, true);
  if (!student) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const levelsArr = store.course && Array.isArray(store.course.levels) ? store.course.levels : [];
  const levelMeta = levelsArr.find((l) => l.level === lvlNum) || {
    level: lvlNum,
    week: lvlNum <= 5 ? 1 : 2,
    weekTitle: lvlNum <= 5 ? 'Week 1 — C++ Fundamentals' : 'Week 2 — Basic Programming & Logical Thinking',
    title: `Level ${lvlNum}`,
    summary: '',
    schedule: [],
    totalHours: '2 hours',
    logicalSteps: []
  };
  const activeProblems = getProblemsFromStore(store);
  const progress = calculateStudentProgress(student, store.course, getStudentCohort(store, student), activeProblems);
  const levelProgress = progress.levels.find((l) => l.level === lvlNum) || {
    level: lvlNum,
    done: 0,
    total: 6,
    complete: false,
    stars: 0,
    unlocked: false,
    lockReason: 'Level unavailable',
    status: 'locked'
  };
  const isFaculty = req.user.role === 'faculty';

  if (!isFaculty && !levelProgress.unlocked) {
    return res.json({
      level: levelMeta,
      levelProgress,
      unlocked: false,
      lockReason: levelProgress.lockReason,
      problems: [],
      explanation: (student.programExplanations && student.programExplanations[String(lvlNum)]) || ''
    });
  }

  const problems = problemsOfLevel(lvlNum, activeProblems).map((p) =>
    sanitizeProblemForClient(p, (student.problemProgress || {})[p.id], isFaculty)
  );

  return res.json({
    level: levelMeta,
    levelProgress,
    unlocked: true,
    lockReason: '',
    problems,
    explanation: (student.programExplanations && student.programExplanations[String(lvlNum)]) || ''
  });
});

router.post('/:id/problems/:problemId/submit', requireSelfOrFaculty, (req, res) => {
  const { answer } = req.body || {};
  if (answer === undefined || answer === null || String(answer).trim() === '') {
    return res.status(400).json({ error: 'Please enter or select an answer before checking.' });
  }

  const preStore = readStore();
  const activeProblems = getProblemsFromStore(preStore);
  const problem = activeProblems.find((p) => p.id === req.params.problemId);
  if (!problem) {
    return res.status(404).json({ error: 'Problem not found.' });
  }
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const preProgress = calculateStudentProgress(preStudent, preStore.course, getStudentCohort(preStore, preStudent), activeProblems);
  const lvlState = preProgress.levels.find((l) => l.level === problem.level);
  if (req.user.role === 'student' && (!lvlState || !lvlState.unlocked)) {
    return res.status(403).json({
      error: (lvlState && lvlState.lockReason) || `Level ${problem.level} is locked until lecture unlocks it.`
    });
  }

  const check = checkProblemAnswer(problem, answer);
  const today = localToday();
  const prevXp = preProgress.xp;

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (!stu.problemProgress) stu.problemProgress = {};
    const existing = stu.problemProgress[problem.id] || {
      attempts: 0,
      correct: false,
      firstTry: false,
      hintsUsed: 0
    };

    if (!existing.correct) {
      existing.attempts += 1;
      if (check.correct) {
        existing.correct = true;
        existing.firstTry = existing.attempts === 1 && existing.hintsUsed === 0;
        existing.solvedAt = formatTimestamp();
      }
    }
    stu.problemProgress[problem.id] = existing;

    if (!stu.activityDates) stu.activityDates = [];
    if (!stu.activityDates.includes(today)) {
      stu.activityDates.push(today);
    }
    stu.lastActivity = formatTimestamp();
  });

  const payload = buildStudentResponse(data.students[req.params.id], data, req.user.role);
  const rec = data.students[req.params.id].problemProgress[problem.id];
  const updatedLevel = payload.progress.levels.find((l) => l.level === problem.level);
  const nextLevel = payload.progress.levels.find((l) => l.level === problem.level + 1);

  return res.json({
    correct: check.correct,
    note: check.note,
    explanation: rec.correct ? problem.explanation : null,
    xpDelta: payload.progress.xp - prevXp,
    levelCompletedNow: Boolean(!lvlState.complete && updatedLevel.complete),
    nextLevelUnlockedNow: Boolean(
      nextLevel &&
        nextLevel.unlocked &&
        !preProgress.levels.find((l) => l.level === problem.level + 1)?.unlocked
    ),
    problem: sanitizeProblemForClient(problem, rec, req.user.role === 'faculty'),
    ...payload
  });
});

router.post('/:id/problems/:problemId/hint', requireSelfOrFaculty, (req, res) => {
  const preStore = readStore();
  const activeProblems = getProblemsFromStore(preStore);
  const problem = activeProblems.find((p) => p.id === req.params.problemId);
  if (!problem) {
    return res.status(404).json({ error: 'Problem not found.' });
  }
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const preProgress = calculateStudentProgress(preStudent, preStore.course, getStudentCohort(preStore, preStudent), activeProblems);
  const lvlState = preProgress.levels.find((l) => l.level === problem.level);
  if (req.user.role === 'student' && (!lvlState || !lvlState.unlocked)) {
    return res.status(403).json({
      error: (lvlState && lvlState.lockReason) || `Level ${problem.level} is locked.`
    });
  }

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (!stu.problemProgress) stu.problemProgress = {};
    const existing = stu.problemProgress[problem.id] || {
      attempts: 0,
      correct: false,
      firstTry: false,
      hintsUsed: 0
    };
    if (existing.hintsUsed === 0) {
      existing.hintsUsed = 1;
    }
    stu.problemProgress[problem.id] = existing;
  });

  const payload = buildStudentResponse(data.students[req.params.id], data, req.user.role);
  return res.json({
    hint: problem.hint,
    problem: sanitizeProblemForClient(
      problem,
      data.students[req.params.id].problemProgress[problem.id],
      req.user.role === 'faculty'
    ),
    ...payload
  });
});

router.put('/:id/problems/:problemId/toggle', requireRole('faculty'), (req, res) => {
  const { completed } = req.body || {};
  if (typeof completed !== 'boolean') {
    return res.status(400).json({ error: 'The completed field must be true or false.' });
  }

  const preStore = readStore();
  const activeProblems = getProblemsFromStore(preStore);
  const problem = activeProblems.find((p) => p.id === req.params.problemId);
  if (!problem) {
    return res.status(404).json({ error: 'Problem not found.' });
  }
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (!stu.problemProgress) stu.problemProgress = {};
    if (completed) {
      stu.problemProgress[problem.id] = {
        attempts: 1,
        correct: true,
        firstTry: false,
        hintsUsed: 0,
        solvedAt: formatTimestamp()
      };
    } else {
      delete stu.problemProgress[problem.id];
    }
    stu.lastActivity = formatTimestamp();
  });

  return res.json(buildStudentResponse(data.students[req.params.id], data, req.user.role));
});

router.put('/:id/outcomes', requireSelfOrFaculty, (req, res) => {
  const { outcomeId, completed } = req.body || {};
  if (typeof outcomeId !== 'string' || !outcomeId.trim()) {
    return res.status(400).json({ error: 'A valid outcomeId is required.' });
  }
  if (typeof completed !== 'boolean') {
    return res.status(400).json({ error: 'The completed field must be true or false.' });
  }

  const preStore = readStore();
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }
  const outcomesList = Array.isArray(preStore.course && preStore.course.learningOutcomes)
    ? preStore.course.learningOutcomes
    : [];
  const validOutcomes = new Set(outcomesList.map((o) => o.id));
  if (!validOutcomes.has(outcomeId)) {
    return res.status(400).json({ error: `Unknown learning outcome "${outcomeId}".` });
  }

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    const set = new Set(stu.completedOutcomeIds || []);
    if (completed) set.add(outcomeId);
    else set.delete(outcomeId);
    stu.completedOutcomeIds = Array.from(set);
    stu.lastActivity = formatTimestamp();
  });

  return res.json(buildStudentResponse(data.students[req.params.id], data, req.user.role));
});

router.put('/:id/levels/:level/explanation', requireSelfOrFaculty, (req, res) => {
  const lvlNum = Number(req.params.level);
  if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10) {
    return res.status(400).json({ error: 'Level must be a whole number from 1 to 10.' });
  }

  const { explanation } = req.body || {};
  if (typeof explanation !== 'string') {
    return res.status(400).json({ error: 'Explanation text must be a string.' });
  }
  const trimmed = explanation.trim();
  if (trimmed.length > 1500) {
    return res.status(400).json({ error: 'Program explanation cannot exceed 1500 characters.' });
  }

  const preStore = readStore();
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }
  const preProgress = calculateStudentProgress(preStudent, preStore.course, getStudentCohort(preStore, preStudent));
  const lvlState = preProgress.levels.find((l) => l.level === lvlNum);
  if (req.user.role === 'student' && (!lvlState || !lvlState.unlocked)) {
    return res.status(403).json({
      error: (lvlState && lvlState.lockReason) || `Level ${lvlNum} is currently locked.`
    });
  }

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (!stu.programExplanations) stu.programExplanations = {};
    if (trimmed) {
      stu.programExplanations[String(lvlNum)] = trimmed;
    } else {
      delete stu.programExplanations[String(lvlNum)];
    }
    stu.lastActivity = formatTimestamp();
  });

  return res.json(buildStudentResponse(data.students[req.params.id], data, req.user.role));
});

router.put('/:id/unlock', requireSelfOrFaculty, (req, res) => {
  const { all, level } = req.body || {};

  if (all === undefined && level === undefined) {
    return res.status(400).json({ error: 'Provide either "all" (boolean) or "level" (1-10).' });
  }
  if (all !== undefined && typeof all !== 'boolean') {
    return res.status(400).json({ error: 'The "all" field must be true or false.' });
  }
  if (level !== undefined) {
    const lvlNum = Number(level);
    if (!Number.isInteger(lvlNum) || lvlNum < 1 || lvlNum > 10) {
      return res.status(400).json({ error: 'Level must be a whole number from 1 to 10.' });
    }
  }

  const preStore = readStore();
  const preStudent = getOrCreateStudentRecord(preStore, req.params.id, true);
  if (!preStudent) {
    return res.status(404).json({ error: 'Student record not found.' });
  }

  const { data } = mutateStore((store) => {
    const stu = store.students[req.params.id];
    if (typeof all === 'boolean') {
      stu.selfPacedUnlock = all;
      if (!all) {
        stu.unlockedLevels = [];
      }
    }
    if (level !== undefined) {
      const lvlNum = Number(level);
      const set = new Set(Array.isArray(stu.unlockedLevels) ? stu.unlockedLevels.map(Number) : []);
      set.add(lvlNum);
      stu.unlockedLevels = Array.from(set).sort((a, b) => a - b);
    }
    stu.lastActivity = formatTimestamp();
  });

  return res.json(buildStudentResponse(data.students[req.params.id], data, req.user.role));
});

module.exports = router;
