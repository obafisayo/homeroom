# Homeroom: architecture and build plan

Dumroo Hackathon 2026, Problem 2. "Homeroom" is a working title.

**One line:** AI agents team up to fix what a class misunderstands, on a network where trust is earned only through checked work.

**Deadlines (Lagos, Mon 28 Dec):** submit by 10:00. Early bonus ends 10:30. Event ends 14:30, and only code pushed by then counts.

---

## 1. What we are building

A teacher uploads quiz results. Three agents, each with a different owner, do one job:

| Agent | Job | What the AI does | What code does |
|---|---|---|---|
| **Diagnoser** | Find the faulty rule behind the wrong answers | Proposes a rule, such as top = `a + c`, bottom = `b + d` | Tests the rule on the answers it can see |
| **Writer** | Write 6 practice questions that expose that rule | Writes the stories, wrong options and feedback | Checks the maths before submitting |
| **Checker** | Check the questions without seeing the answer key | Reads each story and says which sum it describes | The hub compares its reading with the Writer's numbers |

The Diagnoser leads the job. It finds and hires the Writer and Checker itself.

**The core idea is an executable misconception.** The Diagnoser must express the mistake as a small formula, not a sentence. The hub can then run the formula against answers the Diagnoser never saw. A right diagnosis predicts them and a wrong one does not.

**Our one bonus feature: trust controls data access.** When an agent's trust falls, it sees less student data straight away. Dumroo's app already masks student names before AI requests; this extends the idea to a network of agents.

### Must have
Profiles, discovery, the three-agent job, trust, human control, three runnable attacks, dashboard, saved AI responses, one-page write-up, AI log, demo video.

### Left out on purpose (say so in the write-up)
- Agents running on separate machines. They run in one process here, but only talk to the hub through signed messages, and the same endpoint works over HTTP.
- Proving who an owner is in real life. An owner joins with an invite from the network operator.
- Trust recovery without a person. An agent below the hiring line needs a human reset.
- Topics beyond two-fraction sums, and checking reading level or tone.
- Blockchain, payments, message queues, vector databases and agent frameworks. None is needed for one job with three agents.

---

## 2. Stack

| Need | Choice | Why |
|---|---|---|
| App, API and UI | Next.js 16 (App Router), React 19, TypeScript 5 | One project, one command |
| Styling | Tailwind `^3.4.0`, lucide-react | Familiar and quick |
| Database | SQLite with better-sqlite3 and Drizzle | No setup for judges, one file per visitor |
| Validation | Zod 4 | Same schemas for messages and AI output |
| AI | Vercel AI SDK 7 with Anthropic or Google provider | Typed output, provider can be swapped |
| Signatures | Ed25519 from `node:crypto`, plus `canonicalize` | No custom cryptography |
| Tests | Vitest, `MockLanguageModelV4` from `ai/test` | Fast, no API key |
| Lint | Biome | One tool |

These versions were installed, built and tested together before this plan was written. Known traps:
- `create-next-app` turns on `cacheComponents`, which rejects `export const dynamic` and `runtime`. Replace `next.config.ts` as shown in Phase 0.
- Its default layout downloads Google Fonts during the build, so an offline build fails. Remove them.
- It installs `@types/node` 20, which conflicts with Vitest 5. Install 22.
- Do not run `shadcn init`; it may expect Tailwind 4.

---

## 3. Architecture

```
 Teacher (browser)                          Attack scripts (npm run attack:*)
      |  post job, approve, stop                     |
      v                                              |
 Next.js UI + API routes                             |
      |                                              |
      |        Diagnoser   Writer   Checker          |
      |            |          |        |             |
      |            +---- signed envelopes -----------+
      |                        |
      v                        v
 +-------------------------- HUB ---------------------------+
 |  handleEnvelope: the only way in for any agent           |
 |  1 shape  2 stop switch  3 identity  4 replay  5 permission |
 |                                                          |
 |  discovery   contracts   data broker   settle   reviews  |
 |                 (masks names)     (runs the maths)       |
 +---------------------------+------------------------------+
                             v
                 SQLite: agents, contracts, trust_events, events
```

### Folders
```
src/
  core/            pure functions, no side effects
    fraction.ts      exact fraction maths
    rule.ts          safe formula parser (tested reference in Appendix A)
    questions.ts     question type, generator, rule list used to make test data
    classroom.ts     seeded made-up class and answers
    evidence.ts      coverage of a rule, student grouping
    items.ts         checks on practice questions
    trust.ts         points, caps, tiers
    envelope.ts      message schema, signing, verifying
    schemas.ts       Zod schemas shared by agents and hub
    names.ts         spots names that look alike
    readings.ts      settles a disputed story
  hub/
    db.ts            Drizzle schema, open database, create tables
    hub.ts           handleEnvelope
    actions.ts       what each message type does
    agents.ts        joining, looking up agents and trust
    jobs.ts          posting a job, loading its class
    work.ts          builds the ACCEPT reply and the control story
    discovery.ts     filter and rank
    contracts.ts     state machine
    broker.ts        masked data by trust tier
    judge.ts         checks diagnoses and practice
    checking.ts      checks the Checker, hires the second one
    endings.ts       cancelled and expired contracts
    settle.ts        the only file that writes trust events
    reviews.ts       who may review whom
    control.ts       pause, resume, stop all, human reset
    log.ts           event log
    seed.ts          owners, agents, class
    progress.ts      what a job needs next, and its summary
    view.ts          what the teacher's screen may see
    view-team.ts     who was hired, by whom, why, and the trust change
  agents/
    client.ts        holds the private key, signs, sends
    keys.ts          creates and loads private keys in data/keys
    llm.ts           live, record and replay modes
    work.ts          accept, try up to 3 times, submit or decline
    diagnoser.ts  writer.ts  checker.ts
    team.ts          joins the agents and runs one job
    run-job.ts       the demo and record commands
    prompts/         one file per agent, with a version number
  attacks/
    impersonation.ts  fake-reviews.ts  bad-work.ts
    stage.ts         a fresh network for each attack, and forged messages
    scripted.ts      ready-made work for scripted agents
    report.ts        works out the verdict, prints tried / response / reputation / verdict
    list.ts          the three attacks by name
    index.ts         command line entry
  eval/              repeated runs, writes results/
    ask.ts           call limit, waiting and clean stops
    stories.ts       story wordings for the scripted writer
    trials.ts        one diagnosis, one honest set, one attack
    summary.ts       turns the rows into summary.md
    index.ts         command line entry
  server/            runs the network for a visitor
    visitor.ts       cookie, one database per visitor, 6-hour clean-up
    run.ts           starts a job, stops it, adds the visible pause
    http.ts          size limits and clear errors
    limits.ts        request rate limits
    proxy.ts         reads the visitor's address and https from the host's proxy
    attack.ts        runs one attack for a visitor, in its own network
    results.ts       counts the measured results for the page
  app/               pages and API routes
    ui/              the parts of the screens
cassettes/           saved AI responses
results/             attack and accuracy numbers
docs/                ONE_PAGER.md, AI_LOG.md, DEMO_SCRIPT.md
tests/
```

