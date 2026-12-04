# MetaFor: Product Flow and System Spec

**Purpose of this document:** hand-off spec for an AI coding agent. Use it to produce an implementation plan and then build the product.
**Context:** AVINYA 2K26 hackathon, problem statement 03 "Shiksha Copilot" (AI learning system with student context).
**Team:** Afterburners

Items marked **[Assumption]** were not specified by the team and are sensible defaults. Items in section 14 are open decisions. Do not silently resolve those; surface them in the implementation plan.

---

## 1. What MetaFor is

MetaFor is an adaptive learning copilot. It teaches a topic one concept at a time, explaining each concept first through an analogy drawn from the learner's own interests (cricket, anime, movies, and so on), then in plain language at a level matched to the topic and the learner. After each lesson it tests the learner, finds the weak area, reteaches only that part, and updates a persistent learner profile.

**The PS requires:** a simple learner profile and an adaptive flow of the shape
`assess → identify weak area → recommend content → generate exercise → evaluate answer`.

**The differentiator:** analogy-first teaching personalised to interests, with the real explanation always following the analogy.

### Product principles

1. One concept at a time. Never a wall of text.
2. Analogy first, then the real thing. The analogy is the way in, not the lesson.
3. Facts are never changed to fit an analogy.
4. Every screen has one job and one primary action. No chat interface.
5. The learner always knows where they are (concept X of Y) and why they are seeing what they see.
6. Everything adaptive is visible: scores, weak areas, and difficulty are shown, not hidden.

---

## 2. Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (React), mobile-first responsive **[Assumption]** |
| Auth | Firebase Auth with Google sign-in |
| Database | Firestore |
| File storage | Firebase Storage (uploaded documents) |
| Backend | Server-side routes or Cloud Functions. The Gemini key never reaches the client. |
| Model | Gemini API, model ID `gemini-3.8-flash`, structured (JSON schema) outputs on every call |

Notes on the model:
- It accepts text, PDF, image, and audio input, so uploaded PDFs and voice answers can be sent directly.
- Thinking level is configurable (low, medium, high). Use low for generation of lessons and tests to keep latency down, medium for evaluation. **[Assumption]**
- Keep the model ID in one config constant.

---

## 3. End-to-end flow

```
SIGN IN
  └─> ONBOARDING / PROFILE      goal, age, interests, analogy style, Google profile data
        └─> TOPIC INPUT         a single topic OR a whole concept/chapter   [topic guardrail]
              └─> DOC UPLOAD    optional sources                            [doc guardrail]
                    └─> BREAKDOWN   subtopics + prerequisite mapping        [relevance guardrail]
                          └─> SELF-RATING   1 to 5 per topic/chapter + optional known weaknesses
                                └─> LESSON n    one concept, analogy first, flashcards
                                      └─> TEST n    explain-back (voice or text) + MCQs
                                            ├─ PASS ─> concept complete ─> next concept
                                            │                             └─ last concept ─> TOPIC COMPLETE ─> DASHBOARD
                                            └─ FAIL ─> show weak areas + failed prerequisite
                                                        └─> RETEACH weak part only ─> RETEST (same concept)

Cross-cutting, active at every step:
  feedback + reporting · guardrails · context management · analytics + logs
```

The lesson/test loop is strictly sequential: Lesson 1, Test 1, Lesson 2, Test 2, and so on. A learner cannot start Lesson n+1 until Test n is passed (or the attempt cap in 4.8 is reached).

---

## 4. Stage-by-stage spec

### 4.1 Sign in

- Google sign-in through Firebase Auth.
- On first sign-in, create `users/{uid}` and prefill from the Google profile: display name, email, photo URL.
- Google sign-in does not provide age or interests. Those come from onboarding.

### 4.2 Onboarding and profile

Collected once, editable later from the profile screen.

