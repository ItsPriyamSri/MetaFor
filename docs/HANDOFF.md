# Metafor — Project Handoff

**Snapshot:** 2026-10-09, 11:25 IST · **Team:** Afterburners · **Event:** AVINYA 2K26, PS 03 "Shiksha Copilot"
**Live app:** https://metafor-aviniya.web.app · **Repo:** https://github.com/shikhar1809/Aviniya_2k26

This document is for whoever picks the project up next. It covers:
- where everything lives
- what is built and verified
- what was in progress
- what was cut to save time and must be redone
- the risks and open questions

---

## 1. TL;DR

- **Backend: complete and verified end to end.** It is the full learning flow in the mentor's 6 modules (Identification → Input → Analysis → Planning → Testing → Feedback). It has Google sign-in, consent, a saved profile, a server-side session state machine, an LLM-as-judge on every AI output, and a **Gemini → Groq fallback**. The end-to-end test on emulators with the real AI layer passes **17/17**.
- **Frontend on `main` (what is live): the old version.** It's a single-page learning loop with the analogy lesson, explain-back + MCQ, reteach, mind map, dashboard, feedback button and browser voice. It talks to the older anonymous endpoints (`generateLesson`, `evaluateAnswer`), **not** to the new flow.
- **Frontend redesign: half-done on branch `wip/game-ui`.** That's the 9:16 centred frame, white sky with moving clouds, bold black game style, and Google onboarding screens. **It does not compile yet.** Finishing it and wiring it to the new flow API is **the #1 next task** (§5).
- **The user's latest instruction:** *"You made tradeoffs to finish ahead of time — don't do that, revise."* §7 lists every tradeoff to revisit.

---

## 2. Access, accounts and environment

| Item | Value / note |
|---|---|
| Firebase project | `metafor-101` (display name "metafor"), owner **royalshikher@gmail.com**, **Blaze** plan |
| Hosting site | `metafor-aviniya` → https://metafor-aviniya.web.app (deploy target `app`, see `.firebaserc`) |
| Region | Firestore **asia-south1** (Mumbai), Native mode. All functions in `asia-south1`, Node 22, 2nd gen |
| Web app config | Public config in `web/src/lib/firebase.ts` (safe to commit; access is enforced by rules) |
| Auth | **Google provider enabled** (verified 11:0x via `createAuthUri`). Authorised domain `metafor-aviniya.web.app` assumed added by the user; re-check in the console if the sign-in popup fails with `auth/unauthorized-domain` |
| Secrets (Secret Manager) | `GEMINI_API_KEY`, `ELEVENLABS_API_KEY`, `GROQ_API_KEY` (all version 1). Functions read them via `defineSecret` (`functions/src/services.ts`) |
| Local secrets | `functions/.secret.local` (git-ignored) holds all three keys for the emulator. **Never commit it** |
| Firebase CLI | Logged in as royalshikher@gmail.com on this machine |
| gcloud CLI | Logged in as a **different** account (desidoseofinternetyca@gmail.com). Don't use it on this project unless it's switched |
| GitHub CLI (`gh`) | **Not logged in.** Pushes work via the git credential manager. CI secrets can't be set from here |
| OS quirks (Windows) | Firebase `predeploy` hooks fail (ENOENT on `npm --prefix …`), so they were **removed**. Build manually before deploying (§9). Function discovery can time out, so deploy with `FUNCTIONS_DISCOVERY_TIMEOUT=60` |

### ⚠️ Keys to rotate
All three API keys (Gemini, ElevenLabs, Groq) were pasted into chat during the build. **Rotate them before any public use.** To rotate: create a new key → `firebase functions:secrets:set <NAME>` → redeploy functions → delete the old key.

---

## 3. Repository map

