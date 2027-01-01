export type ConceptStatus = 'proposed' | 'accepted' | 'removed';

/** An idea the course teaches. The AI proposes it from a lecture summary; only an accepted one is measured. */
export interface Concept {
  id: string;
  courseId: string;
  /** The term as first proposed, normalised (`conceptKey`). It stays when the concept is renamed, so it is never proposed twice. */
  key: string;
  name: string;
  explanation: string;
  status: ConceptStatus;
  /** The first lesson whose summary taught it. */
  sessionId?: string;
}

export type TagSource = 'ai' | 'lecturer';

/** Which concepts one item (a poll, a practice question or a homework section) exercises. */
export interface ConceptTag {
  id: string;
  courseId: string;
  /** `itemKey`: one tag per item. */
  item: string;
  conceptIds: string[];
  source: TagSource;
  /** Of the item's text: an item that changed is tagged again. */
  textHash: string;
  /** The concepts that were on the list when the AI chose; a concept accepted later makes it choose again. */
  offered: string[];
}

export type ItemKind = 'poll' | 'practice' | 'homework';

/** Something a student answers, before it is tagged. */
export interface TaggableItem {
  key: string;
  kind: ItemKind;
  /** Where it appears: the lesson's or the homework's title. */
  where: string;
  text: string;
  /** The chance of a right answer without knowing. */
  guess: number;
}

export const itemKey = {
  poll: (id: string) => `poll:${id}`,
  practice: (id: string) => `practice:${id}`,
  quiz: (id: string) => `quiz:${id}`,
  section: (assignmentId: string, sectionId: string) => `homework:${assignmentId}:${sectionId}`,
};

/** One marked answer, as the learner model sees it. */
export interface Answer {
  at: Date;
  conceptIds: string[];
  correct: boolean;
  /** The chance of a right answer without knowing. */
  guess: number;
}

export interface Mastery {
  /** 0–1: the probability that the student knows the concept. */
  level: number;
  answers: number;
}

export type SignalKind = 'attendance' | 'concept' | 'homework';

/** One reason a student may need attention, as a sentence for the lecturer. */
export interface RiskReason {
  kind: SignalKind;
  text: string;
}
