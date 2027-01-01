import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), post: vi.fn() }));
vi.mock('./api', async (original) => ({ ...(await original<object>()), api }));
const { canRemind, remindersOn, turnOffReminders, turnOnReminders } = await import('./reminders');
const { signOut } = await import('../components/AppShell');
const { pb } = await import('./pb');

/** A browser's push support, with at most one subscription. */
let subscribed: boolean;
let permission: NotificationPermission;
const subscription = {
  endpoint: 'https://fcm.googleapis.com/fcm/send/x',
  toJSON: () => ({ endpoint: subscription.endpoint, keys: { p256dh: 'p', auth: 'a' } }),
  unsubscribe: vi.fn(async () => !(subscribed = false)),
};
const pushManager = { getSubscription: async () => (subscribed ? subscription : null), subscribe: vi.fn(async () => ((subscribed = true), subscription)) };

beforeEach(() => {
  vi.clearAllMocks();
  [subscribed, permission] = [false, 'granted'];
  api.put.mockResolvedValue({ ok: true });
  api.post.mockResolvedValue({ ok: true, on: true });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { get permission() { return permission; }, requestPermission: async () => permission });
  const registration = { pushManager };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { register: async () => registration, getRegistration: async () => registration, ready: Promise.resolve(registration) } });
});

describe('reminders in the browser', () => {
  it('turns on with the student’s permission, and off again', async () => {
    expect(canRemind()).toBe(true);
    expect(await remindersOn()).toBe(false);
    expect(api.post).not.toHaveBeenCalled(); // nothing to ask the server about
    expect(await turnOnReminders('key')).toBe(true);
    expect(api.put).toHaveBeenCalledWith('/reminders', { body: { endpoint: subscription.endpoint, p256dh: 'p', auth: 'a' } });
    expect(await remindersOn()).toBe(true);
    await turnOffReminders();
    expect(api.post).toHaveBeenLastCalledWith('/reminders/off', { body: { endpoint: subscription.endpoint } });
    expect(subscribed).toBe(false);
  });

  it('a refused permission subscribes nothing', async () => {
    permission = 'denied';
    expect(await turnOnReminders('key')).toBe(false);
    expect(pushManager.subscribe).not.toHaveBeenCalled();
  });

  it('is never on in the browser only: a failed save leaves no subscription', async () => {
    api.put.mockRejectedValueOnce(new TypeError('offline'));
    await expect(turnOnReminders('key')).rejects.toThrow('offline');
    expect(subscribed).toBe(false);
  });

  it('drops a subscription of the student who used this browser before', async () => {
    subscribed = true;
    api.post.mockResolvedValueOnce({ on: false });
    expect(await remindersOn()).toBe(false);
    expect(subscribed).toBe(false);
  });

  it('turns off also when the server does not answer with success', async () => {
    subscribed = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    api.post.mockRejectedValueOnce(new TypeError('offline'));
    await turnOffReminders();
    expect(subscribed).toBe(false);
  });

  it('signing out turns them off, and a network that hangs does not hold it', async () => {
    subscribed = true;
    const clear = vi.spyOn(pb.authStore, 'clear');
    await signOut();
    expect([subscribed, clear.mock.calls.length]).toEqual([false, 1]);

    subscribed = true;
    api.post.mockReturnValueOnce(new Promise(() => {}));
    vi.useFakeTimers();
    const leaving = signOut();
    await vi.advanceTimersByTimeAsync(2000);
    await leaving;
    vi.useRealTimers();
    expect([subscribed, clear.mock.calls.length]).toEqual([false, 2]);
  });
});

describe('push-sw.js', () => {
  /** Runs the real file with a fake worker scope. */
  const worker = () => {
    const on: Record<string, (e: unknown) => void> = {};
    const self = {
      addEventListener: (type: string, fn: (e: unknown) => void) => (on[type] = fn),
      registration: { showNotification: vi.fn(async () => {}) },
      clients: { matchAll: vi.fn(async () => [] as { url: string; focus: () => void }[]), openWindow: vi.fn(async () => {}) },
      location: { origin: 'https://site.test' },
    };
    new Function('self', readFileSync('public/push-sw.js', 'utf8'))(self);
    const tap = async (url: string) => {
      let done: unknown;
      on.notificationclick({ notification: { close: vi.fn(), data: { url } }, waitUntil: (p: unknown) => (done = p) });
      await done;
    };
    return { on, self, tap };
  };

  it('shows the message, and never answers the page’s requests', async () => {
    const { on, self } = worker();
    on.push({ data: { json: () => ({ title: 'קורס', body: '3 שאלות', url: '/course/c1?practice=1' }) }, waitUntil: () => {} });
    expect(self.registration.showNotification).toHaveBeenCalledWith('קורס', expect.objectContaining({ body: '3 שאלות', dir: 'rtl', data: { url: '/course/c1?practice=1' } }));
    expect(Object.keys(on).sort()).toEqual(['notificationclick', 'push']);
  });

  it('a tap opens the questions, or the window that has them, and only on this site', async () => {
    const { self, tap } = worker();
    await tap('/course/c1?practice=1');
    expect(self.clients.openWindow).toHaveBeenCalledWith('https://site.test/course/c1?practice=1');
    const focus = vi.fn();
    self.clients.matchAll.mockResolvedValueOnce([{ url: 'https://site.test/course/c1?practice=1', focus }]);
    await tap('/course/c1?practice=1');
    expect(focus).toHaveBeenCalledOnce();
    await tap('https://evil.test/x');
    expect(self.clients.openWindow).toHaveBeenCalledOnce();
  });
});