```
docs/PRD.md                 Product requirements (v0.7.1) — see §8 for drift
docs/BUILD-PLAN.md          Phases → tasks → test cases → user verification charts (tracker not updated)
docs/PRD-vs-flow-spec.md    Comparison with the team flow spec (22 conflicts + recommendations)
docs/HANDOFF.md             This file
metafor-flow.md             Team flow spec (product/UX source)
metafor-design-spec.md      Mentor feedback round 1 (modules, LLM-as-judge, Pydantic → zod)
metafor-design-spec (1).md  Identical duplicate — safe to delete (untracked)
Game_Design_References/     NEW, untracked, from the user: game UI references (Enimies.webp, level-select pack,
                            USer.webp, Wizard_Feedback.jpg) — use for the redesign, not yet looked at
shared/src/                 Code shared by web + functions (zod schemas, language list)
  languages.ts              hi / en / hinglish
  schemas/common.ts         LanguageCode, idempotency, error details
  schemas/judge.ts          JudgeVerdict (pass/fail computed in code)
  schemas/learn.ts          Lesson, MCQ, Evaluation, feedback, adjustLevel()
  schemas/account.ts        Consent, progress, AccountState (incl. profile)
  schemas/flow.ts           Full-flow schemas: profile, plan, ratings, session view, routes, MAX_ATTEMPTS
functions/                  Cloud Functions (TypeScript, bundled with esbuild → lib/index.js)
  src/index.ts              health, logClientError, devJudgeDemo, generateLesson*, evaluateAnswer*,
                            submitFeedback, recordConsent, saveProgress, getAccount  (* = old anonymous loop)
  src/flow.ts               NEW full flow: saveProfile, startSession, submitRatings, getLesson, submitTest,
                            getSession, listSessions
  src/services.ts           Composition root: model pair (Gemini primary, Groq fallback), judge, LLM module
  src/config/               limits.ts (L0 hard caps), defaults.ts (L1 defaults), config.ts (Remote Config + fallback)
  src/modules/platform/     callable wrapper (auth, zod, rate limit, idempotency, localised errors), logger
                            (redaction), idempotency, rateLimit, records (llmCalls/judgeVerdicts)
  src/modules/model/        transports: genkitClient (Gemini), groqClient (Groq + Llama Prompt Guard),
                            resilient.ts (fallback router), validatedCall (zod + 1 retry), tasks (per-task settings)
  src/modules/llm/          M1 LLM module: generate → validate → language check → judge → repair once
  src/modules/judge/        M5 LLM-as-judge (accuracy + relevance + extra criteria; decide() in code)
  src/modules/account/      Identification: consent writes, consent gate, progress writes, account state
  src/modules/feedback/     router.ts: routeAfterTest, levelShiftForRating, topoOrder, flatPlan
  src/modules/planning/     session.ts: server session doc, toView (strips answer keys)
  src/modules/flow/         evaluation.ts: evidence-anchored scoring, MCQ marking, finalScore (50/50)
  src/prompts/              judge/v1, learn/v1 (old loop), flow/v1 (planner, lesson v2, evaluate v2)
  test/unit/                42 unit tests (Vitest)
  test/emulator/            idempotency, rate limit, consent/progress (Firestore emulator)
  test/e2e/flow.e2e.mjs     Full-flow E2E against emulators with the REAL AI layer (17 checks)
web/                        React 19 + Vite + TS (Tailwind 4, react-i18next, Firebase JS SDK, lazy-loaded)
firestore.rules             Default deny everything (clients read nothing directly; all via callables)
storage.rules               Default deny
firestore.indexes.json      conceptState index; TTL on idempotency/processedEvents/guardianRequests/lessonKeys
firebase.json               Hosting (web/dist, SPA rewrite, CSP + security headers), functions, emulators
.claude/skills/             ~360 files accidentally committed in the first commit (user's local skills) — still open
```

---

## 4. Done and verified

### 4.1 Backend (deployed; all 16 functions live in asia-south1)
`health, logClientError, devJudgeDemo, generateLesson, evaluateAnswer, submitFeedback, recordConsent, saveProgress, getAccount, saveProfile, startSession, submitRatings, getLesson, submitTest, getSession, listSessions`

