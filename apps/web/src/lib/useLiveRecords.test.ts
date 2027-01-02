import { act, renderHook, waitFor } from '@testing-library/react';
import { ClientResponseError, type RecordModel } from 'pocketbase';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Handler = (e: { action: string; record: RecordModel }) => void;
const state = vi.hoisted(() => ({ handler: null as Handler | null, list: vi.fn(), unsubscribe: vi.fn(), subscribed: null as Promise<unknown> | null, reconnected: null as (() => void) | null }));

vi.mock('./pb', () => ({
  pb: {
    realtime: {
      subscribe: (_topic: string, h: () => void) => {
        state.reconnected = h;
        return Promise.resolve(() => Promise.resolve());
      },
    },
    collection: () => ({
      subscribe: (_topic: string, h: Handler) => {
        state.handler = h;
        return (state.subscribed ?? Promise.resolve()).then(() => state.unsubscribe);
      },
      getFullList: state.list,
    }),
  },
}));

const { useLiveList } = await import('./useLiveRecords');
const rec = (id: string, text = id) => ({ id, text }) as unknown as RecordModel;

beforeEach(() => {
  state.list.mockReset();
  state.unsubscribe.mockReset().mockResolvedValue(undefined);
  state.subscribed = null;
  state.reconnected = null;
});
afterEach(() => vi.useRealTimers());

const hide = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('useLiveList', () => {
  it('is loading until the first list arrives, so the screen never shows a false "empty"', async () => {
    let resolve!: (v: RecordModel[]) => void;
    state.list.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useLiveList('posts', ''));
    expect(result.current.loading).toBe(true);
    expect(result.current.items).toEqual([]);
    await act(async () => resolve([rec('a')]));
    expect(result.current.loading).toBe(false);
    expect(result.current.items.map((r) => r.id)).toEqual(['a']);
  });

  it('keeps a live event that arrived while the list was loading', async () => {
    let resolve!: (v: RecordModel[]) => void;
    state.list.mockReturnValue(new Promise((r) => (resolve = r)));
    const { result } = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(state.list).toHaveBeenCalled());
    act(() => state.handler!({ action: 'create', record: rec('b') }));
    act(() => state.handler!({ action: 'delete', record: rec('c') }));
    await act(async () => resolve([rec('a'), rec('b', 'old copy'), rec('c')]));
    expect(result.current.items.map((r) => r.id).sort()).toEqual(['a', 'b']);
    expect(result.current.items.find((r) => r.id === 'b')).toMatchObject({ text: 'b' });
  });

  it('applies updates and deletes from realtime', async () => {
    state.list.mockResolvedValue([rec('a'), rec('b')]);
    const { result } = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(result.current.loading).toBe(false));
    act(() => state.handler!({ action: 'update', record: rec('a', 'edited') }));
    act(() => state.handler!({ action: 'delete', record: rec('b') }));
    expect(result.current.items).toEqual([rec('a', 'edited')]);
  });

  it('reports a failed load and loads again on retry', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    state.list.mockRejectedValueOnce(new ClientResponseError({ status: 0 })).mockResolvedValueOnce([rec('a')]);
    const { result } = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(result.current.error).toMatch('אין חיבור'));
    act(() => result.current.retry());
    await waitFor(() => expect(result.current.items).toHaveLength(1));
    expect(result.current.error).toBe('');
  });

  it('does not treat a request cancelled by a newer one as an error', async () => {
    state.list.mockRejectedValue(new ClientResponseError({ isAbort: true }));
    const { result } = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBe('');
  });

  it('loads nothing while disabled and unsubscribes on unmount', async () => {
    state.list.mockResolvedValue([]);
    const off = renderHook(() => useLiveList('posts', '', '', false));
    expect(off.result.current.loading).toBe(false);
    expect(state.list).not.toHaveBeenCalled();
    const on = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(on.result.current.loading).toBe(false));
    on.unmount();
    await waitFor(() => expect(state.unsubscribe).toHaveBeenCalled());
  });

  it('loads only after the subscription is active, so a change in between is not missed', async () => {
    let connect!: () => void;
    state.subscribed = new Promise<void>((r) => (connect = r));
    state.list.mockResolvedValue([rec('a')]);
    const { result } = renderHook(() => useLiveList('posts', ''));
    await act(async () => {});
    expect(state.list).not.toHaveBeenCalled();
    await act(async () => connect());
    expect(result.current.items).toEqual([rec('a')]);
    expect(state.list).toHaveBeenCalledTimes(1);
  });

  it('does not keep the screen waiting for a slow connection, and loads again when it is there', async () => {
    vi.useFakeTimers();
    let connect!: () => void;
    state.subscribed = new Promise<void>((r) => (connect = r));
    state.list.mockResolvedValueOnce([rec('a')]).mockResolvedValueOnce([rec('a'), rec('b')]);
    const { result } = renderHook(() => useLiveList('posts', ''));
    await act(() => vi.advanceTimersByTimeAsync(1500));
    expect(result.current.items).toEqual([rec('a')]);
    await act(async () => connect());
    expect(result.current.items).toEqual([rec('a'), rec('b')]);
  });

  it('catches up after the connection came back, also on what was deleted', async () => {
    state.list.mockResolvedValueOnce([rec('a'), rec('b')]).mockResolvedValueOnce([rec('b', 'edited'), rec('c')]);
    const { result } = renderHook(() => useLiveList('posts', ''));
    await waitFor(() => expect(result.current.items).toHaveLength(2));
    await act(async () => state.reconnected!());
    expect(result.current.items).toEqual([rec('b', 'edited'), rec('c')]);
  });

  it('catches up after a long sleep but not after a glance at another tab, and keeps the list when that fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    state.list.mockResolvedValueOnce([rec('a')]).mockResolvedValueOnce([rec('a'), rec('b')]).mockRejectedValueOnce(new ClientResponseError({ status: 0 }));
    const { result } = renderHook(() => useLiveList('posts', ''));
    await act(() => vi.advanceTimersByTimeAsync(0));
    const away = async (ms: number) => {
      hide(true);
      await vi.advanceTimersByTimeAsync(ms);
      await act(async () => hide(false));
    };
    await away(3000);
    expect(state.list).toHaveBeenCalledTimes(1);
    await away(60_000);
    expect(result.current.items).toHaveLength(2);
    await away(60_000);
    expect(state.list).toHaveBeenCalledTimes(3);
    expect(result.current).toMatchObject({ items: [rec('a'), rec('b')], error: '' });
  });

  it('tries again when the first connection fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.useFakeTimers();
    state.subscribed = Promise.reject(new Error('offline'));
    state.list.mockResolvedValue([rec('a')]);
    renderHook(() => useLiveList('posts', ''));
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(state.list).toHaveBeenCalledTimes(1);
    state.subscribed = null;
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(state.list).toHaveBeenCalledTimes(2);
    expect(state.reconnected).not.toBeNull();
  });
});