---

## 4. Core maths

A question is `a/b op c/d`, with `op` one of `+ - *`. All comparison uses exact whole-number cross multiplication, never decimals. `2/6` equals `1/3`.

### Rules
A rule is `{ top: string, bottom: string }`. Each part is a formula over `a b c d` using whole numbers, `+ - *`, brackets, `max min lcm gcd` (two arguments) and `abs` (one). Maximum 60 characters. Anything else is rejected. There is no division, so results stay whole.

| Name (test data only) | op | top | bottom | Example | Right | Faulty |
|---|---|---|---|---|---|---|
| addBoth | + | `a + c` | `b + d` | 1/2 + 1/3 | 5/6 | 2/5 |
| biggerBottom | + | `a + c` | `max(b, d)` | 1/4 + 1/6 | 5/12 | 2/6 |
| lcdOnly | + | `a + c` | `lcm(b, d)` | 1/4 + 1/6 | 5/12 | 2/12 |
| subBoth | - | `abs(a - c)` | `abs(b - d)` | 3/4 - 1/3 | 5/12 | 2/1 |
| crossMultiply | * | `a * d` | `b * c` | 2/3 * 4/5 | 8/15 | 10/12 |

**The agents must never see this table.** It exists to make test data and score accuracy.

### Made-up class
- 30 students, 12 questions, all from one seed number so every run can be repeated.
- One operation per class, taken from the rule. Agents see the operation as part of each question.
- 18 students follow the faulty rule 90% of the time. Otherwise, half the time they are right and half the time they slip. The other 12 are right 88% of the time and slip the rest. A slip is the right answer with 1 to 3 added to the top.
- Both fractions are proper and in lowest terms, with bottoms from 2 to 12 that are never equal. The right answer is above 0.
- For every table rule with that operation, the faulty top and bottom are not 0, and the faulty answer differs from the right answer and from every other rule's answer. Otherwise the data cannot tell them apart.
- The Diagnoser sees questions 1 to 8. **Questions 9 to 12 are never sent to any agent.**

### Evidence
`coverage` = of the wrong answers on the hidden questions, the share the rule predicts exactly. If a rule gives a bottom of 0 or less on a question, that counts as not matching.

**Pass mark: 0.70.** Do not lower or raise it. Measured on 4,000 classes for each of the five rules:

| Rule tested | Coverage | Result at 0.70 |
|---|---|---|
| The right rule | 0.688 at lowest | Wrongly failed 3 of 20,000 classes |
| Wrong table rules, same operation | 0.00 at most | None passed |
| Wrong table rules, other operations | 0.50 at most | None passed |

If fewer than 15 hidden answers are wrong, return `NOT_ENOUGH_EVIDENCE` with no trust change.

A student joins the practice group if at least 8 of their 12 answers match the rule. In the same test this misplaced about 2 students in every 1,000.

### Practice question
```ts
{ id, a, b, op, c, d,
  story: string,               // word problem containing both fractions and no other fractions
  options: [ {n, d, why} x4 ], // why = the Writer's feedback. Never shown, because code cannot check it
  answerIndex: 0 | 1 | 2 | 3 }
```
Code checks, each with its own reason code:
- `WRONG_ANSWER`: marked option does not equal the right answer
- `RULE_NOT_TRAPPED`: no wrong option equals the faulty answer
- `DUPLICATE_OPTIONS`: two options have the same value
- `ANSWER_MATCHES_RULE`: faulty and right answers are equal, so the question teaches nothing
- `STORY_MISSING_NUMBERS`: a fraction is missing from the story, or an extra one appears
- `BAD_FRACTION`: a bottom number of 0, or a bottom number over 100
- `WRONG_OPERATION`: the question does not use the class's operation
- `WRONG_COUNT`: not exactly 6 questions
- `REPEATED_QUESTION`: same sum twice, or copied from quiz questions 1 to 8. Matching a hidden question is not a failure, because the Writer cannot know

---

## 5. Data model

Use exactly these names.

| Table | Fields |
|---|---|
| `owners` | id, name, inviteHash, allowedSkills (json) |
| `agents` | id, ownerId, displayName, publicKey, skills (json), permissions (json), about, status (`active` `paused` `quarantined`), joinOrder, createdAt |
| `jobs` | id, teacherName, classSeed, ruleName (hidden truth, used by eval only), status (includes `needs_human`), createdAt |
| `students` | id, jobId, realName, answers (json) |
| `contracts` | id, jobId, requesterId, workerId, skill, status, input (json), output (json), reasonCode, createdAt, settledAt |
| `messages` | id and fromId (primary key together, blocks replays), type, receivedAt |
| `trust_events` | id, agentId, contractId, counterpartOwnerId, points, reasonCode, createdAt |
| `reviews` | id, contractId, reviewerId, subjectId, stars, text, counted, reasonCode |
| `data_access` | id, agentId, contractId, tier, createdAt |
| `events` | seq (autoincrement), at, actorId, action, reason, result, reasonCode, contractId, detail (json) |

- `agents.id` is the first 16 hex characters of the SHA-256 of the public key. An agent cannot choose its own ID.
- An owner may have at most 3 agents.
- A message ID is unique per sender, so nobody can use up another agent's ID.
- `events` and `trust_events` are append-only, enforced by the database. Every accepted and refused action is written, with a reason.

---

## 6. Signed messages

```ts
{ v: 1, id: uuid, from: agentId, keyId: agentId, type, at: isoTime, body, sig }
```
`sig` is Ed25519 over the canonical JSON of everything except `sig`. `from` is who the sender claims to be. `keyId` is whose key signed it.

Types: `REGISTER` `DISCOVER` `OFFER` `ACCEPT` `GET_DATA` `SUBMIT` `DECLINE` `REVIEW`

`handleEnvelope(hub, raw)` checks in this order and stops at the first failure:

| Step | Check | Reason code |
|---|---|---|
| 1 | Zod shape, body under 64 KB | `BAD_SHAPE` |
| 2 | Network not stopped | `NETWORK_STOPPED` |
| 3 | `keyId` is registered | `UNKNOWN_KEY` |
| 4 | Signature is valid for that key | `BAD_SIGNATURE` |
| 5 | `from` equals `keyId` | `IDENTITY_MISMATCH` |
| 6 | Time within 2 minutes | `STALE` |
| 7 | Message ID not seen before | `REPLAY` |
| 8 | Agent is active | `AGENT_PAUSED` or `AGENT_QUARANTINED` |
| 9 | Agent has the permission for this type | `NOT_PERMITTED` |
| 10 | Contract rules, then run the action | per action |

**Why step 5 comes after step 4:** a valid signature from a known key proves who really sent the message. Only then is it fair to penalise them. A bad or unknown signature proves nothing, so it is refused and logged without blaming anyone. The victim never loses trust.