| Capability | How it works | Evidence |
|---|---|---|
| **Secure callable wrapper** | Every function: auth check → zod validation → per-user/IP token-bucket rate limit → idempotency (mutations) → handler. Errors are locale keys (`errors.*`), logs redacted (`uidHash`, key patterns removed) | Unit + emulator tests |
| **Idempotency** | `idempotency/{subject}_{key}` with claim → run → atomic commit of state + stored response; same key + different payload rejected; stale claims taken over | 6 emulator tests incl. concurrent double submit |
| **AI layer: M1 LLM module** | Gemini via Genkit, zod `output.schema`, 1 retry with the validation error, deterministic script/language check, then judge; one repair round; `JudgeRejectedError` → caller fallback | Unit tests (fake model + fake judge) |
| **AI fallback (mentor round 2)** | `resilient.ts`: any Gemini failure (error/timeout/invalid after retry) → same request to **Groq `openai/gpt-oss-120b`**. Provider recorded in `llmCalls` | Unit tests + **live**: `devJudgeDemo {forceFallback:true}` served by `groq` with a correct Hinglish verdict |
| **LLM-as-judge (mentor round 1)** | Second call on every generated output; accuracy + relevance + extra criteria; pass/fail decided **in code** (`judgePassMin` 80, critical issue = fail) | Unit tests; live: wrong claim → accuracy 0 |
| **Consent (DPDP)** | `recordConsent`: append-only `consents` + mirror on `users/{uid}`; under-18 → `guardianRequired` (guardian flow NOT built) | Emulator + E2E |
| **Full flow (6 modules)** | Identification (`saveProfile`) → Input + Planning (`startSession`: topic check + plan 1–3 / 4–8 concepts, prerequisite DAG, flat fallback, age-capped grade) → Analysis (`submitRatings`: 1–2 simpler, 3 as planned, 4–5 harder; never skip) → Planning (`getLesson`: concept-aware lesson or weak-part remediation, cached, answer keys server-side) → Testing (`submitTest`: explain-back + MCQs, score = 0.5 × explain + 0.5 × MCQ, evidence-anchored) → Feedback router (`nextConcept` / `reteach` / `continueFlagged` / `topicComplete`, attempt cap 3) | **E2E 17/17** (see §6) |
| **Difficulty feedback** | `submitFeedback`: too simple / about right / too complex / analogy unhelpful / wrong → bounded `levelOffset` (−2…+2), saved on the profile when signed in | Unit tests + live |

### 4.2 Frontend on `main` (live)
- 3 languages from locale files (Hindi in Devanagari, English, Hinglish in Roman script), parity tests, lint rule bans hard-coded strings.
- Old learning loop page `web/src/pages/Learn.tsx`: setup → lesson cards (read-aloud) → explain-back (typed or browser speech) + 3 MCQs → result with evidence quotes and misconceptions → reteach (prefetched in the background).
- Mind map `/mindmap` (7-day blink, 14-day overdue, `?days=N` preview), dashboard `/dashboard`, feedback sheet on every screen, error boundary → `logClientError`.
- Sign-in + consent dialog (old style, optional — the app works signed out).
- Progress is stored in **localStorage** on `main`; it's synced to Firestore only when signed in with consent.

### 4.3 Tests (all passing at handoff)
| Suite | Count | Command |
|---|---|---|
| functions unit | 42 | `cd functions && npx vitest run` |
| functions emulator (idempotency, rate limit, consent/progress) | 8 | `cd functions && npm run test:emulator` |
| full-flow E2E (real AI, emulators) | 17 checks | `firebase emulators:exec --only auth,firestore,functions --project metafor-101 "node functions/test/e2e/flow.e2e.mjs"` (~3–4 min) |
| web unit (locales, app shell, blink rule) | 13 | `cd web && npx vitest run` |

---

## 5. In progress: branch `wip/game-ui` (does NOT compile)

The user's instructions for the frontend:
1. The whole app is a **9:16 frame centred** on screen.
2. The **background is white with moving clouds.**
3. **Text is bold, thick and black — game style.**
4. **Proper onboarding via Google sign-in first, with saved user profiles.**

**Done on the branch:**
- `web/src/styles/index.css`: the full theme.
  - Font: Baloo 2 (500/700/800), which covers Latin + Devanagari.
  - Layout: white sky with drifting CSS clouds, and a `.frame` that is 9:16, centred, with a 4px black border and hard shadow. It goes full-screen under 480px wide.
  - Chunky outlined buttons: `btn-primary` (yellow), `btn-secondary`, `btn-good`, `btn-bad`.
  - Components: `.card`, `.field`, `.chip`, an `.xp` progress bar, and mind-map node styles.
- `web/src/components/Sky.tsx`: the cloud layer.
- `web/src/lib/account.tsx`: a rewrite with `stage: loading | signedOut | consent | profile | ready`. It exposes `profile` and `refresh()` and pulls `levelOffset` from the server.
- `web/src/lib/callable.ts`: carries `messageKey` from `details.messageKey` for every error code, with a 150 s client timeout.
- `web/src/lib/flowApi.ts`: typed wrappers for every flow callable, plus `errorKeyOf()`.
- `web/src/pages/Onboarding.tsx`: `SignInScreen`, `ConsentScreen` and `ProfileScreen` (name, goal chips, up to 3 interests with custom ones, analogy style).
- `web/src/pages/Home.tsx`: greeting, "new topic", "due for revision" banner, and the session list with XP bars.
- `web/src/pages/NewTopic.tsx`: single/whole scope toggle, topic field, and rejected-topic suggestions.

