# Practice review and CV edits

Local feature branch `feat/aspirant-practice` in both repositories. Frontend includes the current USD work through `f938b7c`. Backend includes `9cc3f49`, CV note copy `1631f6b` and offline fixtures `8145bc5`. No production deployment, payment or production database changes have been made for this feature.

The changes touch case practice, review, dashboards, role discovery, scoring presentation, brief dates, the CV editor and interviewer guidance. The API additions are optional. The two new database tables are additive. There are no breaking changes to the submission, payment or interview event contracts.

## Rollout and compatibility

1. In a test environment with migrations 0066, 0068 and 0076, apply `supabase/migrations/0083_practice_reviews.sql` followed by `supabase/migrations/0084_practice_checks.sql`. Use the latest 0083 with server-generated versions and optional revision_turn_id. Verify the two-account scenarios below before enabling saved copies for real students. The UI permits temporary edits when the table is missing or unavailable.
2. Deploy the backend to staging. CV Pointer Lab returns optional `without_examples` alongside the existing option fields. The rationale explicitly names suggested figures. GD briefs add optional `headline_published_at`. Existing scoring keys, SSE events and attempt modes are unchanged.
3. Deploy the matching frontend to staging. A signed-in owner can reach review from Results or History. The latest Learning submission also links from the India dashboard. Free full-case retry limits and payment entitlements are unchanged.
4. A UI rollback leaves reviews intact. Keep the private tables and RLS. Do not delete saved work during rollback.

## How a learner returns

A student saves their own correction and can choose the precise turn to compare with it. A general note has no automatic quote. The dashboard in either region offers one unfinished exercise from the last eight reviews. History shows the four most recent checks. Any saved review can open its exercise again at /history/[attemptId]/check.

The topic and title select a skill. A stable variant uses the attempt ID. Once a hint or answer is saved, the recorded task version takes precedence. The four skills cover demand and capacity, people and frequency, margins and judgement. Each question is a self-check with client-visible solutions. No scores, credits, access decisions, automatic model training or claims of mastery rely on these results.

A hint, the first answer and a correct retry each have a separate insert-only record. An explanation and any linked comparison appear after the first answer. If a second tab submitted earlier, the original first answer wins. A later hint must leave a first correct result intact. Deleting the practice copy deletes its checks. Changing the revision keeps them and labels later edits.

In a signed-in Learning case, the student can request a coaching prompt for the same skill. Only then does the browser read the latest first answer and its hint and retry history. The prompt offers a cue, independent practice or a stretch question. The student can append the prompt to a draft and edit it before sending. No prior text or answer is inserted. Interview, guest and active voice sessions do not show this action. This uses fixed rules, with no model training or cross-user profiling.

## Student acceptance checks

- Complete the same fictional task in Learning and Interview. Review History, Profile, dashboard, results and case cards. Learning preserves completion without a score. Interview keeps its score. Test an old ranked row and a review with no linked submission.
- In Learning, try a capacity problem. Ask for the optional starter hint, then enter daily demand and throughput. Confirm that 6.3 million divided by 60 is 105,000. Keep cadence explicit. Record the coach response to a correct calculation and a deliberate tenfold mistake.
- Map replay uses recorded changes only. The first checkpoint for older or long sessions can be a summary. Up to 40 checkpoints are kept. Unlinked voice changes have no fabricated transcript link. The wording of a node comes from the model and may need correction.
- In an editable copy, set the branch formula explicitly. With unchanged demand, reduce capacity to 48. Check 131,250 and a 25% increase, undo, reset, save and reopen. No score or original message should change. Confirm a stale second tab cannot overwrite a newer save. Confirm another account and signed-out requests cannot read, update, insert against or delete this attempt. Deleting the copy leaves the submission in place.
- Save a standalone revision and check that it never borrows a quote from a different branch. Link a real candidate turn and verify the exact text and return link. Change the saved note after the check and confirm the date warning.
- Try a follow-up with no answer, a wrong answer, hint first, correct answer first and correct after retry. Refresh and repeat from another tab. Check History and both dashboards. An unavailable events table should leave existing history usable and indicate that progress is temporary.
- Retry one short exercise. Feedback is deterministic. The share preview copies only a prewritten question. The small exercise set does not establish independent skill transfer or cross-user learning.
- CV example input uses 5 speakers and unspecified volunteers. A proposed 30 volunteers must appear in the AI note, while 5 stays in the original wording. Replace 30 or remove the proposed count. Check the copied text and character ceiling. The note is advisory. Students can copy an edited or unedited line. An already copied draft cannot be recalled.
- Check article publication date and brief preparation date against a dated article, a missing date and an older response. The discussion scratchpad is temporary. Source credibility and freshness still need editorial checks.

## Database verification

Local PostgreSQL verification passed. The qa/practice-postgres.cjs runner creates an in-memory PGlite database, models Supabase roles and auth.uid(), applies the actual attempt schema and runs both new migrations twice. The qa/practice-ownership.sql fixture passed in both directions for two accounts, including foreign source rejection, version matching, first-answer protection, deletion and rollback. The runner's header specifies its test dependency.

Staging is still required. Run qa/practice-ownership.sql with psql in an isolated Supabase test database. Supply attempt_a and attempt_b as two unreviewed completed test attempts from distinct accounts, each with candidate text. Also verify the nested review lookup and event writes in two signed-in browser sessions and an anonymous session. These exercise PostgREST and cookie handling outside the local database.

## Offline verification

From the backend run `python scripts/check_practice_offline.py`. The runner disables external providers. The failure-path test intentionally logs one inference error.

With the backend dependencies, pytest and pytest-asyncio installed, run `python scripts/check_practice_isolated.py`. The focused suite passed 404 tests plus separate voice, trial, session and response fixtures. This command replaces providers before imports and blocks external connections. The unisolated full-suite run was stopped when it targeted an external model service.

The separate `--legacy` run reports 30 of 50 old mode labels mismatched and zero question-budget failures. Its output matched a fresh extraction of backend main at db9b73b line for line. The legacy select_mode wrapper is only called by this test. The active interviewer uses a different set of response functions. Keep this visible until the old requirements have been reconciled with current teaching behaviour.

From the frontend run `node qa/practice-review.cjs` and `node qa/practice-browser.cjs`. The browser suite needs Playwright Chromium. Set `PRACTICE_CHROME` if outside the default installation. Set `PRACTICE_CSS` to compiled Tailwind CSS and `PRACTICE_FONT` to the local Inter font for layout checks. Optional `PRACTICE_SCREEN_DIR` captures screenshots. The fixtures substitute storage, clipboard, icons, and button wrappers. They exercise the actual review, graph, follow-up and CV components. Synthetic tests cover 400 exercise variants and states, simulated dashboard queries, the check route and source matching. Browser widths are 320, 390 and 1280 pixels. Run `npm run build` with normal staging variables for the integrated build.

The local build used the offline Inter fixture and placeholder Supabase client. The recorded tests do not certify live RLS, model output, voice, staging sign-in, GA events, payment or learner outcomes.
