<!-- AUTO-GENERATED above the marker by .brain/sync.mjs — do not hand-edit this section. Last run: 2026-12-29 20:36 -->
# STATE — what is true right now

**Repo:** mece (frontend: Next.js 14 / Supabase / Razorpay) + backend (FastAPI)
**Branch:** main (frontend) / main (backend)
**Last landed:** 2026-12-30 — telegram-channels + iris-product-log — backend 9588294
**Last sync:** 2026-12-29 20:36 UTC

## Last 5 commits — frontend
- ce7793d chore(brain): lock cron/blog rule to Gemini only with model rotation (SatyamSK, 2026-12-29)
- 1ee528b chore(brain): pause daily blog and record free-tier-only cron rule (SatyamSK, 2026-12-29)
- 48076bf Welcome learners by name on the India dashboard and give Iris a responsive ribbon (satyam11081998-lab, 2026-12-29)
- 7460f40 Introduce the floating Iris support assistant, in-panel feedback and offline MECE guides (satyam11081998-lab, 2026-12-29)
- 0ba3e3d Move desktop navigation into a collapsible MECE sidebar with illustrated shortcuts and profile plan controls (satyam11081998-lab, 2026-12-29)

## Last 5 commits — backend
- 9588294 Route Telegram alerts by channel and log non-sensitive Iris questions to feedback chat (SatyamSK, 2026-12-30)
- ab98e31 Lock cron news/daily/blog jobs strictly to Gemini with free-tier model rotation (SatyamSK, 2026-12-29)
- fe09e16 Pause daily-blog workflow and lock cron news/blog jobs to free tier only (SatyamSK, 2026-12-29)
- 6adf74e Block automatic OpenAI spend on publishing, reserve background budgets and add interview failover before the first token (satyam11081998-lab, 2026-12-29)
- a792b7c Pause automated blog generation before provider discovery and expose pause status on health (satyam11081998-lab, 2026-12-29)

## Open feature branches (not merged into main)
- origin/feat/cloud-run
- origin/feat/unified-interviewer-brain

## Per-feature status (mirror of LEDGER.md)
| Feature | Owner brain | Branch | Status |
| --- | --- | --- | --- |
| **Case interviewer (text, V12)** | any | main | **LIVE** — V12 response functions; interviewer on gpt-4o-mini via admin override (2026-10-01). **2026-10-29: Interview / Whiteboard modes** — `attempts.teaching_policy` (migration 0076) is chosen by the candidate at start and is immutable; the `exam` persona is new. Until then `build_adaptive_interviewer_messages` accepted `teaching_policy` and never read it, and both turn routes took it from `cases.teaching_policy` (default `coached`) — so **every attempt ever made ran coached**, which is why the interviewer read as over-helpful |
| **Unified interviewer brain** | any | feat/unified-interviewer-brain | **IN PROGRESS** — both repos, behind `INTERVIEWER_BRAIN` (default off), last commit 2026-10-01, not merged |
| **Scoring (holistic + backstop + figures + exemplars)** | any | main | **LIVE**; exemplar bank DORMANT until `migrations/2026-09-12_case_exemplars.sql` runs and entries are approved |
| **Learning model / skill profile** | any | main | **BETA** — data written; coached UI controls flag-gated (migrations 0066–0068) |
| **Voice (dictation + live voice)** | any | main | **LIVE** — Gemini Live / OpenAI Realtime / pipeline; free trial 14 min (7 per case) since 2026-10-03; `lib/constants.ts` "voice OFF" comment is stale |
| **Dashboard** | A | main | **LIVE** — India top section (2026-09-30), US v3 dashboard (2026-09-27), constellation, ladder, heatmap |
| **Practice hub + daily pair** | B | main | **LIVE** — ~420 India items; loads all rows client-side (perf issue) |
| **Leaderboards** | C | main | **LIVE, ISSUE** — 17 restored rows with estimated solves; copy bug |
| **Casebook / primers / competitions / Data Atlas / glossary** | C | main | **LIVE** — 110 content files, 27 primers, 10 competition chapters, 75 terms |
| **GD (news briefs, Topic Radar, Abstract GD)** | C | main | **LIVE, ISSUE** — feed irregular and status probe says Down; Radar hand-curated with hard-coded "today"; Abstract library empty |
| **US & Europe market** | any | main | **LIVE** since 2026-09-25 — USD/EUR, region lock, US bank 57+57, per-market daily, US learn/SEO |
| **Payments (Razorpay) + coupons** | B | main | **LIVE** — Free/Lite ₹299/Pro ₹599 (Lite restored 2026-10-05); quarter plans; coupons C7 v2; INR-with-foreign-card refund |
| **Auth, onboarding, guest mode, session lock** | C | main | **LIVE** — email/Google/LinkedIn, anonymous guests + Turnstile, single active session |
| **CV Pointer Lab** | C | main | **LIVE** (Pro; 2 free tries) |
| **Deck Vault (library + public pages + purchases)** | A | main | **LIVE** — 82 decks, 25% free pages, 2 sales |
| **Deck Vault Rewards** | Cowork | main | **OFF** — disconnected; admin page redirects |
| **Cheat sheet + share PDF** | B | main | **LIVE** (Lite+) |
| **Prep Copilot v2** | any | main | **IN DEVELOPMENT** — removed from Pro and nav 2026-10-05 (`PREP_COPILOT_IN_NAV=false`); `/coach` opens by URL |
| **Interview Intelligence** | any | main | **BETA** — mounted at `/ii`; admins + 2 test users; plans hidden (Free 10 min, Pro 20 min ×2/month, Ultra) |
| **Agentic orchestrator / coach v1 (admin demos)** | any | main | **BETA (admin)** — simulation default, live mode available |
| **AI provider router + usage + budget** | any | main | **LIVE** — live toggles, fallback to OpenAI, $10/day kill switch, Telegram alert; Gemini Live mis-filed as "Other" in the report |
| **Email broadcasts + digests** | any | main | **LIVE** — Resend, segments, India/US audiences, targeted practice (unlisted cases, 0065) |
| **Growth: insights + daily blog** | any | main | **PAUSED (2026-12-29) / GEMINI-ONLY** — `/insights` public; daily blog cron paused after OpenAI spend ($14.81 / 7d); `MECE_RESUME_SCHEDULED_BLOG` hard gate (`a792b7c`), `DAILY_BLOG_ENABLED=0`, `news_classify`/`daily_content`/`seo_writer`/`seo_critique` strictly `["gemini"]` with free-tier model rotation (`ab98e31`); Google Search grounding returns 429 on free tier |
| **Admin console** | C | main | **LIVE** — 20 sections; Status page contradicts itself; analytics windows mixed |
| **Certificates + offer letters** | Cowork | main | **LIVE** — 5 certificates; offer_letters migration run status unknown |
| **Testimonials, endorsements, team** | C | main | **LIVE, ISSUE** — 17 testimonials incl. the founder's own |
| **Landing pages (India + US)** | C | main | **LIVE** — editorial India landing (2026-09-29), premium US landing with MCQ warm-up |
| **Analytics (page events, funnel)** | any | main | **LIVE, ISSUE** — ~4 days of session history; funnel windows mixed |