**Remaining to make it compile and work (in order):**
1. **`web/src/pages/Session.tsx` (route `/s/:id`)**, the session runner driven by `getSession`. It needs:
   - **Plan preview** ("Looks good") → **Self-rating** (1–5 per concept, red→green with labels for colour-blind users, plus a known-weaknesses field) → `submitRatings`.
   - **Lesson**: progress shown as "Concept i of n · Lesson/Reteach", an XP bar, cards stepped one at a time (analogy → explanation + key points → limits → example → flippable flashcards), a difficulty badge, a "Verified" badge and read-aloud.
   - **Test A**: explain-back with mic + transcript editing. **Test B**: one MCQ per screen. Create the idempotency key **once** when the test starts and reuse it on retry → `submitTest`.
   - **Result**: score with explain/MCQ breakdown, evidence quotes, misconceptions, weak areas and failed prerequisite, plus a route button for each route (`nextConcept`, `reteach`, `continueFlagged`, `topicComplete`).
   - **Topic complete**: per-concept mastery, attempts and time, plus an end-of-flow feedback prompt.
2. **`App.tsx`**: `AccountProvider` > `BrowserRouter` > `<Sky/>` + `.frame-wrap` > `.frame`. A **Gate** on `stage` shows `SignInScreen` / `ConsentScreen` / `ProfileScreen`, then the routes `/` (Home), `/topic`, `/s/:id`, `/mindmap`, `/dashboard`.
3. **`AppShell.tsx`**: a compact header (logo, language switcher, avatar + sign-out), a **bottom nav** (Home / Map / Progress) and the FeedbackButton, all inside the frame.
4. **Delete** `pages/Learn.tsx`, `components/AccountBar.tsx` and `components/HealthCheck.tsx`. Remove `syncResult` usages; progress is now written server-side by `submitTest`.
5. **Locale strings (hi / en / hinglish)** for every new key. Make sure the parity test passes:
   - `account.why`, `account.popupBlocked`, `account.failed`
   - `profile.*` (title, name, goal, goals.{exam, school, curiosity, career}, interests, interestNames.{cricket…nature}, customInterest, add, style, save)
   - `home.hello`, `home.newTopic`, `home.continue`, `home.noSessions`, `home.status.{rating, learning, complete}`, `home.progress`
   - `topic.{planning, scope, scopes.single, scopes.whole, build}`
   - `errors.{sessionNotFound, wrongStep, profileMissing, consentRequired, lessonExpired}`
   - nav labels
6. Restyle `MindMap.tsx` and `Dashboard.tsx` for the frame (they already use `.card` and `.mm-node`).
7. Update `App.test.tsx`: signed out shows the sign-in screen, and language switching works there. Add RTL tests for the result route buttons and rating submission.
8. Look at `Game_Design_References/` and align visuals with it, e.g. a level-select style for the concept plan and a wizard character for feedback.
9. Build, deploy hosting, then **walk the whole flow live** with a real Google account and fix anything that breaks (mentor round 2, §1). Then merge `wip/game-ui` → `main`.

---

## 6. E2E evidence (latest run, real AI, emulators)

```
PASS  unauthenticated call is rejected
PASS  learning before consent is rejected
PASS  under-18 consent needs a guardian
PASS  adult consent granted
PASS  profile saved (identification)
PASS  unsafe/nonsense topic is rejected with suggestions (input guardrail)  (15048 ms)
PASS  plan created (input + planning)  (3 concepts, 11030 ms)
PASS  lesson before rating is rejected (step order)
PASS  self-rating (analysis)
PASS  lesson generated, judged, keys hidden (planning)  (22036 ms, interest cricket, judge 100/100)
PASS  lesson is cached (no regeneration)  (75 ms)
PASS  weak answer fails and routes to reteach (testing + feedback)  (score 0, 20907 ms)
PASS  double submit with the same key returns the same result (idempotency)
PASS  refresh/resume shows remediation state
PASS  remediation lesson covers the weak part  (21407 ms, interest cooking (first was cricket))
PASS  strong answer after reteach is graded and routed  (explain 100, mcq 33, route reteach)
PASS  progress saved to account (mind map data)
17 passed, 0 failed
```
Note the second-to-last line: the test picks MCQ option 0 blindly, so an MCQ score of 33 → route `reteach` is the correct behaviour.

