const fs = require('fs');
const path = require('path');
const { PROBLEMS } = require('./problems');

const LEGACY_STORE_KEY = process.env.UPSTASH_STORE_KEY || 'tensor_bridge_portal_store_v1';
const REDIS_META_KEY = 'tb:meta';
const REDIS_META_VER_KEY = 'tb:meta_ver';
const REDIS_USERS_KEY = 'tb:users';
const REDIS_STUDENTS_KEY = 'tb:students';
const REDIS_SESSIONS_KEY = 'tb:sessions';

let remoteCache = null;
let remoteDirty = false;
let remoteSnapshot = null;
let remoteHydrated = {
  users: false,
  students: false,
  sessions: false
};
let cachedMetaVer = null;
let cachedMetaObj = null;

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
  remoteSnapshot = null;
  remoteHydrated = {
    users: false,
    students: false,
    sessions: false
  };
  cachedMetaVer = null;
  cachedMetaObj = null;
}

function parseRedisHashResult(raw) {
  const out = {};
  if (!raw) return out;
  if (Array.isArray(raw)) {
    for (let i = 0; i + 1 < raw.length; i += 2) {
      out[String(raw[i])] = raw[i + 1];
    }
    return out;
  }
  if (typeof raw === 'object') {
    return raw;
  }
  return out;
}

function serializeMeta(data) {
  return JSON.stringify({
    cohort: data.cohort,
    cohorts: data.cohorts,
    course: data.course,
    problems: data.problems
  });
}

function createSnapshot(data) {
  const users = new Map();
  for (const u of data.users || []) {
    if (u && u.id) users.set(u.id, JSON.stringify(u));
  }
  const students = new Map();
  for (const [id, stu] of Object.entries(data.students || {})) {
    students.set(id, JSON.stringify(stu));
  }
  const sessions = new Map();
  for (const [tok, sess] of Object.entries(data.sessions || {})) {
    sessions.set(tok, JSON.stringify(sess));
  }
  return {
    meta: serializeMeta(data),
    users,
    students,
    sessions
  };
}

async function runUpstashPipeline(commands, fetchImpl = fetch) {
  const baseUrl = process.env.UPSTASH_REDIS_REST_URL.trim().replace(/\/+$/, '');
  const token = process.env.UPSTASH_REDIS_REST_TOKEN.trim();
  const res = await fetchImpl(`${baseUrl}/pipeline`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(commands)
  });
  if (!res.ok) {
    throw new Error(`Upstash Redis pipeline failed (${res.status})`);
  }
  return res.json();
}

