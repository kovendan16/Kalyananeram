/**
 * Counts in-flight work (API calls, page chunks being downloaded) so a top progress bar can show
 * whenever the app is waiting. Components subscribe with onLoadingChange.
 */
let active = 0;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn(active > 0));

export function startLoading() {
  active += 1;
  if (active === 1) emit();
  let done = false;
  return () => {
    if (done) return;
    done = true;
    active = Math.max(0, active - 1);
    if (active === 0) emit();
  };
}

export function onLoadingChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Wraps a promise so it counts as loading until it settles. */
export function track(promise) {
  const stop = startLoading();
  return Promise.resolve(promise).finally(stop);
}