---

## 7. Tradeoffs made under time pressure: re-look and revise all of these

The user explicitly asked for these to be revised, not left in place.

| # | Tradeoff | Where | What "done properly" means |
|---|---|---|---|
| T1 | Old anonymous endpoints `generateLesson` / `evaluateAnswer` / `devJudgeDemo` / `submitFeedback` accept **unauthenticated** calls (IP rate-limited only) → AI cost abuse risk | `functions/src/index.ts` | After the new UI ships, **delete** `generateLesson` and `evaluateAnswer`; make `devJudgeDemo` admin-only or remove it; require auth on `submitFeedback` |
| T2 | **App Check not enforced** (`APP_CHECK_ENFORCED = false`) | `functions/src/modules/platform/callable.ts` | Create a reCAPTCHA Enterprise key, initialise App Check in the web app, flip the flag |
| T3 | **Guardian consent flow not built** (under-18 is just told "coming soon") | `account.ts`, UI | Build the PRD §5.0.3 flow: signed single-use link, guardian Google sign-in, guardian page, 7-day expiry, preview mode |
| T4 | **ElevenLabs not integrated**; voice uses the browser Web Speech API. The mentor/flow spec wants Gemini transcription (Transcriber call) with transcript confirmation | `web/src/lib/speech.ts` | Server `transcribeSpeech` (Gemini audio, Groq Whisper fallback, which this key has: `whisper-large-v3-turbo`) + `synthesizeSpeech` via ElevenLabs with an audio cache |
| T5 | **"Groq Llama" fallback is actually `openai/gpt-oss-120b`**: this Groq key has **no Llama chat model** (only `llama-prompt-guard-2-*`). Needs the team's confirmation | `config/defaults.ts` (`fallbackModel`) | Confirm with the mentor; if Llama becomes available, change the config only |
| T6 | **Llama Prompt Guard client written but not wired** into the guardrails | `groqClient.ts` `injectionProbability()` | Call it on learner text (answers, feedback, known weaknesses, topic) in M1 input guards; log + pass the flag to the judge |
| T7 | **Self-rating "Assess" calibration questions** (flow spec 14.1 / PRD §5.6) not built; rating only shifts the level | `submitRatings` | 2–3 calibration MCQs after the rating; evidence-based starting mastery |
| T8 | **Document upload + digest + citations** (flow spec 4.4, PRD §5.3, design spec M3) not built | — | Storage rules, upload UI, `onSourceUploaded` (dedupe), DocCheck + Digest, G2 injection scan, digest used by planner/lesson/judge |
| T9 | **Explainability "Why this?" + preference bar** (PRD §7D) not built; no decision records written | — | `writeDecision()` at every adaptive decision; "Why this?" UI from templates |
| T10 | **Feedback analyst** (PRD §11A: own logs + cross-profile aggregates) not built; feedback only adjusts the level | `submitFeedback` | Firestore trigger `analyzeFeedback` with bounded, allow-listed actions |
| T11 | **Analogy verification pipeline** (PRD §10.5: structured mappings, knowledge packs, search grounding, blind reverse-mapping) only partly done via a judge criterion `analogyFidelity` | prompts / judge | Implement H1–H3 checks; knowledge packs for common interests |
| T12 | **Latency** about 11 s (plan), about 22 s (lesson), about 21 s (grading) per step, because every output is generated and then judged | M1/M5 | Prefetch the next concept's lesson while the learner is on the test; judge MCQs in parallel; consider a lower thinking level for the judge |
| T13 | **Remote Config template not created**; code defaults are used | `config/config.ts` | Publish a server template with the L1 parameters |
| T14 | **Budget alert** not set on the GCP project | console | Add a billing budget + alerts |
| T15 | **CI/CD not set up** (no GitHub Actions; `gh` not logged in; deploy is manual from this machine) | — | Workflow: lint → typecheck → unit → emulator tests → build → deploy with a service-account secret |
| T16 | **Dependency-cruiser module-boundary check** and **import of the security review** not done | — | Add `.dependency-cruiser.cjs`, run `/security-review` |
| T17 | **Lesson display order / one-MCQ-per-screen / concept-of-N indicator** exist only in the WIP plan; the live UI shows all MCQs on one page | WIP | Done as part of §5 |
| T18 | **The `lesson`/`evaluate` judge extra criteria** (`analogyFidelity`, `ageFit`, `mcqValidity`, `gradingFairness`, `planQuality`) are free-text names the judge scores; there's no calibration set yet (PRD §14.3, judge ≥ 90% human agreement) | — | Build `evals/` golden + red-team sets in all 3 languages |
| T19 | **Accessibility** pass not done (axe, screen reader, colour-blind check on red/green) | web | Run axe, add patterns/labels |
| T20 | **Tests for the web flow** (Playwright E2E for both flows) not written | web | Playwright against emulators |

