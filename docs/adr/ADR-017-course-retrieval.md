# ADR-017: Course Copilot retrieval: a hybrid index per course, in the API process

| | |
|---|---|
| **Status** | Accepted (P1); thresholds verified by the evaluation set in P3 |
| **Deciders** | Gilad Apel |
| **Scope** | How the Course Copilot (F11) finds the passages it answers from |
| **Related** | [ADR-004](ADR-004-llm.md) · [ADR-005](ADR-005-copy-detection.md) · FR-CP-01 … FR-CP-06 · NFR-15 |

## Context
The Copilot may answer only from a course's published material and must cite where each statement came from (FR-CP-02, FR-CP-03). That makes retrieval, not generation, the part that decides quality: a passage that is not retrieved cannot be cited, and a wrong passage produces a confident wrong answer (risk R-9).

What a course holds is small and known:
- **Lecture transcripts and summaries:** a 90-minute lecture is roughly 10–12 thousand words. Cut into passages of about 250 words, that is 40–50 passages, each with its start time (chapter times are MM:SS since T3).
- **Slides and materials:** one passage per slide or page.
- **Practice questions and closed polls:** one passage each.

A full semester is about 1,000 passages. With 768-dimension vectors in 32-bit floats, that is about 3 MB per course.

The text is Hebrew with English terms. Plain keyword search is weak on Hebrew, because prefixes attach to words (ו, ה, ב, ל, מ, ש, כ). Embeddings alone miss exact terms, such as a class name or "0/1 knapsack".

## Decision
- **One index per course, held in the API process and built from PocketBase.**
  - Passages are stored in a `course_passages` collection, with their source (lesson and MM:SS, or file and page), their text and their vector.
  - The in-memory index is rebuilt from that collection at start-up and updated when material is published or removed (FR-CP-05), on the existing `BackgroundQueue`.
- **Hybrid ranking.**
  - **BM25** over lightly normalised Hebrew: niqqud removed, final letters folded, and one leading prefix letter stripped as a second token.
  - **Cosine similarity** over Gemini embeddings. One request per passage: in v1 development a request with several items came back as one merged vector. P3 repeats that check as a field test before relying on it.
  - The two rankings are merged by reciprocal-rank fusion, and the top 6 passages go to the model.
- **No answer without evidence.**
  - If the best passage scores below a threshold, the Copilot answers that the material does not cover the question (FR-CP-02).
  - The model must cite passage ids. An answer that cites an id it was not given is rejected (`LLMOutputError`).
- **Homework guard first.** Before retrieval, the question is compared with the hidden guide of every open assignment (`HomeworkGuideGenerator` output). A close match switches the prompt to guiding mode (FR-CP-04).
- **Behind a port.** `RetrievalService` is an interface, like `LLMProvider`. Tests use an in-memory fake, and only `container.ts` knows the concrete class.

## Options considered
| Option | Fits 1 GB shared server | Hebrew exact terms | Citations per passage | Work |
|---|---|---|---|---|
| **Hybrid in-process index** | Yes (about 3 MB per course) | BM25 catches them | Yes | One class and a collection |
| Embeddings only | Yes | Misses class names and symbols | Yes | Less |
| A vector database service (Qdrant, pgvector) | Another container, 200 MB or more | Depends | Yes | A new service to run and back up |
| Send the whole course to the model (long context) | Yes | Yes | Weak: citations drift in long contexts; cost on every question | Little code, high quota use (R-13) |

## Consequences
- The API stays one process with no new service; the index must be rebuilt after a restart (seconds for one course).
- A single-instance API is already a rule (`KeyedLock`), so an in-process index adds no new limit.
- Quality is measured, not assumed: the P3 evaluation set records source accuracy, faithfulness and the homework-guard refusal rate against NFR-15, on the mock in CI and on the real model.

## Evidence
To be recorded in P3: the evaluation set and its scores in the AI evaluation report (D-13), and a field test in the [tools report](../02-tools-report.md) on a real course (the demo course "אלגוריתמים 1").
