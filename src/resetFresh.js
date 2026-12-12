const { writeStore, getStorePath } = require('./store');
const { createSeedData } = require('./seed');

const seed = createSeedData();
const facultyUsers = (seed.users || []).filter((u) => u.role === 'faculty');

const cleanData = {
  cohort: {
    name: seed.cohort.name,
    currentDay: 1,
    completedLectures: [1],
    levelOverrides: {}
  },
  course: seed.course,
  users: facultyUsers,
  students: {},
  sessions: {}
};

writeStore(cleanData);
console.log(
  `Clean store restored at ${getStorePath()} (0 fake students, ${facultyUsers.length} authorized faculty account).`
);
