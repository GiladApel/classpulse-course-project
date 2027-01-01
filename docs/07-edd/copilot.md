# EDD-Copilot

> Package `copilot/`: answers a student's question from the course's own material, with the source.
> SDD §2.13. Serves FR-CP-01 … FR-CP-06 and NFR-15. Design decision: [ADR-017](../adr/ADR-017-course-retrieval.md).

## 1. Classes

```mermaid
classDiagram
  direction LR
  class CourseCopilot {
    +ask(course, student, question, earlier) CopilotAnswer
    +weeklyTopics(courseId) WeeklyTopics
  }
  class RetrievalService {
    <<interface>>
    +search(courseId, question, limit) Passage[]
  }
  class MaterialWatcher {
    <<interface>>
    +lessonChanged(sessionId) void
  }
  class CourseLibrary {
    -indexes Map~courseId, CourseIndex~
    +sync(courseId) void
  }
  class CourseIndex {
    +search(question, vector, limit) Passage[]
    -byKeywords(question) number[]
    -byMeaning(vector) number[]
  }
  class PublishedMaterial {
    <<interface>>
    +published(courseId, filesRead) drafts, files
  }
  class CourseMaterial
  class passagesOf {
    <<module>>
    +transcript() PassageDraft[]
    +summary() PassageDraft[]
    +file() PassageDraft[]
    +practice() PassageDraft
    +poll() PassageDraft
  }
  class EmbeddingProvider {
    <<interface>>
    +embed(texts, as) number[][]
  }
  class HomeworkGuard {
    +sectionAskedFor(question, earlier, open) section or null
  }
  class CourseTutor {
    +answer(question, earlier, passages, mode) TutorAnswer
    +validate(raw, count)$ TutorAnswer
  }
  CourseCopilot --> RetrievalService
  CourseCopilot --> HomeworkGuard
  CourseCopilot --> CourseTutor
  CourseCopilot --> FeedClusterer
  CourseLibrary ..|> RetrievalService
  CourseLibrary ..|> MaterialWatcher
  CourseLibrary --> PublishedMaterial
  CourseLibrary --> EmbeddingProvider
  CourseLibrary o-- CourseIndex
  CourseMaterial ..|> PublishedMaterial
  CourseMaterial ..> passagesOf
  GeminiEmbeddings ..|> EmbeddingProvider
  MockEmbeddings ..|> EmbeddingProvider
  RecordingPipeline --> MaterialWatcher
  MaterialService --> MaterialWatcher
  PracticeService --> MaterialWatcher
  PollService --> MaterialWatcher
```

`HomeworkGuard`, `CourseTutor` and the embedding providers live in `ai/`, like every class that talks to a model. `MaterialWatcher` is an Observer: the services that publish material say that a lesson changed and know nothing else about the Copilot.

## 2. Algorithms and rules

**What is indexed.** Only what students can already see: published summaries and the uploaded transcripts behind them, files, practice questions and closed polls with their right answer.

| Material | One passage is | The source shown |
|----------|----------------|------------------|
| Transcript (VTT, SRT or `[MM:SS]` lines) | Consecutive lines, up to 220 words | Lesson and minute |
| Transcript without times | Paragraphs, up to 220 words | Lesson |
| Summary | The short version; each chapter; the concepts | Lesson, and the chapter's start |
| File | A page's text; a page longer than 220 words is split | File and page |
| Practice question, closed poll | The question, with a poll's options and right answer | Lesson |

A lecture summarised from a video has no stored transcript, so it is searched through its summary only. A page that is only a picture has no text and is skipped.

**Sync by difference.** `sync` lists what is published now, compares it with the stored passages by key and text, deletes what is gone and adds what is new. It can therefore run after any change, in any order, and again after a failure. Changes to a lesson that arrive before its sync starts share one run. A file is read once. The first question of a course since the API started also triggers a sync, which catches up with anything a restart interrupted.

**Search.** The question is ranked twice, by BM25 (k1 = 1.2, b = 0.75) and by cosine similarity; each ranking keeps its best 30, and a passage scores the sum of 1 / (60 + rank). The best 6 go to the model.
- *Hebrew tokens:* niqqud removed, final letters folded, case folded; a word of Hebrew letters also counts without its one-letter prefix (ו, ה, ב, ל, מ, ש, כ), so "בתבנית" finds "תבנית".
- *Follow-ups:* a question of up to 6 words ("and in Java?") is searched together with the question before it.

**Answering.** `HomeworkGuard` and the search run in parallel; then `CourseTutor` answers in one of two modes:

| Open homework asked for? | Passages cover it? | Outcome | The student sees |
|---|---|---|---|
| No | Yes | `answered` | The answer and its sources |
| No | No | `uncovered` | "I did not find this in the material" and a link to the forum |
| Yes | Yes | `guided` | What to revise, with sources, and a question that helps take the first step |
| Yes | No | `guided` | A fixed sentence: this is the open homework; ask about its topics |

