const { writeStore, getStorePath } = require('./store');
const { createSeedData } = require('./seed');

const data = createSeedData();
writeStore(data);
console.log(`Seed data restored cleanly at ${getStorePath()} (${Object.keys(data.students).length} students + 1 faculty).`);
