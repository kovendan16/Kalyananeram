/**
 * Runs work after the HTTP response has been sent (SMS, email, push) without blocking the request.
 * On Vercel a function can be frozen once it responds, so the work is registered with waitUntil
 * to let it finish. Elsewhere (a normal Node server) the promise simply runs on.
 */
let waitUntil = null;
if (process.env.VERCEL) {
  try {
    ({ waitUntil } = require('@vercel/functions'));
  } catch {
    /* package missing: fall back to plain fire-and-forget */
  }
}

function background(work, label = 'background') {
  const p = Promise.resolve()
    .then(() => work)
    .catch((err) => console.warn(`[${label}] ${err?.message || err}`));
  if (waitUntil) waitUntil(p);
  return p;
}

module.exports = { background };
