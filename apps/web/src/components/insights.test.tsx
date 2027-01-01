import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../lib/api', () => ({ api: { get: state.get }, shownStudentId: (n: string) => n }));

const { default: ClassInsights } = await import('./ClassInsights');
const { default: MyConcepts } = await import('./MyConcepts');

const concept = (name: string, level: number | null, weak = 0) => ({ id: name, name, explanation: `מה זה ${name}`, level, students: 10, weak });

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

describe('ClassInsights', () => {
  const show = (url = '/course/c1') =>
    render(
      <MemoryRouter initialEntries={[url]}>
        <ClassInsights courseId="c1" />
      </MemoryRouter>,
    );
  const body = {
    students: 10,
    proposed: 2,
    flagged: [{ studentNumber: '222222222', name: 'אבי', reasons: [{ kind: 'attendance', text: 'החסיר/ה 3 מ-4 השיעורים האחרונים' }] }],
    concepts: [concept('State', 0.9), concept('Strategy', 0.3, 7), concept('Observer', null)],
  };

  it('is one line until it is opened, and then names the students with the reasons and the weakest concept first', async () => {
    state.get.mockResolvedValueOnce(body);
    show();
    expect(await screen.findByRole('heading', { name: 'סטודנט אחד צריך תשומת לב' })).toBeTruthy();
    expect(screen.getByText(/כדאי לחזור בכיתה על/).textContent).toContain('Strategy');
    expect(screen.getByRole('link', { name: '2 מושגים חדשים מחכים לאישור' })).toBeTruthy();
    expect(screen.queryByText('אבי')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'פירוט' }));
    expect(screen.getByText('אבי')).toBeTruthy();
    expect(screen.getByText(/השיעורים האחרונים/)).toBeTruthy();
    expect([...document.querySelectorAll('summary')].map((s) => s.textContent)).toEqual(['Strategy7 מתוך 10 מתקשים', 'State90%']);
  });

  it('opens from the link on the home page', async () => {
    state.get.mockResolvedValueOnce(body);
    show('/course/c1?attention=1');
    expect(await screen.findByText('אבי')).toBeTruthy();
  });

  it('shows nothing when there is nothing to say', async () => {
    state.get.mockResolvedValueOnce({ students: 0, proposed: 0, flagged: [], concepts: [] });
    const { container } = show();
    await vi.waitFor(() => expect(state.get).toHaveBeenCalled());
    await Promise.resolve();
    expect(container.textContent).toBe('');
  });
});

describe('MyConcepts', () => {
  it('shows words and no grade, what to revise first, and leaves out what is not known yet', async () => {
    state.get.mockResolvedValueOnce([concept('State', 0.9), concept('Observer', null), concept('Strategy', 0.2), concept('Adapter', 0.5)]);
    render(<MyConcepts courseId="c1" />);
    await screen.findByText('כדאי לחזור');
    expect([...document.querySelectorAll('summary')].map((s) => s.textContent)).toEqual(['Strategyכדאי לחזור', 'Adapterבדרך', 'Stateיושב טוב']);
    expect(document.body.textContent).not.toMatch(/\d+%/);
  });
});
