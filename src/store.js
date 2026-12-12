const fs = require('fs');
const path = require('path');

function getStorePath() {
  return process.env.STORE_PATH
    ? path.resolve(process.env.STORE_PATH)
    : path.join(__dirname, '..', 'data', 'store.json');
}

function readStore() {
  const filePath = getStorePath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function writeStore(data) {
  const filePath = getStorePath();
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function createBlankStudentRecord(user, interviewCriteria = []) {
  const criteria = {};
  for (const c of interviewCriteria) {
    criteria[c.key] = { rating: 'Developing', note: '' };
  }
  return {
    id: user.id,
    name: user.name || 'Student',
    email: user.email || '',
    problemProgress: {},
    completedOutcomeIds: [],
    programExplanations: {},
    activityDates: [],
    attendance: {},
    selfPacedUnlock: false,
    unlockedLevels: [],
    lastActivity: 'Not started yet',
    facultyComments: [],
    interview: {
      status: 'Not scheduled',
      date: '',
      result: '',
      criteria
    }
  };
}

function normalizeStudentFields(stu, user, interviewCriteria = []) {
  let changed = false;
  if (!stu.id && user) { stu.id = user.id; changed = true; }
  if (!stu.name && user) { stu.name = user.name; changed = true; }
  if (!stu.email && user) { stu.email = user.email; changed = true; }
  if (!stu.problemProgress || typeof stu.problemProgress !== 'object') {
    stu.problemProgress = {};
    changed = true;
  }
  if (!Array.isArray(stu.completedOutcomeIds)) {
    stu.completedOutcomeIds = [];
    changed = true;
  }
  if (!stu.programExplanations || typeof stu.programExplanations !== 'object') {
    stu.programExplanations = {};
    changed = true;
  }
  if (!Array.isArray(stu.activityDates)) {
    stu.activityDates = [];
    changed = true;
  }
  if (!stu.attendance || typeof stu.attendance !== 'object') {
    stu.attendance = {};
    changed = true;
  }
  if (typeof stu.selfPacedUnlock !== 'boolean') {
    stu.selfPacedUnlock = false;
    changed = true;
  }
  if (!Array.isArray(stu.unlockedLevels)) {
    stu.unlockedLevels = [];
    changed = true;
  }
  if (!stu.lastActivity) {
    stu.lastActivity = 'Not started yet';
    changed = true;
  }
  if (!Array.isArray(stu.facultyComments)) {
    stu.facultyComments = [];
    changed = true;
  }
  if (!stu.interview || typeof stu.interview !== 'object') {
    stu.interview = { status: 'Not scheduled', date: '', result: '', criteria: {} };
    changed = true;
  }
  if (!stu.interview.criteria || typeof stu.interview.criteria !== 'object') {
    stu.interview.criteria = {};
    changed = true;
  }
  for (const c of interviewCriteria) {
    if (!stu.interview.criteria[c.key]) {
      stu.interview.criteria[c.key] = { rating: 'Developing', note: '' };
      changed = true;
    }
  }
  return changed;
}

function getOrCreateStudentRecord(store, studentId, persistIfCreated = false) {
  if (!store.students || typeof store.students !== 'object') {
    store.students = {};
  }
  const user = (store.users || []).find((u) => u.id === studentId && u.role === 'student');
  const criteria = (store.course && store.course.interviewCriteria) || [];
  let stu = store.students[studentId];
  let dirty = false;

  if (!stu) {
    if (!user) return null;
    stu = createBlankStudentRecord(user, criteria);
    store.students[studentId] = stu;
    dirty = true;
  } else if (normalizeStudentFields(stu, user, criteria)) {
    dirty = true;
  }

  if (dirty && persistIfCreated) {
    writeStore(store);
  }
  return stu;
}

function ensureStore(createDefaultFn) {
  let data = readStore();
  if (!data) {
    data = createDefaultFn();
    writeStore(data);
    return data;
  }

  let dirty = false;
  if (!data.course || !Array.isArray(data.course.levels)) {
    const fresh = createDefaultFn();
    data.course = fresh.course;
    dirty = true;
  }
  if (!data.cohort || !Array.isArray(data.cohort.completedLectures)) {
    const fresh = createDefaultFn();
    data.cohort = fresh.cohort;
    dirty = true;
  }
  if (!data.students || typeof data.students !== 'object') {
    data.students = {};
    dirty = true;
  }
  const criteria = (data.course && data.course.interviewCriteria) || [];
  for (const user of data.users || []) {
    if (user.role === 'student') {
      const existing = data.students[user.id];
      if (!existing) {
        data.students[user.id] = createBlankStudentRecord(user, criteria);
        dirty = true;
      } else if (normalizeStudentFields(existing, user, criteria)) {
        dirty = true;
      }
    }
  }
  if (dirty) {
    writeStore(data);
  }
  return data;
}

function mutateStore(mutatorFn) {
  const data = readStore();
  if (!data) {
    throw new Error('Data store has not been initialized.');
  }
  const result = mutatorFn(data);
  writeStore(data);
  return { data, result };
}

module.exports = {
  getStorePath,
  readStore,
  writeStore,
  createBlankStudentRecord,
  getOrCreateStudentRecord,
  ensureStore,
  mutateStore
};
