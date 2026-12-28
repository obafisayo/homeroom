# AI log

Tool: Claude Code (Claude Opus 5.6). One entry per phase. Only things that really happened.

I also used Claude in a separate chat to compare the problems, draft the plan and review each phase. Many of the changes below came out of those reviews. Claude Code drafted the "What I changed or rejected" lines from my own messages.

## Phase 0: Setup (27 Dec 2026)

**What the AI did**
- Read the plan, the rules and the brief, and reported unclear or contradictory points at the end of the phase.
- Set up Next.js, Tailwind 3, SQLite, Vitest and Biome with the versions in the plan.

**What the AI got wrong**
- The first two lint runs failed on the `@tailwind` lines. Turning on Biome's Tailwind option was not enough; the lint rule also needed an exception.
- The first SQLite check only opened the file and left it empty. It now writes as well.
- The first Vitest config used a `.ts` file, which gave a warning. Renamed to `.mts`.

**What I changed or rejected**
- The review found six contradictions in the first plan. I accepted five fixes and changed one. The Writer was going to get every quiz question, which would have revealed the four hidden ones, so it gets only questions 1 to 8.
- I had the unused "70 or more" data tier removed.

## Phase 1: Core maths (27 Dec 2026)

**What the AI did**
- Updated the plan with the author's decisions on the Phase 0 review.
- Wrote `src/core` (fractions, rule parser, class generator, coverage, question checks) and its tests.
- Measured 1,500 made-up classes. The right rule scored 0.73 or more and wrong table rules 0.29 or less.

**What the AI got wrong**
- The accuracy figures in the first plan (0.75 and 0.68) did not hold for the new question generator, so they were replaced.
- The first "80 characters" test used a formula that was also broken at the end, so it did not prove the length limit worked. Fixed.

**What I changed or rejected**
- I had a check added for questions on the wrong operation, because one could have passed.
- I asked for wrong rules to be measured again, split by operation, and kept the pass mark at 0.70 whatever the result.
- I replaced the planted bad story with a control story whose sum the hub already knows.

## Phase 2: Hub (27 Dec 2026)

**What the AI did**
- Measured the pass mark again on 20,000 classes, with wrong rules split by operation.
- Wrote the hub: signed messages, joining, discovery, contracts, masked data, trust, reviews and human control.
- Broke the hub on purpose in nine ways, in throwaway copies. The tests caught all nine.

**What the AI got wrong**
- The first plan asked the Checker to catch a planted bad story, but the Checker never sees the Writer's numbers, so there was nothing to catch.
- A control story used the name "Priya", which is also a student's name. The privacy test caught it.
- The first settle.ts was 403 lines and did four jobs. It was split up.
- Malformed work on a contract that was not accepted got the wrong reason code.
- One test took 4.7 seconds against a 5 second limit. The question list is now worked out once.

**What I changed or rejected**
- I rejected letting "resume" release a quarantined agent. Only a reset by a person, with a reason, can do that.
- I asked for tests with a broken date and a junk public key.
- I raised the size target to 3,500 lines so that working code was not rewritten just to make it shorter.

## Phase 3: AI agents (27 Dec 2026)

**What the AI did**
- Wrote the three agents, their prompts, signed client, key storage, and the live, record and replay modes.
- Tested everything with a mock model. No real model was called, because there was no API key yet.
- Broke the agents on purpose in six ways, in throwaway copies. The tests caught all six.

**What the AI got wrong**
- An agent kept waiting after a stop if the AI connection ignored the stop signal. A test caught it. The agent now stops waiting by itself.
- The prompt test looked for the wrong pattern, so it missed a random ID added to a prompt. Another test caught the change, and the pattern was fixed.
- Six new tests expected passed work to have no reason code, but the plan gives it `WORK_PASSED`. The tests were wrong and were corrected.

**What I changed or rejected**
- I set the rule that no prompt may contain a real rule's name or formula, with a test for it.
- I kept development and measurement apart: seeds 1 to 20 for improving prompts, and 101 and above for the eval only.
- I ruled out changing a pass mark, check or class to make a run succeed.