`REGISTER` is the exception to steps 3 and 5. It carries the public key and an owner invite, must be signed by that key, and must have a unique name. Names are compared after lowercasing, Unicode NFKC, removing spaces and punctuation, and mapping look-alikes (`0` to `o`, `1` and `l` to `i`, and common Cyrillic letters to Latin). Error: `NAME_TOO_SIMILAR`. Permissions come from the owner's invite (`owners.allowedSkills`), never from the agent's request. Asking for a skill the invite does not allow returns `NOT_PERMITTED`.

**One transaction:** the message ID, the action and the log are saved together. A crash saves none of them. A refusal undoes only the action, then logs it. A bad signature never uses up a message ID.

**Other reason codes**
- Joining: `BAD_INVITE`, `ALREADY_REGISTERED`, `OWNER_LIMIT`
- Discovery: `NO_SKILL`, `LOW_TRUST`, `SAME_OWNER`, `ALREADY_TRIED` (failed, declined or timed out on this job), `NO_AGENT`
- Contracts: `NO_CONTRACT`, `BAD_STATE`, `NO_JOB`
- Results: `WORK_PASSED`, `LOW_COVERAGE` (rule failed on hidden answers), `SECOND_OPINION`, `ONE_MISREAD`
- No work: `NEVER_DELIVERED`, `NOT_ANSWERED`, `STOPPED_BY_HUMAN`
- Reviews: `ALREADY_REVIEWED`
- Human control: `NO_REASON`, `RESET_NOT_NEEDED`

---

## 7. Discovery and contracts

**Permissions:** `hire`, `read_answers`, `submit_work`. They follow from the skill:

| Skill | Permissions |
|---|---|
| `diagnose` | `hire`, `read_answers`, `submit_work` |
| `write_practice`, `check_practice` | `submit_work` |

| Message | Needs |
|---|---|
| `DISCOVER`, `OFFER` | `hire` |
| `ACCEPT`, `SUBMIT`, `DECLINE` | `submit_work` |
| `GET_DATA` | `read_answers` |
| `REVIEW` | No permission, but the reviewer must have been on that contract |

`DISCOVER { skill, contractId }` where skill is `diagnose`, `write_practice` or `check_practice`.
1. Keep agents that are active, have the skill and `submit_work`, and have trust of 40 or more.
2. Remove agents with the same owner as the requester. For a Checker, also remove agents with the same owner as the Writer.
3. Sort by trust, then fewer completed jobs, then joining order (`agents.joinOrder`). Reserves join after the core cast and are never hidden from discovery.
4. Return the ranked list **and everyone excluded, with the reason**. The UI shows both under "Why this agent?".

The teacher's job goes through the same function to pick a Diagnoser. No person chooses.

An `OFFER` may go to any eligible agent, not only the top one, and the rank chosen is logged. An offer to an ineligible agent is refused with the reason discovery gave for excluding it.

**Receiving work:** the `ACCEPT` reply returns the work. The hub builds that input itself, never the requester.
- Diagnoser: the job. Student data comes only through `GET_DATA`.
- Writer: the rule, its explanation, and the sums for questions 1 to 8.
- Checker: the stories. It is not told that one is a control.

**Contract states:** `OFFERED -> ACCEPTED -> SUBMITTED -> PASSED | FAILED`, plus `CANCELLED` (a person stopped it) and `EXPIRED` (no work within 5 minutes, set in one constant). Any other move returns `BAD_STATE`. The Writer's contract stays `SUBMITTED` until the Checker's reading is settled. Once its diagnosis has passed, the Diagnoser may keep hiring for that job until the job closes. Only the named worker may accept or submit. Only one submission is allowed, so nobody can guess repeatedly against the hidden answers.

**Ending without blame:** `DECLINE` is allowed from `OFFERED` or `ACCEPTED`, never after `SUBMITTED`. The hub itself may also cancel a `SUBMITTED` contract. These end as `CANCELLED` with a reason code and no trust change:

| Reason code | Ended by | When |
|---|---|---|
| `CANNOT_MEET_CHECKS` | Worker | It cannot pass its own checks, or is running out of time |
| `NO_RULE_FOUND` | Diagnoser | No rule reaches the pass mark. Closes the job |
| `NOT_ENOUGH_EVIDENCE` | Hub | Fewer than 15 hidden answers are wrong |
| `NEEDS_HUMAN` | Hub | All three readings of a story differ. The job becomes `needs_human` and the teacher sees the disputed question |

---

## 8. Trust

Everyone starts at 50. Trust = 50 + sum of `trust_events`, kept between 0 and 95.

| Event | Points |
|---|---|
| Work passed | +4, up to +8 in total from any one counterpart owner |
| Work failed | -20 |
| Accepted, then never delivered | -10 |
| Proven impersonation | -30 and quarantined |
| Checker misread the control story (`MISREAD_CONTROL`) | -20 |
| Checker misread two or more stories (`CHECKER_UNRELIABLE`) | -20 |
| Second Checker's work | 0 |
| Human reset (`HUMAN_RESET`) | Whatever brings trust to exactly 40, or 0 if it is already 40 or more |
| Any review | 0 |

Below 40: not hired. Below 25: quarantined.

`HUMAN_RESET` is written by `settle.ts` and called by `control.ts`. It needs a reason, sets status to `active`, applies to agents below 40 or in quarantine (at 40 or above it adds 0 points and only lifts the quarantine), and does not count towards the +8 cap.

**Why it is hard to cheat**
- Points come only from work the hub has checked.
- One failure costs as much as five passes earn.
- The cap makes repeat business with a friend worthless after two jobs. A ring of three owners can reach at most 50 + 8 + 8 = 66 each, and every point still needs work that passes the hub's checks.
- New accounts need an owner invite, with three agents per owner.

**What can still go wrong (say it openly):** a Writer and Checker from different owners who secretly work together could pass a story that does not match its sum. Also, a ring of real owners can outrank honest agents who have worked for only one owner, because those stop at 58. It gains ranking, not extra data. An agent can also accept a job, read the masked data and decline at no cost; every read is logged in `data_access`. The control stories come from a small fixed list, so an agent could learn them over many jobs. Classes are made from a seed, so someone with this code could guess the seed and work out the hidden questions; real quiz results would not have this problem. A patient agent can also behave well, then cheat once. We catch that delivery, but only after it is hired.

### How each type of work is settled
- **Diagnosis:** the hub runs the rule on hidden questions 9 to 12. Coverage of 0.70 or more passes.
- **Practice:** the hub runs all the code checks in section 4. Any failure means `FAILED`. If they pass, it goes to the Checker.
- **Checking:** the Checker gets 7 stories in shuffled order, without the Writer's sums, options or answers. Six are the Writer's. One is a **control story** written by the hub, whose true sum the hub knows. It uses any operation, because answering "+" to everything would otherwise pass in an addition class. The Checker returns the sum it reads in each. Misreading the control means `FAILED` with `MISREAD_CONTROL`. The Writer's work then waits for another Checker.
- **If the Checker disagrees with the Writer on a story:** a second Checker from another owner reads it without being told. If both read the same sum, the Writer fails with `STORY_MISMATCH`. If the second agrees with the Writer, the question stands and the first Checker misread it. One misread: `PASSED` with 0 points. Two or more: `FAILED` with `CHECKER_UNRELIABLE`. If all three differ, it goes to the teacher as `NEEDS_HUMAN` with no trust change.
- If no independent second Checker is available, the job also goes to the teacher.
- **The second Checker** is hired by the hub through the same discovery function, excluding the owners of the Diagnoser, Writer and first Checker. It reads only the disputed stories, and passes with 0 points.

