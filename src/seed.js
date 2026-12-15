const bcrypt = require('bcryptjs');
const { PROBLEMS } = require('./problems');
const { localToday } = require('./progress');

const DAILY_SCHEDULE = [
  { activity: 'Concept explanation', duration: '30 min' },
  { activity: 'Practical demonstration', duration: '30 min' },
  { activity: 'Student practice', duration: '30 min' },
  { activity: 'Logical thinking exercises', duration: '30 min' }
];

const LOGICAL_MODULE_STEPS = [
  'Understanding a given problem.',
  'Identifying input and expected output.',
  'Breaking problems into smaller steps.',
  'Developing step-by-step solutions.',
  'Explaining the reasoning behind a solution.'
];

const INTERVIEW_CRITERIA = [
  { key: 'cppFundamentals', label: 'Understanding of C++ fundamentals' },
  { key: 'logicalThinking', label: 'Logical thinking and problem-solving' },
  { key: 'conceptUnderstanding', label: 'Understanding of concepts taught' },
  { key: 'programExplanation', label: 'Ability to explain their own programs' },
  { key: 'learningAttitude', label: 'Learning attitude and curiosity' }
];

const COURSE_DATA = {
  title: 'Tensor School · C++ & Logical Thinking Bridge Course',
  programme: {
    duration: '2 weeks (10 working days / 10 levels)',
    language: 'C++',
    level: 'Beginner',
    dailyDuration: '2 hours',
    teachingMethod:
      'Live online classes led by a #15 competitive programming instructor, with practical demonstrations and individual problem-solving practice.',
    finalSelection:
      'Personal interview (online for students outside Hyderabad and Bengaluru; in-person for students living in Hyderabad or Bengaluru). No online examinations or coding entrance tests.',
    recruitmentNote:
      'Completing the AI-Camp does not guarantee automatic recruitment. Final recruitment is based on demonstrated understanding, participation and interview performance.',
    flowSteps: [
      'AI-Camp Winners',
      '10-Level Bridge Course',
      'Personal Interview',
      'Final Recruitment'
    ]
  },
  objectives: [
    'Introduce basic C++ programming.',
    'Develop familiarity with writing and executing programs.',
    'Teach basic arithmetic operations.',
    'Introduce loops and conditional statements.',
    'Develop an understanding of basic programming patterns.',
    'Improve logical thinking and problem-solving abilities.',
    "Evaluate students' understanding and learning attitude."
  ],
  practicalExercises: [
    { id: 'ex1', number: 1, title: 'Print Hello World.', linkedProblemId: 'l1_p5', level: 1 },
    { id: 'ex2', number: 2, title: 'Addition of two numbers.', linkedProblemId: 'l3_p5', level: 3 },
    { id: 'ex3', number: 3, title: 'Subtraction of two numbers.', linkedProblemId: 'l3_p5', level: 3 },
    { id: 'ex4', number: 4, title: 'Multiplication of two numbers.', linkedProblemId: 'l3_p5', level: 3 },
    { id: 'ex5', number: 5, title: 'Division of two numbers.', linkedProblemId: 'l3_p5', level: 3 },
    { id: 'ex6', number: 6, title: 'Print numbers from 1 to 10.', linkedProblemId: 'l5_p5', level: 5 },
    { id: 'ex7', number: 7, title: 'Print multiplication tables.', linkedProblemId: 'l5_p5', level: 5 },
    { id: 'ex8', number: 8, title: 'Print basic star patterns.', linkedProblemId: 'l8_p5', level: 8 }
  ],
  logicalThinkingModuleSteps: LOGICAL_MODULE_STEPS,
  learningOutcomes: [
    { id: 'lo1', text: 'Write and execute basic C++ programs.' },
    { id: 'lo2', text: 'Perform simple arithmetic operations.' },
    { id: 'lo3', text: 'Understand basic loops and conditions.' },
    { id: 'lo4', text: 'Print simple number and star patterns.' },
    { id: 'lo5', text: 'Approach simple problems logically.' },
    { id: 'lo6', text: 'Explain their own programs confidently.' }
  ],
  interviewCriteria: INTERVIEW_CRITERIA,
  levels: [
    {
      level: 1,
      week: 1,
      weekTitle: 'Week 1 — C++ Fundamentals',
      title: 'Introduction to C++, Hello World program and cout.',
      summary: 'Understand programming and compilers, master the C++ skeleton (#include <iostream>, using namespace std;, int main(), cout, return 0;), and solve 6 challenges (2 Easy, 2 Medium, 2 Hard).',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 2,
      week: 1,
      weekTitle: 'Week 1 — C++ Fundamentals',
      title: 'Variables, data types and cin.',
      summary: 'Use int, float, double, char and string boxes, display values with cout, and read keyboard input via cin across 6 graded challenges.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 3,
      week: 1,
      weekTitle: 'Week 1 — C++ Fundamentals',
      title: 'Addition, subtraction, multiplication and division.',
      summary: 'Master +, -, *, / and % remainder operators and avoid integer-division decimal loss across 6 graded problems.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 4,
      week: 1,
      weekTitle: 'Week 1 — C++ Fundamentals',
      title: 'Introduction to if-else statements.',
      summary: 'Build decision branches with comparison operators (== != > < >= <=), logical && / || / !, if, if-else, and else-if ladders.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 5,
      week: 1,
      weekTitle: 'Week 1 — C++ Fundamentals',
      title: 'Introduction to for loops.',
      summary: 'Control repetition cleanly with initialization, condition, and increment/decrement updates, plus multiplication tables and running sums.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 6,
      week: 2,
      weekTitle: 'Week 2 — Basic Programming & Logical Thinking',
      title: 'Simple programs using loops.',
      summary: 'Trace loop bounds (< vs <=), combine if inside for loops, and compute totals up to N.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 7,
      week: 2,
      weekTitle: 'Week 2 — Basic Programming & Logical Thinking',
      title: 'Basic number patterns.',
      summary: 'Extract sequence rules before writing code and generate increasing, decreasing, and triangular number layouts.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 8,
      week: 2,
      weekTitle: 'Week 2 — Basic Programming & Logical Thinking',
      title: 'Basic star patterns.',
      summary: 'Coordinate outer row loops and inner column/space loops to print squares, triangles, and centered pyramids.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 9,
      week: 2,
      weekTitle: 'Week 2 — Basic Programming & Logical Thinking',
      title: 'Understanding logical problems and developing step-by-step solutions.',
      summary: 'Decompose problems into inputs, outputs, and plain-English steps before writing C++ and catch reasoning bugs cleanly.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    },
    {
      level: 10,
      week: 2,
      weekTitle: 'Week 2 — Basic Programming & Logical Thinking',
      title: 'Practice, revision and individual program explanation.',
      summary: 'Synthesize Levels 1–9 with debugging hunts, dry-run output traces, and confident plain-English explanation of your code.',
      schedule: DAILY_SCHEDULE,
      totalHours: '2 hours',
      logicalSteps: LOGICAL_MODULE_STEPS
    }
  ]
};

const STUDENT_PROFILES = [
  { id: 'stu01', name: 'Aarav Sharma', email: 'student01@tensorschool.org', solvedLevels: 5, partialNext: 3, outcomes: ['lo1', 'lo2', 'lo3', 'lo4'], presentDays: [1, 2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:20', interview: { status: 'Scheduled', date: '2026-12-12', result: '', criteria: { cppFundamentals: { rating: 'Strong', note: 'Solid grasp of cout, cin and loops.' }, logicalThinking: { rating: 'Strong', note: 'Traces step tables calmly.' } } }, comments: [{ id: 'cm1', author: 'Prof. Anita Verma', text: 'Great clarity explaining your for-loop sum program in Level 5. Solve the remaining 2 Level 6 problems to unlock Level 7 after lecture!', createdAt: '2026-12-06' }] },
  { id: 'stu02', name: 'Diya Nair', email: 'student02@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3', 'lo4', 'lo5'], presentDays: [1, 2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:45', interview: { status: 'Completed', date: '2026-12-06', result: 'Pass recommended', criteria: { cppFundamentals: { rating: 'Strong', note: 'Clean syntax and division handling.' }, logicalThinking: { rating: 'Strong', note: 'Breaks problems cleanly.' }, conceptUnderstanding: { rating: 'Strong', note: 'Explains loop bounds accurately.' }, programExplanation: { rating: 'Strong', note: 'Confident walkthrough without jargon.' }, learningAttitude: { rating: 'Strong', note: 'Asks thoughtful edge-case questions.' } } }, comments: [{ id: 'cm2', author: 'Prof. Anita Verma', text: 'Finished all 6 unlocked levels with 3-star precision.', createdAt: '2026-12-06' }] },
  { id: 'stu03', name: 'Rohan Kulkarni', email: 'student03@tensorschool.org', solvedLevels: 5, partialNext: 1, outcomes: ['lo1', 'lo2'], presentDays: [1, 2, 3, 5, 6], lastActivity: '2026-12-06 09:40', interview: { status: 'Scheduled', date: '2026-12-12', result: '' }, comments: [{ id: 'cm3', author: 'Prof. Anita Verma', text: 'Complete the remaining 4 problems in Level 6.', createdAt: '2026-12-06' }] },
  { id: 'stu04', name: 'Sneha Iyer', email: 'student04@tensorschool.org', solvedLevels: 2, partialNext: 1, outcomes: ['lo1'], presentDays: [1, 2, 4], lastActivity: '2026-12-04 16:15', interview: { status: 'Not scheduled', date: '', result: '' }, comments: [{ id: 'cm4', author: 'Prof. Anita Verma', text: 'Complete Level 3 arithmetic challenges to unlock Level 4.', createdAt: '2026-12-05' }] },
  { id: 'stu05', name: 'Kabir Mehta', email: 'student05@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3'], presentDays: [1, 2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:10', interview: { status: 'Scheduled', date: '2026-12-13', result: '' }, comments: [] },
  { id: 'stu06', name: 'Ananya Rao', email: 'student06@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3', 'lo4'], presentDays: [1, 2, 3, 4, 5], lastActivity: '2026-12-06 10:55', interview: { status: 'Completed', date: '2026-12-06', result: 'Pass recommended', criteria: { cppFundamentals: { rating: 'Strong', note: 'Accurate.' }, logicalThinking: { rating: 'Strong', note: 'Decomposes puzzles well.' }, conceptUnderstanding: { rating: 'Developing', note: 'Keep checking < vs <= bounds.' }, programExplanation: { rating: 'Strong', note: 'Clear verbal reasoning.' }, learningAttitude: { rating: 'Strong', note: 'Very proactive in labs.' } } }, comments: [] },
  { id: 'stu07', name: 'Vikram Joshi', email: 'student07@tensorschool.org', solvedLevels: 4, partialNext: 2, outcomes: ['lo1', 'lo2'], presentDays: [1, 2, 3, 4, 6], lastActivity: '2026-12-05 17:05', interview: { status: 'Not scheduled', date: '', result: '' }, comments: [{ id: 'cm7', author: 'Prof. Anita Verma', text: 'Finish Level 5 loop challenges to catch up with Level 6.', createdAt: '2026-12-06' }] },
  { id: 'stu08', name: 'Priya Deshmukh', email: 'student08@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3', 'lo4'], presentDays: [1, 2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:30', interview: { status: 'Scheduled', date: '2026-12-13', result: '' }, comments: [] },
  { id: 'stu09', name: 'Arjun Reddy', email: 'student09@tensorschool.org', solvedLevels: 3, partialNext: 1, outcomes: ['lo1', 'lo2'], presentDays: [1, 3, 5], lastActivity: '2026-12-05 14:20', interview: { status: 'Completed', date: '2026-12-06', result: 'Further review', criteria: { cppFundamentals: { rating: 'Developing', note: 'Needs extra semicolon/condition practice.' }, logicalThinking: { rating: 'Developing', note: 'Works well when guided step by step.' }, conceptUnderstanding: { rating: 'Needs support', note: 'Loops need reinforcement.' }, programExplanation: { rating: 'Developing', note: 'Explains variables well, struggles on loop updates.' }, learningAttitude: { rating: 'Strong', note: 'Very attentive when helped.' } } }, comments: [{ id: 'cm9', author: 'Prof. Anita Verma', text: 'Attend practice clinic to complete Level 4 conditional challenges.', createdAt: '2026-12-06' }] },
  { id: 'stu10', name: 'Meera Krishnan', email: 'student10@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3'], presentDays: [2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:02', interview: { status: 'Scheduled', date: '2026-12-14', result: '' }, comments: [] },
  { id: 'stu11', name: 'Siddharth Gupta', email: 'student11@tensorschool.org', solvedLevels: 5, partialNext: 3, outcomes: ['lo1', 'lo2', 'lo3'], presentDays: [1, 2, 3, 4, 5], lastActivity: '2026-12-05 18:10', interview: { status: 'Not scheduled', date: '', result: '' }, comments: [] },
  { id: 'stu12', name: 'Kavya Bansal', email: 'student12@tensorschool.org', solvedLevels: 6, partialNext: 0, outcomes: ['lo1', 'lo2', 'lo3', 'lo4', 'lo5'], presentDays: [1, 2, 3, 4, 5, 6], lastActivity: '2026-12-06 11:50', interview: { status: 'Scheduled', date: '2026-12-14', result: '' }, comments: [{ id: 'cm12', author: 'Prof. Anita Verma', text: 'Excellent dry-run tracing across Level 6 loops.', createdAt: '2026-12-06' }] }
];

function emptyCriteria() {
  const obj = {};
  for (const c of INTERVIEW_CRITERIA) {
    obj[c.key] = { rating: 'Developing', note: '' };
  }
  return obj;
}

function buildSeedProblemProgress(solvedLevels, partialNext) {
  const map = {};
  for (const p of PROBLEMS) {
    if (p.level <= solvedLevels || (p.level === solvedLevels + 1 && p.number <= partialNext)) {
      const firstTry = p.number <= 4 || solvedLevels >= 6;
      map[p.id] = {
        attempts: firstTry ? 1 : 2,
        correct: true,
        firstTry,
        hintsUsed: 0
      };
    }
  }
  return map;
}

function buildSeedExplanations(solvedLevels) {
  const samples = {
    1: 'My program starts inside int main(), uses cout to send text to the screen, and returns 0 when finished.',
    2: 'I declared int age and string name boxes so cin reads the user values and cout prints a greeting.',
    3: 'I used double for division so 7.0 / 2 keeps the 0.5 decimal instead of getting cut off by integer division.',
    4: 'The if condition checks marks >= 40 first; if true it prints Pass, otherwise the else block prints Fail.',
    5: 'My for loop initializes i = 1, repeats while i <= 10, adds i into sum each round, and increments i++.'
  };
  const notes = {};
  for (let lvl = 1; lvl <= Math.min(solvedLevels, 5); lvl += 1) {
    notes[String(lvl)] = samples[lvl];
  }
  return notes;
}

function buildRecentDates(count) {
  const dates = [];
  const today = localToday();
  const base = new Date(`${today}T00:00:00Z`);
  for (let i = 0; i < count; i += 1) {
    const d = new Date(base);
    d.setUTCDate(base.getUTCDate() - i);
    dates.push(d.toISOString().slice(0, 10));
  }
  return dates;
}

function createSeedData() {
  const facultyHash = bcrypt.hashSync('Faculty@123', 10);
  const studentHash = bcrypt.hashSync('Student@123', 10);

  const users = [
    {
      id: 'fac01',
      name: 'Bandale Aditya',
      email: 'bandaleaditya04567@gmail.com',
      role: 'faculty',
      emailVerified: true,
      passwordHash: facultyHash
    }
  ];

  const students = {};
  for (const prof of STUDENT_PROFILES) {
    users.push({
      id: prof.id,
      name: prof.name,
      email: prof.email,
      role: 'student',
      cohortId: 'cohort_default',
      emailVerified: true,
      passwordHash: studentHash
    });

    const attendance = {};
    for (let d = 1; d <= 10; d += 1) {
      if (d <= 6) {
        attendance[String(d)] = prof.presentDays.includes(d) ? 'present' : 'absent';
      }
    }

    const baseCriteria = emptyCriteria();
    if (prof.interview.criteria) {
      for (const [k, v] of Object.entries(prof.interview.criteria)) {
        baseCriteria[k] = { ...v };
      }
    }

    students[prof.id] = {
      id: prof.id,
      name: prof.name,
      email: prof.email,
      cohortId: 'cohort_default',
      problemProgress: buildSeedProblemProgress(prof.solvedLevels, prof.partialNext),
      completedOutcomeIds: [...prof.outcomes],
      programExplanations: buildSeedExplanations(prof.solvedLevels),
      activityDates: buildRecentDates(prof.solvedLevels >= 5 ? 4 : prof.solvedLevels >= 4 ? 2 : 0),
      attendance,
      lastActivity: prof.lastActivity,
      facultyComments: prof.comments,
      interview: {
        status: prof.interview.status,
        date: prof.interview.date || '',
        result: prof.interview.result || '',
        criteria: baseCriteria
      }
    };
  }

  const defaultCohort = {
    id: 'cohort_default',
    name: 'AI-Camp Entry Cohort · Batch A',
    code: 'BATCH-A',
    currentDay: 6,
    completedLectures: [1, 2, 3, 4, 5, 6],
    levelOverrides: {}
  };

  return {
    cohort: {
      name: defaultCohort.name,
      currentDay: defaultCohort.currentDay,
      completedLectures: [...defaultCohort.completedLectures],
      levelOverrides: {}
    },
    cohorts: [defaultCohort],
    course: COURSE_DATA,
    problems: JSON.parse(JSON.stringify(PROBLEMS)),
    users,
    students,
    sessions: {}
  };
}

function createCleanSeedData() {
  const full = createSeedData();
  const facultyUsers = (full.users || []).filter((u) => u.role === 'faculty');
  const defaultCohort = {
    id: 'cohort_default',
    name: full.cohort.name,
    code: 'BATCH-A',
    currentDay: 1,
    completedLectures: [1],
    levelOverrides: {}
  };
  return {
    cohort: {
      name: defaultCohort.name,
      currentDay: 1,
      completedLectures: [1],
      levelOverrides: {}
    },
    cohorts: [defaultCohort],
    course: full.course,
    problems: full.problems,
    users: facultyUsers,
    students: {},
    sessions: {}
  };
}

module.exports = {
  COURSE_DATA,
  INTERVIEW_CRITERIA,
  createSeedData,
  createCleanSeedData
};