## Phase 3 live runs and Phase 4: Attacks (27 Dec 2026)

**What the AI did**
- Ran the agents on a real model, `gemini-3.5-flash-lite`, and saved the answers for 5 classes and all the attacks. About 104 live calls, including tests of slower models and failed calls.
- Read the results and changed the prompts for the Diagnoser once and the Writer twice, using class seeds 1 to 5 only.
- Wrote the three attacks. 13 attempts: 7 blocked, 5 caught, 1 got through (two owners trading easy jobs, which stops at +8).
- Switched off eight protections one at a time in throwaway copies. Five made an attack report GOT THROUGH. Without the signature or replay check, a second rule still blocked the attack. Without the owner cap, the trading ring was already reported as getting through.

**What the AI got wrong**
- The first Diagnoser prompt let a nearly right rule through on class 3. It now offers three rules and code keeps the best.
- When two rules tied, the agent handed in the first one, which failed on hidden answers in class 4. Code now breaks ties.
- The first Writer prompt produced stories with no question, and one where the model corrected itself halfway through.
- One attack verdict counted the effect of the attempt before it. Found by switching off the identity check, then fixed.
- A single failed AI call used to end the recording. It can now carry on where it stopped.

**What I changed or rejected**
- I had the agents run on a real Gemini model, because until then they had only been tested with a mock.

## After Phase 4: fixes before measuring (27 Dec 2026)

**What the AI did**
- Read all 9 control stories and judged the wording only. Two had more than one fair reading and were rewritten.
- "A tank was X full of water. Watering the plants used Y of a tank." The second fraction could be part of a full tank or part of what was in it. It now uses gallons.
- "Omar had X of a pizza left. He ate Y of what was left. What fraction of the whole pizza did he eat?" He may also have eaten the part already gone. He now gives that share to Ella.
- Recorded the 5 Checker answers this changed and removed 6 old ones.
- Stopped showing the Writer's feedback on answer options, because no code checks it. For the option that matches the class's mistake, code now writes the working.

**Result before and after**
- Before: in class 5, Proof answered "unclear" to the tank story (6/7 and 9/11). It lost 20 points, 50 to 30, and Tally was hired instead.
- After: Proof reads the control correctly in all 5 classes and ends on 54. Attack verdicts did not change.
- The old penalty was the story's fault, not Proof's. The new result is kinder to the Checker, so both are written down here.

**What the AI got wrong**
- It wrote the two unclear stories in Phase 2 and tested the checks, but not the wording.

**What I changed or rejected**
- I asked for the tank story to use gallons, for all control stories to be read again, and for unchecked AI feedback to be hidden.

## Phase 6 started early: the eval (27 Dec 2026)

**What the AI did**
- Wrote `npm run eval`. It saves every answer, carries on where it stopped, and stops cleanly at 200 calls or at a daily limit.
- Counts a diagnosis twice: passed the hidden questions, and truly the same as the real rule on every possible question.
- Tested it with a mock model, including a Checker that lets every planted story through, to prove the eval can report bad news.

**What the AI got wrong**
- Nothing found yet.

**What I changed or rejected**
- I asked for the second, stricter diagnosis count, and for measuring before building the screens.
- Prompts, control stories, checks and pass marks are frozen from this commit.

## Phase 5, part 1: the Job screen (27 Dec 2026)

**What the AI did**
- Built the API routes, one database per visitor, request limits and the Job screen.
- Checked the screen in Chrome at 1280px and 390px, with two rounds of visual fixes.
- Recorded the reserve agents' answers with 21 more live calls. Trust carries over between jobs, so running class 4 first puts Inkwell ahead of Quill, and Inkwell had no saved answers.

**What the AI got wrong**
- Phase 4 saved answers only for the agents hired in a fresh network. Running the classes in another order stopped with a missing answer.
- The screen updated every 2 seconds instead of twice a second, because a default in SWR merged the requests. Found by running several classes in a row.
- A stopped job still said its questions "will appear here".

