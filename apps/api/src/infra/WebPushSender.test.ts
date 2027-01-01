import { afterEach, describe, expect, it, vi } from 'vitest';

const sendNotification = vi.hoisted(() => vi.fn());
vi.mock('web-push', async (original) => ({ ...(await original<object>()), sendNotification }));
const { WebPushError } = await import('web-push');
const { WebPushSender } = await import('./WebPushSender.js');

describe('WebPushSender', () => {
  const to = { endpoint: 'https://fcm.googleapis.com/fcm/send/secret-part', p256dh: 'p', auth: 'a' };
  const message = { title: 'קורס', body: '3 שאלות', url: '/course/c1?practice=1' };
  const sender = new WebPushSender({ publicKey: 'pub', privateKey: 'priv', subject: 'https://example.com' });
  const refused = (status: number) => new WebPushError('refused', status, {}, '', to.endpoint);
  afterEach(() => vi.restoreAllMocks());

  it('sends the message, and tells a browser that is gone from a service that is busy', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    sendNotification.mockResolvedValueOnce({});
    expect(await sender.send(to, message)).toBe('sent');
    expect(JSON.parse(sendNotification.mock.calls[0][1])).toEqual(message);
    for (const [status, outcome] of [[404, 'gone'], [410, 'gone'], [429, 'failed'], [503, 'failed']] as const) {
      sendNotification.mockRejectedValueOnce(refused(status));
      expect(await sender.send(to, message), String(status)).toBe(outcome);
    }
    sendNotification.mockRejectedValueOnce(new Error('timeout'));
    expect(await sender.send(to, message)).toBe('failed');
    // The address lets anyone send to this browser, so the log has only the service's name.
    expect(JSON.stringify(warn.mock.calls)).not.toContain('secret-part');
  });
});
