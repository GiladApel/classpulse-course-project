import type { EventfulRepository, Repository } from '../infra/Repository.js';
import type { FeedPost, LessonFeedback, LostSignal, Poll, PollVote, PostVote } from './types.js';

export interface LostSignalRepository extends Pick<EventfulRepository<LostSignal>, 'createWithEvent'> {
  lastFor(sessionId: string, studentNumber: string): Promise<LostSignal | null>;
  listSince(sessionId: string, since: Date): Promise<LostSignal[]>;
}

export interface FeedPostRepository extends Repository<FeedPost> {
  listBySession(sessionId: string): Promise<FeedPost[]>;
  /** Atomic increment so concurrent upvotes are not lost. */
  incrementVotes(id: string): Promise<void>;
}

export interface PostVoteRepository {
  /** Throws on a duplicate (post, voterNumber). */
  create(data: Omit<PostVote, 'id'>): Promise<PostVote>;
  exists(postId: string, voterNumber: string): Promise<boolean>;
}

export interface PollRepository extends Repository<Poll> {
  findOpenBySession(sessionId: string): Promise<Poll | null>;
  listBySession(sessionId: string): Promise<Poll[]>;
  /** Which of the course's lessons had a poll that students could answer. */
  lessonsWithPoll(courseId: string, sessionIds: string[]): Promise<Set<string>>;
  listOpenExpired(now: Date): Promise<Poll[]>;
}

/** `createWithEvent` throws on a duplicate (poll, studentNumber). */
export interface PollVoteRepository extends Pick<EventfulRepository<PollVote>, 'createWithEvent'> {
  exists(pollId: string, studentNumber: string): Promise<boolean>;
  listByPoll(pollId: string): Promise<PollVote[]>;
}

export interface LessonFeedbackRepository {
  /** Throws on a duplicate (session, studentNumber). */
  create(data: Omit<LessonFeedback, 'id'>): Promise<LessonFeedback>;
  find(sessionId: string, studentNumber: string): Promise<LessonFeedback | null>;
  listBySession(sessionId: string): Promise<LessonFeedback[]>;
}