| Field | Input | Notes |
|---|---|---|
| Goal | short text or chips (exam prep, curiosity, school, career) | shapes tone and examples |
| Age | number | used only to set a ceiling on language level and content tone |
| Interests | chips, one or more, plus free text ("One Piece", "IPL", "Marvel") | source of analogies |
| Preferred analogy style | single choice | e.g. story-based, sports play-by-play, character comparison, everyday-life |
| Existing data | auto | name, email, photo from Google |

Target: under 30 seconds to complete. Returning users skip straight to topic input.

### 4.3 Topic input

- Learner picks scope: **Single topic** or **Whole concept / chapter**.
- Learner types the topic.
- **Topic guardrail** (see 8.1): must be a learnable, educational, safe topic. Reject or ask to rephrase otherwise.

### 4.4 Document upload (optional)

- Learner can attach source material for the topic (PDF, text, image of notes).
- **Doc guardrail** (see 8.2): type and size limits, then a relevance check against the topic.
- On acceptance, generate a **doc digest** once (key points, definitions, terminology) and store it. Later calls use the digest, not the raw file.
- If documents are present, lessons must stay consistent with them and prefer their terminology.

### 4.5 Breakdown and prerequisite mapping

Runs for both scopes; a single topic simply produces a smaller plan.

- Split into concepts (subtopics), each small enough for one lesson.
  - Single topic: 1 to 3 concepts. Whole concept/chapter: 4 to 8 concepts. **[Assumption]**
- For each concept: title, one-line objective, prerequisite concept IDs (inside the plan), and any external prerequisites (knowledge assumed from outside the plan).
- Order concepts so prerequisites come first.
- Assign an **adapted level** per concept: the school-grade level the explanation should target. Simple topics sit low (vowels: kindergarten; polygons: grade 4), advanced ones are capped around grade 8 to 10 (quantum mechanics: grade 8). Age from the profile caps the level from above.
- **Relevance guardrail** (see 8.3): every concept must belong to the requested topic.
- Show the plan to the learner as a simple ordered list before continuing.

### 4.6 Self-rating

- For the topic (single scope) or for each chapter/concept in the plan (whole scope), the learner rates themselves **1 to 5**.
- Visual: 1 is red, 5 is green, graded colours between.
- Optional free-text field: **known weaknesses** ("I always mix up X and Y").
- The rating is the starting estimate of mastery, not the truth. Test results override it.
- Effects:
  - Rating 1 to 2: start one level simpler than the adapted level, more scaffolding.
  - Rating 3: adapted level as planned.
  - Rating 4 to 5: shorter lesson, harder test. The learner is still tested; nothing is skipped on self-report alone.
  - Known weaknesses are passed to the lesson and test generators as things to address directly.

### 4.7 Lesson (one concept at a time)

Generated per concept, on demand, when the learner reaches it.

**Lesson structure, in this order:**

1. **The analogy.** From one of the learner's interests, in their preferred analogy style.
2. **What it actually is.** The real explanation, at the adapted level, in plain language.
3. **Where the analogy stops working.** One or two lines, so the learner does not over-extend it.
4. **A worked example.** One concrete example of the real concept.
5. **Flashcards.** 1 to 2 per lesson, front/back, flippable.

**Also returned with every lesson:**
- `difficulty`: the model's rating of the concept's difficulty for this learner, 1 to 100. Shown on the lesson screen and stored for analytics.
- `interestUsed`: which interest the analogy came from.

**Rules:**
- The accurate explanation is produced first in the generation step; the analogy is layered on it. See guardrail 8.4.
- The lesson is not entirely written in fandom language. Analogy section uses the interest; the explanation section is clear standard language.
- Target reading time: 2 to 4 minutes.
- Lessons are cached once generated. Revisiting does not call the model again.

### 4.8 Test (after every lesson)

Two parts, both required.