**Known limit**
- In class 5, if both Quill and Proof are unavailable, Tally answers "unclear" to one honest story and the job ends by asking a person. The recording was kept as it is.

**What I changed or rejected**
- I asked for the network to show on this screen, for the proof to sit under the worked example, for Stop to be always active with no confirmation, for the student count to come from the passed rule only, and for Approve to say what it is waiting for.

## Phase 5, part 2: Job fixes and the Attack lab (27 Dec 2026)

**What the AI did**
- Built the Attack lab, the menu for all four pages, and the measured results section, which counts from `results/` on every visit.
- Added trust numbers and reason codes to the attack results as fields. The verdict logic did not change: 13 attempts, 7 blocked, 5 caught, 1 got through, before and after.
- Tested the whole Job flow by keyboard in Chrome.

**What the AI got wrong**
- The highlighter and row colours played on every page load, so the first "finished" screenshot was caught halfway through.
- The screen said Ada was "hired by the teacher". The teacher only posts the job, and the network picks.
- The first version of the lab said every honest job ran "on the same network". In Bad work it runs on its own copy.

**What I changed or rejected**
- I rejected "hired by the teacher", asked for motion only on real changes, for a "Review 6 questions" button, for a full keyboard test, and for results to lead with 17 of 20 and not 18.

## Attack lab wording (27 Dec 2026)

**What the AI did**
- Reordered Fake reviews so the 5-star reviews come first, on the page and in `npm run attack:reviews`. Attack logic and verdicts did not change.
- Removed one line from `results/summary.md` that pointed to a list when there was no list. No number changed.

**What the AI got wrong**
- It called Quill "the target" of bad work. Quill was the agent who took over the job.

**What I changed or rejected**
- I rejected "the target" for Quill, and asked for the 5-star reviews to come first.
- I asked for the "Blocked" and "Caught" line to be checked against every attempt. My first wording did not fit them all, so I accepted a new one.

## Getting ready to deploy (27 Dec 2026)

**What the AI did**
- Added a health check, `railway.json` and a Node 22 pin. Tested a fresh clone on Node 22 with no key and an empty environment: install, 193 tests, build, demo and all three attacks passed.
- Made a visitor whose file was lost in a restart start afresh, and made a job cut short by a restart say so.

**What the AI got wrong**
- Rate limits read `X-Forwarded-For`. Railway documents `X-Real-IP` as the visitor's address, so everyone could have shared one limit.
- After a restart, a lost file gave the visitor an error on their next click.

**What I changed or rejected**
- I asked for a test from a fresh clone with no key, for a lost visitor file to mean a fresh start, and for limits to use the visitor's real address.

## README and one-pager (27 Dec 2026)

**What the AI did**
- Wrote `README.md` and `docs/ONE_PAGER.md` from `results/`, `PLAN.md` and real runs, and rendered the one-pager to A4 to check that it fits.

**What the AI got wrong**
- The first draft said a nearly right rule from the Diagnoser "was fixed". Class 3 still shows that near miss, so the claim was removed and the README says so.

**What I changed or rejected**
- I asked for both things that got through to be included, and for every number to come from `results/` or a real run.

## Network and Activity pages (27 Dec 2026)

**What the AI did**
- Built both pages from the hub's own records, and made Pause cut off only that agent's AI call so a reserve can take over.
- Checked both at 1280px and 390px and by keyboard. Pausing Quill while it wrote stopped it, and Inkwell finished the job.

**What the AI got wrong**
- After a pause, four of the five classes stopped with "no recorded AI response". The stopped contract had shifted the numbering that picks the Checker's test story. Work stopped by a person is no longer counted.
- Activity first bunched all the network's verdicts at the top. The first test was too loose to notice, so it now checks the full order.

**What I changed or rejected**
- I asked for Pause to stop an agent's work at once, for Reset to need a reason, and for the teacher's own actions to be listed too.

## Live on Render (28 Dec 2026)

