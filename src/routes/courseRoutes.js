const express = require('express');
const { readStore, getCohortsFromStore } = require('../store');

const router = express.Router();

router.get('/', (_req, res) => {
  const store = readStore();
  const cohorts = getCohortsFromStore(store);
  return res.json({
    cohort: cohorts[0] || store.cohort,
    cohorts: cohorts.map((c) => ({ id: c.id, name: c.name, code: c.code })),
    course: store.course
  });
});

module.exports = router;
