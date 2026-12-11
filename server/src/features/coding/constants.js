// Coding Problem Bank (Member 5): shared limits and options.

const DIFFICULTIES = ["Easy", "Medium", "Hard"];
const DIFFICULTY_RANK = { Easy: 1, Medium: 2, Hard: 3 };

// A fixed topic list keeps filters meaningful (no "dp" vs "DP" vs "dynamic programming").
const TOPICS = [
  "Arrays",
  "Strings",
  "Hash Table",
  "Two Pointers",
  "Sliding Window",
  "Stack",
  "Queue",
  "Linked List",
  "Trees",
  "Graphs",
  "Heap",
  "Binary Search",
  "Sorting",
  "Greedy",
  "Dynamic Programming",
  "Recursion",
  "Backtracking",
  "Math",
  "Bit Manipulation",
];

const LIMITS = {
  titleMin: 3,
  titleMax: 120,
  descriptionMin: 20,
  descriptionMax: 10000,
  topicsMin: 1,
  topicsMax: 5,
  timeLimitMin: 1,
  timeLimitMax: 5,
  samplesMin: 1,
  samplesMax: 2,
  hiddenTestsMin: 1,
  hiddenTestsMax: 10,
  sampleTextMax: 2000,
  explanationMax: 500,
  hiddenTextMax: 20000, // a hidden test typed into the form
  // Bigger hidden tests are uploaded as text files (so large inputs can test speed).
  testFileBytesMax: 1024 * 1024, // 1 MB input
  testOutputBytesMax: 64 * 1024, // 64 KB expected output (the code runner's limit)
  pageSizeMax: 50,
};

// Uploaded test files that never get attached to a problem are deleted after this long.
const TEST_FILE_TTL_MS = 24 * 60 * 60 * 1000;

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  easiest: { difficultyRank: 1, createdAt: -1 },
  hardest: { difficultyRank: -1, createdAt: -1 },
  saved: { bookmarkCount: -1, createdAt: -1 },
};

module.exports = { DIFFICULTIES, DIFFICULTY_RANK, LIMITS, SORTS, TEST_FILE_TTL_MS, TOPICS };