**What the AI did**
- Moved the deploy notes from Railway to Render, where the author deployed the site, and removed `railway.json`.
- Made the Stop button say "Stopping..." until the server confirms.

**What the AI got wrong**
- Rate limits were set up for Railway's headers. On Render the last forwarded address can be a proxy, so visitors could have shared one limit. `CF-Connecting-IP` is now read first.

**What I changed or rejected**
- I deployed on Render's free plan instead of Railway.
- I asked for the visitor address fix, and for Stop to respond at once.

## Version 2: tie-breaker, fairer questions, chained log and data permits (28 Dec 2026)

**What the AI did**
- Added a check for a second rule that also fits, with the one question that would settle it. Split the unexplained answers into slips and others.
- Chose quiz questions so a nearly right rule cannot pass by luck, for new classes only. Classes 1 to 5 and the first results did not change.
- Linked the log entries so a later change shows, and made student data need a permit that comes with the work.
- Measured 20 new classes: 20 of 20 exactly right, 0 near misses.

**What the AI got wrong**
- It started the measurement on the wrong model. Three calls were thrown away with no answers saved, and it began again.

**What I changed or rejected**
- I asked for these from research I had done on the project, and for the first results to stay beside the new ones.

## Version 2: the board (28 Dec 2026)

**What the AI did**
- Built the board, guests who can be invited, questions to agents, View board as, stress tests and edited classes. Recorded 117 more AI responses.

**What the AI got wrong**
- It first built pens, notes, pan and zoom, and let the teacher ask for an agent by name. Both were removed.
- Its first rule for a newcomer's trial let an owner burn one agent, join a fresh one and go straight to the front.
- The board showed trust staying at 58 with no reason, which looked like a stuck counter.
- One new test picked between two jobs made at the same moment, so it failed at random. The test was fixed, not the rule.

**What I changed or rejected**
- I asked for a whiteboard with a toolbar, where a teacher can invite agents and talk to them.
- I then rejected drawing tools, free-text tasks, choosing agents and scoring them, because they would break discovery and trust.
- I caught the trial problem, and asked for one trial per owner with less data.
- I questioned a recorded story that said "Wait, Leo walked". It was a first draft that the checks rejected, and the next one passed.
- I had more subjects and the later phases moved to "next", to leave time to test and present.

## Version 2: a real classroom whiteboard, and a guide (28 Dec 2026)

**What the AI did**
- Looked up what real classroom whiteboards are made of, and rebuilt the screens from those parts: aluminium frame, map rail with clipped quizzes, name magnets, marker lines, tray and tape. Drew the tool icons and added a guide of 5 steps that can be skipped.

**What the AI got wrong**
- Its first board was a grey border with a plain toolbar, and did not look like a whiteboard.
- The ring around the working agent showed as a box, because its name clashed with a Tailwind class. On a phone, one step of the guide pointed behind the bottom bar.

**What I changed or rejected**
- I rejected the first board design, and asked for research, movement, drawn icons and a guide people can skip.

## Version 2 goes live, with a new video (28 Dec 2026)

**What the AI did**
- Tested a clean copy with no key, then deployed version 2. Filmed the new screens and timed them to the author's own recorded voice. Rewrote the one-pager.

**What the AI got wrong**
- Its one-pager put a version 1 result straight after a version 2 one, so it read as a version 2 number.
- It had made only the Job page fill the screen. The other three pages stopped at a fixed width.

**What I changed or rejected**
- I had every page use the full width of the screen, and asked for the one-pager to say what makes the project different.

## New classes with live AI (28 Dec 2026)

**What the AI did**
- Added classes nobody has seen. The network hides a mistake, or the teacher does, and real AI has to find it. The board then shows the hidden mistake beside the one found.
- Tried 8 new classes with real AI while building. Ada's rule passed in 7, and was exactly the hidden one in 5 of those. In one, Ada wrote `a - c` where the class used `|a - c|`. In one, the hidden mistake was not shown, so it could not be compared. The eighth stopped because the provider was busy. This is a small check, not a benchmark.

