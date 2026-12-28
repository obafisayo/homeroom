# Version 2: fairer hidden questions

At least 2 of the 4 hidden questions now have bottoms that share a factor. The pass mark is still 0.70. Version 1's results are unchanged, in `results/summary.md`.

## How often a near miss passes by luck (no AI)

The real rule is `lcm(b, d)` and the near miss is `b * d`. Each count is over 500 made-up classes.

| Hidden questions | Near miss passed |
|---|---|
| Version 1 | 298 of 500 |
| Version 2 | 0 of 500 |

## Diagnosis

Model: `google:gemini-3.5-flash-lite`. Started 2026-12-28. 31 AI calls, counting failed ones. New classes 1101 to 1120, never used before.

| Measure | Count |
|---|---|
| Rule passed the hidden questions | 20 of 20 |
| Rule is truly the same as the real one | 20 of 20 |
| Near misses that passed | 0 of 20 |

| Class | Real rule | Rule found | Hidden answers explained | Result | Same as real |
|---|---|---|---|---|---|
| 1101 | addBoth | `(a + c) / (b + d)` | 63 of 73 | PASSED | yes |
| 1102 | biggerBottom | `(a + c) / (max(b, d))` | 66 of 74 | PASSED | yes |
| 1103 | lcdOnly | `(a + c) / (lcm(b, d))` | 63 of 75 | PASSED | yes |
| 1104 | subBoth | `(abs(a - c)) / (abs(b - d))` | 63 of 72 | PASSED | yes |
| 1105 | crossMultiply | `(a * d) / (b * c)` | 67 of 77 | PASSED | yes |
| 1106 | addBoth | `(a + c) / (b + d)` | 64 of 74 | PASSED | yes |
| 1107 | biggerBottom | `(a + c) / (max(b, d))` | 64 of 73 | PASSED | yes |
| 1108 | lcdOnly | `(a + c) / (lcm(b, d))` | 61 of 69 | PASSED | yes |
| 1109 | subBoth | `(abs(a - c)) / (abs(b - d))` | 63 of 74 | PASSED | yes |
| 1110 | crossMultiply | `(a * d) / (b * c)` | 65 of 76 | PASSED | yes |
| 1111 | addBoth | `(a + c) / (b + d)` | 64 of 72 | PASSED | yes |
| 1112 | biggerBottom | `(a + c) / (max(b, d))` | 66 of 79 | PASSED | yes |
| 1113 | lcdOnly | `(a + c) / (lcm(b, d))` | 66 of 82 | PASSED | yes |
| 1114 | subBoth | `(abs(a - c)) / (abs(b - d))` | 67 of 74 | PASSED | yes |
| 1115 | crossMultiply | `(a * d) / (b * c)` | 64 of 72 | PASSED | yes |
| 1116 | addBoth | `(a + c) / (b + d)` | 64 of 75 | PASSED | yes |
| 1117 | biggerBottom | `(a + c) / (max(b, d))` | 71 of 75 | PASSED | yes |
| 1118 | lcdOnly | `(a + c) / (lcm(b, d))` | 65 of 71 | PASSED | yes |
| 1119 | subBoth | `(abs(a - c)) / (abs(b - d))` | 59 of 74 | PASSED | yes |
| 1120 | crossMultiply | `(a * d) / (b * c)` | 65 of 71 | PASSED | yes |

These are different classes from version 1, so the two diagnosis tables are not a like for like comparison. The no-AI table is.