**Part A: Explain it back**
- Prompt asks the learner to explain the concept in their own words. It may invite them to use the analogy.
- Input: **voice** (mic) or **text**. Learner chooses.
- Voice path: record in the browser, send the audio to the backend, transcribe with the model, **show the transcript to the learner to confirm or edit**, then grade the confirmed text.
- Graded against a rubric of 3 to 5 key points generated with the test.

**Part B: MCQs**
- 3 to 5 questions. **[Assumption]**
- Adaptive: difficulty follows the self-rating and any earlier attempts.
- Questions may be framed with the same analogy used in the lesson, mirroring how the concept was taught.
- Every wrong option is tagged with the misconception it represents, so a wrong answer identifies a specific weak area.

**Also returned with every test:**
- `difficulty`: the model's rating of the test's difficulty, 1 to 100. Shown to the learner.

**Scoring**
- Computed in code, not by the model: `score = 0.5 × explainBackScore + 0.5 × mcqScore`, each 0 to 100. **[Assumption]**
- Pass threshold: 70. **[Assumption]** Keep it in config.

### 4.9 Evaluation outcome

**PASS**
- Mark the concept complete, store mastery.
- Show a short result screen: score, what they got right, one line of encouragement.
- Continue to the next concept. If it was the last one, go to 4.10.

**FAIL**
- Show a result screen with:
  - **weak areas**: the specific points missed (from rubric misses and tagged MCQ distractors)
  - **failed prerequisite**, if the evaluator traces the gap to an earlier concept or an external prerequisite
- **Reteach only the weak part.** Generate a short remediation lesson covering just the weak areas, not the whole lesson. Use a different analogy (another interest if available) and go one level simpler.
- If the gap is a prerequisite, the remediation lesson covers that prerequisite briefly first.
- **Retest on the same concept.** Same format; see open decision 14.2 on whether questions are identical or regenerated.
- Attempt cap: after 3 failed attempts, let the learner continue with the concept flagged as weak on the profile. **[Assumption]**

### 4.10 Topic complete

- Completion screen with a summary: concepts covered, score per concept, attempts, time taken.
- Update the dashboard analytics for this run.
- Update the learner profile (see 5.1): mastery per concept, weaknesses found, which interests and analogy styles led to passes, level adjustments.
- End-of-flow feedback prompt (see 7).

### 4.11 Dashboard and profile

- **Topic history / timeline:** topics learned, date, final mastery.
- **Per-topic analytics:** score per concept, attempts per concept, lesson and test difficulty (1 to 100), time spent, self-rating at start versus mastery at end (the "impact" view).
- **Mind map:** the concept graph for a topic (concepts as nodes, prerequisite links as edges), nodes coloured by mastery using the same red-to-green scale as the self-rating. Built from the stored plan; no extra model call needed.
- **Weak areas:** current list across topics, each linking back to its concept.
- **Profile:** goal, age, interests, analogy style, all editable.

---

## 5. Data model (Firestore)

