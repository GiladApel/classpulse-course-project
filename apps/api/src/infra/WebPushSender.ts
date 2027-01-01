import { sendNotification, WebPushError } from 'web-push';
import type { PushMessage, PushSender } from '../practice/PushSender.js';
import type { PushSubscription } from '../practice/types.js';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  /** A URL or mailto: that tells the push service who is sending. */
  subject: string;
}

/** A reminder is worth nothing after the lesson started. */
const TTL_SEC = 3600;

export class WebPushSender implements PushSender {
  constructor(private readonly keys: VapidKeys) {}

  get publicKey() {
    return this.keys.publicKey;
  }

  async send(to: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>, message: PushMessage) {
    try {
      await sendNotification({ endpoint: to.endpoint, keys: { p256dh: to.p256dh, auth: to.auth } }, JSON.stringify(message), { vapidDetails: this.keys, TTL: TTL_SEC, timeout: 10_000 });
      return 'sent' as const;
    } catch (e) {
      const status = e instanceof WebPushError ? e.statusCode : 0;
      if (status === 404 || status === 410) return 'gone' as const;
      console.warn(`Push to ${new URL(to.endpoint).hostname} failed:`, status || (e instanceof Error ? e.message : e));
      return 'failed' as const;
    }
  }
}
