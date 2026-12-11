module.exports = [
  {
    "title": "Longest Unique Substring",
    "difficulty": "Medium",
    "topics": [
      "Strings",
      "Sliding Window",
      "Hash Table"
    ],
    "timeLimit": 2,
    "description": "Given a string `s` of lowercase letters, find the length of the **longest substring** that has no repeated characters.\n\nA substring is a continuous part of the string.\n\n### Input\nOne line with the string `s`.\n\n### Output\nPrint one integer: the length of the longest substring without repeating characters.\n\n### Constraints\n- 1 ≤ length of `s` ≤ 10^5\n- `s` has only lowercase letters",
    "samples": [
      {
        "input": "abcabcbb",
        "output": "3",
        "explanation": "The longest such substring is `abc`, with length 3."
      }
    ],
    "hiddenTests": [
      {
        "input": "bbbbb",
        "output": "1"
      },
      {
        "input": "pwwkew",
        "output": "3"
      },
      {
        "input": "a",
        "output": "1"
      },
      {
        "input": "dvdf",
        "output": "3"
      },
      {
        "input": "abcdefghijklmnopqrstuvwxyz",
        "output": "26"
      },
      {
        "input": "abba",
        "output": "2"
      },
      {
        "input": "tmmzuxt",
        "output": "5"
      },
      {
        "input": "aab",
        "output": "2"
      }
    ]
  },
  {
    "title": "Pair With Target Sum",
    "difficulty": "Easy",
    "topics": [
      "Arrays",
      "Hash Table"
    ],
    "timeLimit": 1,
    "description": "You are given `n` integers and a target value `t`. Exactly one pair of different positions `i < j` has `a[i] + a[j] = t`.\n\nPrint the two positions (0-based), smaller first.\n\n### Input\n- First line: `n` and `t`\n- Second line: the `n` integers\n\n### Output\nTwo integers `i j`.\n\n### Constraints\n- 2 ≤ n ≤ 10^5\n- -10^9 ≤ each integer, t ≤ 10^9",
    "samples": [
      {
        "input": "4 9\n2 7 11 15",
        "output": "0 1",
        "explanation": "2 + 7 = 9, at positions 0 and 1."
      },
      {
        "input": "3 6\n3 2 4",
        "output": "1 2"
      }
    ],
    "hiddenTests": [
      {
        "input": "2 6\n3 3",
        "output": "0 1"
      },
      {
        "input": "5 0\n-3 4 3 90 1",
        "output": "0 2"
      },
      {
        "input": "6 10\n1 2 3 5 8 11",
        "output": "1 4"
      },
      {
        "input": "4 -8\n-1 -2 -3 -5",
        "output": "2 3"
      },
      {
        "input": "7 100\n50 20 33 71 10 90 5",
        "output": "4 5"
      }
    ]
  },
  {
    "title": "Balanced Brackets",
    "difficulty": "Easy",
    "topics": [
      "Stack",
      "Strings"
    ],
    "timeLimit": 1,
    "description": "A string of brackets is **balanced** if every opening bracket `(`, `[` or `{` is closed by the matching bracket in the correct order.\n\nDecide whether the given string is balanced.\n\n### Input\nOne line containing only the characters `()[]{}`.\n\n### Output\nPrint `YES` if the string is balanced, otherwise `NO`.\n\n### Constraints\n- 1 ≤ length ≤ 10^5",
    "samples": [
      {
        "input": "{[()]}",
        "output": "YES",
        "explanation": "Every bracket is closed in the right order."
      },
      {
        "input": "([)]",
        "output": "NO",
        "explanation": "`(` is closed by `]`, which does not match."
      }
    ],
    "hiddenTests": [
      {
        "input": "()",
        "output": "YES"
      },
      {
        "input": "(((",
        "output": "NO"
      },
      {
        "input": ")(",
        "output": "NO"
      },
      {
        "input": "[]{}()",
        "output": "YES"
      },
      {
        "input": "{[]}(",
        "output": "NO"
      },
      {
        "input": "((([[[{{{}}}]]])))",
        "output": "YES"
      },
      {
        "input": "]",
        "output": "NO"
      },
      {
        "input": "{()[{}]}",
        "output": "YES"
      }
    ]
  },
  {
    "title": "Rotate an Array",
    "difficulty": "Easy",
    "topics": [
      "Arrays",
      "Math"
    ],
    "timeLimit": 1,
    "description": "Rotate an array of `n` numbers to the **right** by `k` steps. One step moves the last element to the front.\n\n### Input\n- First line: `n` and `k`\n- Second line: the `n` numbers\n\n### Output\nThe rotated array on one line, separated by spaces.\n\n### Constraints\n- 1 ≤ n ≤ 10^5\n- 0 ≤ k ≤ 10^9 (so `k` can be much bigger than `n`)",
    "samples": [
      {
        "input": "5 2\n1 2 3 4 5",
        "output": "4 5 1 2 3",
        "explanation": "After two steps: `5 1 2 3 4`, then `4 5 1 2 3`."
      }
    ],
    "hiddenTests": [
      {
        "input": "3 1\n7 8 9",
        "output": "9 7 8"
      },
      {
        "input": "4 4\n1 2 3 4",
        "output": "1 2 3 4"
      },
      {
        "input": "1 1000000000\n42",
        "output": "42"
      },
      {
        "input": "6 8\n1 2 3 4 5 6",
        "output": "5 6 1 2 3 4"
      },
      {
        "input": "5 0\n9 8 7 6 5",
        "output": "9 8 7 6 5"
      }
    ]
  },
  {
    "title": "Fewest Coins",
    "difficulty": "Medium",
    "topics": [
      "Dynamic Programming"
    ],
    "timeLimit": 2,
    "description": "You have unlimited coins of `n` different values. Find the **fewest coins** that add up to exactly `amount`.\n\nIf it cannot be done, print `-1`.\n\n### Input\n- First line: `n` and `amount`\n- Second line: the `n` coin values\n\n### Output\nOne integer: the fewest coins, or `-1`.\n\n### Constraints\n- 1 ≤ n ≤ 100\n- 0 ≤ amount ≤ 10^4\n- 1 ≤ each coin value ≤ 10^4",
    "samples": [
      {
        "input": "3 11\n1 2 5",
        "output": "3",
        "explanation": "11 = 5 + 5 + 1, which uses 3 coins."
      },
      {
        "input": "1 3\n2",
        "output": "-1",
        "explanation": "3 cannot be made from 2s."
      }
    ],
    "hiddenTests": [
      {
        "input": "1 0\n7",
        "output": "0"
      },
      {
        "input": "3 6249\n186 419 83",
        "output": "38"
      },
      {
        "input": "2 7\n2 4",
        "output": "-1"
      },
      {
        "input": "4 63\n1 5 10 25",
        "output": "6"
      },
      {
        "input": "3 100\n3 7 405",
        "output": "16"
      },
      {
        "input": "1 10000\n1",
        "output": "10000"
      }
    ]
  },
  {
    "title": "Count the Islands",
    "difficulty": "Medium",
    "topics": [
      "Graphs"
    ],
    "timeLimit": 2,
    "description": "A map is a grid of `#` (land) and `.` (water). Land cells that touch **up, down, left or right** belong to the same island.\n\nCount the islands.\n\n### Input\n- First line: `r` and `c`, the rows and columns\n- Next `r` lines: the grid\n\n### Output\nOne integer: the number of islands.\n\n### Constraints\n- 1 ≤ r, c ≤ 500",
    "samples": [
      {
        "input": "4 5\n##...\n##...\n..#..\n...##",
        "output": "3",
        "explanation": "Three separate groups of land."
      }
    ],
    "hiddenTests": [
      {
        "input": "1 1\n.",
        "output": "0"
      },
      {
        "input": "1 1\n#",
        "output": "1"
      },
      {
        "input": "3 3\n#.#\n.#.\n#.#",
        "output": "5"
      },
      {
        "input": "2 4\n####\n####",
        "output": "1"
      },
      {
        "input": "5 5\n#...#\n.....\n..#..\n.....\n#...#",
        "output": "5"
      },
      {
        "input": "3 6\n##..##\n#....#\n######",
        "output": "1"
      }
    ]
  },
  {
    "title": "Merge Meeting Slots",
    "difficulty": "Medium",
    "topics": [
      "Sorting",
      "Arrays"
    ],
    "timeLimit": 2,
    "description": "You are given `n` meeting slots as `start end` pairs. Slots that **overlap or touch** (one ends exactly when another starts) should be merged.\n\nPrint the merged slots in order of start time.\n\n### Input\n- First line: `n`\n- Next `n` lines: `start end`\n\n### Output\nOne merged slot per line.\n\n### Constraints\n- 1 ≤ n ≤ 10^5\n- 0 ≤ start ≤ end ≤ 10^9",
    "samples": [
      {
        "input": "4\n1 3\n2 6\n8 10\n15 18",
        "output": "1 6\n8 10\n15 18",
        "explanation": "`1 3` and `2 6` overlap, so they become `1 6`."
      }
    ],
    "hiddenTests": [
      {
        "input": "2\n1 4\n4 5",
        "output": "1 5"
      },
      {
        "input": "1\n5 7",
        "output": "5 7"
      },
      {
        "input": "3\n6 8\n1 9\n2 4",
        "output": "1 9"
      },
      {
        "input": "4\n1 2\n3 4\n5 6\n7 8",
        "output": "1 2\n3 4\n5 6\n7 8"
      },
      {
        "input": "3\n10 12\n1 3\n2 11",
        "output": "1 12"
      }
    ]
  },
  {
    "title": "Longest Rising Sequence",
    "difficulty": "Hard",
    "topics": [
      "Dynamic Programming",
      "Binary Search"
    ],
    "timeLimit": 2,
    "description": "Given `n` numbers, find the length of the longest **strictly increasing subsequence**. A subsequence keeps the original order but may skip elements.\n\nAn `O(n²)` solution will be too slow for the largest tests.\n\n### Input\n- First line: `n`\n- Second line: the `n` numbers\n\n### Output\nOne integer: the length of the longest strictly increasing subsequence.\n\n### Constraints\n- 1 ≤ n ≤ 2·10^5\n- -10^9 ≤ each number ≤ 10^9",
    "samples": [
      {
        "input": "8\n10 9 2 5 3 7 101 18",
        "output": "4",
        "explanation": "One longest choice is `2 3 7 101`, with length 4."
      }
    ],
    "hiddenTests": [
      {
        "input": "1\n5",
        "output": "1"
      },
      {
        "input": "6\n0 1 0 3 2 3",
        "output": "4"
      },
      {
        "input": "7\n7 7 7 7 7 7 7",
        "output": "1"
      },
      {
        "input": "5\n5 4 3 2 1",
        "output": "1"
      },
      {
        "input": "10\n1 2 3 4 5 6 7 8 9 10",
        "output": "10"
      },
      {
        "input": "9\n3 10 2 1 20 4 6 7 8",
        "output": "5"
      }
    ]
  }
];