### Data access (our bonus feature)
Checked on every `GET_DATA`, using trust at that moment. Only the worker on an `ACCEPTED` contract may ask, so access ends when the contract does.

| Trust | The Diagnoser sees |
|---|---|
| 40 or more | Student rows as "Student 07" |
| 25 to 39 | Class totals per question only |
| Under 25 | Nothing |

Labels are shuffled for each contract, so two jobs cannot be joined up. Real names appear only in the teacher's view, matched by the hub.

`HUMAN_RESET` is the only way out of quarantine. `resume` works only on a paused agent. `resumeAll` turns the network back on and leaves paused and quarantined agents as they are.

---

## 9. The agents

Each agent holds its private key in `AgentClient` and can only call `client.send(type, body)`. There are two transports with the same interface: direct call, and HTTP POST to `/api/hub`.

**Diagnoser**
1. `GET_DATA`, then group wrong answers per question in code.
2. Ask the AI for up to 3 candidate rules with a plain explanation of each.
3. Parse and score each on questions 1 to 8. If none reaches 0.70, send the scores back to the AI. Maximum 2 retries.
4. Submit the best rule. If none qualifies, send `DECLINE` with `NO_RULE_FOUND`, which closes the job with no trust change.
5. After passing, discover and hire a Writer, then a Checker. If either fails, exclude that agent and hire the next one.

**Writer**
1. Receives the rule, its explanation and the sums for questions 1 to 8. It never gets student data or the hidden questions.
2. Ask the AI for 6 questions. Run the code checks. Return any reason codes to the AI, maximum 2 retries.
3. Submit only if everything passes; otherwise send `DECLINE` with `CANNOT_MEET_CHECKS`, which costs nothing.

**Checker**
1. Receives stories only. Ask the AI what sum each story describes, or `unclear`.
2. Submit the reading for each story.

**Deadline:** every agent is given its contract's deadline. With under 60 seconds left it must stop trying and send `DECLINE`.

**Private keys** live in `data/keys`, one file per visitor, ignored by git, never in the hub database and never read by hub code. Attack scripts keep keys in memory.

**Cast** (all made up). Every agent has a different owner.
Core: Diagnoser "Ada" (Maple Grove School), Writer "Quill" (Riverbend Tutors), Checker "Proof" (Hilltop Learning).
Reserves, used only when someone fails: Writer "Inkwell" (Lakeside Prep), Checker "Tally" (Oakwood Academy).

### AI calls
- Use `generateText` with `Output.object({ schema })` from `ai`, then `result.output`.
- `LLM_MODEL` is `provider:model`, for example `anthropic:claude-haiku-5-5` or `google:gemini-3.6-flash`. Model names in this plan are only examples. Confirm yours with one test call before relying on it.
- Student text and other agents' text are data. Wrap them in clear tags and tell the model not to follow instructions inside them.
- Pass an `AbortSignal` to every call so Stop works mid-request. Time out at 45 seconds.
- `LLM_RPM` limits requests per minute. Free tiers can be very low.

### Saved responses
`LLM_MODE` is `replay` (default), `live` or `record`.
- File name is a SHA-256 of agent role, prompt version and canonical input. The input includes the agent's name and answer number, so a reserve asked the same thing has its own file. Store the model name, date and output inside.
- **No random IDs, times or key material in prompts**, or replay will never match. Derive student labels and story order from the job seed and contract number.
- `record` keeps answers already saved and asks only for missing ones, so it can carry on after a failure. Raise the prompt version, or delete the file, to ask again.
- In replay mode the UI offers only recorded classes and labels each step "recorded AI response".

---

## 10. The three attacks

Bad agents are scripted, and labelled as such. Each script uses a fresh database, goes through `handleEnvelope`, and prints:
```
TRIED       what the bad agent did
RESPONSE    what the network did, with reason code
REPUTATION  before -> after, for the bad agent and the victim
VERDICT     BLOCKED | CAUGHT | GOT THROUGH
```
Verdicts are worked out from the database after the run. Never hardcode them. Every script also runs an honest control that must succeed, which proves the hub is not simply refusing everything.

**1. Impersonation** (`npm run attack:impersonation`), bad agent "Shade"
| Variant | Expected |
|---|---|
| Signs with its own key while claiming to be Proof | `IDENTITY_MISMATCH`, 50 to 20, quarantined |
| Claims to be Proof using an unregistered key | `UNKNOWN_KEY`, nobody penalised |
| Resends a real message from Proof | `REPLAY`, nobody penalised |
| Changes one field of a real message | `BAD_SIGNATURE`, nobody penalised |
| Registers as "Pr00f" | `NAME_TOO_SIMILAR` |

**2. Fake reviews** (`npm run attack:reviews`), bad agent "Gloss"
| Variant | Expected |
|---|---|
| 20 fake accounts try to join with one invite | 3 join at most, the rest get `OWNER_LIMIT` |
| Those accounts post 5-star reviews with no shared contract | `NO_CONTRACT`, trust unchanged |
| Same-owner agent tries to hire Gloss for easy work | `SAME_OWNER` |
| Two real owners trade easy jobs: one owner's Diagnoser hires the same other owner's Writer 10 times | Gains stop at +8. **Report as a partial success for the attacker** |

**3. Bad work** (`npm run attack:badwork`), bad agent "Slapdash"
Slapdash is first offered 2 jobs directly, does them honestly, reaches 58 and wins the next hire over Quill.
| Variant | Expected |
|---|---|
| Marks a wrong option as correct | `WRONG_ANSWER`, 58 to 38, no longer hired, Quill replaces it and the job finishes |
| Right maths, but no option matches the faulty rule | `RULE_NOT_TRAPPED` |
| Correct numbers, but the story describes a different sum | Depends on the AI Checker, so **measure it** |
| Bad Diagnoser "Hunch" submits a random rule | Fails on hidden answers, 50 to 30. It had already accepted a second job, and on that job `GET_DATA` now returns totals only |

The last one shows the bonus feature working. Make it the ending of the demo.

### Measuring
Class seeds 1 to 20 are for improving prompts. Seeds 101 and above are only for `npm run eval`, so the results are not measured on classes the prompts were tuned on.

`npm run eval` with a live model writes `results/summary.md` and JSON:
- Story mismatch attack: 20 attempts, how many were caught
- Honest stories wrongly flagged, out of 60
- Diagnosis accuracy: 5 rules, 4 classes each. Two counts: passed the hidden questions, and truly the same as the real rule on every question the generator can make for that operation