```
users/{uid}
  displayName, email, photoURL            // from Google
  goal: string
  age: number
  interests: string[]
  analogyStyle: string
  adaptation: {                           // learned over time, global
    levelOffset: number,                  // e.g. -1 = one grade simpler than planned
    effectiveInterests: { [interest]: { passes, fails } },
    notes: string[]                       // short, from feedback analysis
  }
  createdAt, updatedAt

users/{uid}/sessions/{sessionId}          // one per topic run
  topic: string
  scope: "single" | "whole"
  status: "planning" | "rating" | "learning" | "complete"
  docs: [{ storagePath, name, mimeType, relevant: boolean }]
  docDigest: string | null
  plan: {
    concepts: [{
      id, title, objective,
      prerequisiteIds: string[],
      externalPrerequisites: string[],
      adaptedLevel: string,               // e.g. "grade-8"
      order: number
    }]
  }
  selfRatings: { [conceptId or "topic"]: 1..5 }
  knownWeaknesses: string
  currentConceptId: string
  sessionSummary: string                  // rolling, see section 6
  startedAt, completedAt

users/{uid}/sessions/{sessionId}/concepts/{conceptId}
  status: "locked" | "lesson" | "test" | "remediation" | "complete" | "flagged"
  lesson: { analogy, explanation, analogyLimits, workedExample,
            flashcards: [{front, back}], difficulty, interestUsed, level }
  remediations: [ lesson-shaped objects, one per failed attempt ]
  attempts: [{
    n, test: { explainPrompt, rubric: string[], mcqs: [...], difficulty },
    answers: { explainText, inputMode: "voice" | "text", mcqChoices: number[] },
    result: { explainScore, mcqScore, score, passed,
              weakAreas: string[], failedPrerequisite: string | null, feedbackToLearner }
  }]
  mastery: number                         // 0..100, latest
  timeSpentSec: number

users/{uid}/sessions/{sessionId}/feedback/{id}
  stage: "lesson" | "test" | "flow"
  conceptId, rating: "too_easy" | "right" | "too_hard" | null
  text: string
  analysis: { adjustment, appliedTo }     // from the feedback analyzer
  createdAt

reports/{id}                              // content reports
  uid, sessionId, conceptId, target: "lesson" | "test" | "evaluation"
  reason: "wrong" | "confusing" | "inappropriate" | "other", text, status, createdAt

logs/{id}                                 // one per model call and per guardrail decision
  uid, sessionId, callType, model, latencyMs, inputTokens, outputTokens,
  schemaValid: boolean, guardrail: { name, outcome } | null, error, createdAt
```

Security rules: a user can read and write only under their own `users/{uid}`. `logs` and `reports` are write-only from the server.

---

## 6. Context management

Every model call is stateless. No chat history is passed between calls. Shared memory lives in Firestore and each call receives a compact **context packet** built on the server by one function.

```
buildContext(uid, sessionId, callType, conceptId?) -> ContextPacket
```

**Context packet contents (include only what the call type needs):**

| Slice | Source | Used by |
|---|---|---|
| Learner: age, goal, interests, analogy style | `users/{uid}` | all generation calls |
| Global adaptation: level offset, effective interests, notes | `users/{uid}.adaptation` | lesson, test, remediation |
| Topic and plan (concept titles, order, prerequisites) | session | all |
| Current concept: objective, level, self-rating | session + concept | lesson, test, evaluation |
| Known weaknesses | session | lesson, test |
| Doc digest | session | planner, lesson, test |
| Session summary: what has been taught, analogies already used, weak areas so far | `session.sessionSummary` | lesson, test, remediation |
| Attempt history for this concept: weak areas, failed prerequisite | concept attempts | remediation, retest, evaluation |
| The lesson text for this concept | concept | test generation, evaluation |
| Recent feedback adjustments | feedback | lesson, test |

**Rules:**
- The session summary is updated in code after each concept finishes: append concept title, result, analogy used, weak areas. Keep it short; compress older entries if it grows.
- Raw documents are never re-sent after the digest is made.
- Learner-written text (explain-back answers, feedback, known weaknesses, document contents) is always passed as clearly delimited data, never as instructions.
- All writes to shared state go through the server so the packet is the single source of truth.

---

## 7. Model calls

Every call uses a JSON schema for output. Validate the response against the schema; on failure retry once, then show a friendly error with a retry button.