---

## 8. Docs drift (update before the next demo)

- **PRD** is at v0.7.1. It does **not** yet record:
  - mentor round 2 (the 6-module structure, robustness priority);
  - the Groq fallback and the gpt-oss-120b substitution;
  - Llama Prompt Guard;
  - the user's latest UI direction (9:16 game style, white clouds);
  - server-side sessions;
  - the old anonymous endpoints.
  Add a v0.8 changelog entry and update §7.0 and the stack table.
- **BUILD-PLAN** tracker statuses are all ⬜. Phases 0–6 are largely done on the backend; update them, and run the User Verification Charts.
- `README.md` should mention the fallback and the new flow.

---

## 9. How to build, test and deploy (Windows, from repo root)

```bash
cd functions && npx tsc --noEmit && npx vitest run && npm run build && cd ..
cd web && npx tsc -p tsconfig.json --noEmit && npx eslint src && npx vitest run && npx vite build && cd ..
FUNCTIONS_DISCOVERY_TIMEOUT=60 firebase deploy --only functions,hosting:app,firestore:rules,firestore:indexes --force
```
- **Engineering rule (PRD §0):** after every update, commit → push → deploy.
- Fallback check: `curl -X POST https://asia-south1-metafor-101.cloudfunctions.net/devJudgeDemo -H "Content-Type: application/json" -d '{"data":{"topic":"Photosynthesis","claim":"Plants eat soil","language":"en","forceFallback":true}}'`. The response should include `servedBy: "groq"`.
- Logs: `firebase functions:log --only <fn>`. Errors carry `requestId`, `code`, `messageKey` and `cause`.
- Gotcha: the Firebase JS SDK sends `undefined` as `null`. Use `.nullish()` for optional request fields.
- Gotcha: `shared/` has no node_modules. `zod` is resolved per package via aliases (`web/vite.config.ts`, `web/tsconfig.json`, `functions/vitest.config.ts`, `functions/tsconfig.json`). Genkit needs **zod 3**.

---

## 10. Decisions log (most recent first)

| Decision | Source |
|---|---|
| Full flow organised as Identification → Input → Analysis → Planning → Testing → Feedback; robustness over features | Mentor round 2 |
| AI fallback Gemini → Groq; model `openai/gpt-oss-120b` because the key has no Llama chat model (**to confirm**) | Mentor round 2 + availability check |
| UI: 9:16 centred frame, white background with moving clouds, bold thick black text, game style; Google sign-in onboarding first | User, 2026-10-09 ~10:55 |
| "Don't make tradeoffs to finish early; revise" | User, 2026-10-09 ~10:55 |
| No Python; backend entirely Firebase (TypeScript + Genkit); zod replaces Pydantic | User |
| Modules M1–M5 incl. LLM-as-judge on every output | Mentor round 1 |
| Launch languages: Hindi, English, Hinglish; multilingual in the core | User |
| `gemini-3.8-flash` primary (paid tier); ElevenLabs for voice | User |
| React (not Flutter) frontend; Firebase backend; hosting site `metafor-aviniya` | User |
| Consent in onboarding (DPDP; guardian for under-18) | User |

---

## 11. Open questions for the team

1. **Groq fallback model:** OK to use `openai/gpt-oss-120b` (no Llama chat model on this key), or should someone obtain a Llama model?
2. **Under-18 learners:** build the guardian flow now, or restrict the demo to 18+? Also, the Gemini/ElevenLabs terms for minors have not been checked.
3. **`.claude/skills/` in the repo** (about 360 files from the first commit): remove?
4. **Old anonymous endpoints:** OK to delete once the new UI is live (recommended)?
5. **Hackathon timing / judging criteria** are still not recorded in the PRD.

