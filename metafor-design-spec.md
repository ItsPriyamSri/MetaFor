# MetaFor: Modular Design Specification

**Status:** extension of `metafor-flow.md`. That document describes the learner flow; this one describes how the system is split into modules. Where the two differ, see section 8.
**Source:** mentor feedback and the team's module sketch.

---

## 1. Design goal

The system must be modular. Each module has one responsibility and can be built, tested, and replaced on its own.

## 2. Module overview

```
                 Guardrails
                     │
              ┌──────▼──────┐        ┌──────────────┐        ┌────────────────────┐
              │ LLM MODULE  │        │ USER PROFILE │── DB   │ UPLOAD / SOURCES   │── DB / S3 bucket
              └──────┬──────┘        └──────────────┘        └────────────────────┘
                     │
        structured JSON output
                     │
              ┌──────▼──────┐
              │ LLM AS JUDGE│
              └─────────────┘

              ┌─────────────────────────────────────────┐
              │ FEEDBACK MODULE                         │
              │  test feedback · lesson feedback ·      │
              │  self-rating (1 to 5)                   │
              └─────────────────────────────────────────┘
```

| # | Module | Responsibility | Backed by |
|---|---|---|---|
| 1 | LLM module | All content generation, with guardrails attached | Model API |
| 2 | User profile module | Learner profile, read and write | Database |
| 3 | Upload / sources module | Uploaded documents and other sources; grounded, cited content | Database or S3 bucket |
| 4 | Feedback module | Test feedback, lesson feedback, self-rating | Database |
| 5 | LLM as judge | Verifies every generated output | Model API |

---

## 3. LLM module

- The single place where generation calls to the model are made.
- **Guardrails are attached to this module**, so every call passes through them. No other module calls the model directly for generation.
- Every call returns a **structured JSON response**, defined with **Pydantic** models. The response is validated against its model before it leaves the module.
- The structured output is the input to the judge (section 7).

## 4. User profile module

- Owns the learner profile and is the only module that reads or writes it.
- Connected to the database.
- Other modules ask this module for profile data; they do not query the database for it themselves.
- Receives updates from the feedback module (section 6).

## 5. Upload / sources module

- Handles documents the learner uploads and any other sources used for a topic.
- **Grounding:** generated content cites its sources, pointing to the uploaded document or to the source itself.
- **Web-searched sources** are a possible addition (not confirmed).
- **Storage:** files and source records are held in a database or an S3 bucket.

## 6. Feedback module

Collects three kinds of input:

| Input | When | Form |
|---|---|---|
| Self-rating | At the start, before learning | Learner rates themselves 1 to 5 on the topic |
| Lesson feedback | After a lesson | Learner's response to the lesson |
| Test feedback | After a test | Learner's response to the test |

**Difficulty feedback, as sketched:** content carries a difficulty rating out of 100 (for example 30/100 or 70/100). The learner can respond that it was too simple or too complex. That response is passed to the user profile module so later content is pitched differently.

## 7. LLM as judge

Every generated output is verified by a second model call.

```
Call 1: LLM module  ──>  structured JSON (Pydantic-validated)
                               │
Call 2: Judge       <──────────┘
                    ──>  verdict
```

- **Call 1** generates the content and returns it as structured JSON.
- **Call 2** receives that JSON and judges it on two criteria:
  1. **Accuracy:** is the content correct?
  2. **Relevance:** does it actually address the given topic or concept?
- The judge applies to all generated outputs.

---

## 8. Points to resolve

These follow directly from the items above and need a team decision.

1. **Pydantic implies a Python backend.** `metafor-flow.md` assumed Next.js server routes or Cloud Functions for the backend. Decide whether the LLM module and judge run as a Python service.
2. **S3 bucket versus Firebase Storage.** `metafor-flow.md` assumed Firebase Storage. Pick one store for uploads.
3. **What happens when the judge fails an output.** Not yet defined (regenerate, fall back, or block).
4. **Judge output format.** Not yet defined. A structured verdict (pass/fail per criterion plus a reason) would match Call 1.
5. **Web-searched sources.** In or out of scope.
6. **Sketch reading.** The note under the difficulty ratings was read as "this is too simple" and "profile: too simple / too complex". Confirm.