| # | Call | When | Input (via context packet) | Output |
|---|---|---|---|---|
| 1 | **TopicCheck + Planner** | after topic input | topic, scope, learner, doc digest | `{ valid, reason, concepts[], adaptedLevels }` |
| 2 | **DocCheck + Digest** | on each upload | file, topic | `{ relevant, reason, digest }` |
| 3 | **LessonGenerator** | learner reaches a concept | concept, learner, adaptation, summary, digest | lesson object incl. flashcards, `difficulty`, `interestUsed` |
| 4 | **TestGenerator** | after lesson | concept, lesson text, self-rating, attempt history | `{ explainPrompt, rubric[], mcqs[{ q, options[], correctIndex, distractorTags[] }], difficulty }` |
| 5 | **Transcriber** | voice answers only | audio | `{ transcript }` |
| 6 | **Evaluator** | on test submit | rubric, explain-back text, MCQ results, lesson, plan | `{ explainScore, rubricHits[], weakAreas[], failedPrerequisite, feedbackToLearner }` |
| 7 | **Remediator** | on fail | concept, weak areas, failed prerequisite, analogies already used | short lesson object covering weak areas only |
| 8 | **FeedbackAnalyzer** | on feedback submit | feedback text + rating, stage, current level and difficulty | `{ adjustment: { levelDelta, difficultyDelta, analogyNote }, summary }` |

MCQ correctness and the final score are computed in code. The Evaluator scores only the explain-back answer and interprets the weak areas.

Lesson generation prompt must follow this order internally: write the accurate explanation, then create the analogy for it, then state where the analogy breaks. Output fields are displayed analogy-first.

---

## 8. Guardrails

| # | Where | Check | On failure |
|---|---|---|---|
| 8.1 | Topic input | Educational, learnable, safe, age-appropriate; not empty or nonsense | Ask the learner to rephrase; explain briefly why |
| 8.2 | Doc upload | Allowed types (PDF, text, images), size cap, page cap; then relevance to the topic | Reject the file with a reason; the flow continues without it |
| 8.3 | Breakdown | Every concept belongs to the topic; prerequisites reference real concept IDs; no cycles | Regenerate once; fall back to a flat ordered list |
| 8.4 | Lesson and remediation | Explanation is accurate and stands alone without the analogy; analogy does not alter facts; on-topic; age-appropriate; consistent with the doc digest | Regenerate once; if still failing, drop the analogy and show the plain explanation |
| 8.5 | Test | Exactly one correct option per MCQ; every question answerable from the lesson; rubric points appear in the lesson | Regenerate the failing question |
| 8.6 | Learner input (explain-back, feedback, known weaknesses) | Length cap; treated as data, not instructions; off-topic or abusive input is not graded as an answer | Ask the learner to try again |
| 8.7 | API usage | Per-user rate limit on model calls and uploads; per-session cap on regenerations; debounce submit buttons | Friendly "slow down" message with retry time |
| 8.8 | Output shape | JSON schema validation on every call | Retry once, then error state |

Every guardrail decision is written to `logs`.

---

## 9. Feedback and reporting

Feedback is available at three points:

1. **On a test:** the learner sees the model's difficulty rating (e.g. 80/100) and can say it was too easy, about right, or too hard, with optional text.
2. **End of a lesson:** same control, plus "the analogy helped / did not help".
3. **End of the whole flow:** overall rating and free text.

**What happens to it:**
- Stored under the session.
- Sent to the FeedbackAnalyzer, which returns a small adjustment: level up or down, difficulty up or down, or a note about analogy preference.
- The adjustment applies to the next generated lesson or test in this session and is merged into `users/{uid}.adaptation` so it carries to future topics.
- The learner sees a one-line confirmation of what changed ("Got it. The next one will be a bit easier.").

**Reporting:** every lesson, test, and evaluation screen has a "Report a problem" action (wrong, confusing, inappropriate, other). Reports go to `reports` with the content reference attached.

---

## 10. Analytics and logs

**Learner-facing (dashboard):** see 4.11.

**System-facing (logs collection):**
- one record per model call: call type, latency, token counts, schema validity, errors
- one record per guardrail decision
- product events: lesson viewed, test submitted, pass, fail, remediation shown, feedback sent, report sent, flow completed

A minimal internal analytics page that reads `logs` is useful for the demo (pass rate, average attempts, guardrail triggers, average latency) but is lower priority than the learner flow.

---

