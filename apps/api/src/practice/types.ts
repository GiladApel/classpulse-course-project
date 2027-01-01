/** A multiple-choice question of the course's bank. Students get it without `correctIndex` and `explanation`. */
export interface QuizQuestion {
  id: string;
  courseId: string;
  conceptId: string;
  question: string;
  options: string[];
  correctIndex: number;
  /** Why the right answer is right, shown after the student answers. */
  explanation: string;
  source: 'ai' | 'lecturer';
  createdAt: Date;
}

export type QuizDraft = Pick<QuizQuestion, 'question' | 'options' | 'correctIndex' | 'explanation'>;

/** One answer in a daily set. */
export interface PracticeAnswer {
  id: string;
  courseId: string;
  studentId?: string;
  studentNumber: string;
  /** `itemKey.poll` or `itemKey.quiz`. */
  item: string;
  optionIndex: number;
  correct: boolean;
  /** The calendar day in Israel: a question is answered once a day. */
  day: string;
  answeredAt: Date;
}

/** Anything that can be practised: a question of the bank, or a closed poll with a right answer. */
export interface PracticeItem {
  key: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  conceptIds: string[];
}

/** An earlier answer of a student to one item, in a lesson or in practice. */
export interface Review {
  item: string;
  correct: boolean;
  at: Date;
}

export interface PushSubscription {
  id: string;
  userId: string;
  studentNumber: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  createdAt: Date;
  /** The last day a reminder was sent, '' if never. */
  remindedDay: string;
}
