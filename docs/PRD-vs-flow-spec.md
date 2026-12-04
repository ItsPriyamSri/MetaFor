# PRD v0.6 vs `metafor-flow.md` — comparison

| | |
|---|---|
| Compared | [`docs/PRD.md`](PRD.md) (v0.6) against [`metafor-flow.md`](../metafor-flow.md) (team hand-off spec, "Afterburners") |
| Date | 2026-10-09 |
| Purpose | Find conflicts, gaps on each side, and decisions needed before merging into one source of truth (PRD v0.7) |

**Legend:** ✅ aligned · ⚠️ conflict (needs a decision) · ➕ only in PRD · 📄 only in flow spec

---

## 1. Headline

1. **Same core loop.** Both describe Profile → Topic → Docs → Breakdown + prerequisites → Self-rating → Lesson (analogy-first) → Test (explain-back + MCQ) → Pass/Fail → reteach. Guardrails, feedback, context management and logs are cross-cutting in both.
2. **The flow spec has no Flow B.** It has no 7-day blinking mind map and no spaced repetition at all. Its mind map is a per-topic graph coloured by mastery. The blink/revision loop is the team's own whiteboard idea, so the PRD keeps it.
3. **The flow spec has no multilingual support at all.** Everything is implicitly English. Multilingual has to be designed **into the core** (data model, context packet, every model call, scoring, caching), not added later. See §5.
4. **The flow spec is more concrete on product/UX.** It has 15 screens, a scope toggle, per-concept "adapted level", a code-computed score formula, MCQ distractor tags, 1–100 difficulty shown to the learner, generation order (facts first, then analogy), doc digest, and demo seed sessions. The PRD should adopt these.
5. **The PRD is more concrete on engineering.** It covers hallucination controls, idempotency, parameter governance, the security threat model, explainability records, voice, the testing strategy and edge cases, and deployment. The flow spec has **no testing section**.
6. **Learning theory:** Feynman technique, the protégé effect and spaced repetition appear only in the PRD.

---

## 2. Conflicts that need a team decision ⚠️

