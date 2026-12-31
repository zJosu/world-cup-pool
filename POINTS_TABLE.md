# Points table

The rules exactly as the app scores them. The code is in [`app/resultados/scoring.ts`](app/resultados/scoring.ts) (rules per phase) and [`app/resultados/participant-score.ts`](app/resultados/participant-score.ts) (one participant's total, used by both the leaderboard and the results page).

| Phase | Maximum |
| --- | --- |
| 1. Group-stage matches | 216 |
| 2. Group classification | 60 |
| 3. Awards and best XI | 79 |
| 4. Knockout stage | 101 |
| **Total** | **456** |

## Phase 1: group-stage matches (72)

| Prediction | Points |
| --- | --- |
| Exact score | **+3** |
| Right 1X2 (home / draw / away), wrong score | **+1** |
| Miss | 0 |

The exact score already includes the 1X2, they do not add up. Maximum: 72 × 3 = **216**.

## Phase 2: group classification (12 groups)

Each group pays only the highest tier reached:

| Prediction | Points |
| --- | --- |
| All four positions exact | **+5** |
| Top two right, in any order | **+2** |
| Bottom two right, in any order | **+1** |

- A group pays nothing until its 6 matches have an official result, or if the participant did not rank its four teams.
- The final order is computed from points, goal difference, goals scored and, as a last resort, team name. FIFA's other tiebreakers are not implemented.
- The ranking of third-placed teams is saved but **does not score**.

Maximum: 12 × 5 = **60**.

## Phase 3: awards and best XI

| Prediction | Points |
| --- | --- |
| Golden boot | **+8** |
| MVP | **+8** |
| Golden glove | **+5** |
| Best young player | **+5** |
| Each player in the official best XI | **+3** |
| All 11 players right | **+20** extra |

- A best XI player counts whatever position the participant placed them in.
- The best XI scores only once the official one has its 11 players.

Maximum: 8 + 8 + 5 + 5 + 11 × 3 + 20 = **79**.

## Phase 4: knockout stage

### Bracket

| Prediction | Points | Matches | Maximum |
| --- | --- | --- | --- |
| Team that advances, round of 32 to semi-finals | **+1** | 30 | 30 |
| Both teams of a round-of-16 match | **+1** | 8 | 8 |
| Both teams of a quarter-final | **+2** | 4 | 8 |
| Both teams of a semi-final | **+4** | 2 | 8 |
| Both finalists | **+8** | 1 | 8 |
| Champion | **+8** | 1 | 8 |

- These points add up. The pairing points do not depend on who wins the match, and count as soon as both teams are known.
- The pairing has to be in the same slot of the bracket.
- The round of 32 has no pairing points because its matches are fixed.
- If the final has no result yet, the champion set in the official awards is used.
- Runner-up and third place do not score.

Maximum: **70**.

### Exact scores

**+1** for each exact knockout score. They are predicted separately, on the real fixture once its teams are known, so they **do not depend** on the teams in the participant's bracket. A right 1X2 with the wrong score pays nothing.

The app offers the 31 matches from the round of 32 to the final, without the third-place match. Maximum: **31**.
