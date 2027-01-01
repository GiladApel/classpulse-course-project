import { api } from './api';

const WORKER = '/push-sw.js';

/** An iPhone has PushManager only when the site was added to the home screen. */
export const canRemind = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const current = async () => (await navigator.serviceWorker.getRegistration(WORKER))?.pushManager.getSubscription() ?? null;

/**
 * Whether this browser reminds the signed-in student; the server knows whose the subscription is. One that belongs to
 * somebody else (they left without signing out), or that the server does not have, is dropped.
 */
export async function remindersOn(): Promise<boolean> {
  const subscription = canRemind() && Notification.permission === 'granted' ? await current() : null;
  if (!subscription) return false;
  const { on } = await api.post('/reminders/status', { body: { endpoint: subscription.endpoint } });
  if (!on) await subscription.unsubscribe();
  return on;
}

/** Asks for permission and subscribes this browser. False when the student refused. */
export async function turnOnReminders(publicKey: string): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await navigator.serviceWorker.register(WORKER);
  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription = (await pushManager.getSubscription()) ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
  const { endpoint, keys } = subscription.toJSON();
  try {
    await api.put('/reminders', { body: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth } });
  } catch (e) {
    await subscription.unsubscribe();
    throw e;
  }
  return true;
}

/** Also called on signing out, so the next person on this browser does not get the reminders. */
export async function turnOffReminders(): Promise<void> {
  const subscription = canRemind() ? await current() : null;
  if (!subscription) return;
  // When the server does not hear it, the push service tells it at the next reminder that this browser is gone.
  const told = api.post('/reminders/off', { body: { endpoint: subscription.endpoint } }).catch((e) => console.error('reminders', e));
  await subscription.unsubscribe();
  await told;
}
