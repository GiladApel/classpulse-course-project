import { api } from './api';

const WORKER = '/push-sw.js';

/** An iPhone has PushManager only when the site was added to the home screen. */
export const canRemind = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const current = async () => (await navigator.serviceWorker.getRegistration(WORKER))?.pushManager.getSubscription() ?? null;

export const remindersOn = async () => canRemind() && Notification.permission === 'granted' && (await current()) !== null;

/** Asks for permission and subscribes this browser. False when the student refused. */
export async function turnOnReminders(publicKey: string): Promise<boolean> {
  if ((await Notification.requestPermission()) !== 'granted') return false;
  await navigator.serviceWorker.register(WORKER);
  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription = (await pushManager.getSubscription()) ?? (await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }));
  const { endpoint, keys } = subscription.toJSON();
  await api.put('/reminders', { body: { endpoint: endpoint!, p256dh: keys!.p256dh, auth: keys!.auth } });
  return true;
}

/** Also called on signing out, so the next person on this browser does not get the reminders. */
export async function turnOffReminders(): Promise<void> {
  const subscription = canRemind() ? await current() : null;
  if (!subscription) return;
  try {
    await api.post('/reminders/off', { body: { endpoint: subscription.endpoint } });
  } finally {
    await subscription.unsubscribe();
  }
}
