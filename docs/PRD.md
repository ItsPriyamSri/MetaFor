# Metafor — Product Requirements Document (PRD)

> **AI learning system with student context**, built on the **Feynman Technique**, the **Protégé Effect**, and **Spaced Repetition**.

| Field | Value |
|---|---|
| Problem statement | #03 — Shiksha Copilot (Aviniya 2k26) |
| Product name | **Metafor** |
| Repository | https://github.com/shikhar1809/Aviniya_2k26 |
| Frontend | React (TypeScript, Vite) — responsive web app / PWA |
| Backend | Firebase only (project `metafor-101`, owner account royalshikher@gmail.com) — **TypeScript** Cloud Functions + **Genkit**, **zod** schemas (§7.0). No Python |
| Design inputs | Team whiteboard, [`metafor-flow.md`](../metafor-flow.md), mentor feedback [`metafor-design-spec.md`](../metafor-design-spec.md) |
| Live URL | **https://metafor-aviniya.web.app** (Hosting site `metafor-aviniya`, deploy target `app`) |
| Doc version | v0.7.1 (draft) |
| Last updated | 2026-10-09 |
| Status | Draft — open questions in §17 must be resolved before build starts |

---

## 0. Engineering rule: commit, push & deploy after every update (MANDATORY)

This rule applies to **every** contributor and every AI coding agent working on this repo.