async function hydrateStoreFromRemote(fetchImpl = fetch, options = {}) {
  if (!isRemoteStoreConfigured()) return null;

  const scope = options.scope || 'full';
  const studentId = options.studentId || '';
  const sessionToken = options.sessionToken || '';

  // Check lightweight meta version first on warm containers
  const cmds = [['GET', REDIS_META_VER_KEY]];
  const needMetaFetch = !cachedMetaObj || cachedMetaVer === null;
  if (needMetaFetch) {
    cmds.push(['GET', REDIS_META_KEY], ['GET', LEGACY_STORE_KEY]);
  }

  if (scope === 'student' && studentId) {
    cmds.push(['HGETALL', REDIS_USERS_KEY]);
    cmds.push(['HGET', REDIS_STUDENTS_KEY, studentId]);
    cmds.push(sessionToken ? ['HGET', REDIS_SESSIONS_KEY, sessionToken] : ['HGETALL', REDIS_SESSIONS_KEY]);
  } else if (scope === 'auth') {
    cmds.push(['HGETALL', REDIS_USERS_KEY]);
    cmds.push(sessionToken ? ['HGET', REDIS_SESSIONS_KEY, sessionToken] : ['HGETALL', REDIS_SESSIONS_KEY]);
  } else if (scope === 'full') {
    cmds.push(['HGETALL', REDIS_USERS_KEY]);
    cmds.push(['HGETALL', REDIS_STUDENTS_KEY]);
    cmds.push(['HGETALL', REDIS_SESSIONS_KEY]);
  }

  const results = await runUpstashPipeline(cmds, fetchImpl);
  let idx = 0;
  const remoteMetaVer = results[idx++]?.result ?? null;

  let metaRaw = null;
  let legacyRaw = null;
  if (needMetaFetch) {
    metaRaw = results[idx++]?.result ?? null;
    legacyRaw = results[idx++]?.result ?? null;
  }

  let metaObj = null;
  if (!needMetaFetch && remoteMetaVer !== null && String(remoteMetaVer) === String(cachedMetaVer)) {
    metaObj = cachedMetaObj;
  } else if (!needMetaFetch) {
    // Meta version changed on another container — fetch fresh tb:meta once
    const metaRes = await runUpstashPipeline([['GET', REDIS_META_KEY]], fetchImpl);
    const freshRaw = metaRes[0] && metaRes[0].result;
    if (typeof freshRaw === 'string' && freshRaw.length > 0) {
      metaObj = JSON.parse(freshRaw);
      cachedMetaObj = metaObj;
      cachedMetaVer = remoteMetaVer !== null ? String(remoteMetaVer) : '0';
    }
  } else if (typeof metaRaw === 'string' && metaRaw.length > 0) {
    metaObj = JSON.parse(metaRaw);
    cachedMetaObj = metaObj;
    cachedMetaVer = remoteMetaVer !== null ? String(remoteMetaVer) : '0';
  }

  if (metaObj) {
    let users = [];
    let students = {};
    let sessions = {};

    if (scope === 'student' && studentId) {
      const usersRaw = parseRedisHashResult(results[idx++]?.result);
      users = Object.values(usersRaw).map((v) => (typeof v === 'string' ? JSON.parse(v) : v));

      const singleStuRaw = results[idx++]?.result;
      if (typeof singleStuRaw === 'string' && singleStuRaw.length > 0) {
        students[studentId] = JSON.parse(singleStuRaw);
      }

      const sessResult = results[idx++]?.result;
      if (sessionToken) {
        if (typeof sessResult === 'string' && sessResult.length > 0) {
          sessions[sessionToken] = JSON.parse(sessResult);
        }
      } else {
        const sessionsRaw = parseRedisHashResult(sessResult);
        for (const [tok, v] of Object.entries(sessionsRaw)) {
          sessions[tok] = typeof v === 'string' ? JSON.parse(v) : v;
        }
      }
      remoteHydrated = {
        users: true,
        students: false,
        sessions: !sessionToken
      };
    } else if (scope === 'auth') {
      const usersRaw = parseRedisHashResult(results[idx++]?.result);
      users = Object.values(usersRaw).map((v) => (typeof v === 'string' ? JSON.parse(v) : v));
      const sessResult = results[idx++]?.result;
      if (sessionToken) {
        if (typeof sessResult === 'string' && sessResult.length > 0) {
          sessions[sessionToken] = JSON.parse(sessResult);
        }
      } else {
        const sessionsRaw = parseRedisHashResult(sessResult);
        for (const [tok, v] of Object.entries(sessionsRaw)) {
          sessions[tok] = typeof v === 'string' ? JSON.parse(v) : v;
        }
      }
      remoteHydrated = {
        users: true,
        students: false,
        sessions: !sessionToken
      };
    } else if (scope === 'course') {
      remoteHydrated = {
        users: false,
        students: false,
        sessions: false
      };
    } else {
      const usersRaw = parseRedisHashResult(results[idx++]?.result);
      const studentsRaw = parseRedisHashResult(results[idx++]?.result);
      const sessionsRaw = parseRedisHashResult(results[idx++]?.result);
      users = Object.values(usersRaw).map((v) => (typeof v === 'string' ? JSON.parse(v) : v));
      for (const [id, v] of Object.entries(studentsRaw)) {
        students[id] = typeof v === 'string' ? JSON.parse(v) : v;
      }
      for (const [tok, v] of Object.entries(sessionsRaw)) {
        sessions[tok] = typeof v === 'string' ? JSON.parse(v) : v;
      }
      remoteHydrated = {
        users: true,
        students: true,
        sessions: true
      };
    }

    remoteCache = {
      cohort: metaObj.cohort,
      cohorts: metaObj.cohorts,
      course: metaObj.course,
      problems: metaObj.problems,
      users,
      students,
      sessions
    };
    remoteSnapshot = createSnapshot(remoteCache);
    remoteDirty = false;
    return remoteCache;
  }

  // Seamless one-time migration from legacy single-key JSON store if present
  if (typeof legacyRaw === 'string' && legacyRaw.length > 0) {
    remoteCache = JSON.parse(legacyRaw);
    remoteHydrated = {
      users: true,
      students: true,
      sessions: true
    };
    remoteSnapshot = {
      meta: null,
      users: new Map(),
      students: new Map(),
      sessions: new Map()
    };
    remoteDirty = true;
    return remoteCache;
  }

  remoteCache = null;
  remoteHydrated = {
    users: true,
    students: true,
    sessions: true
  };
  remoteSnapshot = {
    meta: null,
    users: new Map(),
    students: new Map(),
    sessions: new Map()
  };
  remoteDirty = false;
  return null;
}

