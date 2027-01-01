import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DialogProvider } from './ui';

const state = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), del: vi.fn() }));
vi.mock('../lib/api', async (original) => ({ ...(await original<object>()), api: state }));

/** No digits: `Bidi` wraps them in an element of their own, and a search by text would miss them. */
const NAMES = ['', 'אלף', 'בית', 'גימל'];

const { default: DailyPractice, whenNext } = await import('./DailyPractice');
const { default: ConceptQuestions } = await import('./ConceptQuestions');

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event('close')); // as browsers do
  };
});
beforeEach(() => Object.values(state).forEach((f) => f.mockReset()));

describe('DailyPractice', () => {
  const question = (n: number) => ({ key: `quiz:${n}`, question: `שאלה ${NAMES[n]}`, options: ['ראשונה', 'שנייה'] });
  const show = (url = '/course/c1') => {
    const onDone = vi.fn();
    const view = render(
      <MemoryRouter initialEntries={[url]}>
        <DailyPractice courseId="c1" onDone={onDone} />
      </MemoryRouter>,
    );
    return { ...view, onDone };
  };

  it('is one line; the questions come one at a time and each is marked with an icon and words', async () => {
    state.get.mockResolvedValueOnce({ questions: [question(1), question(2)], done: 0, nextDay: null }).mockResolvedValue({ questions: [], done: 2, nextDay: null });
    state.post.mockResolvedValueOnce({ chosenIndex: 0, correct: false, correctIndex: 1, explanation: 'כי ככה' }).mockResolvedValueOnce({ chosenIndex: 0, correct: true, correctIndex: 0, explanation: '' });
    const { onDone } = show();
    expect(await screen.findByText('2 שאלות קצרות')).toBeTruthy();
    expect(screen.queryByText('שאלה אלף')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'התחלה' }));
    expect(screen.getByText('שאלה אלף')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ראשונה' }));
    expect(await screen.findByText('כי ככה')).toBeTruthy();
    expect(screen.getByText(/לא הפעם/)).toBeTruthy();
    expect(screen.getByLabelText('התשובה הנכונה').closest('button')!.textContent).toBe('שנייה');
    expect(screen.getByLabelText('לא נכון').closest('button')!.textContent).toBe('ראשונה');
    expect(screen.queryByText('שאלה בית')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'השאלה הבאה' }));
    expect(document.activeElement!.textContent).toBe('שאלה בית'); // a screen reader goes on from the new question
    fireEvent.click(screen.getByRole('button', { name: 'ראשונה' }));
    fireEvent.click(await screen.findByRole('button', { name: 'סיום' }));
    expect(screen.getByText('1 מתוך 2 נכונות.')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'סגירה' }).at(-1)!);
    expect(await screen.findByText('סיימת להיום.')).toBeTruthy();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('a failed answer can be sent again', async () => {
    state.get.mockResolvedValue({ questions: [question(1)], done: 0, nextDay: null });
    state.post.mockRejectedValueOnce(new TypeError('offline')).mockResolvedValueOnce({ chosenIndex: 0, correct: true, correctIndex: 0, explanation: '' });
    show('/course/c1?practice=1'); // the reminder's link opens the questions
    fireEvent.click(await screen.findByRole('button', { name: 'ראשונה' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ראשונה' }));
    expect(await screen.findByText('נכון.')).toBeTruthy();
  });

  it('a question that was deleted meanwhile is passed over, and a set finished on another device ends', async () => {
    const { ApiError } = await import('../lib/api');
    state.get.mockResolvedValue({ questions: [question(1), question(2), question(3)], done: 0, nextDay: null });
    state.post.mockRejectedValueOnce(new ApiError(409, 'QUESTION_GONE', 'השאלה הזאת כבר לא בתרגול')).mockRejectedValueOnce(new ApiError(409, 'PRACTICE_DONE', 'סיימת את התרגול להיום'));
    show('/course/c1?practice=1');
    fireEvent.click(await screen.findByRole('button', { name: 'ראשונה' }));
    expect(await screen.findByText('השאלה הזאת כבר לא בתרגול')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'השאלה הבאה' }));
    expect(screen.getByText('שאלה בית')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ראשונה' }));
    fireEvent.click(await screen.findByRole('button', { name: 'סיום' }));
    expect(screen.getByText('סיימת להיום.')).toBeTruthy();
    expect(screen.queryByText(/נכונות/)).toBeNull(); // nothing was answered here
  });

  it('a repeated answer shows the first choice, which is the one that counts', async () => {
    state.get.mockResolvedValue({ questions: [question(1)], done: 0, nextDay: null });
    state.post.mockResolvedValueOnce({ chosenIndex: 0, correct: false, correctIndex: 1, explanation: '' });
    show('/course/c1?practice=1');
    fireEvent.click(await screen.findByRole('button', { name: 'שנייה' }));
    expect((await screen.findByLabelText('לא נכון')).closest('button')!.textContent).toBe('ראשונה');
  });

  it('on a day with nothing due says when the next questions come', async () => {
    state.get.mockResolvedValue({ questions: [], done: 0, nextDay: '2099-01-01' });
    show('/course/c1?practice=1');
    expect(await screen.findByText(/^אין שאלות להיום. השאלות הבאות ב/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('shows nothing in a course without questions, and says when to come back', async () => {
    state.get.mockResolvedValueOnce({ questions: [], done: 0, nextDay: null });
    const { container } = show();
    await vi.waitFor(() => expect(state.get).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.textContent).toBe('');

    const now = new Date('2027-01-03T20:00:00'); // Sunday
    expect([whenNext('2027-01-04', now), whenNext('2027-01-06', now), whenNext('2027-01-20', now)]).toEqual(['מחר', 'ביום רביעי', 'ב-20.1']);
  });
});

describe('ConceptQuestions', () => {
  const draft = (n: number) => ({ question: `טיוטה ${NAMES[n]}`, options: ['כן', 'לא'], correctIndex: 1, explanation: `הסבר ${NAMES[n]}` });

  it('publishes only the ticked drafts, and after a failure keeps the one that was not published', async () => {
    state.get.mockResolvedValue([]);
    state.post.mockResolvedValueOnce({ drafts: [draft(1), draft(2), draft(3)] });
    render(
      <DialogProvider>
        <ConceptQuestions concept={{ id: 'k1', name: 'Strategy' }} onClose={() => {}} />
      </DialogProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'הצעות מה-AI' }));
    expect(await screen.findByText('הסבר אלף')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'פרסום' }) as HTMLButtonElement).disabled).toBe(true);
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[2]);

    state.post.mockResolvedValueOnce({}).mockRejectedValueOnce(new TypeError('offline'));
    fireEvent.click(screen.getByRole('button', { name: 'פרסום 2 שאלות' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('טיוטה אלף')).toBeNull();
    expect((screen.getAllByRole('checkbox') as HTMLInputElement[]).map((b) => b.checked)).toEqual([false, true]);

    state.post.mockResolvedValueOnce({});
    fireEvent.click(screen.getByRole('button', { name: 'פרסום' }));
    await vi.waitFor(() => expect(screen.queryByText('טיוטה בית')).toBeNull());
    expect(state.post.mock.calls.slice(1).map(([, o]) => o.body.question)).toEqual(['טיוטה אלף', 'טיוטה גימל', 'טיוטה גימל']);
  });
});