**What the AI got wrong**
- It had left the site with only five fixed classes, so every visit gave the same results.
- Its first version let a busy provider use up an agent's three tries, so three of the first four classes did not finish. It now waits and asks again.
- It first showed the hidden mistake only when the whole job ended, so a right answer stayed hidden if no Writer could finish.

**What I changed or rejected**
- I said it felt as if nothing was changing and no new class could be tested, and asked for it to be dynamic.

## More subjects: design, image editing, science, English and taste (28 Dec 2026)

**What the AI did**
- Added four kinds of work that code can judge, each with a hidden test, and a poster pick that changes no trust. They use the same signed messages, hiring and trust rules as a maths class.
- Tried it with real AI. After the fixes below, all 11 tasks finished: 7 run directly and 4 on the page. In 3 of them the first agent gave up and the second one finished. This is a small check, not a benchmark.

**What the AI got wrong**
- Its first science questions read "25 block has a mass of 25 grams", so wrong rules could pass. Its own test on 300 made-up classes showed it.
- Before the fixes, 3 of 7 tasks failed. The designer took "round" to mean rounded corners, but the code drew an oval. The photo agent could not find a crop that fitted a wide banner.
- It renamed a field that an older test relied on. The test caught it, and the field was put back.
- It had told the author no model setting was needed. The host was set to a slow model with 20 free requests a day, so new classes on the live site failed until the author changed it.

## People can edit photos and make posters (28 Dec 2026)

**What the AI did**
- Added a photo editor and a poster maker that run only in the browser and show the same measurements an agent's work gets. An uploaded photo is never sent anywhere. An agent's poster can be opened and changed.

**What the AI got wrong**
- It had built a page about design and photos where only agents could do the work, and nobody could use a photo of their own.

## Harder maths, and the photo tools' limits removed (28 Dec 2026)

**What the AI did**
- Added 22 maths topics from JSS1 to JUPEB, each with three mistakes students really make. A test proves that only the hidden mistake passes in each one.
- Let an agent plan the edit of a person's own photo from a few squares of light, so the photo still never leaves the browser. Added marking what must stay in, saved work and HEIC photos.

**What the AI got wrong**
- It first planned to send a light map 48 squares wide. A close-up face might have been recognised from that, so it was cut to 12.
- Turning an agent's crop into a crop of the real photo could shave the edge off the marked part. A test found it.
- Its first run of the photo page in a browser tested nothing, because the test photo had not been uploaded.

## Every subject works like the maths (28 Dec 2026)

**What the AI did**
- Added design and photo editing classes, where an agent finds the habit 30 made-up students share and the page draws the wrong and the right way. Gave every subject the right method, and made the board's tools work on each one.

**What the AI got wrong**
- It had made design and image editing work differently from every other subject: an agent did the work, and nobody learned what students get wrong.
- Its first look-alike test could not copy the name Lumen, because it only looked for small letters. A test found it.
- An agent asked how to teach a mistake could only repeat the mistake, because it was never given the right method.

## A whiteboard for each subject (28 Dec 2026)

**What the AI did**
- Gave each of the five subjects its own board, which works like the Job page and shows the wrong and the right way on a surface made for that subject.

**What the AI got wrong**
- Opening a tool on the Job page made the page twice as tall as the window, with empty space under the board. The author found it and sent screenshots. Hidden labels in the side panel were stretching the page.
- Agents from every subject had crowded onto the Job board.
- The five printed surfaces did not show at first, because the build dropped style names that were put together in code.

## A guide on every page (28 Dec 2026)

**What the AI did**
- Made the guide work with any page's steps, and wrote steps for the subject boards and the other pages. Only the Job page's guide opens by itself.

**What the AI got wrong**
- It had built the subject boards without a guide, and hid the button there. The author asked for it on every page.

## One row of tabs (28 Dec 2026)

**What the AI did**
- Took out the Subjects page and put Job and the five subject boards on one row of tabs, as the author asked.
