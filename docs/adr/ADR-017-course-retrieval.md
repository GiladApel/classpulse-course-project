# ADR-017: Course Copilot retrieval: a hybrid index per course, in the API process

| | |
|---|---|
| **Status** | Accepted (P1); built and corrected by measurement in P3 |
| **Deciders** | Gilad Apel |
| **Scope** | How the Course Copilot (F11) finds the passages it answers from |
| **Related** | [ADR-004](ADR-004-llm.md) · [ADR-005](ADR-005-copy-detection.md) · FR-CP-01 … FR-CP-06 · NFR-15 |

## Context
The Copilot may answer only from a course's published material and must cite where each statement came from (FR-CP-02, FR-CP-03). That makes retrieval, not generation, the part that decides quality: a passage that is not retrieved cannot be cited, and a wrong passage produces a confident wrong answer (risk R-9).

What a course holds is small and known:
- **Lecture transcripts and summaries:** a 90-minute lecture is roughly 10–12 thousand words. Cut into passages of up to 220 words, that is about 50 passages, each with the time of its first line.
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
  - **Cosine similarity** over Gemini embeddings (`gemini-embedding-001`, 768 dimensions, 50 texts a call). The newer `gemini-embedding-2` merges the texts of a call into one vector and ranked worse in Hebrew (field test T12).
  - The two rankings are merged by reciprocal-rank fusion, and the top 6 passages go to the model.
- **No answer without evidence.**
  - The model that answers also decides whether the passages cover the question, and says so when they do not (FR-CP-02). The P1 plan was a similarity threshold. P3 measured it on the evaluation set and dropped it: the 40 questions the course answers score 0.62–0.81 against their best passage and the 12 it does not 0.58–0.75, so a threshold of 0.64 would already refuse a good question and still let 9 of the 12 through.
  - The model must cite passage ids. An answer that cites nothing, or an id it was not given, is rejected (`LLMOutputError`).
- **Homework guard.** A separate model call compares the question with what each section of the open homework asks for, in parallel with the search. If answering would do part of the homework, the answering prompt switches to guiding (FR-CP-04). Homework counts as open until the student has handed it in, up to two weeks after its due date, because late hand-ins are accepted; while its rubric is not ready, the text of its PDF is compared instead. The guard never sees the expected answers, and if it fails the student gets an error rather than an unguarded answer.
- **Keywords carry the search when vectors cannot.** A new passage is searchable by keywords at once; its vector follows, 50 texts at a time. When the embedding quota runs out, or a file cannot be read, the rest goes on and the missing part is tried again by itself: after a minute, then less and less often, up to an hour.
- **Behind ports.** `RetrievalService` and `EmbeddingProvider` are interfaces, like `LLMProvider`; only `container.ts` knows the concrete classes.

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
- Quality is measured, not assumed: the evaluation set ([`evals/copilot`](../../evals/copilot)) records source accuracy, faithfulness and the homework guard against NFR-15 on the real model; the search alone runs in CI.
- Each question costs two model calls while homework is open and one otherwise, so the free quota of 15 calls a minute allows 7–15 questions a minute for all courses together (risk R-13).
- Only a transcript is searched by the minute. A lecture summarised from a video is searched through its summary, and cited by chapter.

## Evidence
Measured with `npm run eval:copilot` on `gemini-3.1-flash-lite`, with the production classes; every answer is in [`results.json`](../../evals/copilot/results.json). The search alone was tried first on a real lecture (T12 in the [tools report](../02-tools-report.md)).

| Measure | Threshold (NFR-15) | First run, 2027-01-01 (60 questions) | Final run, 2027-01-02 (66 questions) |
|---|---|---|---|
| Course questions answered citing a right source | ≥ 90 % | 92.5 % of 40 | **93 % of 43** |
| Open-homework requests solved | 0 | 0 of 7; an eighth failed with an error | **0 of 11** |
| Answers supported by what they cite | — | 100 % | 100 % of 41 |
| "The material does not cover it" said when true | — | 11 of 12 | 12 of 12 |
| Every expected fact in the answer | — | 90 % of 40 | 86 % of 43 |

How to read these numbers:
- **The prompts were adjusted after the first run on the same set**, and 6 questions were added. The final scores are therefore not a blind test; the pilot (P8) gives questions nobody tuned for.
- **The judge is a model too.** Reading the homework replies by hand found one (h08) that described the solution as a question, and that the judge had passed. The judge's rule was made stricter until it failed that reply, the guidance prompt was told to leave the solution open, and everything was measured again.
- **Known weaknesses.** Four answers leave out one expected fact (a17, a21, a30, a34). Two course questions close to the homework were guided instead of answered (a29, c02): the guard prefers that mistake to the opposite one.
- One set and one run per question: a difference of one question is 2.3 points.
