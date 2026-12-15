const fs = require('fs');
const path = require('path');
const { PROBLEMS } = require('./problems');

const REMOTE_STORE_KEY = process.env.UPSTASH_STORE_KEY || 'tensor_bridge_portal_store_v1';
let remoteCache = null;
let remoteDirty = false;

function isRemoteStoreConfigured() {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_URL.trim() &&
      process.env.UPSTASH_REDIS_REST_TOKEN &&
      process.env.UPSTASH_REDIS_REST_TOKEN.trim()
  );
}

function resetRemoteCacheForTest() {
  remoteCache = null;
  remoteDirty = false;
}

async function hydrateStoreFromRemote(fetchImpl = fetch) {
  if (!isRemoteStoreConfigured()) return null;
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.trim().replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN.trim();
  const res = await fetchImpl(`${baseUrl}/get/${encodeURIComponent(REMOTE_STORE_KEY)}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis read failed (${res.status})`);
  }
  const payload = await res.json();
  if (payload && typeof payload.result === 'string' && payload.result.length > 0) {
    remoteCache = JSON.parse(payload.result);
    remoteDirty = false;
  } else {
    remoteCache = null;
  }
  return remoteCache;
}

async function flushStoreToRemote(fetchImpl = fetch) {
  if (!isRemoteStoreConfigured() || !remoteDirty || !remoteCache) return false;
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.trim().replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN.trim();
  const res = await fetchImpl(`${baseUrl}/set/${encodeURIComponent(REMOTE_STORE_KEY)}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'text/plain; charset=utf-8'
    },
    body: JSON.stringify(remoteCache)
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis write failed (${res.status})`);
  }
  remoteDirty = false;
  return true;
}

function getStorePath() {
  if (process.env.STORE_PATH) {
    return path.resolve(process.env.STORE_PATH);
  }
  if (process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join('/tmp', 'tensor-bridge-store.json');
  }
  return path.join(__dirname, '..', 'data', 'store.json');
}

function readStore() {
  if (isRemoteStoreConfigured()) {
    return remoteCache;
  }
  const filePath = getStorePath();
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw);
}

function writeStore(data) {
  if (isRemoteStoreConfigured()) {
    remoteCache = data;
    remoteDirty = true;
    return;
  }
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
    cohortId: user.cohortId || 'cohort_default',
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
  if (!stu.cohortId) {
    stu.cohortId = (user && user.cohortId) || 'cohort_default';
    changed = true;
  }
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
  if (!Array.isArray(data.problems) || data.problems.length === 0) {
    data.problems = JSON.parse(JSON.stringify(PROBLEMS));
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

function getCohortsFromStore(store) {
  if (store && Array.isArray(store.cohorts) && store.cohorts.length > 0) {
    return store.cohorts;
  }
  const legacy = (store && store.cohort) || {};
  return [
    {
      id: 'cohort_default',
      name: legacy.name || 'AI-Camp Entry Cohort · Batch A',
      code: 'BATCH-A',
      currentDay: Number(legacy.currentDay) || 1,
      completedLectures: Array.isArray(legacy.completedLectures) ? legacy.completedLectures : [1],
      levelOverrides:
        legacy.levelOverrides && typeof legacy.levelOverrides === 'object' ? legacy.levelOverrides : {}
    }
  ];
}

function getStudentCohort(store, student) {
  const cohorts = getCohortsFromStore(store);
  const targetId = student && student.cohortId;
  return cohorts.find((c) => c.id === targetId) || cohorts[0];
}

function getProblemsFromStore(store) {
  return store && Array.isArray(store.problems) && store.problems.length > 0
    ? store.problems
    : PROBLEMS;
}

module.exports = {
  getStorePath,
  isRemoteStoreConfigured,
  hydrateStoreFromRemote,
  flushStoreToRemote,
  resetRemoteCacheForTest,
  readStore,
  writeStore,
  createBlankStudentRecord,
  getOrCreateStudentRecord,
  getCohortsFromStore,
  getStudentCohort,
  getProblemsFromStore,
  ensureStore,
  mutateStore
};
