const { PROBLEMS } = require('./problems');

const BADGE_DEFS = [
  { level: 1, name: 'First Program' },
  { level: 3, name: 'Math Builder' },
  { level: 5, name: 'Loop Master' },
  { level: 8, name: 'Pattern Artist' },
  { level: 9, name: 'Logic Hero' },
  { level: 10, name: 'Quest Complete' }
];

const normCode = (s) => String(s || '').replace(/\s+/g, '').replace(/;+$/, '');

const normOut = (s) =>
  String(s || '')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();

function localToday(now = new Date()) {
  return now.toLocaleDateString('en-CA', {
    timeZone: process.env.CQ_TZ || 'Asia/Kolkata'
  });
}

function formatTimestamp(d = new Date()) {
  const datePart = localToday(d);
  const timePart = d.toLocaleTimeString('en-GB', {
    timeZone: process.env.CQ_TZ || 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  return `${datePart} ${timePart}`;
}

function checkProblemAnswer(problem, rawSubmission) {
  switch (problem.type) {
    case 'mc': {
      const idx = Number(rawSubmission);
      const ok = Number.isInteger(idx) && idx === problem.answer;
      return {
        correct: ok,
        note: ok ? 'Correct choice!' : 'Not quite right. Review the question or use a hint.'
      };
    }
    case 'fill':
    case 'fix': {
      const candidate = normCode(rawSubmission);
      const ok = candidate.length > 0 && (problem.accepted || []).some((a) => normCode(a) === candidate);
      return {
        correct: ok,
        note: ok ? 'Exact syntax match!' : 'Check spelling, quotes, operators, or semicolons and try again.'
      };
    }
    case 'predict': {
      const ok = normOut(rawSubmission) === normOut(problem.output);
      return {
        correct: ok,
        note: ok ? 'Spot-on output trace!' : 'Trace line by line including spaces and newlines, then retry.'
      };
    }
    case 'write': {
      const code = String(rawSubmission || '');
      const ok =
        code.trim().length >= 10 &&
        (problem.must || []).every((pat) => new RegExp(pat).test(code)) &&
        !(problem.mustNot || []).some((pat) => new RegExp(pat).test(code));
      return {
        correct: ok,
        note: ok
          ? 'Passed simulated C++ structure check! (+XP awarded cleanly without host execution)'
          : 'Your C++ program is missing an expected structure or operator. Check the hint and try again.'
      };
    }
    default:
      return { correct: false, note: 'Unsupported problem type.' };
  }
}

function sanitizeProblemForClient(problem, answerRecord, isFaculty = false) {
  const solved = Boolean(answerRecord && answerRecord.correct);
  const tried = Boolean(answerRecord && answerRecord.attempts > 0);
  const hintsUsed = answerRecord ? answerRecord.hintsUsed || 0 : 0;

  return {
    id: problem.id,
    level: problem.level,
    number: problem.number,
    difficulty: problem.difficulty,
    type: problem.type,
    prompt: problem.prompt,
    code: problem.code || null,
    choices: problem.choices || null,
    practicalExerciseId: problem.practicalExerciseId || null,
    status: solved ? 'correct' : tried ? 'tried' : 'new',
    attempts: answerRecord ? answerRecord.attempts || 0 : 0,
    firstTry: Boolean(answerRecord && answerRecord.firstTry),
    hintsUsed,
    hint: hintsUsed > 0 || isFaculty ? problem.hint : null,
    explanation: solved || isFaculty ? problem.explanation : null
  };
}

function problemsOfLevel(levelNum, problemsSource = PROBLEMS) {
  const list = Array.isArray(problemsSource) ? problemsSource : PROBLEMS;
  return list.filter((p) => p.level === levelNum).sort((a, b) => a.number - b.number);
}

function expectedProgressForLevel(dayNum) {
  if (dayNum <= 0) return 0;
  const clamped = Math.min(10, Math.max(0, dayNum));
  const totalItems = PROBLEMS.length + 6;
  const expectedDone = clamped * 6 + Math.floor((clamped / 10) * 6);
  return Math.round((expectedDone / totalItems) * 100);
}

function determineStatus(progressPct, currentDay = 6) {
  const expectedNow = expectedProgressForLevel(currentDay);
  const expectedTwoDaysAgo = expectedProgressForLevel(Math.max(0, currentDay - 2));
  if (progressPct >= expectedNow) return 'On track';
  if (progressPct >= expectedTwoDaysAgo) return 'Needs support';
  return 'Behind';
}

function isLevelUnlocked(levelNum, { prevComplete, lectureCompleted, override }) {
  if (override === 'open') return true;
  if (override === 'locked') return false;
  if (levelNum === 1) return Boolean(lectureCompleted);
  return Boolean(prevComplete && lectureCompleted);
}

function computeLockReason(levelNum, { prevComplete, lectureCompleted, override }, problemsSource = PROBLEMS) {
  if (override === 'locked') return 'Locked manually by faculty';
  if (override === 'open') return '';
  if (levelNum === 1 && !lectureCompleted) return 'Unlocks after Level 1 lecture';
  if (!lectureCompleted && !prevComplete) {
    return `Solve Level ${levelNum - 1} & unlock after Level ${levelNum} lecture`;
  }
  if (!lectureCompleted) {
    return `Unlocks after Level ${levelNum} lecture is completed`;
  }
  if (!prevComplete) {
    return `Solve all ${problemsOfLevel(levelNum - 1, problemsSource).length || 6} problems in Level ${levelNum - 1} first`;
  }
  return '';
}

function computeStreak(activityDates, today = localToday()) {
  const set = new Set(activityDates || []);
  let count = 0;
  const cursor = new Date(`${today}T00:00:00Z`);
  if (!set.has(today)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (set.has(cursor.toISOString().slice(0, 10))) {
    count += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return count;
}

function calculateStudentProgress(student, course, cohort, problemsSource = PROBLEMS) {
  const safeStudent = student && typeof student === 'object' ? student : {};
  const safeCourse = course && typeof course === 'object' ? course : {};
  const safeCohort = cohort && typeof cohort === 'object' ? cohort : {};
  const activeProblems = Array.isArray(problemsSource) ? problemsSource : PROBLEMS;

  const currentDay = safeCohort.currentDay ? safeCohort.currentDay : 6;
  const completedLectures = new Set(
    Array.isArray(safeCohort.completedLectures)
      ? safeCohort.completedLectures
      : Array.from({ length: currentDay }, (_, i) => i + 1)
  );
  const overrides = safeCohort.levelOverrides || {};

  const levelsList = Array.isArray(safeCourse.levels) ? safeCourse.levels : [];
  const learningOutcomes = Array.isArray(safeCourse.learningOutcomes)
    ? safeCourse.learningOutcomes
    : [];
  const practicalExercises = Array.isArray(safeCourse.practicalExercises)
    ? safeCourse.practicalExercises
    : [];

  const problemProgress = safeStudent.problemProgress || {};
  const unlockedLevelsSet = new Set(
    Array.isArray(safeStudent.unlockedLevels) ? safeStudent.unlockedLevels.map(Number) : []
  );
  const selfPacedUnlock = Boolean(safeStudent.selfPacedUnlock);
  const validOutcomeIds = new Set(learningOutcomes.map((o) => o.id));
  const completedOutcomes = new Set(
    (Array.isArray(safeStudent.completedOutcomeIds) ? safeStudent.completedOutcomeIds : []).filter(
      (id) => validOutcomeIds.has(id)
    )
  );

  let solvedProblems = 0;
  let totalXp = 0;
  let totalStars = 0;
  let completedLevelsCount = 0;
  let tasksDoneThisWeek = 0;

  const weekStart = currentDay <= 5 ? 1 : 6;
  const weekEnd = currentDay <= 5 ? 5 : 10;

  const levels = [];
  const problemsPerLevel = [];
  const earnedBadges = [];

  let prevComplete = true;

  for (const lvlObj of levelsList) {
    const lvlNum = lvlObj.level;
    const probs = problemsOfLevel(lvlNum, activeProblems);
    let done = 0;
    let firstTryCount = 0;

    for (const p of probs) {
      const rec = problemProgress[p.id];
      if (rec && rec.correct) {
        done += 1;
        solvedProblems += 1;
        totalXp += 20;
        if (rec.firstTry) {
          totalXp += 10;
          firstTryCount += 1;
        }
      }
      if (rec && rec.hintsUsed) {
        totalXp -= rec.hintsUsed;
      }
    }

    if (lvlNum >= weekStart && lvlNum <= weekEnd) {
      tasksDoneThisWeek += done;
    }

    const complete = done === probs.length;
    let stars = 0;
    if (complete) {
      completedLevelsCount += 1;
      stars = firstTryCount === probs.length ? 3 : firstTryCount >= Math.ceil(probs.length / 2) ? 2 : 1;
      totalStars += stars;
    }

    const lectureCompleted = completedLectures.has(lvlNum);
    const override = overrides[String(lvlNum)] || 'auto';
    const selfUnlocked = selfPacedUnlock || unlockedLevelsSet.has(lvlNum);
    const effectiveOverride = override === 'locked' ? 'locked' : selfUnlocked ? 'open' : override;
    const unlocked = isLevelUnlocked(lvlNum, {
      prevComplete,
      lectureCompleted,
      override: effectiveOverride
    });
    const lockReason = unlocked
      ? ''
      : computeLockReason(lvlNum, { prevComplete, lectureCompleted, override: effectiveOverride }, activeProblems);

    let status = 'locked';
    if (complete) status = 'completed';
    else if (unlocked && done > 0) status = 'in-progress';
    else if (unlocked) status = 'available';

    const badgeDef = BADGE_DEFS.find((b) => b.level === lvlNum);
    if (badgeDef && complete) {
      earnedBadges.push({ level: lvlNum, name: badgeDef.name });
    }

    levels.push({
      level: lvlNum,
      week: lvlObj.week,
      title: lvlObj.title,
      done,
      total: probs.length,
      complete,
      stars,
      firstTryCount,
      lectureCompleted,
      override,
      unlocked,
      lockReason,
      status
    });

    problemsPerLevel.push({
      level: lvlNum,
      title: lvlObj.title,
      completed: done,
      total: probs.length,
      stars,
      unlocked
    });

    prevComplete = complete;
  }

  totalXp = Math.max(0, totalXp);

  const totalItems = activeProblems.length + validOutcomeIds.size;
  const completedItems = solvedProblems + completedOutcomes.size;
  const progressPct = totalItems > 0 ? Math.round((completedItems / totalItems) * 100) : 0;

  let attendancePresent = 0;
  for (let d = 1; d <= currentDay; d += 1) {
    if (safeStudent.attendance && safeStudent.attendance[String(d)] === 'present') {
      attendancePresent += 1;
    }
  }
  const attendancePct = currentDay > 0 ? Math.round((attendancePresent / currentDay) * 100) : 0;
  const status = determineStatus(progressPct, currentDay);
  const streak = computeStreak(safeStudent.activityDates);

  const highestUnlockedLevel =
    levels.find((l) => l.status === 'in-progress')?.level ||
    levels.find((l) => l.status === 'available')?.level ||
    completedLevelsCount ||
    1;

  const practicalChecklist = practicalExercises.map((ex) => ({
    ...ex,
    completed: Boolean(problemProgress[ex.linkedProblemId] && problemProgress[ex.linkedProblemId].correct)
  }));

  return {
    progressPct,
    solvedProblems,
    totalProblems: activeProblems.length,
    outcomesCompleted: completedOutcomes.size,
    totalOutcomes: validOutcomeIds.size,
    completedLevelsCount,
    highestUnlockedLevel,
    tasksDoneThisWeek,
    xp: totalXp,
    stars: totalStars,
    maxStars: 30,
    badges: earnedBadges,
    allBadges: BADGE_DEFS,
    streak,
    attendancePresent,
    attendanceTotalDays: currentDay,
    attendancePct,
    expectedProgressPct: expectedProgressForLevel(currentDay),
    status,
    levels,
    problemsPerLevel,
    practicalChecklist
  };
}

module.exports = {
  BADGE_DEFS,
  localToday,
  formatTimestamp,
  checkProblemAnswer,
  sanitizeProblemForClient,
  problemsOfLevel,
  expectedProgressForLevel,
  determineStatus,
  isLevelUnlocked,
  computeStreak,
  calculateStudentProgress
};
