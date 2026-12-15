const { writeStore, getStorePath } = require('./store');
const { createSeedData } = require('./seed');

const seed = createSeedData();
const facultyUsers = (seed.users || []).filter((u) => u.role === 'faculty');

const defaultCohort = {
  id: 'cohort_default',
  name: seed.cohort.name,
  code: 'BATCH-A',
  currentDay: 1,
  completedLectures: [1],
  levelOverrides: {}
};

const cleanData = {
  cohort: {
    name: defaultCohort.name,
    currentDay: 1,
    completedLectures: [1],
    levelOverrides: {}
  },
  cohorts: [defaultCohort],
  course: seed.course,
  problems: seed.problems,
  users: facultyUsers,
  students: {},
  sessions: {}
};

writeStore(cleanData);
console.log(
  `Clean store restored at ${getStorePath()} (0 fake students, ${facultyUsers.length} authorized faculty account).`
);