<!-- HAND-MAINTAINED BELOW THIS LINE — sync.mjs preserves everything under this marker -->

## STANDING RULE — Cron news & article/daily blog jobs MUST stay GEMINI FREE-TIER ONLY (2026-12-29)
Any cron news job (`news_classify` / `/cron/fetch-news`), daily content cron (`daily_content` / `/cron/schedule-daily*`), or article/daily blog job (`daily_blog`, `seo_writer`, `seo_critique`, `images`) **MUST run on free-tier Gemini ONLY** (`providers: ["gemini"]`, with `_GEMINI_BULK_MODELS` rotation past 20 RPD caps — `ab98e31`) — **NEVER OpenAI / ChatGPT, Groq, or any paid tier**. Daily blog cron (`daily-blog.yml`) is **PAUSED** as of 2026-12-29 (`MECE_RESUME_SCHEDULED_BLOG` hard gate in `a792b7c`, `_openai_web_search` removed in `6adf74e`, schedule paused + free-tier lock in `fe09e16`, Gemini-only lock + rotation in `ab98e31`) after `gpt-4.1` web search + `gpt-4o` fallback burned ~$14.81 in 7 days. Note: Gemini Google Search grounding returns `429` on the free-tier key (paid per-query feature) and degrades cleanly at `$0`.

## READ THIS FIRST (hand section rewritten 2026-10-06)
The hand notes that used to live here (August "IN FLIGHT" voice work, July Vercel/Deck-Vault blockers) were all
resolved or superseded and were misleading every session. They are in git history. Current truth lives in
**PROJECT_BRAIN.md** (v3, rewritten 2026-10-06): §16 status register, §17 known issues, §20 roadmap.

## Open items that matter right now (2026-10-06)
- **Before any client demo:** Topic Radar "updates added today" is hard-coded to 22 Sep; leaderboard top rows include
  17 restored accounts with estimated solves (owner account is #1); Status page says "All systems live" and
  "News Pipeline Down" at once; one testimonial is the founder's; methodology claims outcome calibration.
- **Open branch:** `feat/unified-interviewer-brain` (both repos, default off, last commit 2026-10-01).
- **Dormant until switched on:** daily blog (`DAILY_BLOG_ENABLED`), exemplar bank (migration + approvals),
  Interview Intelligence for Pro (`ii.enabled_for_pro`), Prep Copilot in nav (`PREP_COPILOT_IN_NAV`).
- **Migrations:** run by hand, three folders, no run log; two files numbered 0055. Confirm 0065–0070 and the
  backend `migrations/2026-09-*` files ran in production before relying on their columns.
- **Backend repo:** ~19 files differ only by line endings. Never `git add -A` there.
- **Cloud/remote shells:** use `git --no-optional-locks` for reads; never commit or pull from a shell that cannot
  delete files (it leaves `.git/index.lock`). Stale locks go to `D:\dev\mece\_to_delete\`.

## Reminder for every brain
Read PROJECT_BRAIN.md §0, then the top of CHANGELOG.md. If a `BREAKING` entry lists your feature in `affects:`,
re-read the changed CONTRACTS.md surface before writing anything. Run `node .brain/sync.mjs` after every push.
