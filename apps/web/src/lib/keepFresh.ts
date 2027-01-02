import { pb } from './pb';

/** A screen does not wait longer than this for the live connection before it shows what there is. */
const FIRST_LOAD_MS = 1500;
const RETRY_MS = 5000;
/** A phone that slept longer may hold a dead connection that nobody noticed yet. */
const SLEPT_MS = 10_000;

/**
 * Loads once the subscription is active, and again whenever changes may have been missed: after the live connection came
 * back, after the phone slept and when the network returns. PocketBase sends only what happens while it is connected.
 * Returns the function that stops all of it.
 */
export function keepFresh(name: string, subscribe: () => Promise<() => Promise<void>>, load: () => void): () => void {
  let stopped = false;
  let hiddenAt = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const stops: (() => Promise<void>)[] = [];
  const again = () => void (stopped || load());
  // Stopping after the connection dropped can fail; there is nothing left to clean up then.
  const keep = (stop: () => Promise<void>) => (stopped ? void stop().catch(() => undefined) : void stops.push(stop));

  const first = setTimeout(again, FIRST_LOAD_MS);
  const start = () =>
    subscribe()
      .then((stop) => {
        keep(stop);
        clearTimeout(first);
        again();
        if (!stopped) pb.realtime.subscribe('PB_CONNECT', again).then(keep, (e) => console.error(`reconnect(${name})`, e));
      })
      .catch((e) => {
        // The client tries again by itself only after a connection that once worked.
        console.error(`subscribe(${name})`, e);
        if (!stopped) retry = setTimeout(start, RETRY_MS);
      });
  void start();

  const onVisibility = () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > SLEPT_MS) again();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('online', again);
  return () => {
    stopped = true;
    clearTimeout(first);
    clearTimeout(retry);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('online', again);
    for (const stop of stops) stop().catch(() => undefined);
  };
}
