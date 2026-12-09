/**
 * Real-time push to signed-in members over Server-Sent Events (one long-lived HTTP response per open tab).
 *
 * EventSource can't send an Authorization header, so the browser first trades its access token for a
 * one-time ticket (valid 60 s) and opens /notifications/stream?ticket=…  Tickets never appear in logs
 * for long and can't be replayed.
 *
 * Connections live in this process's memory: fine for one server. Running several API instances later
 * needs a shared channel (e.g. Redis pub/sub) so a push reaches whichever instance holds the connection.
 */
const crypto = require('crypto');
const env = require('../config/env');

const TICKET_TTL_MS = 60 * 1000;
const HEARTBEAT_MS = 25 * 1000;
const usedTickets = new Map(); // ticket -> exp (best-effort replay guard for this instance)
const clients = new Map(); // userId -> Set<{ res, gender }>

// Tickets are signed rather than stored, so any server instance (e.g. on Vercel) can accept them.
const sign = (body) => crypto.createHmac('sha256', `${env.jwt.accessSecret}:sse`).update(body).digest('base64url');

function issueTicket(user, gender) {
  const body = Buffer.from(JSON.stringify({ u: String(user._id), g: gender, e: Date.now() + TICKET_TTL_MS, n: crypto.randomBytes(9).toString('base64url') })).toString('base64url');
  return `${body}.${sign(body)}`;
}

/** Returns { userId, gender, exp } for a valid, unexpired, unused ticket, otherwise null. */
function redeemTicket(ticket) {
  const now = Date.now();
  for (const [t, exp] of usedTickets) if (exp < now) usedTickets.delete(t);
  const [body, sig] = String(ticket || '').split('.');
  if (!body || !sig) return null;
  const expected = sign(body);
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (!data.e || data.e < now || usedTickets.has(ticket)) return null;
  usedTickets.set(ticket, data.e);
  return { userId: data.u, gender: data.g, exp: data.e };
}

function write(res, event) {
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

/** GET /notifications/stream?ticket=… */
function stream(req, res) {
  const entry = redeemTicket(req.query.ticket);
  if (!entry) return res.status(401).json({ error: { code: 'BAD_TICKET', message: 'Stream ticket invalid or expired.' } });

  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  write(res, { type: 'ready' });

  const client = { res, gender: entry.gender };
  if (!clients.has(entry.userId)) clients.set(entry.userId, new Set());
  clients.get(entry.userId).add(client);
  const beat = setInterval(() => res.write(': ping\n\n'), HEARTBEAT_MS);
  req.on('close', () => {
    clearInterval(beat);
    const set = clients.get(entry.userId);
    if (set) {
      set.delete(client);
      if (!set.size) clients.delete(entry.userId);
    }
  });
  return undefined;
}

/** Sends an event to every open tab of one member. */
function push(userId, event) {
  const set = clients.get(String(userId));
  if (!set) return;
  for (const c of set) {
    try {
      write(c.res, event);
    } catch {
      /* a closing connection; its 'close' handler cleans up */
    }
  }
}

/** Sends an event to every online member of a gender (e.g. brides hear about a new groom). */
function pushToGender(gender, event, exceptUserId) {
  for (const [userId, set] of clients) {
    if (String(userId) === String(exceptUserId)) continue;
    for (const c of set) {
      if (c.gender !== gender) continue;
      try {
        write(c.res, event);
      } catch {
        /* ignore */
      }
    }
  }
}

const onlineCount = () => clients.size;

module.exports = { issueTicket, stream, push, pushToGender, onlineCount };