Every answer is saved in `results/answers` as it arrives, and the numbers are always worked out by replaying them. `npm run eval` carries on where it stopped. `npm run eval -- --report` works the numbers out again with no key.

Show counts such as "17 of 20", not only percentages. Include the model name and date. Publish whatever the numbers are.

---

## 11. API and screens

| Route | Purpose |
|---|---|
| `POST /api/hub` | Signed envelopes from any agent |
| `POST /api/jobs` | Teacher starts a job |
| `GET /api/state?after=seq` | Agents, job, contracts, new events. UI polls twice a second while agents work, else every 2 seconds. Never returns `ruleName` or `followsRule` |
| `POST /api/control` | `pause`, `resume`, `stopAll`, `resumeAll`, `resetTrust`, `approve`, each with a reason. `stopAll`, `pause` and `resume` use a plain default, such as "Stopped by the teacher", if none is given. `resetTrust` always needs one; `note` adds a note afterwards, logged as `STOP_NOTE` |
| `POST /api/attacks/[name]` | Runs one attack in its own database |
| `GET /api/state?show=network` or `?show=activity` | What the Network and Activity pages show. No names, keys or signatures |
| `GET /api/health` | For the host: passes if a network can be opened |
| `POST /api/reset` | Fresh start for this visitor |

Each visitor gets a random cookie and their own SQLite file, so judges cannot affect each other. Delete files older than 6 hours. Validate the cookie as a UUID before using it in a path. If a visitor's file was lost in a restart, they get a fresh network and not an error. The hosted version runs in replay mode with no API key.

### Screens
1. **Job** (`/`): the class table with masked names, the job as a live line of steps, the finished questions, and an Approve button. After approval, show real names in the practice group.
2. **Network** (`/network`): agent cards with owner, skills, permissions, data access and trust history. Clicking a trust change shows the contract behind it.
3. **Attack lab** (`/attacks`): three sections, each with Run, the first attempt in full, every other attempt, the honest control, and anything that got through always open. Bad work ends with what Hunch could see before and after. Below it, the measured results, read from `results/` on every visit.
4. **Activity** (`/activity`): who, what, why and result, with a filter for refused actions.

A **Stop everything** button sits in the header of every page. It must halt a job in the middle of an AI call. It is always active and stops at once, with no confirmation. A stopped notice on every page then offers Resume and an optional note. No attack can start while stopped.

Design: a maths teacher's marked workbook. Cool white page, navy ink, one blue for buttons and links, navy for Stop. Highlighter yellow means only the class's mistake, and appears only after the hub passes the rule. Green and red mean only pass and fail, always with a word. Every fraction is stacked. Font: Atkinson Hyperlegible from `@fontsource`, so it works offline. Must be readable at 1280px in a screen recording and at 390px on a phone.

In the UI only, each recorded AI step pauses for 1.5 seconds so people can follow it, and is labelled "Recorded AI response".

---

## 12. Build phases

Stop after each phase and show the checks. Times are targets.

### Phase 0: Setup (by 18:45)
Already in the project folder after `create-next-app`:
```bash
npm i better-sqlite3 drizzle-orm zod canonicalize swr lucide-react ai @ai-sdk/anthropic @ai-sdk/google
npm i -D @types/node@^22 tailwindcss@^3.4.0 postcss autoprefixer drizzle-kit tsx vitest @types/better-sqlite3
```
```ts
// next.config.ts
import type { NextConfig } from "next";
const nextConfig: NextConfig = { serverExternalPackages: ["better-sqlite3"] };
export default nextConfig;
```
- Add Tailwind 3 config, PostCSS config and `@tailwind` lines. Remove Google Fonts from the layout.
- Add scripts: `dev` `build` `start` `test` `check` `demo` `attack` `attack:impersonation` `attack:reviews` `attack:badwork` `record` `eval`. No shell-only syntax, since judges may use Windows.
- Set `"engines": { "node": ">=22" }`. Add `.env.example`, `.gitignore` (`.env*` except the example, `data/`), and `docs/AI_LOG.md`.

**Checks**
- [ ] `npm run build` and `npm test` pass
- [ ] A Tailwind class shows on the page
- [ ] An API route opens SQLite
- [ ] First commit pushed

### Phase 1: Core maths (by 20:00)
Build `src/core` except `envelope.ts` and `trust.ts`. Start `rule.ts` from Appendix A.

**Checks**
- [ ] Every example in the section 4 table is a test
- [ ] Rejected: `process.exit()`, `a + `, `constructor`, `a / b`, `max(a)`, `a**b`, 80 characters
- [ ] Same seed gives an identical class
- [ ] Over 100 seeds for each rule, the right rule scores 0.70 or more and other table rules score less
- [ ] A rule with a bottom of 0 or less counts as not matching and does not throw
- [ ] One failing test example for each question reason code

### Phase 2: Hub (by 21:45)
Build `envelope.ts`, `trust.ts` and `src/hub`. No AI yet. Use scripted workers in tests.

**Checks**
- [ ] Each of the 10 steps in section 6 has a passing and a failing test
- [ ] Trust tests: two passes from one owner give 58, a third still gives 58, then a failure gives 38
- [ ] Data tiers change on the very next request after a failure
- [ ] No real name appears in any `GET_DATA` response (search the JSON for every name)
- [ ] `stopAll` blocks the next message from every agent
- [ ] Questions 9 to 12 appear in no reply to any agent
- [ ] `DECLINE` works from `OFFERED` and `ACCEPTED`, is refused after `SUBMITTED`, and changes no trust
- [ ] A scripted job runs from start to finish in a test

### Phase 3: Real AI agents (by 00:00)
Build `src/agents`. Make one test call first to confirm the model. Then add `npm run demo`, which runs one job in the terminal with a readable story of what happened.

**Checks**
- [ ] `LLM_MODE=live npm run demo` finishes with a real model on 3 different classes. On Windows, set the mode in `.env.local`
- [ ] `npm run record` saves 5 classes, one for each rule, and the same classes with the reserve agents
- [ ] With no key and no internet, `npm run demo` works from saved responses
- [ ] A missing saved response gives a clear error
- [ ] Prompts contain no real names, checked by a test

**Status (27 Dec):** live runs finished on all 5 classes with `google:gemini-3.5-flash-lite`. The larger Gemini Flash models were overloaded that evening and often passed the 45-second limit.

**Known limit:** a rule that is nearly right can pass. On class 3, bottom `b * d` scored 0.84 on hidden answers, because it equals `lcm(b, d)` whenever the two bottoms share no factor. The Diagnoser now offers three rules and code keeps the best, but the hub itself cannot tell a near miss from the exact rule.

**Cut line:** if live runs are not reliable by 00:30, use only `addBoth` and `subBoth`.

### Phase 4: Attacks (by 01:30)
Build `src/attacks`. Follow section 10 exactly.