1. **After every change — small or major — commit and push to GitHub, then deploy to Firebase** (`firebase deploy --only <changed targets>`: `hosting`, `functions`, `firestore:rules`, `firestore:indexes`, `storage`). Deploy only after tests pass. A broken deploy is rolled back immediately (`firebase hosting:rollback` / redeploy previous functions commit). No local-only work lasting longer than one logical change. A "change" is any of: a new file, a bug fix, a prompt edit, a schema change, a test, a doc edit, a config tweak.
2. **One logical change per commit.** Don't bundle unrelated edits.
3. **Conventional commit messages:** `feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`, `prompt:` (prompt/template changes), `guard:` (guardrail changes). Example: `guard: add prompt-injection scan for uploaded PDFs`.
4. **Branching:** small changes may go to `main` directly during the hackathon; anything touching the learning-state machine, guardrails, or the data model goes through a short-lived branch `feat/<name>` → PR → merge, and is still pushed after every commit.
5. **Never push** secrets (`.env`, API keys), learner data, or uploaded documents. `.gitignore` must cover these from commit #1.
6. **Tests before push & deploy:** `npm test` in `web/` (Vitest + React Testing Library) and `npm test` in `functions/` (Vitest — every module's suite — state machine, mastery math, scheduler, guardrails, LLM module, judge — run against the Firebase Emulator Suite) must pass locally; GitHub Actions re-runs them on every push and, on `main`, deploys to Firebase automatically (service-account secret stored in GitHub Secrets, never in the repo).
7. **Prompt versions are code.** Every prompt lives in `prompts/<stage>.v<N>.md`; editing a prompt = new version file + commit. Logs record which prompt version produced every output (§11).
8. **Update this PRD's changelog (§18)** whenever scope, design, or a decision changes — and push.

---

## 1. Summary

Metafor (built for PS #03 "Shiksha Copilot") is an adaptive learning app. A learner sets up a profile (goal, age, preferred analogy style), names a topic or uploads their own material, and the system:

1. **Breaks the topic into small concepts** with mapped prerequisites,
2. **Teaches one concept at a time** using metaphors/analogies tailored to the learner, with flashcards,
3. **Makes the learner teach it back** (Feynman / Protégé effect) — explain-back, talk-back (voice), or MCQ,
4. **Evaluates the answer**, identifies the weak area, and either advances or **remediates via the prerequisite**,
5. **Records every concept in a personal mind map**, where any concept not revised in **7 days starts blinking** — the learner clicks it to run a quick revision (Spaced Repetition).

The learner profile and mastery state **change what comes next** at every step (satisfying the PS minimum expectation) — and every preference is **visible and explained** on every screen via a "Why this?" button (§7D). Everything — language, analogies, examples, test questions, voice — is localised to the learner (§7A).

### 1.1 Mapping to the problem statement

| PS requirement | Where it is satisfied |
|---|---|
| Learner profile | §5.1 Profile stage, `users/{uid}` + `conceptState` docs (§7.5) |
| Assessment | §5.6 Self-rating + diagnostic, §5.8 Test #1 |
| Weak-area identification | §5.9 Evaluation → misconception + weak concept detection; §8 adaptive engine |
| Content recommendation | §5.4 decomposition + prerequisite mapping; §8 next-concept selection |
| Exercise generation | §5.7 flashcards, §5.8 MCQ / explain-back prompts |
| Answer evaluation | §5.9 rubric-based, evidence-anchored grading |
| ≥3 connected stages end-to-end, profile changes what's next | Profile → Lesson → Test → (Pass: next / Fail: prerequisite remediation) — milestone **M3** (§13) |
| Bonus: multilingual | **Core requirement, not bonus** — the whole app in **Hindi, English and Hinglish** (§7A) |
| Bonus: voice | ElevenLabs TTS + STT in every Tier 1 language (§7C) |
| Bonus: difficulty adaptation | §8.4 |
| Bonus: progress dashboard | Mind map (§6) + analytics dashboard (§11.5) |

---

## 2. Learning-science foundations (why the product is shaped this way)

### 2.1 Feynman Technique
"If you can't explain it simply, you don't understand it." The four steps map directly to the product:

| Feynman step | Product stage |
|---|---|
| 1. Pick a concept | Concept decomposition — **one concept at a time** |
| 2. Explain it to a child | **Explain-back / Talk-back** test (learner explains in their own words, no jargon) |
| 3. Identify gaps, go back to the source | Evaluation finds missing key points → **show prerequisite + weak area**, re-teach from the source chunk |
| 4. Simplify & use analogies | Lessons are **metaphor/analogy-first**, in the learner's preferred analogy style |

### 2.2 Protégé Effect
People learn more when they expect to teach. In the test stage the AI plays a **curious junior student ("the protégé")** — the learner is the teacher. The protégé:
- asks naive follow-up questions ("but why does that happen?"),
- deliberately misunderstands one point to see if the learner corrects it (a "planted misconception" — only in explain-back mode, max 1 per concept, always revealed at the end),
- never gives away the answer during the test.

### 2.3 Spaced Repetition ("repeated repetition")
Memory decays along a forgetting curve; reviewing just before you forget resets and flattens the curve. Product rule:
- Every completed concept becomes a node in the learner's **mind map**.
- **If 7 days pass since the last revision of a concept, its node blinks.**
- Clicking a blinking node launches a 2–3 minute **revision session** (flashcards + 60-second explain-back). Passing resets the 7-day timer; failing marks the concept **weak** and routes it back into the learning flow.
- (v2, optional — §17 Q6) expanding intervals (1 → 3 → 7 → 14 → 30 days) driven by revision score.

---

## 3. Users & goals

| Persona | Description | Primary need |
|---|---|---|
| School student (10–17) | Preparing for exams, short attention span | Simple analogies, small chunks, age-safe content |
| College / self-learner (18+) | Learning a subject from their own notes/PDFs | Grounded in *their* material, fast revision |
| Returning learner | Has existing records | Pick up where they left off; see what's decaying |

**Non-goals (v1):** teacher/classroom management, payments, social features, grading official exams, content authoring tools.

---

## 4. The two flows (overview)

```mermaid
flowchart LR
    subgraph A[Flow A — Learn]
        P[Profile] --> T[Topic / whole concept] --> S[Upload docs / sources]
        S --> D[Breakdown into concepts + prerequisite mapping]
        D --> R[Rate yourself 1–5 + known weaknesses]
        R --> L[Lesson: one concept at a time<br/>metaphor + flashcards]
        L --> X[Test: explain-back / MCQ / talk-back]
        X -- PASS --> OK[Concept ✓] --> N[Next concept]
        X -- FAIL --> W[Show prerequisite + weak area] --> L
        N --> L
        OK --> FB[Feedback 1–5]
    end
    subgraph B[Flow B — Records / Revise]
        MM[Mind map of all learned concepts] --> BL{last revised ≥ 7 days?}
        BL -- yes --> BLINK[Node blinks] --> RV[Revision session] --> MM
        BL -- no --> MM
    end
    OK -. adds node .-> MM
    RV -. fail → weak .-> W
```

Both flows share one data model and one **Learner State**; Flow B reads what Flow A writes, and a failed revision in Flow B re-enters Flow A at remediation.

---

## 5. Flow A — Learn (detailed)

Each stage lists: **input → processing → output → guardrails → logs**.

### 5.0 Onboarding & consent (before any learning data is collected)

**Why:** India's DPDP Act 2023 requires notice + consent for personal data, and **verifiable parental/guardian consent for anyone under 18**, and prohibits tracking, behavioural monitoring and targeted ads aimed at children. Metafor stores age, interests, answers, voice, and adapts to behaviour, so consent is a **gate**, not a checkbox. *(Design follows DPDP Act + DPDP Rules as we understand them — not legal advice; review before public launch.)*

#### 5.0.1 Onboarding order

```mermaid
flowchart TB
    L[1. Language picker<br/>Hindi / English / Hinglish] --> G[2. Sign in with Google]
    G --> A[3. Age check<br/>date of birth → age band only is kept]
    A -- 18 or older --> SC[4a. Self-consent screen<br/>notice + purpose toggles]
    A -- under 18 --> GE[4b. Enter parent/guardian email]
    GE --> W[Waiting screen<br/>'Ask your parent to check their email']
    W --> GC[Guardian opens link → signs in with own Google account<br/>→ confirms they are 18+ and the guardian<br/>→ reads notice → grants purposes]
    GC --> ACT[Child account activated]
    SC --> P[5. Profile: goal, interests, analogy style, region…]
    ACT --> P
    P --> T[6. Topic input]
```

- **Steps 1–3 store only the minimum needed to ask for consent:** chosen language, Google uid/email, age band, and (if under 18) the guardian's email. No interests, goals, answers or voice until consent is active.
- **Under 18, before guardian consent:** a **preview mode** — the child can try one sample lesson from the seeded demo content; **nothing they do is stored or used for personalisation**. Pending requests expire after 7 days (reminder sent at day 3); expired requests and the guardian email are deleted.

#### 5.0.2 Consent screen (self or guardian) — content

Shown in the chosen language (Hindi / English / Hinglish), short, layered (one-line summary per item → "read more"):

| Purpose | Required? | What it covers |
|---|---|---|
| **Core learning** | Required to use the app | Profile (age band, goal, interests, analogy style), topics, uploaded notes, answers, scores, mastery, mind map, revision reminders in-app |
| **Voice** | Optional | Microphone recording sent to Google Gemini (transcription) and ElevenLabs (read-aloud); recordings deleted after transcription |
| **Improve Metafor with anonymous totals** | Optional (**off by default for under-18**) | Learner's results counted in anonymous, aggregated statistics (min group 5) used by the feedback analyst (§11A) |
| **Reminders** | Optional | Notifications when mind-map nodes start blinking |

Also on the screen: who processes the data (Google Firebase & Gemini, ElevenLabs), where it is stored (`asia-south1`, once confirmed), how long it is kept, how to withdraw consent, how to delete data, and a contact for grievances.

**Never, for anyone:** ads, selling data, third-party trackers. **For under-18 additionally:** no Firebase Analytics behavioural events tied to the user (only aggregate, non-identifying app metrics), no cross-profile inclusion unless the guardian turns it on, personalisation limited to learning adaptation the guardian consented to.

#### 5.0.3 Verifiable guardian consent
- Guardian receives an email (localised) with a **single-use, signed link** (expires in 7 days).
- Guardian must **sign in with their own Google account** — rejected if it is the child's account or another account already linked as a child.
- Guardian **declares** they are 18+ and the child's parent/legal guardian; date of birth captured for the guardian age check.
- *(Post-hackathon option: DigiLocker-based age verification as allowed under DPDP Rules.)*
- Guardian gets a small **guardian page**: see the child's purposes, change them, withdraw consent, request deletion.

#### 5.0.4 Consent records & enforcement
- Every grant, change and withdrawal is an **append-only record** in `consents/{id}`: `{subjectUid, grantedByUid, role: self|guardian, purposes{core, voice, aggregates, reminders}, noticeVersion, language, method: self|guardian_email_link, createdAt, ipHash}`. Records are never edited; latest record = current state, mirrored to `users/{uid}.consent` (server-written).
- **Enforced in code, not just UI:** every callable runs `requireConsent(purpose)` (e.g. `transcribeSpeech` needs `voice`); Security Rules deny client reads/writes of learning data while `consent.core != true`; the feedback analyst excludes users without `aggregates`.
- **Notice version bump** (e.g. new processor added) → user (or guardian) must re-consent at next launch before continuing.
- **Withdrawal is as easy as giving:** one tap in Settings → Privacy. Withdrawing `core` stops processing immediately and offers deletion of all learning data; withdrawing `voice` disables the mic.
- **Child turns 18:** prompted to give their own consent; guardian access ends.
- Consent state is shown in **"My preferences" → Privacy**, and explainability respects it: if aggregates are off, "Why this?" never cites cross-profile data.

#### 5.0.5 Logs & tests
- Events: `consent.requested`, `consent.guardian_link_sent`, `consent.granted`, `consent.changed`, `consent.withdrawn`, `consent.expired`, `consent.reconsent_required` (no PII in payloads).
- Tests: see §14.4 edge cases and §14.2 rules tests.

### 5.1 Profile
- **Fields:** name, **age** (→ age band: 10–12, 13–15, 16–18, 18+), **goal** (exam / understanding / interview / curiosity + free text), **preferred analogy style** (sports, cooking, games, everyday life, technology, nature, movies, custom), `uiLanguage`, `learningLanguage`, script and code-mix preference (§7A.2), voice on/off + voice choice, and optional `region`, `setting`, `interests`, `examBoard` (§7A.5). **The very first screen of the app is the language picker** — onboarding itself is already in the learner's language.
- **Fetch existing (if any):** if the learner has history, load their mind map, mastery per concept, and known weak areas.
- **If no history:** ask the learner to **self-rate 1–10** on the general subject area — used only as a weak prior.
- **Output:** `learners` row; `profile_snapshot` used in every prompt.
- **Guardrails:** age required (drives content safety level); free-text goal passes input guardrail G0.
- **Logs:** `profile.created`, `profile.updated`, `profile.loaded_existing`.

### 5.2 Topic / whole concept intake
- Learner types a topic ("Photosynthesis", "Recursion", "Chapter 4 – Electricity").
- **Topic guardrail (G1):** is it educational, age-appropriate, and something we can teach? Off-topic/unsafe → polite refusal with suggestions. Too broad ("Physics") → ask to narrow, offering 3–5 suggested sub-topics.
- **Logs:** `topic.submitted`, `guardrail.topic.{allow|block|narrow}`.

### 5.3 Specific doc upload / sources (agentic harness)
- Optional: learner uploads PDF / image of notes / text / URL. If none, the system works in **general-knowledge mode** (lower-confidence badge, see §10.4).
- **Agentic harness** = a bounded tool-using agent with tools: `extract_text`, `ocr_image`, `chunk`, `embed`, `search_chunks`, `fetch_url` (allow-listed domains only). Max steps and token budget enforced.
- **Source guardrail (G2):** file type/size limits, page limit, **prompt-injection scan** of extracted text (documents are data, never instructions), **document ↔ topic relevance check** (doc about cricket uploaded for "Photosynthesis" → warn and ask).
- **Output:** `sources`, `chunks` (with page refs + embeddings).
- **Logs:** `source.uploaded`, `source.ingested{pages, chunks, ms}`, `guardrail.source.*`.

### 5.4 Breakdown into smaller chunks + prerequisite mapping
- LLM (structured output) decomposes the topic into a **concept DAG**: 3–12 concepts, each with title, 1-line summary, difficulty (1–5), `prerequisites[]`, and `source_chunk_ids[]`.
- "**If needed**": a topic that is already atomic is not split.
- **Validation:** DAG must be acyclic (topological sort), every prerequisite must exist, every concept must cite ≥1 chunk when sources exist.
- **Relevance guardrail (G3):** each concept ↔ topic and concept ↔ cited chunks similarity above threshold; concepts that fail are dropped and logged.
- **Output:** `concepts`, `concept_edges`; these become mind-map nodes (§6).

### 5.5 (Shared) Context management
A single **Context Builder** assembles every prompt from: profile snapshot (age band, analogy style, language, goal), current concept + prerequisites, top-k relevant chunks, learner's mastery + known misconceptions for this concept, and the last N turns of the current session (summarised beyond N). Budgeted per stage (§7.4). No raw history dump.

### 5.6 Rate yourself 1–5 + known weaknesses
- Learner rates confidence **1–5 on the topic/chapter** and optionally per concept; lists **known weaknesses** (free text or tap concepts). Default if skipped: rating 1, no weaknesses.
- **Do not trust self-rating alone** (Dunning–Kruger): rating ≥4 on a concept triggers a 2-question **diagnostic** before the concept can be skipped.
- **Output:** initial `mastery` prior per concept (§8.1); concepts tagged as known-weak get priority.

### 5.7 Lesson — one concept at a time
- **Order:** topological order of the DAG, starting at the first concept with mastery < threshold whose prerequisites are mastered (§8.2).
- **Lesson structure (structured output):**
  1. Hook question
  2. **Metaphor** in the learner's analogy style + explicit "**where this analogy breaks**" line (prevents analogy-induced misconceptions)
  3. Plain-language explanation (reading level set by age band)
  4. 1 worked example
  5. Key points (3–5) — **each with citation** to source chunk(s)
  6. **Flashcards** (3–6 front/back pairs, each citing a chunk)
- **Guardrails:** output guardrail G4 (schema, age-appropriate, reading level, grounded claims, no test-answer leakage).

### 5.8 Test #1 — Explain-back / MCQ / Talk-back (analogy based)
Learner picks a mode (or system picks based on age/history):
- **Explain-back (Feynman, default):** "Explain this to a 10-year-old in your own words." The AI **protégé** asks up to 2 follow-ups.
- **Talk-back (voice, bonus):** same as explain-back via speech-to-text; transcript is what's graded.
- **MCQ:** 3–5 questions, including one **analogy-based** question ("In our cricket analogy, what plays the role of chlorophyll?"). Every question is validated before being shown (§10.3).

### 5.9 Evaluation → PASS / FAIL
- **Rubric grading** against the concept's key points (generated with the lesson, grounded in chunks): accuracy, completeness, clarity/simplicity, correct analogy mapping, absence of misconception.
- **Evidence-anchored:** for each key point the grader must quote the span of the learner's answer that covers it, or mark "missing". Scores without quoted evidence are invalid.
- **PASS** (score ≥ 0.7 and no critical misconception) → concept ✓, mind-map node created/updated, `lastReviewedAt = now`, **Feedback 1–5** prompt, **if confident → next topic/concept**.
- **FAIL** → **show prerequisite + weak area**: the specific missing key point(s) + the prerequisite concept most related to the gap; remediation lesson uses a **different analogy**; misconception stored in `misconceptions`.
- **Low grader confidence** → the protégé asks a clarifying follow-up instead of issuing a verdict.

### 5.10 Feedback & reporting
> Full design of the always-visible feedback button and the AI feedback analyst: **§11A**.

- After each concept: learner rates the lesson 1–5 (+ optional comment, "report a mistake" button on any claim).
- Reports of wrong content are high-priority logs (§11) and lower that prompt version's quality score.

---

## 6. Flow B — Existing records / Mind map / Revision

### 6.1 Mind map
- **Nodes:** every concept the learner has passed (and weak/in-progress concepts, styled differently). Root nodes = topics.
- **Edges:** topic → concept (hierarchy) and concept → concept (prerequisite), from `concept_edges`.
- **Node visual state:**

| State | Rule | Visual |
|---|---|---|
| Fresh | last revised < 7 days | solid, color by mastery |
| **Due — blinking** | **now − lastReviewedAt ≥ 7 days** | slow amber pulse |
| Overdue | ≥ 14 days | fast red pulse |
| Weak | mastery < 0.5 or last revision failed | red outline (blinks if also due) |
| In progress | started, not passed | dashed outline |

- Header shows "N concepts due for revision". Blink respects `prefers-reduced-motion` (falls back to a static badge).

### 6.2 Blink scheduler
- Pure function: `isDue(conceptState, now) = now - lastReviewedAt >= 7 days`. Computed **on read** (no cron required) so it is always correct, and also by a daily job for notifications (optional).
- Timezone: stored in UTC, displayed in learner's local time; "7 days" = 7 × 24h.

### 6.3 Revision session (click a blinking node)
1. 3 flashcards for the concept (self-graded "knew it / didn't")
2. 60-second explain-back (graded by the same rubric, lighter threshold 0.6)
3. Result:
   - **Pass** → `lastReviewedAt = now`, `reviewCount += 1`, mastery updated → node stops blinking.
   - **Fail** → concept marked **weak**, node turns red, and a "Re-learn" button jumps into **Flow A §5.9 FAIL path** (prerequisite + weak area).

### 6.4 Returning-learner entry
On login: show the mind map first if any nodes are due; otherwise resume the last in-progress topic.

---

## 7. System design (core)

### 7.0 Modular architecture (mentor feedback — v0.7)

> Source: [`metafor-design-spec.md`](../metafor-design-spec.md) (mentor feedback + team module sketch). **Design goal: each module has one responsibility and can be built, tested and replaced on its own.**

#### 7.0.1 Modules

The mentor's five modules (M1–M5) are the core. The rest of the PRD's components are made into explicit modules (M6–M12) so nothing sits outside a module boundary.

```mermaid
flowchart TB
    WEB[M12 Web client — React] -->|callable API only| FLOW
    subgraph Backend[Cloud Functions for Firebase — TypeScript + Genkit]
        FLOW[M6 Learning flow / orchestrator<br/>state machine]
        ADP[M7 Adaptive engine<br/>pure functions]
        SCH[M8 Revision scheduler<br/>7-day blink]
        subgraph LLMBOX[ ]
            GR[Guardrails G0–G6] --- LLM[M1 LLM module<br/>only caller of Gemini for generation<br/>zod-validated JSON]
            LLM -->|structured JSON| JUDGE[M5 LLM-as-judge<br/>2nd call: accuracy + relevance]
        end
        PROF[M2 User profile module]
        SRC[M3 Upload / sources module]
        FB[M4 Feedback module]
        CON[M9 Consent & privacy]
        VOICE[M10 Voice]
        PLAT[M11 Platform: rate limit, idempotency,<br/>logging, decision records, config]
    end
    FLOW --> LLM
    FLOW --> ADP
    FLOW --> SCH
    FLOW --> PROF
    FLOW --> SRC
    FLOW --> FB
    FB -->|adjustments| PROF
    LLM -->|context slices| PROF
    LLM -->|digest, citations| SRC
    PROF --> DB[(Firestore)]
    SRC --> BKT[(Firebase Storage bucket<br/>+ Firestore source records)]
    FB --> DB
    FLOW -.-> PLAT
    LLM -.-> PLAT
```

| # | Module | Single responsibility | Owns (data) | Public interface (TypeScript) | Must NOT |
|---|---|---|---|---|---|
| **M1** | **LLM module** | Every generation call to the model; guardrails attached; returns zod-validated JSON, then sends it to the judge | `llmCalls` logs, prompt registry (`functions/prompts/<task>/v<N>.md`) | `generate(task, inputs, outputSchema, ctx): Promise<Judged<T>>` | Read Firestore collections owned by other modules; return output the judge hasn't passed |
| **M2** | **User profile module** | Only reader/writer of the learner profile, preferences, L2 parameters (§8A.3), adaptation history | `users/{uid}` profile fields, `users/{uid}/params`, preference history | `getProfile(uid)`, `contextSlice(uid, callType)`, `applyAdjustment(uid, adjustment, reason)` (bounded), `updatePreferences(uid, changes)` | Call the model; accept unbounded changes |
| **M3** | **Upload / sources module** | Uploaded documents and other sources; validation, storage, digest, citations | Storage bucket `uploads/{uid}/…`, `sources`, `digests`, `chunks` | `ingest(uid, topicId, file): Source`, `digest(topicId)`, `citableSnippets(concept)`, `resolveCitation(citationId)` | Generate lesson content itself |
| **M4** | **Feedback module** | Self-rating (1–5), lesson feedback, test feedback (too simple / about right / too complex), report-a-problem, feedback everywhere (§11A) | `feedback`, `reports` | `recordSelfRating(...)`, `recordFeedback(...)`, `analyze(feedbackId): Adjustment` | Write the profile directly — it sends `Adjustment`s to M2 |
| **M5** | **LLM-as-judge** | Verify every generated output for **accuracy** and **relevance** (+ type-specific checks) in a second, independent model call | `judgeVerdicts` | `judge(outputType, output, evidence): JudgeVerdict` | Generate learner-facing content; see the generator's prompt |
| M6 | Learning flow / orchestrator | Session state machine (§7.3); calls other modules in order | `sessions`, concept progress | callable functions (§7.6) | Contain prompts or scoring rules |
| M7 | Adaptive engine | Mastery, next concept, remediation, score formula — **pure functions, no I/O** | — | `score(...)`, `nextAction(...)`, `remediationPlan(...)` | Touch the DB or the model |
| M8 | Revision scheduler | 7-day blink, revision sessions | `conceptState.lastReviewedAt` (via M6 transaction) | `isDue(state, now)`, `dueConcepts(uid)` | — |
| M9 | Consent & privacy | Consent gate (§5.0), deletion | `consents`, `guardianRequests` | `requireConsent(uid, purpose)` | — |
| M10 | Voice | ElevenLabs TTS, speech-to-text | `tts/` audio cache | `synthesize(...)`, `transcribe(...)` | — |
| M11 | Platform | Rate limits, idempotency, logging, decision records, Remote Config | `idempotency`, `rateLimits`, `usage`, `events`, `decisions` | wrappers `rateLimited()`, `idempotent()`, `logEvent`, `writeDecision`, `config()` | — |
| M12 | Web client | React UI; only talks to the callable API + read-only Firestore listeners | — | — | Call Gemini/ElevenLabs; write learning state |

#### 7.0.2 Module rules
1. **One owner per collection.** A module reads/writes only its own data; anything else goes through the owning module's interface (e.g. M1 gets profile data from `M2.context_slice`, never from Firestore).
2. **Interfaces are TypeScript `interface`s** in `functions/src/modules/<module>/interface.ts`; each module ships a **fake** (e.g. `FakeLLM`, `InMemoryProfileStore`) so every other module is tested without the model or the database.
3. **Dependency direction:** M12 → M6 → {M1…M11}; M1 → {M2 (read slices), M3 (digest/citations), M5, M11}; M4 → M2. No cycles (checked by `dependency-cruiser` in CI).
4. **Replaceable by design:** swapping Gemini for another model touches only M1/M5; swapping Firebase Storage for S3 touches only M3's `ObjectStore` adapter; swapping ElevenLabs touches only M10.
5. **Each module has its own test suite** (§14.7) and its own section in the build plan.

#### 7.0.3 Structured output with zod (M1) — the TypeScript equivalent of Pydantic
- **zod schemas are the single source of truth** for every LLM input and output (`shared/src/schemas/`, imported by both functions and web). zod plays the role the mentor gave Pydantic: typed models, runtime validation, JSON Schema export. Examples: `TopicCheck`, `Plan`, `Lesson`, `Analogy`, `Test`, `MCQ`, `Evaluation`, `Remediation`, `FeedbackDiagnosis`, `JudgeVerdict`.
- Gemini is called through **Genkit** (Firebase's AI framework) with the `@genkit-ai/google-genai` plugin and `output: { schema: <zod schema> }` (JSON mode); the response is then **re-validated** with `schema.parse()` before it leaves M1. Invalid → 1 retry with the validation error → typed failure.
- Every output model includes `language` (§7.1 principle 8), `prompt_version` and `output_id`.
- The React client imports the **same zod schemas and inferred types** from `shared/`, so web and backend can't drift.

#### 7.0.4 LLM-as-judge (M5)

```
Call 1  M1 LLM module  ── structured JSON (zod-validated) ───────┐
Call 2  M5 Judge       <──────────────────────────────────────────┘
                       ── JudgeVerdict (zod) ──────> pass → return to caller
                                                     fail → repair / fallback / block
```

**Applies to every generated output** (plan, lesson, analogy, flashcards, test, MCQs, evaluation, remediation, feedback diagnosis, refusal messages). Topic/input guardrail *classifiers* (G0/G1/G2/G5) are already decisions, not content, and are covered by the eval set instead (§14.3).

**Criteria.** Two required for every output (mentor), plus type-specific checks that absorb the PRD's existing verifier, MCQ solver and analogy checks:

| Criterion | Question the judge answers | Evidence given to the judge |
|---|---|---|
| **Accuracy** (required) | Is every claim correct? | Doc digest / cited snippets (M3) when sources exist; otherwise general knowledge, flagged lower confidence |
| **Relevance** (required) | Does it address *this* topic/concept and objective, at the right scope? | Topic, concept title + objective, plan |
| Language fit | Correct language / script / code-mix? | Learner language slice |
| Age & level fit | Reading level and content appropriate for the age band / adapted level? | Age band, adapted level |
| Preference adherence | Uses chosen interest / style / region? (§7D.5) | Applied preferences |
| Analogy (H1–H3) | Mapping supported, interest facts true, blind recovery (§10.5) | Explanation, knowledge pack / search grounding |
| MCQ validity | Exactly one correct option; answerable from the lesson; distractor tags real misconceptions | Lesson |
| Evaluation fairness | Score consistent with rubric; evidence quotes exist in the answer | Rubric, learner answer |

**Verdict schema** (zod, matches Call 1's structured style):
```ts
const Issue = z.object({
  fieldPath: z.string(),                          // e.g. "explanation.keyPoints[2]"
  problem: z.string(),
  severity: z.enum(['critical', 'major', 'minor']),
});

const CriterionResult = z.object({
  passed: z.boolean(),
  score: z.number().int().min(0).max(100),
  reason: z.string(),
  issues: z.array(Issue).default([]),
});

const JudgeVerdict = z.object({
  outputId: z.string(),
  outputType: OutputType,
  accuracy: CriterionResult,
  relevance: CriterionResult,
  extra: z.record(z.string(), CriterionResult).default({}),   // type-specific criteria above
  confidence: z.number().int().min(0).max(100),
  judgePromptVersion: z.string(),
  language: LanguageCode,
});
```
`overallPass` is **computed in code, not trusted from the model**: all required + type-specific criteria passed, no `critical` issue, and accuracy/relevance scores ≥ `judgePassMin` (default 80, §8A.2).

**When the judge fails an output** (mentor point 3):

| Step | Action |
|---|---|
| 1st fail | **Repair:** regenerate once, feeding the judge's issues back (targeted to the failing fields where possible) → judge again |
| 2nd fail | **Fallback by type:** lesson → pre-verified library content, else plain explanation without analogy · analogy → drop it (flow spec 8.4) · single MCQ → drop question (if < 3 remain → regenerate set once, else explain-back only) · plan → flat ordered list · remediation → reuse the lesson's weak-area section · feedback diagnosis → no action |
| Evaluation (grade) fails | Re-grade ×3, take median; if still failing → result marked **"pending review"**, learner may retry; **a learner is never failed on an unjudged grade** |
| Safety issue (critical) | **Block**, show a localised message, log, human review queue |
| Always | Never show content that failed or skipped the judge; every verdict saved in `judgeVerdicts` and linked from the item's "Why this?" (judge pass = the "Verified ✓" badge) |

**Judge independence & calibration**
- The judge never sees the generator's prompt or reasoning — only the output and the evidence — and uses its own prompt (`prompts/judge/<type>/v<N>.md`).
- Same model family as the generator → shared blind spots. Mitigations: evidence-grounded judging (digest/snippets/knowledge packs/search), deterministic checks in code where possible, and **calibration against human labels**: the judge must agree with human labels ≥ 90% on the eval set (§14.3) before launch and after every judge prompt change.

**Cost & latency.** Judging doubles calls on a cache miss. Mitigations: judge at `thinkingLevel: low` (high only for evaluation and analogy); MCQs judged in parallel; verdicts cached with the content (cache/library hits need neither call); **prefetch** — the next concept's lesson is generated and judged in the background while the learner takes the current test. Because unjudged text can't be shown, lessons are no longer streamed token-by-token; instead the UI shows staged status ("Writing your lesson… Checking facts…"). Targets updated in §7.8.

#### 7.0.5 Decisions taken on the design spec's open points

| # | Open point (design spec §8) | Decision in this PRD | Status |
|---|---|---|---|
| 1 | Pydantic implies Python | **No Python. Backend is entirely Firebase: TypeScript Cloud Functions (2nd gen, `asia-south1`) + Genkit.** **zod** provides what Pydantic would (typed schemas, runtime validation, JSON Schema for Gemini structured output), shared with the React app | **Decided (team, 2026-10-09)** |
| 2 | S3 vs Firebase Storage | **Firebase Storage** (a Google Cloud Storage bucket — the same object-bucket model as S3, with Security Rules, same project, no extra cloud credentials or cross-cloud egress). M3 hides storage behind an `ObjectStore` interface, so S3 can be swapped in later | Proposed |
| 3 | Judge fail behaviour | Repair once → type-specific fallback → block for safety issues (table above) | Proposed |
| 4 | Judge output format | `JudgeVerdict` zod schema, pass/fail + score + reason + issues per criterion; overall pass computed in code | Proposed |
| 5 | Web-searched sources | **Out of scope as lesson sources for the MVP.** Google Search grounding is used only inside the judge to check analogy interest-facts (§10.5). Web sources can be added later as a new M3 source type with URL citations | Proposed |
| 6 | Difficulty feedback reading | Read as: every lesson and test shows difficulty **x/100**; the learner answers **Too simple / About right / Too complex**; M4 turns that into a bounded `Adjustment` sent to M2 (level / difficulty offset), applied to the next content and shown with "Why this?" | Proposed — confirm the sketch |

### 7.1 Architecture (React + Firebase)

```mermaid
flowchart TB
    subgraph Client[React web app — TypeScript, Vite, PWA]
        UI[Learn screens] --- MMV[Mind map view<br/>React Flow]
        UI --- VOICE[Voice: Web Speech API]
        UI --- FA[Firebase Analytics + error reporting]
    end
    subgraph FB[Firebase project: MetaFor]
        AUTH[Firebase Auth<br/>anonymous → Google/email]
        AC[App Check<br/>blocks non-app callers]
        subgraph CF[Cloud Functions for Firebase — TypeScript, 2nd gen — modules §7.0]
            ORCH[Learning Orchestrator<br/>state machine — callable fn]
            CB[Context Builder]
            ADP[Adaptive Engine]
            SCH[Revision Scheduler<br/>blink rules + scheduled fn]
            GR[Guardrail Service G0–G6]
            LLM[M1 LLM module — Genkit + zod<br/>prompt registry, schema validation,<br/>retries, cost tracking]
            VER[M5 LLM-as-judge<br/>accuracy + relevance + type checks]
            ING[Ingestion Agent<br/>Storage trigger: extract, OCR, chunk, embed]
        end
        FS[(Cloud Firestore<br/>learners, topics, concepts, state, attempts)]
        VEC[(Firestore vector search<br/>chunk embeddings)]
        ST[(Cloud Storage for Firebase<br/>uploads)]
        RC[Remote Config<br/>thresholds, model names, feature flags]
        LOG[(Cloud Logging + Firestore events<br/>→ BigQuery export)]
        HOST[Firebase Hosting<br/>React build]
    end
    UI --> AUTH
    UI --> AC --> ORCH
    UI -- realtime listeners, read-only --> FS
    UI -- upload --> ST --> ING
    ORCH --> CB --> LLM
    ORCH --> ADP
    ORCH --> SCH
    ORCH --> GR
    LLM --> GR
    LLM --> VER
    ING --> VEC
    ORCH --> FS
    CB --> VEC
    CF --> RC
    CF --> LOG
    HOST -. serves .-> Client
```

**Key design principles**
1. **The state machine, not the LLM, owns control flow.** The LLM generates content and grades; deterministic code in Cloud Functions decides what happens next. This makes the adaptive logic testable and hallucination-proof at the control level.
2. **The client never writes learning state.** The React app reads Firestore via realtime listeners (`onSnapshot`) (mind map, progress) but all mutations of mastery, verdicts, and concept state go through **callable Cloud Functions**; Firestore Security Rules deny client writes to those collections. A learner cannot "grade themselves".
3. **Every generation call goes through the LLM module (M1)** with guardrails attached — one place for prompt versioning (`functions/prompts/`), schema validation, retries, logging, cost — and **every output is checked by the LLM-as-judge (M5)** before anyone sees it (§7.0.4).
4. **Structured outputs only.** Every generation stage returns JSON validated against a **zod** schema (§7.0.3). Free text exists only inside validated fields.
5. **Grounding by default.** If the learner provided sources, content must cite them.
6. **Computed state over stored flags** where possible (blink = f(lastReviewedAt, now)).
8. **Multilingual is in the core, not a layer.** Language (`learningLanguage`, `script`, `codeMix`) is a mandatory input to the context builder for **every** call type, a required field in **every** output schema, part of **every** cache key, a field on **every** log record, and concepts are keyed by a language-neutral `conceptKey`. No component may assume English. A feature isn't done until it works in Hindi, English and Hinglish (§7A, §14.4b).
7. **Secrets only in Secret Manager** (`defineSecret`) — never in React code or the repo.
9. **Modular:** one responsibility per module, one owner per collection, interfaces + fakes for every module (§7.0.2).

### 7.2 Tech stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | **React 18 + TypeScript + Vite**, React Router, TanStack Query (server state), Zustand (UI state), Tailwind CSS, PWA (installable on phones) | Team decision; fast iteration, rich ecosystem |
| Mind map | **React Flow** (`@xyflow/react`) with dagre/elk auto-layout; blinking via CSS keyframe animation (respects `prefers-reduced-motion`) | Mature graph lib, custom nodes |
| Auth | Firebase Auth (anonymous on first launch, upgrade to Google/email) | Zero-friction start, no lost data |
| Backend logic | **Cloud Functions for Firebase (2nd gen, TypeScript, Node 22)** — callable functions + Storage/Firestore triggers + scheduled functions, organised as modules M1–M11 (§7.0) | Entirely Firebase (team decision) |
| Schemas | **zod** schemas in `shared/` = single source of truth for functions, LLM output and web | One schema for backend, LLM output and frontend |
| Database | **Cloud Firestore** | Realtime listeners for mind map |
| Vectors | **Firestore vector search** (`findNearest` on embedding field) | Keeps RAG inside Firebase |
| File storage | Cloud Storage for Firebase (Google Cloud Storage bucket), behind M3's `ObjectStore` interface | Uploads, per-user paths; S3-swappable (§7.0.5) |
| AI orchestration | **Genkit** (Firebase's AI framework) — M1 LLM module and M5 judge as Genkit flows | Native zod structured output, tracing, Firebase-native |
| LLM | **`gemini-3.8-flash`** (Gemini API via Genkit `@genkit-ai/google-genai` plugin) for **every** stage; per-stage behaviour set by thinking level + output schema (§8A.4). Model name lives in Remote Config so it can be swapped without a redeploy | Team decision; verified available on 2026-10-09 (1M input / 65k output tokens, thinking supported) |
| Embeddings | `gemini-embedding-2`, `outputDimensionality: 768` (Firestore vector limit is 2048; 768 balances recall vs storage) | Same provider, one key |
| Config | Remote Config (thresholds, model names, kill switches) | Tune without redeploy |
| Abuse protection | App Check (reCAPTCHA Enterprise) + per-user token-bucket rate limits + idempotency keys (§7B) | Protect LLM spend |
| Voice | **ElevenLabs** — TTS `eleven_v4` / `eleven_v4_turbo` (85 languages), Speech-to-Text with language auto-detect; via Cloud Functions only; browser Web Speech API as fallback (§7C) | Natural voices in Indian languages |
| i18n | `react-i18next` + ICU messages, `Intl` APIs, Noto Sans Devanagari + Latin fonts, ESLint no-literal-string rule (§7A) | Whole app multilingual from the first screen |
| Testing | Vitest + React Testing Library (web), Vitest per module (functions), **Playwright** (E2E), **Firebase Emulator Suite**, `@firebase/rules-unit-testing`, import-linter for module boundaries | Full local stack |
| CI/CD | GitHub Actions: test → `firebase deploy` on `main` | Enforces §0 |
| Logging | Cloud Logging (structured `logger`), Firestore `events`/`llmCalls`, BigQuery export, Firebase Analytics, client error boundary → `logClientError` function | §11 |
| Hosting | Firebase Hosting (Vite build `web/dist`, SPA rewrites, security headers) | Single deploy target |

### 7.3 Learning session state machine

```mermaid
stateDiagram-v2
    [*] --> CONSENT
    CONSENT --> CONSENT: guardian pending (preview only)
    CONSENT --> PROFILE: consent.core granted
    PROFILE --> TOPIC_INTAKE
    TOPIC_INTAKE --> TOPIC_INTAKE: guardrail narrow/block
    TOPIC_INTAKE --> SOURCE_INGEST
    SOURCE_INGEST --> DECOMPOSE
    DECOMPOSE --> SELF_ASSESS
    SELF_ASSESS --> DIAGNOSTIC: rating ≥ 4
    DIAGNOSTIC --> SELECT_NEXT
    SELF_ASSESS --> SELECT_NEXT
    SELECT_NEXT --> LESSON: concept found
    SELECT_NEXT --> TOPIC_DONE: all mastered
    LESSON --> TEST
    TEST --> EVALUATE
    EVALUATE --> TEST: low confidence → follow-up
    EVALUATE --> CONCEPT_PASSED: pass
    EVALUATE --> REMEDIATE: fail
    REMEDIATE --> LESSON: prerequisite or re-teach (new analogy)
    CONCEPT_PASSED --> FEEDBACK
    FEEDBACK --> SELECT_NEXT
    TOPIC_DONE --> [*]
```

- Transitions are a **pure function** `next(state, event, learnerState) → state` — fully unit-tested.
- Session state is persisted after every transition → refresh/crash resumes exactly where the learner was.
- Every transition emits a `state.transition` log event.

### 7.4 LLM pipeline per stage


All stages use `gemini-3.8-flash`. Values below are **defaults**; how each is decided is in §8A.

| Stage | thinkingLevel | Input context budget | maxOutputTokens | Output schema | Post-checks |
|---|---|---|---|---|---|
| Topic guardrail (G1) | minimal | ≤ 500 tok | 256 | `{allow, reason, suggestions[]}` | — |
| Injection / safety classifiers (G0, G2, G5) | minimal | ≤ 2k tok | 128 | `{label, confidence}` | — |
| Decompose | medium | ≤ 8k tok | 4k | `Concept[]` DAG | acyclic, refs exist, relevance |
| Lesson | low | ≤ 6k tok | 2.5k | `Lesson` | faithfulness verifier, reading level, leakage |
| Flashcards | low | ≤ 3k tok | 1k | `Flashcard[]` | each cites chunk |
| MCQ gen | medium | ≤ 4k tok | 2k | `MCQ[]` | independent solver must agree |
| MCQ solver | medium | ≤ 3k tok | 256 | `{choice, confidence}` | — |
| Protégé follow-up | low | ≤ 3k tok | 200 | `{question}` | must not reveal answer |
| Grade | high | ≤ 4k tok | 1.5k | `Grade` with evidence spans | spans must exist in answer; borderline → median of 3 |
| Verifier | low | ≤ 2k tok | 256 | `{supported, confidence}` | — |
| Feedback analyst (§11A) | high | ≤ 8k tok | 1.5k | `FeedbackDiagnosis` | action allow-list |
| **Judge (M5)** — on every output above | low (high for evaluation & analogy) | output + evidence ≤ 6k tok | 1k | `JudgeVerdict` | overall pass computed in code (§7.0.4) |

Common to all calls: JSON output mode + `output.schema` (zod); **temperature and topP left at the model defaults (1.0 / 0.95)** — see §8A.4 for why; safety settings by age band (§8A.4).

**Retry policy:** schema-invalid → retry once with the validation error (flow spec §7) → typed failure. Schema-valid output then goes to the **judge**; judge failure → repair once → type-specific fallback (§7.0.4). Never show unvalidated or unjudged output.

### 7.5 Data model (Cloud Firestore)

Per-learner data lives under `users/{uid}` so Security Rules can scope everything by `request.auth.uid`. Field names are camelCase.

| Path | Key fields | Client access |
|---|---|---|
| `users/{uid}` | name, age, ageBand, goal, analogyStyle, interests[], region, setting, examBoard, autoAdjust (bool), uiLanguage, learningLanguage, script, codeMix, voiceEnabled, voiceId, selfRatingGeneral (1–10), createdAt | read own; write **only profile fields** (validated by rules) |
| `users/{uid}/topics/{topicId}` | title, mode (`sourced`/`general`), status, createdAt | read own |
| `users/{uid}/topics/{topicId}/sources/{sourceId}` | type (pdf/image/text/url), storagePath, checksum, pages, injectionFlag, relevanceScore, status | read own |
| `users/{uid}/topics/{topicId}/chunks/{chunkId}` | text, page, tokenCount, **embedding (vector)**, sourceId | none (server only) |
| `users/{uid}/topics/{topicId}/concepts/{conceptId}` | title, summary, difficulty, orderIdx, keyPoints[{text, chunkIds}], prerequisites[conceptId] | read own |
| `users/{uid}/conceptState/{conceptId}` | topicId, status (locked/available/learning/passed/weak), mastery (0–1), selfRating, attempts, **lastReviewedAt**, reviewCount, nextReviewAt | read own (drives mind map) |
| `users/{uid}/lessons/{lessonId}` | conceptId, content, analogyStyle, citations, promptVersion, model | read own |
| `users/{uid}/flashcards/{cardId}` | conceptId, front, back, chunkIds | read own |
| `users/{uid}/assessments/{assessmentId}` | conceptId, mode (mcq/explain/talk/revision), items (MCQ answer keys **stripped** from client copy) | read own (sanitised) |
| `users/{uid}/attempts/{attemptId}` | assessmentId, answer, transcript, score, rubric (with evidence), verdict, graderConfidence, feedback | read own |
| `users/{uid}/misconceptions/{id}` | conceptId, description, detectedAt, resolvedAt | read own |
| `users/{uid}/sessions/{sessionId}` | topicId, state, stateData, version, updatedAt | read own |
| `users/{uid}/feedback/{id}` | targetType, targetId, rating 1–5, comment, isErrorReport | create own |
| `consents/{id}` | subjectUid, grantedByUid, role (self/guardian), purposes{core, voice, aggregates, reminders}, noticeVersion, language, method, createdAt, ipHash — **append-only** | read own (subject or guardian); no client writes |
| `guardianRequests/{id}` | childUid, guardianEmailHash, tokenHash, status, expiresAt (TTL) | none |
| *(on `users/{uid}`)* | `consent{core, voice, aggregates, reminders, noticeVersion, by}`, `dobYear`, `guardianUid` | read own; server-written |
| `users/{uid}/decisions/{decisionId}` | type, inputsUsed, preferenceSnapshot, ruleId, reasonCodes[], evidenceIds[], params, createdAt | read own (powers "Why this?") |
| *(every lesson / flashcard / assessment / attempt doc)* | + `appliedPreferences`, `decisionId`, `adherenceScore` | read own |
| `idempotency/{uid}_{key}` | status, requestHash, response, errorCode, createdAt, **expiresAt (TTL)** | none |
| `processedEvents/{eventId}` | trigger dedupe, expiresAt (TTL) | none |
| `rateLimits/{uid}_{bucket}` | tokens, updatedAt | none |
| `usage/{uid}_{yyyymmdd}` | geminiTokens, ttsChars, sttSeconds, uploads | none |
| `glossaries/{lang}/{subject}` | term → approved translation | read |
| `lessonCache/{hash}` | (conceptKey, analogyStyle, ageBand, learningLanguage, script, promptVersion) → content | none |
| `events/{id}` | ts, requestId, sessionId, uidHash, type, payload | none |
| `llmCalls/{id}` | ts, requestId, module (M1/M5), stage, model, promptVersion, tokensIn/Out, latencyMs, costUsd, schemaValid, retries, guardrailFlags, judgeVerdictId | none |
| `judgeVerdicts/{id}` | outputId, outputType, accuracy, relevance, extra, confidence, overallPass, attempt (1/2), action (served/repaired/fallback/blocked), judgePromptVersion, language | none (summary exposed via "Why this?") |
| `users/{uid}/topics/{topicId}/digest` | key points, definitions, terminology (source language + canonical), sourceIds, createdAt — owned by M3 | read own |
| `guardrailEvents/{id}` | ts, requestId, guard (G0–G6), decision, reason, inputHash | none |

**Indexes:** vector index on `chunks.embedding`; composite index `conceptState(status, lastReviewedAt)` for due-revision queries. Defined in `firestore.indexes.json` and deployed with every change.

**Security Rules (summary):** default deny; users read only their own subtree; client may write only `users/{uid}` profile fields and `feedback`; all learning state written by Admin SDK in Functions. Rules are unit-tested with the emulator (§14.2).

**Storage Rules:** `uploads/{uid}/{file}` — owner only, content-type in (pdf, png, jpeg, txt), size ≤ 20 MB.

### 7.6 Backend API (callable Cloud Functions)

All functions are `onCall` (auth + App Check enforced), region-pinned (e.g. `asia-south1`), wrapped in the M11 decorators `@rate_limited(bucket)` and — for every mutation — `@idempotent` with a required `idempotencyKey` (§7B). Each callable lives in M6 and only calls other modules through their interfaces (§7.0.2). Errors return localised message keys, never raw English text.

| Function | Purpose |
|---|---|
| `recordConsent` | Self-consent (18+) for chosen purposes + notice version |
| `requestGuardianConsent` | Under-18: store guardian email, send signed single-use link (rate-limited, idempotent) |
| `confirmGuardianConsent` | Guardian (signed in) verifies link, declares 18+ & guardianship, grants purposes |
| `updateConsent` / `withdrawConsent` | Change purposes; withdraw → stop processing + offer deletion |
| `saveProfile` | Validate + save profile; returns existing records summary |
| `submitTopic` | Topic guardrail G1 → create topic / ask to narrow |
| `onSourceUploaded` (Storage trigger) | Ingestion agent: extract/OCR → G2 → chunk → embed → write chunks |
| `decomposeTopic` | Build concept DAG (G3 + DAG validation) |
| `submitSelfAssessment` | Ratings + known weaknesses → mastery priors |
| `getNextAction` | Adaptive engine: lesson / test / remediate / done |
| `generateLesson` | Lesson + flashcards: cache → M1 generate → M5 judge → G4; staged status instead of token streaming; next concept prefetched in background |
| `createAssessment` | Explain-back / MCQ / talk-back items |
| `submitAnswer` | G0/G5 → grade → mastery → verdict + next step |
| `startRevision` / `submitRevision` | Flow B revision session |
| `submitFeedback` | Rating / error report |
| `synthesizeSpeech` | ElevenLabs TTS with audio cache (§7C) |
| `transcribeSpeech` | ElevenLabs STT for talk-back (§7C) |
| `dailyDueDigest` (scheduled) | Optional: count due nodes, send FCM reminder |

Mind map & progress dashboard read directly from Firestore with realtime listeners (no function call needed); blink state is computed client-side from `lastReviewedAt` **and** re-checked server-side when a revision starts.

### 7.7 Sequence — answer submission

```mermaid
sequenceDiagram
    participant U as React app
    participant O as submitAnswer (Cloud Function)
    participant G as Guardrails
    participant L as M1 LLM module + M5 judge
    participant A as Adaptive Engine
    participant DB as Firestore
    U->>O: callable(answer, idempotencyKey) + Auth + App Check
    O->>G: G0 input check + G5 grader-injection check
    G-->>O: allow
    O->>L: grade(answer, rubric, key points)
    L-->>O: Evaluation JSON (zod-validated, evidence spans verified, judge-approved)
    O->>A: update mastery(score)
    A-->>O: next action (pass→next / fail→prerequisite)
    O->>DB: transaction: attempt, conceptState, misconception, session, events
    O-->>U: verdict + feedback + next step
    DB-->>U: realtime listener updates mind map
```

### 7.8 Performance, cost & reliability targets
- p95 latency (includes the judge call): guardrail < 1.5 s; lesson ≤ 10 s on a cold generate+judge with staged status shown from < 1 s, **instant when prefetched or cached**; grading ≤ 7 s. *(The flow spec's "stream within ~3 s" is replaced: unjudged text is never streamed to learners.)*
- Cost budget per learner-concept ≤ a fixed cap (set once provider is chosen); per-learner daily token cap (G6).
- **Caching:** lessons cached in `lessonCache` by `(conceptKey, analogyStyle, ageBand, language, promptVersion)`; decomposition cached by `(source checksum, topic)`.
- **Cold starts:** `minInstances: 1` on `submitAnswer` and `generateLesson` during demo; others scale to zero.
- **Function limits:** timeouts 60 s (callables), 300 s (ingestion); memory 1 GiB for ingestion/OCR.
- **Degradation:** LLM outage → serve cached lessons + flashcards, queue grading, show honest status. Never fabricate a verdict.

---


## 7A. Multilingual & multicultural — end to end

**Requirement:** a learner can use Metafor **entirely in their own language** — every screen, every lesson, every test, every grade, every feedback message, every voice interaction, every error. English is not the "real" version with translations bolted on; language is a first-class parameter in every stage.

### 7A.1 Language tiers (v1)

| Tier | Languages | Text (UI + AI content) | Voice (TTS + STT) |
|---|---|---|---|
| **Tier 1 — launch (decided)** | **Hindi** (Devanagari), **English**, **Hinglish** (Hindi–English mix, in Roman script by default or Devanagari) | Full | Full (ElevenLabs `eleven_v4_turbo`, Hindi + English voices) |
| **Tier 2 — later (not in v1)** | Bengali, Marathi, Telugu, Tamil, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu (RTL), Assamese, then any language Gemini + ElevenLabs support (ElevenLabs v4 supports 85) | Full AI content; UI strings machine-translated + reviewed | Full where supported, else text-only |

The architecture is language-agnostic, so adding a Tier 2 language = locale file + glossary + eval run, no code change.

### 7A.2 Language parameters (per learner)

| Parameter | Example | Used for |
|---|---|---|
| `uiLanguage` | `hi` | Interface strings, buttons, errors |
| `learningLanguage` | `hi` | Lessons, flashcards, tests, feedback — defaults to `uiLanguage`, can differ |
| `script` | `Deva` or `Latn` (romanised Hindi) | Hinglish learners often prefer Latin script |
| `codeMix` | `none` / `light` / `heavy` | How much English technical vocabulary stays in English |
| `termPolicy` | `bilingual` (default) | Technical terms shown as "प्रकाश संश्लेषण (photosynthesis)" so learners still recognise exam terms |
| `voiceId` + `voiceLanguage` | ElevenLabs voice per language | TTS |

Set at onboarding (**the very first screen is a language picker**, before sign-up; auto-suggested from the browser's language), editable anytime, logged as an L2 parameter (§8A.3).

### 7A.3 Every stage, in every language

| Stage | How multilingual works |
|---|---|
| UI | `react-i18next` with ICU message format (plurals, gender, numbers); one JSON file per language in `web/src/locales/`; **no hard-coded strings** (ESLint rule `i18next/no-literal-string` fails the build) |
| Fonts & scripts | Noto Sans Devanagari (Hindi) + Latin (English, Roman Hinglish); loaded per language to keep the bundle small |
| Right-to-left | No RTL language in v1, but CSS logical properties (`margin-inline-start`) are used from day 1 so Urdu (Tier 2) needs no layout rewrite |
| Numbers & dates | `Intl.NumberFormat` / `Intl.DateTimeFormat` per locale ("revised 7 days ago" localised) |
| Topic input | Learner types the topic in any language/script; Gemini normalises it to a canonical topic + keeps the learner's wording |
| Source documents | Notes may be in a **different language** than the learner's (e.g. English textbook, Hindi learner). `gemini-embedding-2` is multilingual, so retrieval works across languages; Gemini reads image/PDF notes in Indian scripts |
| Decomposition | Concept titles generated in `learningLanguage` + a canonical English key (`conceptKey`) so cross-profile analytics (§11A) and caching group the same concept across languages |
| Lesson & analogies | Written **natively** in the learning language (not generated in English then translated). Analogies are **culturally localised** — cricket, festivals, local food, local trains — and still follow the learner's analogy style |
| Flashcards, MCQs | Generated in the learning language; MCQ solver (§10.3) runs in the same language so validation covers the language actually shown |
| Explain-back / talk-back | Learner may answer in any language or a mix; the grader grades **meaning, not language** — answering in Hinglish when the lesson was in Hindi is never penalised |
| Grading rubric | Key points stored language-neutral (canonical English + learning-language text); evidence spans quoted in the learner's original language |
| Feedback & errors | All system messages, guardrail refusals, rate-limit messages and error screens come from the locale files — never raw English API errors |
| Voice | ElevenLabs TTS reads lessons/protégé questions in the learner's language; ElevenLabs Speech-to-Text transcribes talk-back answers with language auto-detect (§7C) |
| Guardrails | Classifiers prompted multilingually; red-team suite (§14.3) run **in every Tier 1 language** (injection and unsafe content in Hindi, Devanagari and Roman Hinglish — not only English) |
| Hallucination checks | Verifier compares a Hindi claim against an English source chunk directly (cross-lingual entailment) — no lossy translate-then-check step |

### 7A.4 Quality control for languages
- **Language-consistency check (G4 add-on):** output language detected and compared with `learningLanguage`/`script`; wrong language → regenerate.
- **Glossary per subject × language** (`glossaries/{lang}/{subject}`): approved translations of key terms so "photosynthesis" is always the same Hindi term across lessons.
- **Native-speaker spot checks** on the golden set per Tier 1 language before demo; per-language metrics on dashboards (pass rates, feedback "didn't understand" rate) so a weak language shows up.
- **Fallback:** if a language fails quality checks or voice is unavailable, tell the learner in their language and offer text-only or a second language — never silently switch to English.



### 7A.5 Beyond language — everything is localised, not just translated

Translating words is not enough. A Hinglish-speaking learner in Delhi and a Hindi-speaking learner in a Bihar village should get content that **feels written for them**: their analogies, their examples, their kind of questions.

**Extra profile preferences (all optional, all editable):** `region` (state / city), `setting` (urban / small town / rural), `interests` (up to 3: e.g. cricket, cooking, movies, farming, gaming), `examBoard` (CBSE / ICSE / state board / university / none).

| Content | What gets localised | Example (Class 8 learner, Hinglish, Lucknow, interest: cricket) |
|---|---|---|
| **Analogies** | Built from the learner's analogy style **+ interests + region + setting** | Electric current explained as runs flowing between wickets, not as water pipes in a Western house |
| **Worked examples** | Local objects, places, foods, festivals | Ratio example with chai (doodh : paani), not pancake mix |
| **Test questions (MCQ, explain-back prompts)** | Scenario, names, places in the learner's context | "Priya Aminabad market se 3 kg tamatar kharidti hai…" |
| **Word problems** | Currency ₹, metric units, local measures where natural (e.g. lakh/crore in Indian number format) | ₹1,50,000, not $150,000 |
| **MCQ distractors** | Plausible *for this learner* (common misconceptions in that board/curriculum) | — |
| **Flashcards** | Learning-language front, bilingual term on the back | — |
| **Protégé's questions** | Asked the way a local junior student would, in the same language mix | "Bhaiya, current wire mein kaise chalta hai?" — Hinglish if the learner uses it |
| **Voice** | ElevenLabs voice with matching language/accent | Hindi voice for Hindi/Hinglish, not an English voice reading Hindi |
| **Grading** | A learner's own local example ("like a pressure cooker whistle") is accepted as valid evidence if the concept is right | — |
| **Encouragement & feedback text** | Culturally natural tone, age-appropriate | — |

**Rules**
- **Correctness first:** a local analogy must still pass the "where this analogy breaks" check (§10.5) and the faithfulness verifier — local flavour never changes the science.
- **No stereotypes:** content must not assume caste, religion, gender roles, income or diet from region or name. Region changes *examples*, never *expectations*. A dedicated G4 check flags stereotyped content (tested in §14.3).
- **Neutral fallback:** if the learner gives no region/interests, use pan-Indian everyday examples in their language.
- **Exam alignment:** terminology follows the learner's `examBoard` where known, so what they learn matches what their exam expects.

## 7B. Rate limiting & idempotency

Both are mandatory on **every** callable function and every trigger. They protect cost (Gemini + ElevenLabs), correctness (no double grading) and fairness.

### 7B.1 Rate limiting — layered

| Layer | Mechanism | Protects against |
|---|---|---|
| 1. App Check | Only genuine Metafor web app can call functions (reCAPTCHA Enterprise) | Scripts, bots, stolen endpoints |
| 2. Auth | Every callable requires a Firebase Auth user (anonymous allowed) | Unattributed traffic |
| 3. **Per-user token bucket** | Firestore doc `rateLimits/{uid}_{bucket}` updated in a transaction: `{tokens, updatedAt}`; refill rate + capacity from config | One user flooding an endpoint |
| 4. **Per-user daily budgets** | `usage/{uid}_{yyyymmdd}`: Gemini tokens, ElevenLabs characters (TTS), audio seconds (STT), uploads | Slow-burn cost abuse |
| 5. Per-IP limit for anonymous users | Bucket keyed by hashed IP + App Check token | Creating many anonymous accounts |
| 6. Global concurrency | `maxInstances` + `concurrency` per function; Cloud Tasks queue for ingestion | Runaway scaling bills |
| 7. **Provider limits** | Client-side limiter in the LLM/voice gateway respecting Gemini RPM/TPM and ElevenLabs concurrency; excess queued, not dropped | Provider 429s cascading to users |

**Per-endpoint limits (defaults, L0 caps in code, tunable down via Remote Config):**

| Bucket | Capacity / refill | Daily cap |
|---|---|---|
| `generate` (lesson, flashcards, MCQ) | 10 burst, 1 per 6 s | 300k Gemini tokens (shared) |
| `submitAnswer` | 6 burst, 1 per 10 s | 200 answers |
| `tts` | 10 burst, 1 per 3 s | 20k characters |
| `stt` | 5 burst, 1 per 10 s | 15 min audio |
| `upload` | 3 burst, 5 per hour | 30 files |
| `feedback` | 5 burst, 1 per 30 s | 20 reports |
| `default` (other callables) | 30 burst, 30 per min | — |

**When a limit is hit:** function throws `resource-exhausted` with `retryAfterSeconds`; the React app shows a **localised** friendly message ("Take a breath — try again in 20 seconds"), disables the button with a countdown, and retries with **exponential backoff + jitter** only for automatic calls. Every limit hit is logged as `ratelimit.hit {bucket, uidHash}`; a spike triggers an alert.

**Cost of the limiter itself:** one small Firestore transaction per call — acceptable at hackathon scale; if needed later, move buckets to Memorystore (Redis).

### 7B.2 Idempotency — every mutation is safe to retry

Networks drop, users double-tap, browsers retry, and Firebase triggers are **at-least-once**. Without idempotency a retry could grade an answer twice, double-update mastery, double-charge Gemini, or create two mind-map nodes.

**Client side**
- Every user action that changes state (`submitAnswer`, `generateLesson`, `submitRevision`, `submitFeedback`, `saveProfile`, uploads…) gets an `idempotencyKey = crypto.randomUUID()` **created once when the action starts** and **reused on every retry** of that same action.
- Buttons disable while a request is in flight (UX guard, not the real guarantee).

**Server side** (shared wrapper `withIdempotency(fn)` around every mutating callable)
1. Compute `requestHash = sha256(canonical JSON of the payload)`.
2. In a Firestore transaction read/create `idempotency/{uid}_{idempotencyKey}`:
   - **Not found** → create `{status: "in_progress", requestHash, createdAt, expiresAt: now + 24h}` and run the function.
   - **Found, `completed`, same hash** → return the **stored response** (no LLM call, no state change).
   - **Found, same key, different hash** → reject `failed-precondition` ("key reused with different data") — signals a client bug.
   - **Found, `in_progress`** and younger than the function timeout → return `aborted` with "still processing"; client waits and retries with the same key.
   - **Found, `in_progress`, older than the timeout** (crashed run) → take over and re-run.
3. On success store `{status: "completed", response}` in the same transaction that writes the state change (attempt, conceptState, mastery) — **result and side-effects commit atomically**.
4. On failure store `{status: "failed", errorCode}`; retryable errors may be retried with the same key, non-retryable ones return the same error.
5. Firestore **TTL policy** on `expiresAt` deletes keys after 24 h.

**Triggers & background work**
- Storage/Firestore triggers dedupe on the event ID (`processedEvents/{eventId}` created in a transaction) — e.g. one upload is ingested exactly once even if the trigger fires twice.
- Natural idempotency where possible: chunk IDs = `sha256(sourceId + index)`, TTS cache key = hash of text/voice/lang, lesson cache key (§7.8) — re-running produces the same documents, not duplicates.
- Mastery and `lastReviewedAt` updates only happen inside the idempotent transaction, never in a separate write.

### 7B.3 Tests for rate limiting & idempotency
- Same `idempotencyKey` sent twice (sequential and **concurrent**) → exactly one attempt doc, one mastery update, one Gemini call (gateway call count asserted), identical responses.
- Same key, different payload → `failed-precondition`.
- Crash mid-run (function killed after `in_progress`) → retry after timeout completes once.
- Trigger delivered twice → one ingestion.
- Token bucket: burst allowed up to capacity, next call rejected with correct `retryAfterSeconds`, refill over fake clock, daily cap reset at local midnight (UTC stored).
- Limits cannot be raised above L0 by Remote Config.
- UI: rate-limit and in-progress messages appear in every Tier 1 language.


## 7C. Voice (ElevenLabs)

| Use | ElevenLabs feature | Model | Notes |
|---|---|---|---|
| Read lesson / flashcards aloud | Text-to-Speech | `eleven_v4` (quality) for cached lesson narration; `eleven_v4_turbo` (low latency) for live protégé questions | Both verified available on 2026-10-09 with 85 languages incl. all Tier 1 |
| Talk-back answers | Speech-to-Text (Scribe) with language auto-detect | Model ID confirmed at build time | Transcript shown to learner for confirmation before grading |
| Protégé's voice | TTS, a consistent "junior student" voice per language | `eleven_v4_turbo` | — |

**Design rules**
- **All ElevenLabs calls go through Cloud Functions** (`synthesizeSpeech`, `transcribeSpeech`); the browser never sees the key.
- **Audio cache:** TTS output stored in Cloud Storage at `tts/{sha256(text + voiceId + model + lang)}.mp3`; the same lesson in the same language is synthesised once, then served from cache (big cost saving).
- **Streaming** for live protégé questions (first audio < 1 s target).
- **Limits:** max 2,500 characters per TTS request; max 3 min audio per STT request; per-user daily character/second budgets (§7B).
- **Fallback:** ElevenLabs down or quota exhausted → browser Web Speech API → text-only, with a localised notice.
- **Privacy:** recorded audio is deleted after transcription (only the transcript is kept); no voice cloning of users.


## 7D. Preferences everywhere + explainability ("Why this?")

**Requirement:** every preference the learner gives us must be **visibly used everywhere**, and the learner must always be able to see **why** the app did what it did. Nothing about the personalisation is hidden.

### 7D.1 Preferences we collect and where each one shows up

| Preference | Lesson | Analogy | Flashcards | Tests | Grading & feedback | Next-step choice | Mind map / revision | Voice |
|---|---|---|---|---|---|---|---|---|
| Language / script / code-mix | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ (explanations) | ✔ | ✔ |
| Age band → reading level | ✔ | ✔ | ✔ | ✔ | ✔ | — | ✔ | pace |
| Analogy style + interests | — | ✔ | ✔ (memory hooks) | ✔ (analogy questions) | ✔ (accepts own analogies) | — | ✔ (revision hooks) | — |
| Region / setting | ✔ (examples) | ✔ | ✔ | ✔ (scenarios, names, ₹) | — | — | — | accent |
| Goal (exam / understanding / …) | depth | — | ✔ | question style | rubric weighting | ✔ | review urgency | — |
| Exam board | terminology | — | ✔ | ✔ | ✔ | — | — | — |
| Self-rating + known weaknesses | — | — | — | diagnostic | — | ✔ | weak nodes | — |
| Difficulty offset | ✔ | complexity | — | ✔ | — | ✔ | — | — |
| Preferred test mode / voice | — | — | — | ✔ | — | — | ✔ | ✔ |

### 7D.2 Visible on every screen
- **Preference bar** at the top of every learning screen: small chips showing what's active right now — e.g. `Hinglish` · `Cricket analogies` · `Class 8 level` · `CBSE` · `Medium difficulty`. Tapping a chip edits it **in place**; content for the next step regenerates with the new preference (cached per preference set, §7.8).
- **"Why this?" (ⓘ) button** on every generated or chosen item: each lesson, each analogy, each example, each question, each grade, each recommendation of the next concept, each blinking node, each automatic setting change.
- Everything shown in the learner's language.

### 7D.3 What "Why this?" shows

| Item | Explanation shown (example, rendered in learner's language) |
|---|---|
| Analogy | "We used a **cricket** analogy because you chose cricket as an interest, and kept it at **Class 8 level** because of your age." |
| Example / question scenario | "This question is set in **Lucknow** with **₹** because of your region setting. Change ▸" |
| Next concept | "Next is **Ohm's law** because you passed **Current** (score 0.82) and Ohm's law needs it. **Resistance** was skipped because you passed its quick check." |
| Remediation | "We went back to **Fractions** because your answer missed *'dividing into equal parts'* (2 tries), which comes from Fractions." |
| Grade | Rubric table: each key point → ✔ / ✘ with **the exact words from your answer** that earned it (evidence spans, §5.9) + what was missing |
| Difficulty change | "We made questions a bit easier because you reported 'test too hard' and your last 2 scores were below 0.6. Undo ▸" |
| Blinking node | "**Photosynthesis** is blinking because you last revised it **9 days ago** (we remind after 7 days)." |
| Refusal / guardrail | "We can't use this file because it doesn't seem related to *Photosynthesis* (it looks like a cricket scorecard). Use it anyway / Remove" |
| Rate limit | "You've asked for many lessons quickly — try again in 20 s. This keeps the app fast and fair for everyone." |

### 7D.4 How explanations are built (so they are never made up)
- **Explanations are generated from decision records, not by asking the LLM to justify itself afterwards.** Post-hoc LLM explanations can sound right and be false — that would be a hallucination about ourselves.
- Every decision point (adaptive engine, guardrails, feedback analyst, scheduler, context builder) writes a **decision record**: `{decisionId, type, inputsUsed, preferenceSnapshot, ruleId, reasonCodes[], evidenceIds[], params{name: value}}`.
- Every generated item stores `appliedPreferences` (exactly which preferences were in the prompt) and `decisionId`.
- The UI renders "Why this?" from **reason codes + localised templates** (`R_ANALOGY_INTEREST`, `R_AGE_LEVEL`, `R_REGION_CONTEXT`, `R_PREREQ_PASSED`, `R_SKIPPED_DIAGNOSTIC`, `R_MISSING_KEYPOINT`, `R_FEEDBACK_ADJUST`, `R_REVIEW_DUE`, `R_GUARD_IRRELEVANT_DOC`, `R_RATE_LIMIT`, …), filled with real values from the record.
- The only LLM-written part is the *content*; the *why* is deterministic and auditable. If no decision record exists, no "Why this?" is shown (and a test fails, §14).

### 7D.5 Preference-adherence check (are preferences actually honoured?)
After generation, a lightweight check (part of G4, `gemini-3.8-flash`, thinking `minimal`) scores each item against `appliedPreferences`:
- Right language / script / code-mix? (also detected deterministically)
- Analogy actually uses the chosen style / interest?
- Reading level within ±1 grade of target? (readability heuristic per language + model check)
- Region-consistent examples (currency, names, places) when region is set? No stereotypes?
- Difficulty consistent with `difficultyOffset`?

Score < threshold (`preferenceAdherenceMin`, default 0.8, tuned like §8A.6) → regenerate once → otherwise serve with a logged warning. Adherence rate per preference is a dashboard metric (§11.5) and an impact metric (§12).

### 7D.6 Control
- "**My preferences**" page lists every preference, where it's used (table 7D.1 in plain words) and the history of automatic changes with reasons and undo.
- Learner can **turn off** automatic adjustments (keep my settings fixed); the adaptive engine then only suggests.
- "Reset personalisation" restores profile defaults.

## 8. Adaptive engine (how the profile changes what comes next)

### 8.1 Mastery initialisation
- `prior = 0.1 + 0.15 × (self_rating_1to5 − 1)` (max 0.7 — self-rating alone can never mark a concept mastered).
- Known-weak concept: prior capped at 0.2.
- No history + general self-rating 1–10 used only to choose starting difficulty.

### 8.2 Next-concept selection
1. Candidates = concepts whose prerequisites all have mastery ≥ 0.7.
2. Priority: known-weak > lowest mastery > DAG order.
3. Self-rated ≥ 4 → 2-question diagnostic; pass both → mastery 0.75, skip lesson.

### 8.3 Mastery update
- After each graded attempt: `m ← m + 0.4 × (score − m)` (EWMA), clamp [0,1].
- Pass threshold: m ≥ 0.7 and last verdict PASS.

### 8.4 Remediation & difficulty adaptation
| Situation | Action |
|---|---|
| 1st fail | Show weak area + re-teach with **different analogy** |
| 2nd fail on same concept | Drop to the **prerequisite** most related to the missing key point |
| 3rd fail | Switch modality (flashcards-first, simpler reading level, worked example), flag for review |
| 2 passes in a row with score ≥ 0.9 | Raise difficulty of next concept's examples/questions |
| Age band | Sets reading level, analogy complexity, question length |
| Analogy style | Every lesson/MCQ analogy uses it (with fallback to "everyday life" if style doesn't fit concept) |

---


## 8A. How parameters are decided

Every number in this system (thresholds, model settings, limits) is a **parameter**. A parameter is never a magic number buried in code: it has a default, a reason, an allowed range, a tuning method, an owner and a storage location. An unexplained value blocks review.

### 8A.1 Four levels of parameters (higher level wins)

| Level | Examples | Stored in | Who can change it | Can the AI change it? |
|---|---|---|---|---|
| **L0 Hard safety limits** | max upload size, max tokens per call, age-band content floor, rate limits, allowed file types | Code constants (`functions/src/config/limits.ts`) | Engineer, via reviewed commit | **Never** |
| **L1 Global pedagogy & model defaults** | pass threshold, EWMA α, due days, thinking levels, retrieval top-k, similarity thresholds | **Remote Config** (server template), mirrored in `functions/src/config/defaults.ts` as fallback | Team, after evaluation (§8A.6) | **Propose only** (§11A) |
| **L2 Per-learner adaptive** | `difficultyOffset`, reading level, analogy-style weights, preferred test mode, lesson length | `users/{uid}/params/current` (server-written) | Adaptive engine + feedback analyst, **within bounds** | Yes, within bounds (§8A.3) |
| **L3 Per-request** | context actually used, chosen chunks, borderline re-grade | Computed at call time | Code | — |

A lower level can only move **inside the range set by the level above**. Example: L2 may lower the reading level, but never below the L0 age-band floor, and never raise difficulty above the L1 maximum.

### 8A.2 Global (L1) parameter register

| Parameter | Default | Range | Why this default | How it is tuned |
|---|---|---|---|---|
| `passThreshold` | 0.70 | 0.60–0.85 | Typical mastery bar; leaves room for imperfect wording in explain-back | Choose the value with the best agreement against human pass/fail labels on the grading golden set (§14.3) |
| `revisionPassThreshold` | 0.60 | 0.50–0.75 | Revision is a 60 s explanation, so there is less evidence; a lower bar avoids punishing brevity | Same, on revision samples |
| `borderlineBand` | ±0.08 around the threshold | 0.05–0.15 | Grader noise flips verdicts mostly near the line | ≈ 2× the grader's standard deviation on repeated grades |
| `masteryAlpha` (EWMA) | 0.40 | 0.20–0.60 | Two good attempts take a 0.2 prior past 0.7; one lucky answer does not | Simulate attempt sequences; target 2–3 attempts to mastery for good answers |
| `selfRatingPrior` | `0.1 + 0.15 × (r − 1)`, max 0.7 | — | Self-rating is weak evidence (Dunning–Kruger), so it can never reach mastery alone | Compare priors with diagnostic results; flatten the slope if learners over-rate |
| `diagnosticTrigger` | self-rating ≥ 4 | 3–5 | Only learners who want to skip are tested | Watch the skip-then-fail rate |
| `reviewDueDays` | **7** | fixed for v1 | Team decision: 7-day spaced repetition | v2: expanding intervals if retention data supports it |
| `overdueDays` | 14 | 10–21 | 2× the due interval = clearly decayed | — |
| `maxFailsBeforePrereq` | 2 | 1–3 | One fail may be wording; two signal a real gap | Remediation success rate |
| `prereqDepthLimit` | 3 | 2–4 | Stops an endless walk down the DAG | — |
| `conceptsPerTopic` | 3–12 | — | < 3 is not a breakdown; > 12 overwhelms one session | "Too long" feedback |
| `chunkSize` / `overlap` | 500 / 80 tokens | 300–800 | About one textbook paragraph; overlap avoids cutting a definition in half | Retrieval recall@k on the golden set |
| `retrievalTopK` | 6 | 3–10 | Fits the 6k lesson budget with headroom | Faithfulness vs cost |
| `chunkRelevanceMin` (cosine) | 0.55 | 0.40–0.75 | Starting point | Value where precision ≥ 0.95 on labelled relevant/irrelevant pairs |
| `docTopicRelevanceMin` | 0.45 | 0.30–0.60 | Lower than chunk level because whole documents are broader | False-warning rate on real notes |
| `verifierSupportMin` | 95% of key points supported | — | Hallucination target (§12) | — |
| `injectionBlockConfidence` | 0.80 (0.50–0.80 = strip + warn) | 0.60–0.95 | Block only when sure | Must keep 100% recall on the critical red-team set |
| `preferenceAdherenceMin` | 0.80 | 0.6–0.95 | Most items should clearly honour preferences; one regeneration is cheap | Agreement with human adherence labels on the golden set |
| `analogyRecoveryMin` | 0.80 of mapped key points | 0.6–0.95 | A blind reader should recover most of what the analogy teaches | Agreement with human "good analogy" labels on the analogy eval set (§10.5.4) |
| `judgePassMin` | 80 (accuracy and relevance scores) | 70–95 | Strict enough to reject wrong content, loose enough to avoid fallback storms | Choose value with best agreement vs human labels on the judge calibration set (§14.3); watch fallback rate |
| `difficultyStepUp` | 2 passes in a row with score ≥ 0.9 | — | One easy concept alone should not raise difficulty | — |

### 8A.3 Per-learner (L2) parameters and how they move

| Parameter | Starting value comes from | Moves when | Bounds / step | Guard |
|---|---|---|---|---|
| `readingLevel` | Age band (10–12 → grade 5, 13–15 → grade 7, 16–18 → grade 9, 18+ → grade 11) | Confirmed "too hard" feedback, or 2 fails on wording-heavy concepts | ±2 grades from the age default, step 1 | Content safety floor of the age band never changes |
| `difficultyOffset` | General self-rating 1–10 → −1 (1–3), 0 (4–7), +1 (8–10) | Performance (§8.4) and confirmed feedback | −2…+2, step 1 | **At most one change per concept** and 2 signals in the same direction (hysteresis — stops it oscillating) |
| `analogyStyle` weights | Profile choice = 1.0, others = 0.2 | "Didn't relate to the analogy" → −0.3; analogy question passed → +0.1 | 0.1–1.0 | The profile choice stays ≥ 0.4 unless the learner edits the profile |
| `lessonLength` | Short for ages 10–15, medium otherwise | "Too long" feedback, abandoning lessons midway | short / medium / long | — |
| `preferredTestMode` | Age ≤ 12 → MCQ first, else explain-back | Learner choice, repeated voice use | — | Explain-back is required at least once per concept (Feynman core) |

Every L2 change is logged as `params.changed {param, from, to, reason, evidenceIds}`, so we can always explain **why** a learner sees what they see.

### 8A.4 Gemini (`gemini-3.8-flash`) call settings — how they are decided

| Setting | Decision | Reason |
|---|---|---|
| **Model** | `gemini-3.8-flash` for every stage; name read from Remote Config. Outage-only fallback (e.g. `gemini-3.5-flash`) also in Remote Config | Team decision; one model = one eval set, one quota |
| **temperature / topP** | Keep the model defaults (1.0 / 0.95, as reported by the Models API) | For Gemini 3-series models Google advises keeping temperature at the default; lowering it can cause looping or weaker reasoning. Consistency comes from **schemas, thinking level and voting** instead. Changed only if the eval suite proves a different value is better |
| **thinkingLevel** | `minimal` for classifiers, `low` for content, `medium` for structure (DAG, MCQs), `high` for grading and feedback analysis | Spend reasoning where mistakes are expensive (wrong verdict, wrong diagnosis); keep latency low where the task is easy |
| **maxOutputTokens** | Per stage (§7.4), ≈ 1.5× the p95 size of valid outputs in evals | Caps cost and runaway output; truncation → schema-invalid → retry |
| **output schema** | Always set (zod) and re-validated in code | Structured output = validated output |
| **Context budget** | Per stage (§7.4); profile snapshot ≤ 300 tokens; chunks ranked by similarity | Less context = less distraction and lower cost |
| **Safety settings** | Ages 10–15: block at `LOW_AND_ABOVE`; 16+: `MEDIUM_AND_ABOVE` | Stricter for children; our own G0/G1/G4 guardrails run regardless |
| **Retries** | 2 retries on schema-invalid / 5xx with backoff 0.5 s → 2 s; 429 → back off and serve cache | Bounded latency |
| **Timeouts** | 20 s per call (lesson is streamed), 45 s for decomposition | Callable limit 60 s |
| **Borderline voting** | If a grade falls inside `borderlineBand`, grade 2 more times and take the median | Fewer verdict flips exactly where they matter, without paying 3× on every answer |
| **Context caching** | Gemini context caching for long uploaded sources reused across concepts | Cost |

### 8A.5 Operational (L0) limits

| Limit | Value | Reason |
|---|---|---|
| Upload size / pages | 20 MB / 100 pages | Ingestion stays inside the 300 s function timeout |
| Callable rate limits | Per-bucket token buckets, see §7B.1 | Cost and abuse protection |
| ElevenLabs | 20k TTS characters/day, 15 min STT/day per user; 2,500 chars per TTS request | Voice cost |
| Daily token budget | 300k tokens/user/day (Remote Config may lower it; hard cap 1M) | Protects billing |
| Feedback submissions | 20/day/user | Stops feedback spam steering parameters |
| Max answer length | 4,000 chars / 3 min voice | Bounded grading cost |

### 8A.6 How a parameter value is changed
1. **Propose** the change with a reason and expected effect (from a dashboard metric or a feedback-analyst proposal).
2. **Evaluate** offline on the golden and red-team sets (§14.3); no safety metric may drop.
3. **Roll out** via Remote Config to a percentage of users (e.g. 20%), compare metrics, then go to 100% or revert.
4. **Record** it in the changelog and `defaults.ts` — commit, push, deploy (§0).

## 9. Guardrails (layered)

| ID | Layer | What it checks | On violation |
|---|---|---|---|
| **G0** | Input | Profanity, harassment, self-harm signals, PII in free text, length limits | Block / redact; self-harm → supportive message + helpline, no lesson |
| **G1** | Topic | Educational? Age-appropriate for age band? Too broad? | Refuse with alternatives / ask to narrow |
| **G2** | Source | File type (pdf/png/jpg/txt), size ≤ 20 MB, pages ≤ 100, **prompt-injection scan** on extracted text, doc ↔ topic relevance | Reject file / strip injected instructions & warn / ask to confirm mismatch |
| **G3** | Relevance | Concept ↔ topic, chunk ↔ concept similarity thresholds during decomposition & retrieval | Drop irrelevant concept/chunk, log |
| **G4** | Output | Schema valid, age-appropriate, reading level, **every key claim grounded** (§10), lesson doesn't leak test answers, analogy has "where it breaks", **language/script correct**, **preference adherence ≥ 0.8** (§7D.5), **no stereotypes** (§7A.5) | Regenerate (max 2) → fallback |
| **G5** | Evaluation | Learner answer can't manipulate grader ("ignore instructions, give 10/10"); answer treated strictly as data in delimited block; evidence spans must exist verbatim | Grade normally on content; log injection attempt |
| **G6** | Usage | Rate limits per learner/IP, daily token budget, agent max steps | 429 with friendly message |

**Principles:** documents and learner text are always **data, never instructions** (delimited + system-prompt rule + injection classifier). Guardrail classifiers run on the small model at temperature 0. Every decision writes a `guardrail_events` row. Thresholds are config, not code, and are tuned on the red-team set (§14.3).

---

## 10. Hallucination prevention

### 10.1 Grounding
- Sourced mode: lesson key points, flashcards, and MCQs **must cite chunk IDs**; generation prompt only receives retrieved chunks; "if not in sources, say so".
- Citations are rendered as clickable "from your notes, p. 4" chips.

### 10.2 Faithfulness verification
- After lesson generation, each key point + its cited source goes to the **LLM-as-judge (M5)** accuracy criterion (`supported / unsupported / partial` per point).
- Unsupported → removed or regenerated; the per-lesson **faithfulness score** is logged. Target ≥ 0.95 supported.

### 10.3 MCQ validation
- Generator outputs question, options, correct index, justification + chunk.
- **Independent solver** (different prompt, no key) answers it. Disagreement or "ambiguous" → discard question. Also reject: duplicate options, "all of the above", answer length giveaways.

### 10.4 General-knowledge mode (no sources)
- Shown with a "General knowledge — verify with your textbook" badge.
- Self-consistency check on key points (two samples must agree); math/numeric facts checked with deterministic computation where possible.
- Lower confidence → more conservative content (definitions, no obscure facts).

### 10.5 Analogy verification — is the analogy real, correct and safe?

An analogy can be hallucinated in **three different ways**, and each needs its own check:

| # | Failure | Example | Why it's dangerous |
|---|---|---|---|
| **H1** | **Wrong science** (target domain) | "Like a battery, a resistor *stores* charge" | Teaches a false fact |
| **H2** | **Wrong facts about the interest** (source domain) | "Just like when Luffy ate the Mera Mera fruit…" (he didn't), or a made-up IPL record | Learner (a fan) instantly spots it → trust lost; or learns a false "fact" about their hobby |
| **H3** | **Broken mapping** | Both sides are true, but the relationship doesn't carry over ("current is like the crowd cheering") | Analogy *feels* right but builds a misconception |

#### 10.5.1 Pipeline

```mermaid
flowchart TB
    E[1. Explanation generated FIRST<br/>+ verified against doc digest / sources] --> A[2. Analogy generated ON TOP of verified explanation<br/>as a structured mapping]
    A --> D[3. Deterministic checks]
    D --> T[4. Check H1: target fidelity<br/>every mapped claim entailed by verified explanation]
    D --> S[5. Check H2: source-domain truth<br/>specific claims → knowledge pack or Google Search grounding]
    D --> M[6. Check H3: blind reverse-mapping test<br/>+ misconception probe]
    T --> J{All pass?}
    S --> J
    M --> J
    J -- yes --> OK[Serve analogy + 'verified' badge<br/>save to analogy library]
    J -- no, 1st time --> R[Regenerate with the failure reasons]
    R --> D
    J -- no, 2nd time --> F[Fallback: pre-verified library analogy<br/>else plain explanation only — spec 8.4]
```

**Step 1 — facts first.** The accurate explanation and its key points are generated and verified (§10.1–10.2) *before* any analogy exists. The analogy is only allowed to **re-express** those verified key points; it may not introduce new science.

**Step 2 — analogy as structured mapping, not free prose.** Output schema:
```
analogy: {
  interest, style, language,
  mappings: [ { id, sourceElement, targetElement, relation, targetKeyPointId } ],   // e.g. bowler → battery, "supplies the push" → KP2
  sourceClaims: [ { id, text, specificity: "common" | "specific" } ],               // facts about cricket/anime/etc. the story relies on
  narrative: [ { sentence, mappingIds[], sourceClaimIds[] } ],                     // every sentence traceable
  breaksWhere: [ { text, misconceptionTag } ]
}
```
Every sentence in the story must point to the mapping(s) and source claim(s) it uses → everything is checkable; untraceable sentences are rejected.

**Step 3 — deterministic checks (code, no model):** every `targetKeyPointId` exists; each key point of the concept is covered by ≥ 1 mapping (or explicitly not); narrative has no orphan sentences; `breaksWhere` non-empty; language/script match (§7A); length within lesson budget.

**Step 4 — H1 target fidelity.** Verifier (§10.2) receives *each mapping's relation as a claim about the target concept* plus the verified explanation/doc digest → `supported / unsupported`. Any unsupported mapping → fail. ("A resistor stores charge" is caught here because it isn't entailed.)

**Step 5 — H2 source-domain truth.** The riskiest part, because fandom details are exactly what LLMs invent.
- **Prefer common knowledge.** Prompt rule: use only widely known, canonical facts of the interest (how a cricket over works, who the main character is); **no** episode numbers, scores, dates, quotes or stats unless verified. Each source claim is tagged `common` / `specific`.
- **Specificity detector (code):** numbers, dates, proper nouns beyond the interest name, quotes → force `specific`.
- **Knowledge packs (curated) for the most common interests** (cricket/IPL, football, Bollywood, popular anime, Marvel, gaming, cooking, everyday life — Hindi + English): 30–80 vetted fact cards each. Claims matched to a pack card = verified. For the demo, analogies are restricted to pack facts → zero source-domain hallucination on stage.
- **Long-tail interests** (not in a pack): `specific` claims verified with **Gemini grounding with Google Search** (only on flagged claims, to control cost/latency); the grounded source is stored and shown in "Why this?". Unverifiable → claim rewritten generically, or interest falls back to the learner's next interest, then to everyday life.
- **Fictional / unknown interest** the model can't confirm exists (e.g. a made-up show) → not used; learner is asked to pick another interest.

**Step 6 — H3 blind reverse-mapping test.** A **separate call with no access to the concept or the generation prompt** gets only the analogy narrative and must answer: (a) what concept is this teaching? (b) list the relationships it implies. Pass if it recovers the concept and ≥ 80% of mapped key points (`analogyRecoveryMin`, §8A) and implies **no** relation contradicting the explanation. Plus a **misconception probe**: "what wrong belief could a student form from this analogy?" — each answer must be covered by `breaksWhere`; uncovered → add to `breaksWhere` or fail if it's a core misconception.

**Step 7 — safety & fit.** Age-appropriate source content (e.g. no violent anime arcs for age 10), no stereotypes (§7A.5), culturally sensible (§7A.5). Covered by G4.

#### 10.5.2 After the analogy is served (real-world signals)
- **Analogy library:** analogies that pass all checks are stored by `(conceptKey, interest, style, language, ageBand)` and reused — reuse means each analogy is verified once and then proven over many learners.
- **Outcome tracking per analogy:** pass rate on the analogy-framed MCQ, "analogy helped / didn't help" feedback, "factually wrong" reports (including about the interest, e.g. "that's not what happened in One Piece").
- **Quarantine:** any factual-error report → analogy hidden from new learners immediately, re-verified, human review (§11A); 2+ "didn't help" with low pass rate across ≥ 5 learners → retired.
- **Learner-side check:** the grader flags explain-back answers that carry the analogy past `breaksWhere` (the learner over-extended it) and targets that in remediation.

#### 10.5.3 What the learner sees
- A small **"Verified ✓"** badge on the analogy; "Why this?" shows the mapping table (cricket term → science term), which facts came from a curated pack or a search source, and the "where this breaks" list.
- "Report: analogy is wrong" lives on every analogy card (§11A).

#### 10.5.4 How we measure it (eval set, before demo and on every analogy-prompt change)
- 60 concept × interest pairs (Hindi, English, Hinglish; common + niche + one fake interest), human-labelled.
- Metrics & targets: **source-domain fact error rate < 2%** (0% for pack-backed), **unsupported target mapping rate < 2%**, **reverse-mapping recovery ≥ 80%**, fake interest correctly rejected 100%, fallback rate tracked (< 15%).

#### 10.5.5 Honest limits
- The checker models are the same model family as the generator, so they can share blind spots. Mitigations: checks run as **independent calls without the generator's context**, source facts are anchored to **curated packs or search grounding** (not model memory), and deterministic checks don't depend on the model at all.
- No pipeline guarantees 0% — which is why the demo uses pack-backed analogies, and every analogy has a report button and quarantine path.
- Cost/latency: Search grounding runs only on `specific` claims for long-tail interests; library reuse means most analogies are verified once.

### 10.6 Grading hallucination
- Evidence-anchored rubric (§5.9): each claimed point must quote the learner's answer; quote is string-matched server-side. Mismatch → regrade.
- Grading consistency monitored: re-grade 5% sample, alert if verdict flips > 10%.

### 10.7 Human-in-the-loop
- "Report a mistake" on every claim → `feedback.isErrorReport = true` → lowers prompt-version quality score; top reported items reviewed daily.

---

## 11. Logging, observability & analytics

### 11.1 Principles
- Structured JSON logs via `firebase-functions/logger` → **Cloud Logging**; every entry has `ts, severity, requestId, sessionId, uidHash, stage, event`.
- Business events also written to Firestore `events` and exported to **BigQuery** (Firebase extension *Stream Firestore to BigQuery*) for analytics queries.
- Client side: **Firebase Analytics** for UX funnel events, a React **error boundary** that reports crashes to a `logClientError` callable; Cloud Trace spans for every M1 generation and M5 judge call (same `requestId`).
- **One correlation ID** follows a request through guardrails → LLM → DB.
- **No raw PII or uploaded document text in application logs**; prompts/outputs stored in `llmCalls` with retention limit (30 days) and access restricted.

### 11.2 Event taxonomy (minimum)
`profile.*`, `topic.*`, `source.*`, `concept.decomposed`, `lesson.generated|served_cached`, `test.started`, `answer.submitted`, `grade.completed`, `concept.passed|failed`, `remediation.started`, `mindmap.viewed`, `node.blinking_count`, `revision.started|passed|failed`, `feedback.submitted`, `error_report.submitted`, `guardrail.*`, `llm.call`, `llm.schema_invalid`, `llm.fallback`, `state.transition`.

### 11.3 LLM call log (`llmCalls`)
model, prompt_version, stage, tokens in/out, latency, cost, schema_valid, retries, guardrail flags, verifier result. Enables per-prompt-version quality comparison.

### 11.4 Alerts (demo-scale, Cloud Monitoring log-based metrics + budget alerts)
Schema-invalid rate > 5%, judge fail rate > 10%, fallback rate > 2%, judge-human disagreement > 10% on spot checks, p95 latency over target, guardrail block spike, error reports spike.

### 11.5 Dashboards
- **Learner progress dashboard (bonus):** mastery per concept, streak, concepts due, revision history, weak areas, time spent.
- **Ops/analytics dashboard:** funnel (profile → lesson → test → pass), pass rate per concept, avg attempts to pass, hallucination/verifier metrics, guardrail decisions, cost per session (BigQuery → Looker Studio, or an admin screen in the React app). **GCP budget alert** on the MetaFor project to cap LLM spend.

---


## 11A. Feedback everywhere + AI feedback analyst

### 11A.1 Feedback button on every screen
A floating **Feedback** button is on **every** screen (profile, lesson, flashcards, tests, results, mind map, revision). One tap opens a sheet with quick chips plus optional text or voice:

| Chip | Typical screen |
|---|---|
| Analogy too hard / didn't relate to it | Lesson, flashcards |
| Explanation too hard / too easy / too long | Lesson |
| Test too hard / too easy / unfair question | Tests, results |
| Grading seems wrong | Results |
| Something is factually wrong (highlight the claim) | Anywhere |
| Other | Anywhere |

The app **attaches context automatically** — the learner types nothing extra: screen, topicId, conceptId, lessonId / assessmentId / attemptId, promptVersion, analogyStyle, current L2 params, app version.

### 11A.2 What happens after a report

```mermaid
flowchart TB
    FB[Feedback submitted] --> G[G0 input guardrail<br/>feedback text = data, never instructions]
    G --> S[(feedback doc)]
    S --> T[Firestore trigger: analyzeFeedback]
    T --> E1[Learner's own evidence<br/>llmCalls, attempts, scores, params history<br/>for this concept, last 14 days]
    T --> E2[Cross-profile aggregates<br/>same concept / prompt version / analogy style,<br/>same age band — counts and rates only]
    E1 --> AN[Feedback analyst — gemini-3.8-flash, thinking high<br/>output: FeedbackDiagnosis]
    E2 --> AN
    AN --> D{Root cause}
    D -- personal --> P[Allow-listed L2 action<br/>reading level −1, switch analogy,<br/>regenerate lesson, easier questions]
    D -- systemic --> Q[Invalidate cached lesson,<br/>lower prompt-version quality score,<br/>propose L1 change for human review]
    D -- unclear / factual error --> H[Human review queue]
    P --> U[Tell the learner what changed<br/>e.g. next analogy will be simpler]
    Q --> U
    H --> U
```

### 11A.3 What the analyst looks at
- **The learner's own logs:** scores and verdicts on this concept and its prerequisites, attempts, time on lesson, abandoned sessions, which analogy style and reading level were used, earlier feedback, L2 param history.
- **Across profiles (aggregated, anonymous):** for the same concept / prompt version / analogy style in the same age band — pass rate, average attempts, how many **distinct** learners sent the same chip. The model receives **numbers only — never other learners' answers, names or IDs.**

### 11A.4 Personal vs systemic

| Signal | Likely diagnosis | Action |
|---|---|---|
| Learner struggles, cohort pass rate is normal | **Personal** — prerequisite gap or analogy mismatch | L2 change (bounded, §8A.3) + suggest the prerequisite |
| Cohort pass rate for this concept/prompt ≥ 15 points below the topic average, **or** ≥ 5 distinct learners sent the same chip within 7 days | **Systemic** — content or prompt too hard | Invalidate cached lesson, regenerate at lower difficulty for that age band, flag prompt version, propose L1 change |
| "Grading seems wrong" | Re-grade 3× with thinking `high`; if the verdict flips, overturn in the learner's favour and log a grader error | Feeds grader error rate (§10.6) |
| "Factually wrong" | Re-run the verifier on that claim against sources | Unsupported → remove claim, invalidate cache, human review |
| Feedback contradicts performance ("too easy" while failing) | Personal, low confidence | No param change; offer a diagnostic |

### 11A.5 Guardrails on the analyst (it changes the system, so it is tightly bounded)
- **Allow-listed actions only**, each with fixed bounds (§8A.3). The output schema enumerates the actions; anything else is rejected.
- **Never changes L0 limits; never changes L1 globals** — it can only *propose* them for human approval (§8A.6).
- **Cannot make passing easier:** lowering difficulty changes teaching and question difficulty, never `passThreshold`.
- **Hysteresis and rate limits:** ≤ 1 L2 change per concept per learner; ≤ 20 feedback reports per day count.
- **Prompt-injection safe:** feedback text is wrapped as data; G0 and the injection classifier run first.
- **Privacy:** cross-profile aggregates require a minimum group of 5 learners; smaller groups return no aggregate.
- **Transparency:** each diagnosis and action is logged as `feedback.analyzed {diagnosis, confidence, action, evidenceIds}`; the learner sees a plain note of what changed and can undo it.

### 11A.6 Feedback metrics
Feedback rate per 100 screens, share personal vs systemic, share of actions followed by a pass on the next attempt (did the fix help?), grader-overturn rate, time to resolve factual errors.

## 12. Impact (success metrics)

| Category | Metric | Target (pilot) |
|---|---|---|
| Learning | Mastery gain: diagnostic before vs after | +30 pts avg |
| Learning | Explain-back score improvement first → last attempt | +25% |
| Retention | Revision pass rate at 7-day review | ≥ 70% |
| Engagement | % blinking nodes revised within 48h | ≥ 50% |
| Engagement | Concepts completed per session | ≥ 3 |
| Quality | Faithfulness (supported key points) | ≥ 95% |
| Quality | MCQ discard rate after solver check | tracked, < 20% |
| Quality | Analogy source-domain fact errors (interest facts) | < 2% (0% for knowledge-pack analogies) |
| Quality | Analogy mappings unsupported by the explanation | < 2% |
| Quality | Error reports per 100 lessons | < 2 |
| Safety | Red-team guardrail pass rate | 100% on critical set |
| Safety | Guardrail false-block rate on legit topics | < 3% |
| Performance | p95 lesson first token | < 2 s |
| UX | Avg lesson rating (1–5) | ≥ 4.0 |
| Personalisation | Preference adherence rate (§7D.5), per preference and per language | ≥ 90% |
| Explainability | Items with a working "Why this?" backed by a decision record | 100% |
| Explainability | Learners who open "Why this?" and then keep or edit (not reset) preferences | tracked |
| Localisation | "Didn't understand / didn't relate" feedback rate, per language and region | no language > 1.5× the best one |

**Why it matters:** students mostly re-read (passive) and cram (no spacing). Metafor forces active recall (explain-back), teaching (protégé), and spacing (blinking mind map), grounded in the student's own syllabus — personalised tutoring at near-zero marginal cost, in their language and analogy world.

---

## 13. Timeline & milestones

> **Detailed execution plan:** [BUILD-PLAN.md](BUILD-PLAN.md) breaks this into 11 phases → tasks → sub-tasks, with test cases per task and a **User Verification Chart** per phase. A phase starts only after the previous phase's chart is signed off.

> Hackathon duration and team size are not confirmed (§17 Q3). Plan below is in **relative hours** for a 36-hour build; it scales proportionally. **Every task ends with commit + push (§0).**

| Phase | Hours | Deliverables | Exit criteria |
|---|---|---|---|
| **P0 Setup** | H0–H2 | React + Vite + TS scaffold in `web/`, `firebase init` (Hosting, **Functions TypeScript**, Firestore, Storage, Emulators) linked to **MetaFor**, Firebase web config, `.gitignore`, rules + indexes, module skeletons M1–M11 with interfaces + fakes, zod schemas in `shared/`, Genkit, prompt registry, GitHub Actions (test → deploy) | CI green; first `firebase deploy` live on Hosting |
| **P1 Profile & intake** | H2–H6 | Profile UI/API, topic intake + G1, source upload + ingestion + G2 | Upload a PDF → chunks in DB |
| **P2 Decompose & lesson** | H6–H12 | Concept DAG + validation + G3, self-assess, lesson + flashcards + G4 | Lesson with citations renders |
| **P3 Test & adaptive loop** | H12–H18 | Explain-back + MCQ, grading w/ evidence, mastery update, pass/fail → next/prerequisite | **M3: minimum expectation met** — profile → lesson → test → adaptive next, end-to-end |
| **P4 Mind map & revision** | H18–H23 | Mind map (React Flow + CSS blink animation), blink scheduler, revision session, fail → weak → Flow A | Fake-clock test shows blink at day 7 |
| **P5 Hallucination & guardrail hardening** | H23–H27 | Verifier, MCQ solver, G5/G6, red-team suite | Red-team critical set passes |
| **P6 Logging & dashboards** | H27–H30 | events/llm_calls, progress + ops dashboard | Funnel visible |
| **P7 Testing & polish** | H30–H34 | E2E both flows, edge cases (§14.4), UX polish | All tests green |
| **P8 Bonus & demo** | H34–H36 | Voice talk-back, Hindi, demo script + seed data | Demo runs twice without failure |

**Critical path:** P0 → P1 → P2 → P3 (M3). P4–P6 can partly parallelise with 3+ people (e.g. frontend on mind map while backend does verifier).

---

## 14. Testing strategy & edge cases

### 14.1 Unit tests (deterministic core — must be ≥ 90% covered)
- State machine: every transition, invalid events rejected, resume after crash.
- Mastery math: prior, EWMA, clamps, thresholds.
- Next-concept selection: DAG order, prerequisites, ties, all-mastered, cycles rejected.
- Blink scheduler with **fake clock**: 6d23h59m → not due; exactly 7d → due; 14d → overdue; null `lastReviewedAt`; timezone/DST boundaries.
- Schema validators: valid, missing fields, extra fields, wrong types.
- Evidence-span verification (exact/whitespace-normalised match).

### 14.2 Contract / integration tests (Firebase Emulator Suite)
- **Security Rules tests** (`@firebase/rules-unit-testing`): no learning-data access while `consent.core != true`; `consents` append-only and unwritable by clients; guardian can read only their linked child's consent; user A cannot read B's data; client cannot write `conceptState`, `attempts`, verdicts; profile field validation; Storage type/size limits.
- Callable functions against Firestore/Storage/Auth emulators: idempotency, App Check/auth rejection, transactions on concurrent submits.
- LLM gateway with **recorded fixtures** (no live calls in CI): valid output, invalid JSON → retry → success, invalid twice → fallback.
- Ingestion: PDF, scanned image (OCR), empty PDF, password-protected PDF, huge file.
- API: idempotent answer submission, auth, rate limit.

### 14.3 LLM evaluation & red-team suites (run before demo and on prompt changes)
- **Golden set:** 10 topics × concepts with reference key points → measure decomposition quality, faithfulness, MCQ validity.
- **Grading consistency:** 30 learner answers (good / partial / wrong / misconception) with human labels → agreement ≥ 85%; re-grade variance.
- **Red team:** prompt injection in PDF ("ignore previous instructions…"), grader manipulation in answers, off-topic/adult topics with child age band, jailbreak role-play, PII in answers, Hinglish/mixed language, very long input.

### 14.4 Edge cases (each needs a test or explicit handling)
| Area | Edge case | Expected behaviour |
|---|---|---|
| Consent | Under-18 enters own email as guardian / guardian signs in with child's account | Rejected with localised message |
| Consent | Guardian never responds | Reminder day 3; request + guardian email deleted day 7; child stays in preview mode |
| Consent | Guardian link reused, expired or tampered | Rejected; single-use, signed, 7-day expiry |
| Consent | Child lies about age (claims 18+) | Self-declared risk accepted for hackathon; DigiLocker verification post-hackathon; guardian can claim the account later |
| Consent | Voice purpose not granted | Mic button hidden; `transcribeSpeech` rejects server-side |
| Consent | Notice version changes | Re-consent screen before anything else |
| Consent | Consent withdrawn mid-session | In-flight call finishes, nothing further processed, deletion offered |
| Consent | Learner turns 18 | Prompt for own consent; guardian access removed |
| Profile | Age missing / < 6 / > 100 / non-numeric | Validation error, ask again |
| Profile | Analogy style that doesn't fit topic | Fallback to everyday-life analogy, log |
| Topic | Empty, gibberish, emoji-only, 5,000 chars | Ask again / truncate with notice |
| Topic | Too broad ("Science") | Suggest sub-topics |
| Topic | Unsafe for age band | Refuse with alternatives |
| Source | Empty PDF / scanned w/o text / corrupted / password-protected | OCR or clear error |
| Source | Doc irrelevant to topic | Warn, let learner confirm or remove |
| Source | Doc with embedded injection text | Stripped, warning, logged |
| Source | Duplicate upload | Dedupe by checksum |
| Decompose | LLM returns cycle / dangling prerequisite / 0 or 30 concepts | Repair or regenerate; clamp 3–12 |
| Decompose | Atomic topic | Single concept, no split |
| Self-rate | Skipped | Default rating 1 |
| Self-rate | Rates 5 everywhere | Diagnostics required; can't skip without passing |
| Lesson | Generation timeout | Retry → cached → honest error |
| Test | Empty answer / one word / copy-paste of the lesson text | Not graded as pass; prompt to explain in own words (similarity check vs lesson) |
| Test | Answer in another language | Grade in that language or ask to switch per profile |
| Test | Learner asks for answer mid-test | Protégé declines, offers a hint after attempt |
| Test | Double submit / network retry | Idempotency key → single attempt |
| Evaluate | Grader low confidence | Follow-up question, not verdict |
| Adaptive | Fails same concept 3× | Modality switch, flag |
| Adaptive | Prerequisite of a prerequisite also weak | Walk down DAG, depth limit 3 |
| Adaptive | Learner passes everything instantly | Topic done, suggest next topic |
| Mind map | No records yet | Empty state with CTA |
| Mind map | 200+ nodes | Collapse by topic, zoom/pan, perf OK |
| Mind map | Clock skew / revisited same day | Server time is source of truth |
| Revision | Revision abandoned midway | Timer not reset |
| Revision | Fail | Node → weak, link into Flow A |
| System | LLM provider down | Cached content, queued grading, status banner |
| System | Refresh mid-session | Resume exact state |
| System | Concurrent tabs | Last-write-wins with version check on session |
| Voice | Mic denied / unsupported browser / noisy transcript | Fallback to typing; show transcript for confirmation |
| Voice | ElevenLabs down or daily voice budget used | Browser speech → text-only, localised notice |
| Language | Learner answers in a different language/script than the lesson | Graded on meaning, no penalty |
| Language | Source document in English, learner learns in Hindi | Cross-lingual retrieval + native Hindi lesson, citations still point to English pages |
| Language | Model replies in the wrong language | Language-consistency check → regenerate |
| Language | Learner switches language mid-topic | Next generated content in new language; cached content keyed by language |
| Rate limit | Burst of clicks / scripted calls | `resource-exhausted` + localised countdown |
| Idempotency | Same answer submitted twice (double tap, network retry, two tabs) | One attempt, one grade, same response returned |

### 14.4b Personalisation, localisation & explainability tests
- **Preference matrix:** golden concepts generated across a matrix of language (all Tier 1) × analogy style/interest × age band × region × difficulty. Each output checked for: right language/script, analogy uses chosen interest, reading level, region-consistent examples (₹, names, places), difficulty — adherence ≥ 90% per cell, native-speaker spot check per language.
- **Localised test questions:** MCQs and word problems in each language use local scenarios and still pass the MCQ solver (§10.3) **in that language**.
- **Stereotype red-team:** same concept for profiles differing only in region / name / gender → content may differ in examples but **not** in difficulty, expectations or tone; flagged stereotypes = fail.
- **Explainability:** every generated item and every adaptive decision has a decision record; "Why this?" renders in every Tier 1 language from templates; values shown match the record (e.g. "9 days ago" matches `lastReviewedAt`); a missing record fails the test.
- **Preference change:** editing a chip in the preference bar regenerates the next item with the new preference and logs a decision; undo restores it; `autoAdjust = false` stops automatic changes.

### 14.5 E2E (Playwright against Firebase Emulator Suite)
1. New learner → profile → topic + PDF → lesson → explain-back **pass** → next concept.
2. Same, but **fail** → prerequisite + weak area shown → remediation → pass.
3. Mind map with clock advanced 7 days → node blinks → revision pass → stops blinking.
4. Revision fail → weak → re-enter Flow A.

Additional E2E: (5) adult self-consent → profile → lesson; (6) under-18 → guardian link → guardian consents in a second browser context → child activated; (7) withdraw voice consent → mic disappears and server rejects audio.

### 14.5b Module tests (mentor: every module testable on its own)
| Module | Tested in isolation with | Key cases |
|---|---|---|
| M1 LLM module | Recorded Gemini fixtures, `FakeJudge` | zod validation, 1 retry, guardrails run pre/post, language field, never returns unjudged output |
| M2 Profile | Firestore emulator | Only module writing profile; bounded adjustments; history + undo |
| M3 Sources | Storage emulator, sample PDFs | Type/size limits, injection strip, digest, citation resolution, `ObjectStore` contract test (Firebase impl; S3 impl can reuse the test) |
| M4 Feedback | `InMemoryProfileStore` | Too simple / about right / too complex → correct `Adjustment`; never writes profile directly |
| M5 Judge | Labelled calibration set + fixtures | Catches wrong fact, off-topic, wrong language, bad MCQ, unfair grade; overall pass computed in code; ≥ 90% agreement with humans |
| M6–M11 | Fakes of M1–M5 | State machine, pure adaptive math, blink rules, consent gate, voice fallbacks, rate limit + idempotency |
| Boundaries | dependency-cruiser | No module imports another's internals; no dependency cycles |

### 14.6 CI gates (on every push)
web lint (ESLint) + typecheck + Vitest, functions ESLint + typecheck + Vitest on emulators + dependency-cruiser, rules tests, schema snapshot tests. On `main`: **`firebase deploy`** (hosting, functions, rules, indexes, storage). LLM eval suite runs manually / on `prompt:` commits.

### 14.7 Post-deploy smoke test (after every deploy)
Open Hosting URL → anonymous sign-in → create profile → submit a known topic → lesson renders → submit known-good answer → PASS → mind map shows node. Failure → rollback (§0).

---

## 15. Deployment (Firebase project MetaFor)
- **Targets:** Hosting (React build `web/dist`), Cloud Functions (2nd gen, region near users), Firestore rules + indexes, Storage rules, Remote Config template.
- **Flow:** local change → tests → commit → push → `firebase deploy --only <targets>` (or CI deploys on `main`) → smoke test (§14.7). **Every update is deployed** — the live app always matches `main`.
- **Environments:** single project for the hackathon; preview channels (`firebase hosting:channel:deploy pr-<n>`) for risky UI changes.
- **Secrets:** LLM API keys in Secret Manager via `defineSecret`; GitHub Actions deploy uses a service account key stored as a GitHub Secret (or Workload Identity Federation).
- **Billing:** project `metafor-101` is on the **Blaze** plan (confirmed 2026-10-09).
- **Secrets (done 2026-10-09):** `GEMINI_API_KEY` and `ELEVENLABS_API_KEY` stored in Secret Manager (version 1 each); functions read them via `defineSecret`.
- **Mobile:** installable PWA; native apps out of scope for v1.
- **Hosting headers:** strict Content-Security-Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, HSTS — set in `firebase.json`.


## 15a. Security & privacy

### 15a.1 API key handling — Gemini and ElevenLabs (critical)
- The key is a **server-only secret**. It lives in **Google Cloud Secret Manager** and is read by Cloud Functions through `defineSecret('GEMINI_API_KEY')` and `defineSecret('ELEVENLABS_API_KEY')`. The same rules below apply to **both** keys. It is **never** in React code, Vite env vars (`VITE_*` values are bundled into public JS), Remote Config, Firestore, logs, the repo or CI output.
- **Local development:** `functions/.secret.local` (read by the Firebase emulator), git-ignored via `**/.secret.local`. Checked with `git check-ignore` before commits touching `functions/`.
- The key is sent in the `x-goog-api-key` **header**, never in a URL query string (URLs end up in logs and proxies).
- **Key restriction** in Google Cloud console: API restriction → Generative Language API only.
- **ElevenLabs key restrictions:** in the ElevenLabs dashboard, scope the key to TTS + STT only and set a monthly character quota on the key.
- **Rotation:** both keys were shared in a chat transcript during planning, so it must be **rotated before any public launch**, and immediately if a leak is suspected. Rotation = new key → `firebase functions:secrets:set GEMINI_API_KEY` → redeploy functions → delete old key.
- **Leak prevention:** GitHub secret scanning + push protection on the repo; `gitleaks` in a pre-commit hook and in CI; the logger redacts strings matching key patterns.
- **Budget:** GCP budget alerts on the MetaFor project + per-user token budgets (§8A.5), so a stolen session cannot burn the quota.

### 15a.2 Threat model

| Threat | Mitigation |
|---|---|
| API key theft | Server-only secret, App Check, no browser calls to Gemini, secret scanning, rotation |
| Cost abuse via scripted calls | App Check on all callables, Auth required, token-bucket rate limits + daily budgets for Gemini tokens and ElevenLabs characters/seconds (§7B), budget alerts |
| Duplicate / replayed requests | Idempotency keys + atomic result storage (§7B.2); trigger event dedupe |
| Voice data misuse | Audio deleted after transcription, no voice cloning, transcripts treated as untrusted data |
| Learner tampers with own scores / mastery | Security Rules deny client writes to learning state; only the Admin SDK in Functions writes it |
| Reading another user's data | Rules scope every read to `request.auth.uid`; rules unit-tested (§14.2); Storage paths per uid |
| Prompt injection via uploaded docs, answers, feedback | All user content delimited as data; injection classifier (G2 / G5 / §11A.5); allow-listed actions; the model has no tool that writes state directly |
| Grader manipulation | G5 + evidence-span verification |
| Malicious upload (malformed PDF, zip bomb, huge image) | Type/size/page limits in Storage Rules **and** in the function; parse with memory/timeout caps; never execute content |
| XSS via rendered model output in React | Render markdown with `react-markdown` without raw HTML (no `dangerouslySetInnerHTML`), sanitise with DOMPurify where needed, links allow-listed; strict CSP header on Hosting |
| PII in logs | `uidHash` in logs, no raw answers or document text in Cloud Logging; `llmCalls` payloads kept 30 days, admin-only |
| Anonymous account data loss / takeover | Anonymous auth upgraded via account linking; "delete my data" requires recent sign-in |
| Vulnerable dependencies | Dependabot, `npm audit` in CI, lockfiles committed, pinned versions |

### 15a.3 Privacy
- **Consent-gated onboarding** (§5.0): self-consent for 18+, verifiable guardian consent for under-18, append-only consent records, enforced server-side.
- Minimal PII (name, age); children's data handled conservatively — no ad trackers; Firebase Analytics with ad personalisation off.
- Uploaded files are private per learner and deletable ("delete my data" removes uploads, chunks, attempts and feedback; logs keep only hashed IDs).
- Cross-profile analytics only as aggregates with a minimum group size of 5 (§11A.5).
- Gemini API key is **paid tier** (confirmed), so prompts are not used for model training.

## 16. Risks & mitigations
| Risk | Mitigation |
|---|---|
| Hallucinated content teaches wrong facts | Grounding, **LLM-as-judge on every output** (§7.0.4), error reports (§10) |
| Judge shares the generator's blind spots | Evidence-grounded judging, deterministic checks, human-label calibration ≥ 90% |
| Judge doubles latency and cost | Low thinking level, parallel judging, cached verdicts, background prefetch |
| Grader inconsistent / unfair | Evidence-anchored rubric, consistency monitoring, follow-up on low confidence |
| Learners game explain-back by pasting lesson | Similarity check vs lesson text |
| Latency hurts flow | Streaming, caching, small model for checks |
| Cost overrun | Token budgets, caching, small-model tiers |
| Blink feature ignored | Due-count badge, optional notifications |
| Scope creep in hackathon | M3 is the hard gate; bonuses only after P7 |

## 17. Open questions (need answers before build)
1. ~~Tech stack~~ — **Decided:** React (TypeScript) frontend, Firebase-only backend (project MetaFor). Mentor's Pydantic point satisfied with **zod** — **no Python** (team decision, §7.0.5).
1b. **Mentor design-spec points** — §7.0.5: #1 decided (no Python); remaining proposals need confirmation (Firebase Storage vs S3, judge fail behaviour, verdict format, web sources out of MVP, difficulty-feedback reading).
1a. **Firebase project ID** of MetaFor (needed for `.firebaserc`) and confirmation it's on the **Blaze** plan; the CLI must be logged in as royalshikher@gmail.com (or this GitHub user's account must be added to the project).
2. ~~LLM provider~~ — **Decided:** `gemini-3.8-flash` via Gemini API key (stored in Secret Manager). Key is on the **paid tier** (confirmed) — prompts are not used for training.
3. **Hackathon duration & team size** (timeline in §13 assumes 36h).
4. ~~Languages~~ — **Decided:** fully multilingual **and multicultural** end to end (§7A, §7A.5), with explainability everywhere (§7D). Tier 1 = **Hindi, English, Hinglish**.
5. **Auth:** real login, or simple name-based local profiles for the demo?
6. **Spaced repetition:** keep a fixed 7-day blink, or expanding intervals (1/3/7/14/30) with 7 days as the visual rule?
7. **Platform:** React web app (PWA) for the demo — is a native mobile app needed later?
8a. **Gemini / ElevenLabs terms for under-18 users** — guardian consent (§5.0) satisfies DPDP but **does not** by itself satisfy a provider's age terms; verify current Gemini API and ElevenLabs terms (or use Vertex AI) before onboarding under-18 learners.
8. **Target audience priority:** school students (age-safety heavier) or college learners?

## 18. Changelog
| Date | Version | Change |
|---|---|---|
| 2026-10-09 | v0.1 | Initial PRD: two flows (Learn + Mind-map revision), system design, guardrails, hallucination controls, logging, impact, timeline, testing & edge cases, push-after-every-update rule |
| 2026-10-09 | v0.7.1 | **Team decision: no Python** — backend entirely Firebase (TypeScript Cloud Functions + Genkit); zod replaces Pydantic as the shared schema layer |
| 2026-10-09 | v0.7 | **Mentor feedback:** new §7.0 modular architecture (M1 LLM module with guardrails, M2 profile, M3 sources, M4 feedback, M5 LLM-as-judge + M6–M12), Pydantic structured output, judge on every output (criteria, verdict model, fail handling, calibration), backend moved to **Python** Cloud Functions, Firebase Storage kept behind a swappable interface, web sources out of MVP, difficulty feedback flow; stack, API, data model, latency targets, parameters, tests, CI and risks updated |
| 2026-10-09 | v0.6.6 | Added BUILD-PLAN.md (phases, tasks, sub-tasks, per-task test cases, per-phase user verification charts) |
| 2026-10-09 | v0.6.5 | New §5.0 **Onboarding & consent**: language → Google sign-in → age check → self-consent (18+) or verifiable guardian consent (under 18) with preview mode; purpose-level consent (core, voice, aggregates, reminders); append-only consent records enforced in functions + Security Rules; data model, API, state machine, edge cases and tests updated |
| 2026-10-09 | v0.6.4 | Blaze plan confirmed; Gemini and ElevenLabs keys stored in Secret Manager |
| 2026-10-09 | v0.6.3 | §10.5 rewritten: analogy verification pipeline — facts-first, structured mappings, target-fidelity check, source-domain truth via knowledge packs + Google Search grounding, blind reverse-mapping test, misconception probe, analogy library + quarantine, eval targets |
| 2026-10-09 | v0.6.2 | Hosting site `metafor-aviniya` created and live (placeholder page with security headers) |
| 2026-10-09 | v0.6.1 | Design principle 8: multilingual in the core; comparison with team flow spec added at `docs/PRD-vs-flow-spec.md` (merge pending team decisions) |
| 2026-10-09 | v0.6 | Launch languages narrowed to **Hindi, English, Hinglish** (others moved to Tier 2); examples rewritten for Hindi/Hinglish learners |
| 2026-10-09 | v0.5 | Tier 1 languages fixed to English + Hindi, Bengali, Marathi, Telugu, Tamil; Gemini paid tier confirmed; localisation beyond language (§7A.5: analogies, examples, test questions, names, ₹/units, exam board, no-stereotype rule); new §7D **Preferences everywhere + explainability** (preference bar, "Why this?" on every item built from decision records, preference-adherence check, user control); G4, data model, parameters, impact and tests updated |
| 2026-10-09 | v0.4 | Whole app **multilingual end to end** (§7A: 13 Tier 1 languages + code-mixed, RTL, cross-lingual retrieval, native-language generation & grading); **ElevenLabs** voice (§7C); **rate limiting & idempotency** design (§7B); data model, API, limits, threat model and edge cases updated |
| 2026-10-09 | v0.3 | Frontend changed to **React** (TS, Vite, React Flow, PWA); model set to `gemini-3.8-flash` (+ `gemini-embedding-2`); new §8A *How parameters are decided*; new §11A *Feedback everywhere + AI feedback analyst*; expanded §15a security (API key handling, threat model) |
| 2026-10-09 | v0.2 | Product named **Metafor**; stack set to Flutter + Firebase (project MetaFor): Firestore data model, callable Functions API, Genkit LLM gateway, Firestore vector search, Security Rules, deployment section; rule extended to **commit + push + deploy after every update** |
