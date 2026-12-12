const express = require('express');
const { readStore } = require('../store');

const router = express.Router();

router.get('/', (_req, res) => {
  const store = readStore();
  return res.json({
    cohort: store.cohort,
    course: store.course
  });
});

module.exports = router;