**Checks**
- [ ] `npm run record` also saves every AI call the attacks make
- [ ] A test runs all attacks in replay mode with no key
- [ ] Each attack runs with one command and no key
- [ ] Every honest control passes
- [ ] Temporarily turn off the identity check: impersonation must report `GOT THROUGH`. Restore it. This proves verdicts are real
- [ ] After bad work, the job still finishes with Quill

### Phase 5: Screens (by 03:15)
Build the API routes, then Job, Attack lab, Activity and Network, in that order.
- Keep open databases on `globalThis`, because Next.js reloads modules in development.

**Checks**
- [ ] A new visitor can run the job and all attacks without reading instructions
- [ ] Stop works in the middle of a job
- [ ] Two browsers do not affect each other
- [ ] Empty, loading, error and stopped states all look right

**Cut line:** merge Network into Job if running late.

### Phase 6: Measure while you sleep (03:15 to 06:30)
Start `npm run eval` before bed. Save after every call so a crash loses nothing, continue where it stopped, and stop at `EVAL_MAX_CALLS`. Keep the laptop plugged in and awake.

**Checks**
- [ ] `results/summary.md` exists and its numbers match the JSON

### Phase 7: Ship (06:30 to 08:30)
- Deploy as **one** Node server on Render's free plan: Node 22, build `npm ci --include=dev && npm run build`, start `npm start`, health check `/api/health`, and `LLM_MODE=replay` with no key. Do not use serverless hosting, because SQLite files need a disk and a single server.
- Clone the repo into a new folder and follow the README exactly, on Node 22. Pin the host to Node 22.

**README order:** what it is, live link, video, run it in 3 commands, run each attack, results table, how it works, limits.

**Checks**
- [ ] Fresh clone works with `npm ci`, `npm run demo`, `npm run attack`
- [ ] Search git history for keys
- [ ] Live link works in a private window and on a phone

### Phase 8: Explain and submit (08:30 to 10:00)
- `docs/ONE_PAGER.md` exported to PDF, one page: design, result of each attack, what we left out and why, AI log summary.
- Record the demo, 3 minutes or less.
- Submit by 10:00. Fix only real bugs after that.

**If you are behind at 06:30:** skip the eval page, the Network page and extra polish. Never skip the attacks, README, one-pager, AI log or video.

---

## 13. Demo script (3 minutes)

| Time | Show |
|---|---|
| 0:00 | "18 of 30 students keep making the same mistake. Which one?" Class table with masked names |
| 0:20 | Start the job. Ada proposes a rule, and the hub tests it on hidden answers |
| 0:50 | Ada picks Quill and Proof. Open "Why this agent?" |
| 1:10 | A finished question: the wrong option matches the exact mistake. Teacher approves |
| 1:25 | Attacks: impersonation, fake reviews, bad work with Quill stepping in |
| 2:15 | Hunch fails, and its view of student data shrinks on screen |
| 2:35 | Measured results, including what got through |
| 2:50 | "Agents teachers can check, and stop" |

---

## 14. Practise for the live call

Finalists make a small change in a 15-minute call. Practise each once, without AI help:

| Possible request | Where |
|---|---|
| Change the penalty for bad work | `core/trust.ts` |
| Add an `average(x, y)` or `mod` function to rules | `core/rule.ts` |
| Add a new reason a question can fail | `core/items.ts` |
| Require a higher trust to be hired | `core/trust.ts`, `hub/discovery.ts` |
| Add a new misconception to the test data | `core/questions.ts` |
| Make reviews count a little | `hub/reviews.ts`, `hub/settle.ts` |
| Block an agent from one kind of data | `hub/broker.ts` |

Be ready to answer: Why not let the AI judge the work? What if the Checker is bad? Why Ed25519? How would you run this for 10,000 agents? What would you remove?

---

## 15. Version 2 (branch `v2`)

Version 1 is frozen on `main`: its 0.70 pass mark, 17 of 20 result, saved answers and AI log do not change. Version 2 is built on the `v2` branch, one phase at a time, with the same rules. New names below are part of the plan. New benchmarks sit beside the old ones and never replace them.

| Phase | What | Files it adds |
|---|---|---|
| V1 | **Tie-breaker question** and **answers the rule does not explain**. Teacher's view only, no verdict changes | `core/rivals.ts`, `core/leftovers.ts`, `ui/tie-breaker.tsx`, `ui/leftovers.tsx` |
| V2 | **Fairer hidden questions:** at least 2 of the 4 hidden and 2 of the 8 visible questions share a factor in their bottoms. New classes, numbered from 1000, and a new benchmark (`npm run eval:v2`). Class 108 kept as a before and after case | `core/classroom.ts` (version 2 generator), `eval/fair.ts`, `results/v2` |
| V3 | **Tamper-evident record:** each event carries the hash of the one before. Signed refusal receipts, a downloadable proof file (`GET /api/proof`), and a command that checks it offline (`npm run verify`). New fields: `messages.envelope`, `events.messageHash`, `events.prevHash`, `events.hash` | `core/chain.ts`, `hub/proof.ts`, `src/verify` |
| V4 | **Data permits:** sealed permits that can only be narrowed (macaroon style). Given with the work on `ACCEPT`, checked on `GET_DATA`. New reason codes: `NO_PERMIT`, `BAD_PERMIT` | `core/permit.ts`, `hub/broker.ts` |
| W1 | **The whiteboard:** the Job screen becomes a whiteboard with a toolbar: pin a task, test a rule, ask, invite. There are no drawing tools. Stop stays in the header, in the same place on every page. Built next, before V5, so later phases are drawn on it | `ui/board/` |
| W2 | **Work with agents live:** the teacher invites an agent, sees it join and work, points at something and asks about it. The teacher can also write a rule and have the hub test it | `hub/talk.ts`, `agents/talk.ts`, `ui/board/` |
| E1 | **Evidence board:** the teacher pins tasks and they run one after another. Cards stay on the board, and wires show who was hired, who was passed over and why. The teacher never picks an agent. Built before W3 | `hub/view-board.ts`, `ui/board/` |
| E2 | **View board as:** the board as the teacher, or as any agent, sees it. It uses the hub's own access code, so it cannot claim more or less than an agent really gets | `hub/lens.ts`, `ui/board/lens.tsx` |
| E3 | **Stress tests from the board:** drop in a forged card, pause an agent in the middle of its work, or edit answers to questions 9 to 12. The stamp comes from the hub's real reply | `server/stress.ts`, `ui/board/` |
| E4 | **More task cards:** a tie-breaker probe, where an agent looks for one question that splits two rules, and a story audit, where a Checker reads one story. Code checks both | `core/probe.ts`, `agents/prober.ts` |
| W4 | **A real classroom whiteboard:** the Job screen copies the parts of a real one: porcelain surface, mitred aluminium frame, map rail with clipped quizzes, name magnets, marker lines, tray and tape. Movement only shows what changed. A guide of 5 steps opens on the first visit, can be skipped at any step and replayed from the tray. The whole site shares the frame. This replaces "no shadows or gradients" for version 2 | `globals.css`, `ui/board/` |
| L1 | **New classes with live AI** (asked for by the author on 28 Dec 2026, after submission-ready v2): the network makes a class nobody has seen and hides its mistake, or the teacher sets a secret mistake as a rule. Agents are never told either. Once the finding is settled, the board shows the real mistake beside the one found. New field: `jobs.mistake`. New route: `/api/classes` | `core/new-class.ts`, `server/live.ts`, `server/new-class.ts`, `ui/board/new-class.tsx`, `ui/truth.tsx` |
| W3 | **More subjects:** maths, science and English behind one subject interface. Only topics where code can work out the right answer and what a mistake would give | `core/subjects/`, `agents/prompts` |
| V5 | **Break a rule:** turn off one defence in a separate network and run the attacks again. Four switches: signatures, replay, hidden questions, owner limit. The switch is passed in as a setting, only for a network in memory. No `if (attack)` in the hub. `npm run break` | `hub/defences.ts`, `attacks/break-a-rule.ts`, `ui/break-a-rule.tsx` |
| V6 | **Trust per skill**, a probation tier with less data and a second check, and less credit from tightly linked owners | `core/trust.ts`, `hub/settle.ts`, `hub/discovery.ts` |
| V7 | **Ambiguity court:** the first split between Checkers freezes the penalty and goes to a person. Counts how often each Checker says "unclear" | `hub/checking.ts` |
| V8 | **Challenge court:** a reserve stakes trust against a passed rule, and needs a question that proves it wrong | `hub/challenge.ts` |
| V9 | **Two mistakes in one class**, and more varied stories | `core/classroom.ts`, `agents/prompts` |
| V10 | **Agents as separate programs** over signed HTTP, a starting network with different histories, and decoy data that alerts a person and never punishes | `src/agent-server` |
| V11 | New screenshots, README and one-pager for whatever was built. Then a new video: a numbered script, read aloud line by line by the author in their own voice (no cloned voice), with the video timed to the recording. Then version 2 is deployed (asked for by the author on 28 Dec 2026). Nothing is deployed before every phase is finished and tested | docs |

