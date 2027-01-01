import type { PushSubscription } from './types.js';

export interface PushMessage {
  title: string;
  body: string;
  /** Opened when the notification is tapped; a path on this site. */
  url: string;
}

/** Sends a notification to one browser. `gone` means the browser dropped the subscription, so it can be forgotten. */
export interface PushSender {
  /** Browsers need it to subscribe. */
  readonly publicKey: string;
  send(to: Pick<PushSubscription, 'endpoint' | 'p256dh' | 'auth'>, message: PushMessage): Promise<'sent' | 'gone' | 'failed'>;
}

const SERVICES = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];

/** The address comes from the student's browser and the server sends to it, so only the browsers' own push services pass. */
export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port, username } = new URL(endpoint);
  return protocol === 'https:' && port === '' && username === '' && SERVICES.some((s) => s.test(hostname));
}
