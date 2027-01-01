/** web-push ships no types; only what WebPushSender uses. */
declare module 'web-push' {
  export class WebPushError extends Error {
    statusCode: number;
  }
  export function sendNotification(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: { vapidDetails: { subject: string; publicKey: string; privateKey: string }; TTL: number; timeout: number },
  ): Promise<unknown>;
}