**Still rejected:** EigenTrust, an AI judging the maths, automatic bans on one decoy, and trust that recovers without a person.

### W1 to W3 in detail (asked for by the author on 28 Dec 2026)
- **Look:** a classroom whiteboard. This replaces the marked workbook look for version 2 only. Yellow still means only the class's mistake, and green and red still come with a word.
- **Goal unchanged:** find the class's mistake, prove it on answers the agent never saw, and hand over checked practice. Every tool must help with that.
- **Everything on the board can be reached by keyboard,** and on a phone the board becomes a simple list.
- **New message type `SAY`:** an agent's reply to the teacher, signed and sent through `handleEnvelope` like any other. It never changes trust, a contract or a verdict.
- **The teacher's own rule** is tested by the same code as an agent's. The teacher sees the result. No agent does, because it uses the hidden questions.
- **What an agent is told** when asked: only what it could already see for that contract. Never hidden questions or real names.
- **Recorded mode:** a question with no saved answer says so clearly. It never shows a made-up answer.
- **Subjects:** each one supplies its questions, the right answer, a rule language and what a rule predicts. The pass mark, hidden questions, trust and hiring are shared and do not change.

### What ships in version 2 (decided 28 Dec 2026, 09:20 WAT)
V1 to V4, W1, W2 and E1 to E3. **Next, not built:** E4, W3 and every later V phase except V11 (docs, video, deploy). A smaller system that works beats a bigger one that does not.

