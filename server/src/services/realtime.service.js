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

const TICKET_TTL_MS = 60 * 1000;
const HEARTBEAT_MS = 25 * 1000;
const tickets = new Map(); // ticket -> { userId, gender, exp }
const clients = new Map(); // userId -> Set<{ res, gender }>

function issueTicket(user, gender) {
  const now = Date.now();
  for (const [t, v] of tickets) if (v.exp < now) tickets.delete(t);
  const ticket = crypto.randomBytes(24).toString('base64url');
  tickets.set(ticket, { userId: String(user._id), gender, exp: now + TICKET_TTL_MS });
  return ticket;
}

function write(res, event) {
  res.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
}

/** GET /notifications/stream?ticket=… */
function stream(req, res) {
  const entry = tickets.get(String(req.query.ticket || ''));
  tickets.delete(String(req.query.ticket || ''));
  if (!entry || entry.exp < Date.now()) return res.status(401).json({ error: { code: 'BAD_TICKET', message: 'Stream ticket invalid or expired.' } });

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
