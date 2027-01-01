import { fireEvent, render, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';
import { DialogProvider } from './ui';

const state = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn() }));
vi.mock('../lib/api', async (original) => ({ ...(await original<object>()), api: state }));

const { default: ConceptSettings } = await import('./ConceptSettings');

beforeAll(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

it('a failed save keeps the chosen concepts and says so beside them; opening the list reads it again', async () => {
  const concepts = ['Strategy', 'State'].map((name) => ({ id: name, name, explanation: name, status: 'accepted' }));
  const question = (conceptIds: string[], source: string | null) => ({ concepts, items: [{ key: 'poll:1', kind: 'poll', where: 'הרצאה 1', text: 'מתי?', conceptIds, source }] });
  state.get.mockResolvedValueOnce(question([], null)).mockResolvedValue(question(['Strategy'], 'ai'));
  render(
    <DialogProvider>
      <ConceptSettings courseId="c1" />
    </DialogProvider>,
  );
  fireEvent.click(await screen.findByRole('button', { name: 'שיוך שאלות' }));
  fireEvent.click(await screen.findByRole('button', { name: /שינוי המושגים/ }));
  expect(screen.queryByText('עוד לא שויכה')).toBeNull();
  const box = () => screen.getByRole('checkbox', { name: 'State' }) as HTMLInputElement;
  fireEvent.click(box());

  state.put.mockRejectedValueOnce(new TypeError('offline'));
  fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
  expect((await screen.findByRole('alert')).closest('li')).toBeTruthy();
  expect(box().checked).toBe(true);

  state.put.mockResolvedValueOnce({ ok: true });
  fireEvent.click(screen.getByRole('button', { name: 'שמירה' }));
  await vi.waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull());
  expect(state.put).toHaveBeenLastCalledWith('/courses/{id}/concept-tags', { path: { id: 'c1' }, body: { item: 'poll:1', conceptIds: ['Strategy', 'State'] } });
});