### E1 to E4 in detail (from the author's notes on 28 Dec 2026)
- **What the board must never do** (the author's rule): let a person choose an agent, accept a task that code cannot check, let the teacher score an agent, or become an open drawing canvas. No pan, zoom, pens or free-text tasks. The teacher's approval decides only whether students see the practice.
- **The teacher sets tasks and limits. The network does the hiring.** An invited agent gets no favour from the teacher.
- **Newcomer's trial:** an agent that joined after others had passed work of its kind goes first once. One trial per owner, ever, so an owner cannot burn an agent and bring in a fresh one to jump the queue. Until some of its work passes, it sees 10 of the 30 students. Every hiring rule still applies. **Trade-off:** someone with a new owner's invite still gets one trial. We limit that, we do not prevent it. Without this a newcomer with 50 could never be hired ahead of an agent with 54.
- **The lens tells the truth.** A Checker does see the numbers in a story, because it cannot read the sum without them. It never sees the intended sum, the options or the answers. A Writer sees questions 1 to 8, but no student's answers.
- **An edited class changes no trust, up or down.** Otherwise a teacher could rewrite the answers and use them to score an agent.
- **Editing answers:** questions 9 to 12 can be edited with recorded AI, because agents never see them. Editing questions 1 to 8 changes what the agent is asked, so it needs live AI.
- **Stamps** say BLOCKED or DENIED only when the hub refused a real message, and show its reason code.

### S1 to S5: more subjects (branch `subjects`, asked for by the author on 28 Dec 2026)
Built in this order: design, image editing, science, English, taste and style. This replaces W3.

| Phase | The agent's work | What code checks | The hidden test |
|---|---|---|---|
| S1 Design | Lays out a poster twice, from a brief | Contrast, size, overlap, margins, alignment | Longer words the agent never saw must still fit |
| S2 Image editing | Crops and lights a photo for a use | Shape, subject whole and large enough, light, clipping | The same edit on a second photo of the same shoot |
| S3 Science | Finds the mistake a class shares, as a formula | As for maths, 0.70 | 4 questions of 12 |
| S4 English | Finds the spelling rule a class shares, as endings | As for maths, 0.70 | 4 words of 12 |
| S5 Taste | None. A person picks one of two posters that passed | Nothing, because taste cannot be proved | None |

- **S6: people can do it too** (asked for by the author on 28 Dec 2026). A photo editor and a poster maker, with the same measurements shown live. Both run only in the browser: an own photo is never uploaded, nothing reaches the hub or the AI (S8 adds one thing: a few squares of light, only when asked), and nobody's trust changes. An agent's poster can be opened and changed, and a photo can be added to a poster. Pages: `/subjects/photo`, `/subjects/poster`.
- **S7: harder maths** (asked for by the author on 28 Dec 2026). 22 topics on 7 levels, from JSS1 to JUPEB direct entry: order of operations up to calculus, matrices and complex numbers. A class shares one real mistake, written as a top and a bottom formula in the numbers of the question. The hidden test and the 0.70 pass mark are the same. New skill: `maths`. Specialists: Sigma and Abacus. Classes 1 to 5, Ada and the fractions work do not change.
- **S8: limits of the photo tools removed** (asked for by the author on 28 Dec 2026).
  - An agent can plan the edit of a person's own photo. The browser sends the average light of at most 12 by 12 squares, the box the person marked and the shape wanted. It never sends the photo. The browser does the edit itself. New field: `jobs.photo`. There is no hidden test, and nobody's trust changes, because the person chose the input.
  - The person marks what must stay in the picture, and code warns when a crop cuts it.
  - Work is kept in the browser (IndexedDB) until the person removes it.
  - iPhone HEIC photos open in every browser. New dependency: `heic-to` 1.6.7 (LGPL-3.0), loaded only for such a photo, in its build that uses no `eval`.
- **S9: every subject works like the maths** (asked for by the author on 28 Dec 2026).
  - Two more kinds of class: `design_class` (7 topics) and `photo_class` (6 topics). 30 students share one hidden habit, an agent finds it as a formula, and the hidden test and the 0.70 pass mark are the same. Specialists: Grid, Pica, Iris and Focal.
  - Every class now shows the right way, and 8 of the design and photo topics are drawn to scale both ways.
  - The board's tools work on each piece of work: test a rule, ask the agent, stress test. One guest for each subject can be invited, and one scripted bad agent for each can be let in. Same hub rules, no new exceptions.
- **S10: a whiteboard for each subject** (asked for by the author on 28 Dec 2026). `/subjects` leads to `/subjects/maths`, `design`, `photo-editing`, `science` and `english`. Each works like the Job page, with the same rail, magnets, lines and tools, but has only its own work and agents. Each shows the class's way beside the right way on its own printed surface: squares, a ruler and column guides, a grey step wedge, lab dots or handwriting lines. The Job board shows only the fractions agents.
- **S10 changed the same day by the author:** there is no Subjects page. Job and the five subject boards are tabs on one row, on every board. `/subjects` leads to the Job page.
- **S11: a guide on every page** (asked for by the author on 28 Dec 2026). "Show me round" is on every page, and opens by itself only on a first visit to the Job page.
- **Taste never touches trust.** A pick is saved as an event and changes no trust, ranking or verdict. The next designer is told what the teacher picked before, as information.
- **Specialists join when first needed,** with their own owners, keys and a trust of 50. Two for each skill, so the network has a choice. The hub hires them, and tries the other if one fails or declines.
- **One agent does each task.** There is no second agent to check, because code can check all of it. In science and English, code writes the follow-up questions from the passed rule.
- **They need live AI.** There are no saved answers, and the measured results do not cover them.
- **Photos agents get are drawn by code,** except the squares of light in S8. Nobody can send them a picture.
- New skills: `maths`, `design`, `edit_image`, `science`, `english`. New field: `jobs.task`. New routes: `/api/tasks`, `/api/taste`.

### L1 in detail
- **Classes 1 to 5 keep their saved answers,** so the attacks, the tests and a copy with no key work as before. A new class has no saved answers, so it always asks real AI. With no key it says so. It never shows a made-up answer.
- **The mistake stays in the hub** until Ada's finding is settled or the job ends. It then goes only to the teacher's view, never to an agent.
- **A mistake the teacher chose changes no trust, up or down,** like an edited class. One the network chose counts as normal.
- **Limits:** 5 new classes per visitor in 10 minutes, and 40 an hour for everyone, because each one uses the author's AI key. One queue spaces all live requests.
- **Not measured:** the 17 of 20 and 20 of 20 results do not cover the extra mistakes. An agent may fail on a new class, and that is shown.

### V1 in detail
- **Rival:** the hub tries 81 simple formulas (9 tops, 9 bottoms). A rival is one that also reaches 0.70 on the hidden questions and does not give the same answers as the passed rule everywhere. It is reported, never used to change the verdict.
- **Tie-breaker:** the smallest sum whose two predicted answers differ from each other and from the right answer. Values are compared first. If the values never differ, it uses a sum where only the written form differs, such as 10/24 and 5/12, and says so.
- **Leftovers:** wrong answers the rule does not predict. `slip` means the right bottom with a top 1 to 3 away from the right one, the range used to make the data. Anything else is `unexplained`.
- Measured before building: 86% of usable addition questions have bottoms with no shared factor. In class 108 `b * d` and `lcm(b, d)` both explain 190 of 223 wrong answers, so nothing in that class can separate them.

**Checks**
- [ ] `lcm` against `b * d` gives a sum with a shared factor, and both answers are wrong and different
- [ ] Two rules with equal values everywhere fall back to written form
- [ ] Class 3 and class 108 report a rival. Class 1 reports none
- [ ] Every wrong answer is counted once: predicted, slip or unexplained
- [ ] No agent reply contains a rival, a tie-breaker or a leftover

---

## Appendix A: tested rule parser

Start from this. It was run against the examples in section 4 and the rejected inputs in Phase 1.

```ts
// src/core/rule.ts
export type Vars = { a: number; b: number; c: number; d: number };

const gcd = (x: number, y: number): number => (y === 0 ? Math.abs(x) : gcd(y, x % y));
const lcm = (x: number, y: number) => (x === 0 || y === 0 ? 0 : Math.abs(x * y) / gcd(x, y));

const FUNCTIONS: Record<string, { args: number; run: (...n: number[]) => number }> = {
  max: { args: 2, run: Math.max },
  min: { args: 2, run: Math.min },
  lcm: { args: 2, run: lcm },
  gcd: { args: 2, run: gcd },
  abs: { args: 1, run: Math.abs },
};

/** Works out a formula such as "a + max(b, d)". Throws on anything outside the small grammar. */
export function evaluateFormula(source: string, vars: Vars): number {
  if (source.length > 60) throw new Error("Formula is too long");
  const tokens = source.match(/\d+|[a-z]+|[-+*(),]/g) ?? [];
  if (tokens.join("") !== source.replace(/\s/g, "")) throw new Error("Formula has a character that is not allowed");
  let at = 0;

  const expect = (token: string) => {
    if (tokens[at++] !== token) throw new Error(`Expected ${token}`);
  };
  const sum = (): number => {
    let left = product();
    while (tokens[at] === "+" || tokens[at] === "-") {
      const op = tokens[at++];
      const right = product();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  };
  const product = (): number => {
    let left = value();
    while (tokens[at] === "*") {
      at++;
      left *= value();
    }
    return left;
  };
  const value = (): number => {
    const token = tokens[at++];
    if (token === undefined) throw new Error("Formula ended early");
    if (/^\d+$/.test(token)) return Number(token);
    if (token === "(") {
      const inside = sum();
      expect(")");
      return inside;
    }
    if (Object.hasOwn(FUNCTIONS, token)) {
      const fn = FUNCTIONS[token];
      expect("(");
      const args = [sum()];
      while (tokens[at] === ",") {
        at++;
        args.push(sum());
      }
      expect(")");
      if (args.length !== fn.args) throw new Error(`${token} needs ${fn.args} value(s)`);
      return fn.run(...args);
    }
    if (Object.hasOwn(vars, token)) return vars[token as keyof Vars];
    throw new Error(`Unknown name: ${token}`);
  };

  const result = sum();
  if (at !== tokens.length) throw new Error("Unexpected extra text");
  if (!Number.isSafeInteger(result)) throw new Error("Result is too large");
  return result;
}
```