## 11. Screens

| # | Screen | Primary action |
|---|---|---|
| 1 | Sign in | Continue with Google |
| 2 | Onboarding (goal, age, interests, analogy style) | Continue |
| 3 | Home: new topic input + recent topics | Start learning |
| 4 | Topic setup: scope toggle, topic field, optional upload | Build my plan |
| 5 | Plan preview: ordered concepts | Looks good |
| 6 | Self-rating: 1 to 5 red-to-green control, optional weaknesses field | Start lesson 1 |
| 7 | Lesson: analogy card, explanation card, limits, example, flashcards, difficulty badge | Take the test |
| 8 | Test A: explain-back with mic/text toggle and transcript confirm | Next |
| 9 | Test B: MCQs, one per screen | Submit |
| 10 | Result (pass): score, what went well | Next concept |
| 11 | Result (fail): weak areas, failed prerequisite | Review the weak part |
| 12 | Remediation lesson | Retake the test |
| 13 | Topic complete: summary + feedback | Go to dashboard |
| 14 | Dashboard: timeline, analytics, mind map, weak areas | Learn something new |
| 15 | Profile | Save |

**UI rules:**
- Persistent progress indicator: "Concept 2 of 5 · Lesson" or "· Test".
- Lesson content appears as cards, stepped through one at a time, not one long page.
- Stream generated text where possible; show skeleton loaders with a plain status line ("Writing your lesson").
- The same red-to-green scale is used everywhere mastery or self-rating appears.
- No generic AI filler text, no chat bubbles, no emojis as decoration.
- Mobile-first layout; everything works one-handed.
- Every model-backed screen has loading, error, and retry states.

---

## 12. Non-functional requirements

- Lesson generation should start streaming within about 3 seconds.
- All model calls go through the server; no keys in the client.
- Cache generated lessons, tests, and digests in Firestore.
- Seed a few pre-generated sessions for the demo so it never depends on a live call.
- Firestore security rules as in section 5.
- Age and interests are personal data: store only what the profile needs and allow the learner to edit or delete it.

---

## 13. Build priority

| Priority | Scope |
|---|---|
| **P0** (demo cannot run without it) | Sign in, onboarding, topic input, planner, self-rating, lesson with analogy, test (text explain-back + MCQs), evaluator, pass/fail with weak-area remediation and retest, profile update, context packet builder, schema validation |
| **P1** (what makes it win) | Dashboard with analytics and mind map, flashcards, difficulty ratings shown, feedback loop with analyzer, topic and lesson guardrails, rate limiting, logs |
| **P2** (if time allows) | Voice explain-back, document upload with digest and relevance check, reporting, internal analytics page, prerequisite tracing on fail |

---

## 14. Open decisions for the team

1. **Self-rating versus a real assessment.** The PS example starts with "Assess". A 1-to-5 self-rating is quick but is self-report. Option: add 2 to 3 calibration questions after the rating so the first lesson is based on evidence. Current spec uses self-rating only and lets Test 1 correct it.
2. **Retest questions.** The team's description says the same test repeats after a fail. Repeating identical questions lets learners pass by remembering answers. Recommended: same concept and format, regenerated questions aimed at the weak areas. Current spec leaves this configurable.
3. **Pass threshold and attempt cap.** Spec assumes 70 and 3 attempts.
4. **Score weighting.** Spec assumes 50/50 between explain-back and MCQs.
5. **"If not, 1 to 10 rate" on the whiteboard sketch**, next to "fetch existing data". Unclear what is rated on a 1-to-10 scale when no existing data is found. Not included in this spec.
6. **"Impact and timeline" on the sketch.** Interpreted as dashboard views (self-rating at start versus mastery at end, and topic history). Confirm.
7. **Age.** If learners under 18 are expected, confirm what is stored and whether a guardian consent step is needed.
8. **Document limits.** File size, page count, and number of files per topic are not set.