| # | Topic | PRD v0.6 | Flow spec | Recommendation |
|---|---|---|---|---|
| C1 | **Frontend framework** | React + Vite SPA on Firebase Hosting | Next.js (marked [Assumption]) | **React + Vite.** The backend is entirely Firebase (Cloud Functions), so Next.js server routes add a second backend and App Hosting complexity. Both are React, so components carry over |
| C2 | **Sign-in** | Anonymous first, upgrade to Google/email later | Google sign-in required; prefill name/email/photo | **Google sign-in (spec)**, with anonymous kept only for the seeded demo path. Simpler, and gives a real identity for profile persistence |
| C3 | **Self-rating ≥ 4** | 2-question diagnostic; a learner who passes can **skip** the lesson | Shorter lesson + harder test; **nothing is ever skipped** on self-report. Open decision 14.1 suggests calibration questions | **Spec rule: never skip.** Keep the PRD's calibration questions as the "Assess" step the PS asks for (spec 14.1 option) |
| C4 | **Test format** | Learner picks *one* mode (explain-back / MCQ / talk-back) | **Both required:** Part A explain-back (voice or text) + Part B 3–5 MCQs | **Both required (spec).** Stronger evidence, and explain-back keeps the Feynman core |
| C5 | **Scoring scale & formula** | 0–1; pass = rubric score ≥ 0.7; mastery = EWMA over attempts | 0–100; `score = 0.5·explain + 0.5·mcq` **computed in code**; pass 70; mastery = latest score | **Spec formula and 0–100 scale** (easier for learners to read). Keep EWMA only for long-term mastery in the mind map/revision. Weights and threshold go in Remote Config |
| C6 | **Fail path** | 1st fail: re-teach with new analogy · 2nd: drop to the prerequisite concept · 3rd: switch modality, no hard cap | Reteach **only the weak part**, one level simpler, different interest; brief prerequisite first if traced; retest the same concept; **cap 3 attempts**, then continue flagged weak | **Spec approach** (weak-part-only remediation + cap 3). Add the PRD's modality switch on attempt 3 |
| C7 | **Retest questions** | Not specified | Open decision 14.2; recommends regenerated questions aimed at weak areas | **Regenerate, targeted at weak areas.** Identical questions can be passed from memory |
| C8 | **Concept count** | 3–12 per topic, no scope choice | Scope toggle: **single topic 1–3**, **whole chapter 4–8** | **Spec** (scope toggle and ranges) |
| C9 | **Level targeting** | Reading level from age band (grade 5/7/9/11) | **Adapted level per concept** from topic complexity (vowels → KG, quantum → grade 8, capped ~8–10), with age as the ceiling | **Spec** concept-level targeting, combined with the PRD's per-learner `levelOffset` and feedback adjustments |
| C10 | **Analogy style vs interests** | `analogyStyle` = domain (sports, cooking, …); interests added later | `interests` = domain (IPL, One Piece, Marvel); `analogyStyle` = **format** (story, play-by-play, character comparison, everyday) | **Spec split** (style = format, interests = content). Clearer, and gives better analogies |
| C11 | **Lesson shape** | Hook, metaphor, explanation, example, cited key points, 3–6 flashcards | Analogy → real explanation → analogy limits → worked example → **1–2 flashcards**, 2–4 min; generated **facts-first**, displayed analogy-first; returns `difficulty` 1–100 + `interestUsed` | **Spec structure and generation order.** Keep the PRD's citations when docs exist |
| C12 | **Docs pipeline** | Chunk + embed + Firestore vector search + per-claim citations + faithfulness verifier | **Doc digest** generated once; later calls use the digest, never the raw file. Doc upload is **P2** | **Digest for MVP (spec).** Faster and cheaper, and `gemini-3.8-flash` reads PDFs natively. Keep chunk retrieval + citations as a P2 upgrade. Verify against the digest meanwhile |
| C13 | **Data model** | Topic-centric; separate collections; cross-topic `conceptState` with `lastReviewedAt` | Session-centric: `sessions/{id}/concepts/{id}` with embedded lesson, remediations and attempts; `adaptation` on the user | **Spec structure** plus a cross-session `users/{uid}/conceptState/{conceptKey}` (needed for the blinking mind map and revision), plus language fields (§5) |
| C14 | **Speech-to-text** | ElevenLabs Speech-to-Text | Gemini transcribes the audio (Transcriber call) | **Gemini for STT** (one provider, already multimodal) with ElevenLabs as fallback. **ElevenLabs for TTS** (spec has no TTS) |
| C15 | **Thinking levels** | minimal / low / medium / high per stage | Low for generation, medium for evaluation | **Close enough.** Use spec defaults; high only for the feedback analyzer and borderline re-grades |
| C16 | **Schema-failure retry** | 2 retries → fallback | 1 retry → friendly error + retry button | **Spec (1 retry).** Faster failure is better UX in a demo |
| C17 | **Feedback placement & analyzer** | Button on **every** screen; analyzer reads the learner's own logs + **cross-profile aggregates** | Feedback at 3 points (test, lesson end, flow end) + "Report a problem" on lesson/test/eval; analyzer sees only feedback + current level | **PRD.** The team asked for a feedback button everywhere and for the analyzer to check logs across profiles. Adopt the spec's simple rating (too easy / right / too hard) and "analogy helped?" |
| C18 | **Protégé follow-ups vs "no chat interface"** | AI protégé asks up to 2 follow-up questions | Principle 4: **no chat interface** | **Render follow-ups as single question cards, not chat bubbles.** This keeps the protégé effect within the spec's principle |
| C19 | **Mind map** | Cross-topic, blinking at 7 days, revision sessions | Per-topic graph coloured red→green by mastery; no model call | **Merge.** Use the spec's colour scale + the PRD's blink/revision loop |
| C20 | **"If not 1 to 10 rate"** (whiteboard) | Interpreted as a general 1–10 self-rating when there's no history | Left out; open decision 14.5 | **Team to confirm** what the whiteboard meant |
| C21 | **"Impact & timeline"** (whiteboard) | Product impact metrics + project build timeline | Dashboard views (self-rating vs mastery, topic history) | **Probably both.** The dashboard "impact view" for learners, and the PRD keeps metrics and timeline for the team. Confirm |
| C22 | **Priorities** | Phases by hour; doc upload in P1, voice bonus | P0/P1/P2: voice, doc upload, reporting, prerequisite tracing all **P2** | **Use the spec's P0/P1/P2**, but move **Flow B (blink + revision)** and **multilingual core** into P1. Language plumbing must be in P0 (see §5) |

---

## 3. Only in the flow spec 📄 — adopt into PRD

- **15-screen inventory** with one primary action per screen (spec §11).
- **UI rules:** persistent "Concept 2 of 5 · Lesson" indicator; cards stepped one at a time; skeleton loaders with a status line; same red→green scale everywhere; no chat bubbles or decorative emoji; mobile-first, one-handed; loading/error/retry on every model screen.
- **Plan preview screen** before self-rating.
- **Self-rating colour scale** (1 red → 5 green) and per-chapter ratings for whole scope.
- **`difficulty` 1–100** on every lesson and test, **shown** to the learner and used by feedback ("this was 80/100 — too hard?").
- **MCQ distractor tags:** every wrong option tagged with its misconception, so wrong answers map to weak areas.
- **`externalPrerequisites`** (knowledge from outside the plan) in the breakdown.
- **Session summary** (rolling, compressed) in the context packet; **`buildContext()`** as the single context builder, with a per-call-type slice table.
- **Model call catalogue** (8 calls, with TopicCheck + Planner and DocCheck + Digest each combined into one call to save latency).
- **Topic complete screen** + **dashboard** (timeline, per-concept analytics, self-rating vs mastery "impact" view, weak-areas list).
- **`adaptation.effectiveInterests`**: track which interests lead to passes and prefer them.
- **Seeded pre-generated demo sessions** so the demo never depends on a live call.
- **Guardian consent question** for under-18 learners (open decision 14.7).
- **8.4 fallback:** if a lesson fails checks twice, drop the analogy and show the plain explanation.
- **8.5 test checks:** every question answerable from the lesson; rubric points appear in the lesson.