function diffHashEntries(commands, hashKey, entries, prevMap, allowDeletes) {
  const nextKeys = new Set();
  for (const [key, val] of entries) {
    if (!key) continue;
    const serialized = JSON.stringify(val);
    nextKeys.add(key);
    if (prevMap.get(key) !== serialized) {
      commands.push(['HSET', hashKey, key, serialized]);
    }
  }
  if (allowDeletes) {
    for (const oldKey of prevMap.keys()) {
      if (!nextKeys.has(oldKey)) {
        commands.push(['HDEL', hashKey, oldKey]);
      }
    }
  }
}

async function flushStoreToRemote(fetchImpl = fetch) {
  if (!isRemoteStoreConfigured() || !remoteDirty || !remoteCache) return false;
  const prev = remoteSnapshot || {
    meta: null,
    users: new Map(),
    students: new Map(),
    sessions: new Map()
  };

  const commands = [];
  const nextMeta = serializeMeta(remoteCache);
  if (nextMeta !== prev.meta) {
    commands.push(['SET', REDIS_META_KEY, nextMeta]);
    commands.push(['INCR', REDIS_META_VER_KEY]);
    cachedMetaObj = JSON.parse(nextMeta);
    cachedMetaVer = String((Number(cachedMetaVer) || 0) + 1);
  }

  const userEntries = (remoteCache.users || []).filter((u) => u && u.id).map((u) => [u.id, u]);
  diffHashEntries(commands, REDIS_USERS_KEY, userEntries, prev.users, remoteHydrated.users);
  diffHashEntries(
    commands,
    REDIS_STUDENTS_KEY,
    Object.entries(remoteCache.students || {}),
    prev.students,
    remoteHydrated.students
  );
  diffHashEntries(
    commands,
    REDIS_SESSIONS_KEY,
    Object.entries(remoteCache.sessions || {}),
    prev.sessions,
    remoteHydrated.sessions
  );

  if (commands.length > 0) {
    await runUpstashPipeline(commands, fetchImpl);
  }
  remoteSnapshot = createSnapshot(remoteCache);
  remoteDirty = false;
  return commands.length > 0;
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
  if (!stu.cohortId || (user && user.emailVerified === false && user.cohortId && stu.cohortId !== user.cohortId)) {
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
  const shouldBackfillMissingStudents = !isRemoteStoreConfigured() || remoteHydrated.students;
  for (const user of data.users || []) {
    if (user.role === 'student') {
      const existing = data.students[user.id];
      if (!existing) {
        if (shouldBackfillMissingStudents) {
          data.students[user.id] = createBlankStudentRecord(user, criteria);
          dirty = true;
        }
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
