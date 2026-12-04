<div align="center">

<img src="web/public/favicon.svg" width="96" alt="Metafor logo" />

# Metafor

### Learn through analogies. Explain it back. Never forget.

**An AI learning game for Indian students: analogy-first lessons from your own interests, Feynman-style explain-back tests, weak links that turn into villains, a 7-day blinking world map — in Hindi, English and Hinglish.**

**Live → [metafor-aviniya.web.app](https://metafor-aviniya.web.app)** · AVINYA 2K26 · Problem Statement 03 *"Shiksha Copilot"* · Team **Afterburner**

<img src="docs/screenshots/00-desktop-frame.png" width="760" alt="Metafor on desktop: the 9:16 game frame on a white sky with moving clouds" />

</div>

---

## Contents
1. [The problem → our solution](#1-the-problem--our-solution)
2. [Screenshots: the whole journey](#2-screenshots-the-whole-journey)
3. [Mentor feedback → what we implemented](#3-mentor-feedback--what-we-implemented)
4. [System design](#4-system-design)
5. [Implementation techniques](#5-implementation-techniques)
6. [Security, privacy and session protection](#6-security-privacy-and-session-protection)
7. [Testing and evidence](#7-testing-and-evidence)
8. [Run it yourself](#8-run-it-yourself)
9. [References](#9-references)
10. [Team](#10-team)

---

## 1. The problem → our solution

PS 03 asks for *a learner profile + an adaptive flow: assess → identify weak area → recommend content → generate exercise → evaluate the answer — with the profile changing what comes next.*

| # | Problem students actually face | What Metafor does | Where |
|---|---|---|---|
| 1 | Textbook explanations don't "click" | **Analogy-first lessons** built from the learner's own interests (cricket, One Piece, cooking…), then the real explanation and *where the analogy breaks* | `functions/src/prompts/flow/v1.ts` |
| 2 | Re-reading feels like learning but isn't | **Feynman explain-back**: the learner teaches the concept back (typed or spoken) + MCQs; scoring is 50 % explanation, 50 % MCQ, **computed in code** | `functions/src/modules/flow/evaluation.ts` |
| 3 | "Wrong" with no reason why | **Weak areas named precisely**: missed key points with the learner's own words quoted as evidence, and the misconception behind each wrong MCQ option | `scoreEvaluation`, `markMcqs` |
| 4 | Remedial content repeats the whole chapter | **Reteach only the weak part**, one level simpler, with a *different* interest; the gap is traced back to a prerequisite | `routeAfterTest`, `getLesson` |
| 5 | Forgetting after a week | **7-day spaced repetition**: concepts not revised in 7 days blink on the world map as returning villains | `web/src/pages/MindMap.tsx` |
| 6 | Learning in a second language | **Multilingual to the core**: Hindi (Devanagari), English, Hinglish — UI, lessons, tests, grading and the wizard's lines | `shared/src/languages.ts`, `web/src/i18n` |
| 7 | AI tutors hallucinate | **LLM-as-judge on every output** (accuracy + relevance + type checks), pass/fail decided in code, 1 repair, safe fallback | `functions/src/modules/judge` |
| 8 | AI outages break the class | **Gemini → Groq fallback**: any Gemini failure is re-served by Groq automatically | `functions/src/modules/model/resilient.ts` |
| 9 | Kids' data needs parents | **Under-18 → parental consent by QR**; the parent sees progress and an activity log | `functions/src/modules/account`, `web/src/pages/Parents.tsx` |
| 10 | Studying feels like a chore | **It's a game**: hero, wizard, villains; levels, stars, a world to conquer | `web/src/components/game` |

**The minimum expectation (≥ 3 connected stages, profile changes what comes next) is exceeded:** six connected stages (Identification → Input → Analysis → Planning → Testing → Feedback). The profile (age, interests, analogy style, goal, difficulty feedback) and every result change the next lesson.

---

## 2. Screenshots: the whole journey

*All screenshots are real: captured by an automated browser playing the flow end to end against the Firebase emulators with the **real AI layer** ([`web/scripts/screenshots.mjs`](web/scripts/screenshots.mjs)).*

| Splash (5 s) | Sign in | Who's playing? | Under 18 → QR for a parent |
|---|---|---|---|
| <img src="docs/screenshots/01-splash.png" width="190" /> | <img src="docs/screenshots/02-sign-in.png" width="190" /> | <img src="docs/screenshots/03-role.png" width="190" /> | <img src="docs/screenshots/04-parent-qr.png" width="190" /> |

| Parent approves (their phone) | Profile: interests drive analogies | Game menu | Plan = level map |
|---|---|---|---|
| <img src="docs/screenshots/05-parent-approve.png" width="190" /> | <img src="docs/screenshots/06-profile.png" width="190" /> | <img src="docs/screenshots/07-menu.png" width="190" /> | <img src="docs/screenshots/08-plan-map.png" width="190" /> |

| Self-rating (analysis) | Lesson: the wizard explains | Flashcards | Battle + wizard hint |
|---|---|---|---|
| <img src="docs/screenshots/09-self-rating.png" width="190" /> | <img src="docs/screenshots/10-lesson-wizard.png" width="190" /> | <img src="docs/screenshots/11-flashcards.png" width="190" /> | <img src="docs/screenshots/12-battle-hint.png" width="190" /> |

| Weak links become villains | Reteach: weak part only, new analogy | Result | World map: % conquered |
|---|---|---|---|
| <img src="docs/screenshots/13-defeat-villains.png" width="190" /> | <img src="docs/screenshots/14-reteach.png" width="190" /> | <img src="docs/screenshots/15-result.png" width="190" /> | <img src="docs/screenshots/16-world-map.png" width="190" /> |

| Parent dashboard + activity log | हिन्दी |
|---|---|
| <img src="docs/screenshots/17-parent-dashboard.png" width="190" /> | <img src="docs/screenshots/18-menu-hindi.png" width="190" /> |

### How the game mirrors learning
| Learning step | The game strip shows |
|---|---|
| Plan | Level map, the hero on the current coin |
| Lesson | The **wizard explains** the concept |
| Test | A battle — one challenger falls per answered step; **"Ask the wizard"** gives a hint that never reveals the answer |
| Pass | Victory and 1–3 stars |
| Fail | **Villains named after the learner's weak links**; the wizard reteaches |
| Topic done | Trophy, "Quest complete!" |
| 7 days later | Villains **return** (blink) on the world map until revised |

---

## 3. Mentor feedback → what we implemented

### Round 1 — modular design + LLM-as-judge ([`metafor-design-spec.md`](metafor-design-spec.md))
| Feedback | Implementation | Commit |
|---|---|---|
| The system must be modular; each module built, tested and replaced on its own | Modules with interfaces + fakes; one owner per collection; composition root in `functions/src/services.ts` | `4ae46b8`, `0054952` |
| LLM module with guardrails attached; structured JSON (Pydantic) | **M1 LLM module**: input guards (learner text delimited as data), zod schemas (the TypeScript equivalent of Pydantic — team decision: backend entirely Firebase, no Python), one retry with the validation error, deterministic language/script check | `0054952`, `04a4a55` |
| LLM-as-judge verifies every generated output on accuracy and relevance | **M5 judge**: second, independent call per output; criteria accuracy + relevance + extras (analogy fidelity, age fit, MCQ validity, grading fairness, no answer leak). `overallPass` computed in code; repair once → fallback/block | `0054952` |
| Upload/sources module; feedback module (self-rating, lesson & test feedback, difficulty x/100) | Difficulty shown on every lesson/test; *Too simple / About right / Too complex* → bounded level offset (−2…+2) saved on the profile | `e2a0a5f` |

### Round 2 — robust core flow + AI fallback
| Feedback | Implementation | Commit |
|---|---|---|
| Core flow complete, well defined, must not break | Server-side session state machine; every step is a callable; **idempotency keys** on every mutation (double-tap / retry safe); state resumes after refresh | `8cc79b3` |
| Clear modules: Identification · Input · Analysis · Planning · Testing · Feedback | `saveProfile` · `startSession` · `submitRatings` · `getLesson` · `submitTest` · **feedback router** `routeAfterTest` (next / reteach / continue flagged / complete, attempt cap 3) | `8cc79b3` |
| **Gemini → Groq fallback** | `resilient.ts`: any Gemini failure (error, timeout, invalid output) → same request to Groq. Verified live by breaking Gemini on purpose. *Note:* the provided Groq key has no Llama **chat** model (only Llama Prompt Guard), so the fallback uses `openai/gpt-oss-120b`; the model name is config-only | `4b7bc57` |
| Logging + analytics (optional) | `llmCalls` (provider, model, tokens, latency, retries), `judgeVerdicts`, activity log, structured redacted logs | `0054952` |

### Round 3 — session protection, login check, JWT
| Feedback | Implementation | Commit |
|---|---|---|
| **User login check** | Every callable requires a Firebase ID token verified by the Functions runtime. **Sensitive** actions (consent, role, parent link, parent QR) **re-verify the token server-side with `checkRevoked = true`** and require a sign-in within 60 min (`auth_time`) | `c729564` |
| **Session protection** | Auth persistence = **sessionStorage** (ends with the tab) · **30-min idle sign-out** · `endSession` **revokes refresh tokens server-side** · revoked/expired sessions force a clean re-sign-in | `c729564` |
| **Is the JWT signature in a protected location?** | Yes. ID tokens are **RS256-signed by Google's private keys**, which never exist in this codebase or the client; we only **verify** with Google's public keys (signature, issuer, audience = project, expiry). We never sign our own tokens. Tokens are never put in URLs or logs (the logger redacts `Bearer` values); a strict CSP blocks injected scripts | `c729564` |

Tests for round 3 (Auth emulator): valid session accepted · **forged JWT rejected** · **revoked session rejected** · stale login rejected for sensitive actions — [`functions/test/emulator/session.test.ts`](functions/test/emulator/session.test.ts).

---

## 4. System design

```mermaid
flowchart TB
    subgraph Client["React web app (9:16 game frame, PWA) — hi / en / hinglish"]
      UI[Screens] --- GS[Game stage: hero · wizard · villains]
      UI --- VO[Voice: Web Speech]
    end
    subgraph Firebase["Firebase project metafor-101 (asia-south1)"]
      AUTH[Firebase Auth<br/>Google sign-in]
      subgraph CF["Cloud Functions (TypeScript) — every call: auth → zod → rate limit → idempotency"]
        M1I[1 Identification<br/>role · consent · profile · parent QR]
        M2I[2 Input<br/>topic + scope]
        M3A[3 Analysis<br/>self-rating → level]
        M4P[4 Planning<br/>plan DAG · lesson · reteach]
        M5T[5 Testing<br/>explain-back + MCQ · hints]
        M6F[6 Feedback router<br/>next · reteach · flagged · complete]
        LLM[LLM module<br/>guards · schema · language check]
        JDG[LLM-as-judge<br/>accuracy · relevance · extras]
      end
      FS[(Firestore<br/>users · sessions · conceptState<br/>activity · consents · llmCalls)]
      SM[Secret Manager<br/>Gemini · Groq · ElevenLabs keys]
      HOST[Hosting<br/>metafor-aviniya.web.app]
    end
    GEM[Gemini gemini-3.8-flash<br/>primary]
    GRQ[Groq gpt-oss-120b<br/>fallback]
    UI --> AUTH
    UI -->|callable + ID token| M1I & M2I & M3A & M4P & M5T
    M5T --> M6F --> M4P
    M2I & M4P & M5T --> LLM --> JDG
    LLM --> GEM
    LLM -. on any failure .-> GRQ
    JDG --> GEM
    JDG -. on any failure .-> GRQ
    M1I & M3A & M4P & M5T & M6F --> FS
    CF --> SM
    HOST --> Client
```

### Learning flow (state machine, owned by code — never by the LLM)
```mermaid
stateDiagram-v2
    [*] --> SignIn
    SignIn --> Role: every sign-in
    Role --> Consent: student
    Role --> ParentDashboard: parent
    Consent --> WaitingForParent: under 18 (QR)
    WaitingForParent --> Profile: parent scans + approves
    Consent --> Profile: 18+
    Profile --> Menu
    Menu --> Plan: new topic (topic check + concept DAG)
    Plan --> Rating
    Rating --> Lesson
    Lesson --> Test
    Test --> Result
    Result --> Lesson: pass → next concept
    Result --> Reteach: fail (weak part, new analogy)
    Reteach --> Test
    Result --> Complete: last concept / attempt cap
    Complete --> Menu
```

### Data model (Firestore — clients read nothing directly; all access through callables)
| Path | Holds |
|---|---|
| `users/{uid}` | role, consent mirror, birth year → age band, profile (name, goal, interests, analogy style, language), level offset, guardian link |
| `users/{uid}/sessions/{id}` | plan (concept DAG), per-concept status, attempts, mastery, cached lesson, **MCQ answer keys (server-only)**, hints used, running summary |
| `users/{uid}/conceptState/{key}` | mastery + `lastReviewedAt` → world map + 7-day blink |
| `users/{uid}/activity/{id}` | test results shared with a linked parent |
| `consents/{id}` | **append-only** consent records (self or guardian, QR method) |
| `guardianRequests/{token}` | single-use parent link, 7-day TTL |
| `idempotency/…`, `rateLimits/…` | retry safety and per-user token buckets (TTL) |
| `llmCalls/…`, `judgeVerdicts/…` | observability: provider, model, tokens, latency, verdicts |

---

## 5. Implementation techniques

| Area | Technique |
|---|---|
| **Learning science** | Feynman technique (explain-back), protégé effect (the learner teaches; the wizard nudges), spaced repetition (7-day blink), mastery threshold 70 |
| **Analogy safety** | Facts written first, analogy layered on top, "where the analogy breaks" required; judge criterion `analogyFidelity` (no invented fandom facts) |
| **Grading** | Evidence-anchored: a key point only counts if the quoted words really appear in the answer; score = 0.5 explain + 0.5 MCQ, computed in code; a learner is never failed on an unjudged grade |
| **Adaptivity** | Self-rating 1–2 → one level simpler, 4–5 → harder (never skipped); difficulty feedback → bounded level offset; reteach one level simpler with a different interest; attempt cap 3 |
| **Robustness** | Idempotency keys + atomic commit of state and response; per-user token-bucket rate limits; 1 schema retry; judge repair; Gemini → Groq fallback; prerequisite DAG validation with flat fallback |
| **Multilingual core** | Language is a required input to every prompt and a required field of every output; deterministic Devanagari/Latin script check; locale-file parity tests; lint rule bans hard-coded UI strings |
| **Game layer** | Original SVG chibi characters (hero, wizard, three villains) in the style of our references; CSS animations; container-query sizing; respects `prefers-reduced-motion` |
| **Stack** | React 19 + Vite + TypeScript, Tailwind 4, react-i18next · Firebase Auth / Firestore / Cloud Functions (Node 22) / Hosting / Secret Manager · Genkit + Gemini `gemini-3.8-flash` · Groq · zod · Vitest · Playwright |

---

## 6. Security, privacy and session protection

- **API keys** (Gemini, Groq, ElevenLabs) live only in **Secret Manager**; never in the client, repo or logs.
- **Authorisation**: Firestore and Storage rules are **default-deny**; only Cloud Functions (Admin SDK) read/write data, always scoped to the caller's `uid`. MCQ answer keys never reach the browser.
- **Prompt injection**: all learner text is delimited as data; the judge flags manipulation ("give me full marks") as a critical issue.
- **Children (DPDP-style consent)**: under-18 learners need a **parent's QR approval**; consent records are append-only; anonymous analytics are forced off for children; parents see progress, never edit it.
- **Session protection** (mentor round 3): see §3 — revocation-checked JWT verification, recent-login requirement, sessionStorage persistence, idle timeout, server-side sign-out.
- **Web hardening**: strict Content-Security-Policy, `X-Frame-Options: DENY`, HSTS, `nosniff`, Permissions-Policy.

---

## 7. Testing and evidence

| Suite | Count | What it proves |
|---|---|---|
| Functions unit (Vitest) | 43 | LLM module retries, language check, judge decision in code, **Gemini→Groq fallback**, scoring, MCQ marking, router, DAG order, rate-limit math, log redaction, default-app regression |
| Functions emulator (Firestore + Auth) | 15 | **Idempotency** (concurrent double submit), rate limits, consent, **parental QR link** (parent-only, single use, no self-link), **session protection** (forged/revoked/stale tokens) |
| Full-flow E2E, real AI | 17 checks | Unauth/consent gates, topic guardrail, plan, step order, judged lesson with hidden keys, cache, fail→reteach routing, idempotent submit, resume, progress |
| Web (Vitest + RTL) | 19 | Locale parity (hi/en/hinglish), gate stages (role → consent → menu → parent), menu entries, splash timing, error boundary |
| Screenshot run (Playwright) | 19 shots | The journey above, played automatically |

Live checks done: judge rejects a false claim (accuracy 0); with Gemini deliberately broken the **same request is served by Groq**; Hinglish lesson with a cricket commentary analogy judged 100/100.

---

## 8. Run it yourself

```bash
# web
cd web && npm install && npm run dev            # http://localhost:5173
# backend tests
cd functions && npm install && npx vitest run && npm run test:emulator
# full flow against emulators with the real AI (needs functions/.secret.local with API keys)
firebase emulators:exec --only auth,firestore,functions --project metafor-101 "node functions/test/e2e/flow.e2e.mjs"
# deploy
cd web && npx vite build && cd ../functions && npm run build && cd .. && firebase deploy --only hosting:app,functions
```
Docs: [PRD](docs/PRD.md) · [Build plan](docs/BUILD-PLAN.md) · [Handoff](docs/HANDOFF.md) · [Team flow spec](metafor-flow.md) · [Mentor design spec](metafor-design-spec.md)

---

## 9. References

**Learning science**
- Feynman technique — R. P. Feynman, *"Surely You're Joking, Mr. Feynman!"* (1985); popularised as "explain it simply to learn it".
- Protégé effect — Nestojko, Bui, Kornell & Bjork (2014), *Expecting to teach enhances learning and organization of knowledge in free recall of text passages*, Memory & Cognition 42(7).
- Spaced repetition — H. Ebbinghaus (1885), *Über das Gedächtnis*; Cepeda et al. (2006), *Distributed practice in verbal recall tasks*, Psychological Bulletin 132(3).
- Retrieval practice — Roediger & Karpicke (2006), *Test-enhanced learning*, Psychological Science 17(3).
- Analogical learning — Gentner (1983), *Structure-mapping: A theoretical framework for analogy*, Cognitive Science 7(2).
- Mastery learning — B. S. Bloom (1968), *Learning for Mastery*.

**AI evaluation**
- Zheng et al. (2023), *Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena*, NeurIPS.

**Platform documentation**
- Firebase: Authentication (ID token verification & revocation), Cloud Functions (callable functions), Firestore security rules, Hosting — firebase.google.com/docs
- Gemini API structured output & thinking — ai.google.dev · Genkit — genkit.dev · Groq API — console.groq.com/docs
- India's Digital Personal Data Protection Act, 2023 (verifiable parental consent for children).

**Design references**: the team's game moodboard (level-select map, chibi heroes, wizard sprites, fantasy villains) — stock assets used as style references only and not redistributed; all in-app art is original SVG.

---

## 10. Team

<div align="center">

**Team Afterburner** · AVINYA 2K26

*Built with Claude Code.*

</div>