## 4. Only in the PRD ➕ — keep (missing from the flow spec)

| Area | PRD section |
|---|---|
| **Flow B: 7-day blinking mind map + revision sessions** (spaced repetition) | §6 |
| Learning-science foundation: Feynman, protégé effect, spaced repetition | §2 |
| **Multilingual + multicultural** (Hindi, English, Hinglish; localised analogies, examples, questions, ₹) | §7A |
| **Explainability:** "Why this?" from decision records, preference bar, adherence check | §7D |
| **Idempotency** on every mutation (spec only debounces buttons) | §7B.2 |
| Layered rate limiting + daily budgets (spec has a per-user limit only) | §7B.1 |
| ElevenLabs TTS (lessons read aloud) | §7C |
| Hallucination controls: faithfulness verifier, independent MCQ solver, evidence-anchored grading, borderline voting | §10 |
| Parameter governance: L0–L3 levels, register, Remote Config, tuning process | §8A |
| Cross-profile feedback analyst with bounded actions | §11A |
| Security: Secret Manager keys, App Check, threat model, XSS/CSP, upload hardening | §15a |
| **Testing strategy + ~40 edge cases**, red-team, E2E, CI gates (spec has **no** testing section) | §14 |
| Commit → push → deploy after every update; Firebase deployment | §0, §15 |
| Impact metrics with targets | §12 |
| Concrete doc limits (20 MB / 100 pages), which resolves spec open decision 14.8 | §8A.5 |

---

## 5. Multilingual must be in the core — what that means against the flow spec

The flow spec assumes English everywhere. To make language part of the core (not a translation layer added later), every spec element changes as follows:

| Spec element | Change for multilingual core |
|---|---|
| `users/{uid}` | + `uiLanguage`, `learningLanguage` (`hi` / `en` / `hinglish`), `script` (`Deva` / `Latn`), `codeMix`, `termPolicy` |
| `sessions/{id}` | + `language` snapshot at session start (a mid-session switch is a logged event, not a silent change) |
| Plan / concepts | Every concept has a **language-neutral `conceptKey`** + localised `title`/`objective`, so analytics, cross-profile feedback and the mind map work across languages |
| `docDigest` | Stored with key points in the **source language + canonical form**; lessons in Hindi can be grounded in an English textbook |
| `buildContext()` | Language and script are **mandatory slices for every call type** (spec table §6 has none) |
| All 8 model calls | Each output schema gets a required `language` field; outputs are checked against the learner's language (wrong language → regenerate) |
| LessonGenerator / Remediator | Write natively in the learning language; analogies localised (interests + region); technical terms bilingual |
| TestGenerator | MCQs, distractor tags, rubric in the learning language; rubric also kept language-neutral for scoring |
| Transcriber | Hindi / English / Hinglish auto-detect; transcript shown in the learner's script |
| Evaluator | Grades **meaning, not language** (a Hinglish answer to a Hindi lesson is never penalised); weak areas reported in the learner's language |
| FeedbackAnalyzer | Reads feedback in any of the three; aggregates by `conceptKey` across languages |
| Guardrails 8.1–8.8 | Every check prompt and red-team test runs in Hindi, English and Hinglish (Devanagari and Roman) |
| Caching | Cache key includes `learningLanguage` + `script` |
| Screens & UI rules | First screen = language picker; every string from locale files; Devanagari font; "Concept 2 of 5" localised; errors and rate-limit messages localised |
| Seeded demo sessions | Seed one session per language |
| Logs | `language` on every log record → per-language quality dashboards |

---

## 6. Proposed next step

Merge both documents into **PRD v0.7** as the single source of truth:
1. Adopt the recommendations in §2. Each one changes the PRD only after the team confirms it, especially C2, C3, C5, C12, C20 and C21.
2. Copy in the flow-spec items listed in §3.
3. Apply the multilingual-core changes in §5 to the data model, context packet and model-call schemas.
4. Mark `metafor-flow.md` as superseded by the PRD (or keep it as the UX appendix).