---

## 12. Update 11:28 — state of `wip/game-ui` (latest)

The branch now **compiles** (`tsc` clean). Done since §5 was written:
- Session runner `web/src/pages/Session.tsx` (plan path with level coins, rating 1-5, lesson cards, explain-back + mic, one MCQ per screen, result with stars + route button, complete screen).
- `App.tsx` gate (sign-in → consent → profile → routes), `AppShell.tsx` 9:16 frame with header, avatar/sign-out, bottom nav, feedback button inside the frame.
- Game CSS pieces (`.level-coin`, `.rating-dot`, `.wizard`, `.avatar`, `.bottom-nav`), all locale strings for hi/en/hinglish.
- Old `Learn.tsx`, `AccountBar.tsx`, `HealthCheck.tsx` removed. Remote renamed: `origin` → https://github.com/shikhar1809/MetaFOR_IITK.git.

**Left to do (in order):**
1. Lint (8 errors): in `NewTopic.tsx` move `['single','whole']` to a module constant; in `Session.tsx` the `kind: '...'` object literals inside JSX props trip `i18next/no-literal-string` (add `'kind'` handling: build the phase objects in helper functions outside JSX, or exclude object-property strings in the rule), and `openLesson`/`load` reference themselves inside `useCallback` (use a `useRef` holding the latest function for `retry`).
2. Update `web/src/app/App.test.tsx`: signed-out → sign-in screen; language switch on that screen; mock `../lib/account` or `firebase/auth`. Feedback button now only renders when `stage === 'ready'`.
3. Build + deploy hosting, walk the full flow live with a real Google account (sign-in → consent → profile → topic → plan → rating → lesson → test → result → reteach/next → complete), fix breaks, then merge `wip/game-ui` → `main`.
4. Then the §7 tradeoff list (start with T1 removing anonymous endpoints, T2 App Check).

---

## 13. Update (afternoon) — game UI merged and live

`wip/game-ui` was merged into `main` and deployed. **https://metafor-aviniya.web.app now runs the new app.**

**What the learner sees:** a 9:16 game frame on a white sky with drifting clouds, Baloo 2 bold black text, chunky outlined buttons, and a **game strip** at the bottom that acts out the journey:
- plan = level map with the hero on the current coin
- lesson = the wizard explains
- test = a battle (one challenger falls per answered step)
- pass = victory + stars
- fail = **villains named after the weak links**, then the wizard reteaches
- topic complete = trophy

The characters are original SVGs in the style of `Game_Design_References/`. The stock images there carry Envato watermarks and are **not** used.

**Live-tested end to end on emulators with the real AI layer** (`.claude/launch.json`: `emulators` + `web-emulated`, which runs `npm --prefix web run dev:emu`):
- the journey: sign-in → consent → profile → plan → rating 2/5 → cricket lesson → weak answer 2/100 → 3 named villains → reteach switched to One Piece at an easier level → 90/100 victory → concept 2 at 100/100 → topic complete;
- Mind map and Progress now load from the account;
- the game strip's line works in Hindi.

**Bugs found and fixed while testing:**
- Feedback button overlapped page titles → moved to the header as an icon.
- Two language switchers → one compact dropdown.
- Game strip was too tall on short screens → sized with container units.
- Map coins were floating off the path → fixed.
- Mind map and Progress were empty after learning, because they read device storage → now read from the account.

**T1 closed:**
- `generateLesson` and `evaluateAnswer` were deleted from the project.
- `devJudgeDemo` and `submitFeedback` now require sign-in.
- Only `health` and `logClientError` stay open (IP rate-limited).
- **Note:** the fallback `curl` in §9 now needs a signed-in ID token. Alternatively, test the fallback with the e2e script.

**Tests:** functions 42 unit + 8 emulator + E2E 17/17 (before this merge); web 15 unit; lint and types clean.

**Still open:** the §7 tradeoffs except T1, notably:
- T2 App Check
- T3 guardian flow
- T4 server voice (ElevenLabs / Gemini STT)
- T6 Llama Prompt Guard wiring
- T7 calibration questions
- T8 doc upload
- T9 "Why this?"
- T12 latency (each AI step about 20–40 s)

Also open: the Android app (being built in another session; tablet not attached yet) and a real-account walkthrough on production.