- The guard reads what each section *asks for*, never the expected answers, so the Copilot has no solution to leak. If it returns a section id that does not exist, the question still counts as homework.
- The tutor must cite passages it was given. An answer that cites none, or another one, is an `LLMOutputError`.
- Two passages of the same minute or the same page are shown as one source.
- Questions and passages are marked as data in both prompts, so an instruction inside them is not followed.

**Limits.** 40 questions a day for a student. The lecturer's own questions are not limited and not kept.

**Weekly topics.** The questions of the last 7 days go through `FeedClusterer`, which already groups the forum. Below 3 questions no topics are shown, because the lecturer could guess who asked. The result is kept until another question arrives.

## 3. Data
`course_passages` and `copilot_questions`, and the hidden field `recordings.transcript` ([data dictionary](../04-srs.md#b-data-dictionary)). No client can read either collection. Each question also leaves an `asked` learning event, without its text ([EDD-Events](events.md)).

## 4. Sequences

**SD-CP1 · A student asks**

```mermaid
sequenceDiagram
  actor S as Student
  participant C as CourseCopilot
  participant G as HomeworkGuard
  participant L as CourseLibrary
  participant T as CourseTutor
  participant PB as PocketBase
  S->>C: POST /courses/:id/copilot (question, earlier)
  C->>PB: a member of the course? how many today?
  par
    C->>G: sections of the open homework, the question
    G-->>C: section or null
  and
    C->>L: search(question, 6)
    L-->>C: passages
  end
  C->>T: answer(question, passages, answer or guide)
  T-->>C: text and cited passages, or "not covered"
  C->>PB: the question and its event, in one batch
  C-->>S: outcome, text, sources
```

**SD-CP2 · Material is published**

```mermaid
sequenceDiagram
  participant M as MaterialService
  participant L as CourseLibrary
  participant Q as BackgroundQueue
  participant E as EmbeddingProvider
  participant PB as PocketBase
  M->>L: lessonChanged(sessionId)
  L->>Q: sync(courseId)
  Q->>PB: what is published, what is stored
  Q->>PB: delete what is gone, add what is new
  Note over L: searchable by keywords from here
  loop 50 passages at a time
    Q->>E: embed(texts)
    alt quota used up
      E-->>Q: LLMBusyError
      Q->>Q: sync again in a minute
    else
      E-->>Q: vectors
      Q->>PB: save vectors
    end
  end
```

## 5. Errors and edge cases
- **The model is overloaded or out of quota:** the student sees "the AI service is busy, try again"; nothing is stored and the question does not count.
- **The guard fails:** the same error. An answer without the guard could hand out a solution.
- **The embedding service is down:** the search goes on by keywords.
- **A course from before the Copilot:** its first question waits until the material is indexed; the next ones do not.
- **Nothing is published:** `uncovered`, without calling the tutor.
- **A question of spaces only, or longer than 500 characters:** refused before any model call.

## 6. Configuration and performance

| Item | Value |
|------|-------|
| Passage / passages per question | Up to 220 words / 6 |
| Embeddings | `gemini-embedding-001`, 768 dimensions; about 3 MB in memory for a semester |
| Model calls per question | 2 while the course has open homework, otherwise 1 |
| Free quota | 15 model calls and 100 embedded texts a minute, for the whole installation |
| `GEMINI_MODEL` | The model that guards and answers (default `gemini-3.1-flash-lite`) |

## 7. Alternatives considered
A vector database, embeddings only and sending the whole course to the model are compared in [ADR-017](../adr/ADR-017-course-retrieval.md). Two smaller choices:

| Alternative | Why not |
|-------------|---------|
| One model call that both guards and answers | The prompt would hold the homework next to the material, and the rule that protects the homework would compete with the one that says "be helpful" |
| A similarity threshold for "not covered" | Measured: it cannot separate covered from uncovered questions (ADR-017) |

## 8. Testing
- **Unit:** `copilot/copilot.test.ts` (Hebrew tokens, passages, ranking, sync by difference, work without quota, citation checks, the guard).
- **HTTP:** `app.copilot.test.ts` (members only, sources, the homework guard, follow-ups, the daily limit, the topics).
- **Integration:** `integration/copilot.int.test.ts` against the real PocketBase (publish and unpublish, files, polls, privacy).
- **E2E:** `e2e/copilot.spec.ts` (TC-091), and the panel in the calm-interface check (TC-084).
- **Evaluation:** [`evals/copilot`](../../evals/copilot): a made-up course and 60 questions, written by someone who had not seen the system. `copilot/evaluationSet.test.ts` runs the search on it in CI; `npm run eval:copilot` runs everything on the real model and writes `results.json`.
