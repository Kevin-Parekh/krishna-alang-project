import { createHmac, timingSafeEqual } from 'node:crypto'

const kinds = new Set(['Enquiry', 'Offer a vessel', 'Yard visit', 'Documentation', 'Feedback', 'Quote'])
const hour = 3600000
const delays = [30000, 120000, 600000, hour, 4 * hour]
const retryWindow = 22 * hour // Resend retains its idempotency keys for 24 hours
const states = new Map([
  ['email.delivered', 'Delivered'],
  ['email.bounced', 'Bounced'],
  ['email.failed', 'Failed'],
  ['email.suppressed', 'Suppressed'],
  ['email.complained', 'Complained'],
  ['email.delivery_delayed', 'Delayed'],
])
export function validAddress(s) {
  if (typeof s !== 'string' || s.length > 254 || s.includes('..')) return false
  const [name, domain, ...more] = s.split('@')
  if (!name || name.length > 64 || !domain || more.length || name.startsWith('.') || name.endsWith('.'))
    return false
  const parts = domain.split('.')
  return (
    /^[a-z0-9.!#$%&'*+/=?^_{}|~-]+$/i.test(name) &&
    parts.length > 1 &&
    /^[a-z]{2,63}$/i.test(parts.at(-1)) &&
    parts.every((p) => /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/i.test(p))
  )
}
export function config(env) {
  const from = env.NOTIFICATION_FROM?.trim(),
    key = env.RESEND_API_KEY?.trim()
  const to = env.NOTIFICATION_TO?.trim()
  const enabled =
    env.EMAIL_NOTIFICATIONS === 'on' &&
    validAddress(from) &&
    validAddress(to) &&
    /^re_[A-Za-z0-9_-]{10,}$/.test(key || '')
  const webhook = env.RESEND_WEBHOOK_SECRET?.trim() || ''
  const origin = env.PUBLIC_ORIGIN
  let link = ''
  try {
    const u = new URL(origin)
    if (u.origin === origin && u.protocol === 'https:') link = origin + '/#admin/requests'
  } catch {}
  return { enabled, from, key, to, webhook, link }
}

function authentic(headers, raw, secret, now) {
  const stamp = headers['svix-timestamp'],
    id = headers['svix-id']
  if (
    !/^whsec_[a-zA-Z0-9+/=_-]{20,}$/.test(secret) ||
    !id ||
    !/^\d{10}$/.test(stamp) ||
    Math.abs(now / 1000 - Number(stamp)) > 300
  )
    return false
  const expected = createHmac('sha256', Buffer.from(secret.slice(6), 'base64'))
    .update(id + '.' + stamp + '.')
    .update(raw)
    .digest()
  return (headers['svix-signature'] || '').split(' ').some((v) => {
    if (!v.startsWith('v1,')) return false
    const actual = Buffer.from(v.slice(3), 'base64')
    return actual.length === expected.length && timingSafeEqual(actual, expected)
  })
}

export function notifications(db, cfg, { transport = fetch, now = Date.now, log = console.info } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS mail_queue (
      id TEXT PRIMARY KEY, state TEXT NOT NULL, payload TEXT,
      attempts INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, started INTEGER,
      provider_id TEXT UNIQUE, reason TEXT, changed INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS mail_due ON mail_queue(state,due);
    CREATE TABLE IF NOT EXISTS mail_events(
      id TEXT, state TEXT, at INTEGER, attempt INTEGER, code TEXT
    );
    CREATE TABLE IF NOT EXISTS mail_delivery(
      provider_id TEXT PRIMARY KEY, state TEXT, at INTEGER, received INTEGER
    );
  `)
  const lookup = db.prepare('SELECT * FROM mail_queue WHERE id=?')
  function record(id) {
    const { state, changed, attempts, reason } = lookup.get(id)
    db.prepare('INSERT INTO mail_events VALUES (?,?,?,?,?)').run(id, state, changed, attempts, reason)
    log(
      JSON.stringify({
        event: 'staff-notification',
        id,
        state,
        attempts,
        reason,
        at: new Date(changed).toISOString(),
      }),
    )
  }
  function transition(id, state, reason = null, due = 0, provider = null) {
    db.prepare(
      'UPDATE mail_queue SET state=?,reason=?,changed=?,due=?,provider_id=COALESCE(?,provider_id) WHERE id=?',
    ).run(state, reason, now(), due, provider, id)
    record(id)
  }
  // Called inside the transaction that saves the request. Only a generated ID and a
  // whitelisted form category leave this system. The admin login protects all details.
  function enqueue({ id, type }) {
    if (!kinds.has(type)) return
    const body = cfg.enabled
      ? JSON.stringify({
          from: cfg.from,
          to: [cfg.to],
          subject: 'Krishna Alang Project | New ' + type.toLowerCase() + ' | ' + id,
          text: [
            'A new ' + type.toLowerCase() + ' request has been saved.',
            'Reference: ' + id,
            'Sign in to the staff portal and search Inbox & orders for this reference.',
            cfg.link,
          ]
            .filter(Boolean)
            .join('\n\n'),
        })
      : null
    const result = db
      .prepare('INSERT OR IGNORE INTO mail_queue(id,state,payload,due,changed) VALUES(?,?,?,?,?)')
      .run(id, body ? 'Queued' : 'Disabled', body, now(), now())
    if (result.changes) record(id)
  }
  function reconcile(provider) {
    const row = db.prepare('SELECT id,state FROM mail_queue WHERE provider_id=?').get(provider)
    const event = db.prepare('SELECT state FROM mail_delivery WHERE provider_id=?').get(provider)
    if (row && event && row.state !== event.state) transition(row.id, event.state)
  }
  // A callback may arrive before the send response. Store only the provider ID and state.
  function webhook(headers, raw) {
    if (!authentic(headers, raw, cfg.webhook, now())) return false
    let body
    try {
      body = JSON.parse(raw.toString())
    } catch {
      return false
    }
    const state = states.get(body?.type),
      pid = body?.data?.email_id,
      at = Date.parse(body?.created_at)
    if (!state) return true
    if (!Number.isFinite(at) || typeof pid !== 'string' || !pid || pid.length > 128) return false
    db.prepare(
      `INSERT INTO mail_delivery VALUES(?,?,?,?)
      ON CONFLICT(provider_id) DO UPDATE SET state=excluded.state,at=excluded.at,received=excluded.received
      WHERE excluded.at>=mail_delivery.at AND (mail_delivery.state='Delayed' OR excluded.state='Complained')`,
    ).run(pid, state, at, now())
    reconcile(pid)
    db.prepare('DELETE FROM mail_delivery WHERE received<?').run(now() - 7 * 24 * hour)
    return true
  }
  function retry(row, reason, after = 0) {
    const wait = delays[row.attempts - 1]
    const due = now() + Math.max(wait || 0, after)
    if (!wait || due >= row.started + retryWindow) return transition(row.id, 'Failed', reason)
    transition(row.id, 'Retry scheduled', reason, due)
  }
  let running = false
  async function tick() {
    if (!cfg.enabled || running) return
    running = true
    try {
      // Atomic lease. A crash before acknowledgement will reuse the same key and payload.
      const at = now()
      const row = db
        .prepare(
          `UPDATE mail_queue SET state='Sending',attempts=attempts+1,
        started=COALESCE(started,?),due=?,changed=?,reason=NULL WHERE id=(
          SELECT id FROM mail_queue WHERE state IN ('Queued','Retry scheduled','Sending')
          AND due<=? ORDER BY due LIMIT 1) RETURNING *`,
        )
        .get(at, at + 90000, at, at)
      if (!row) return
      if (row.attempts > delays.length + 1 || at >= row.started + retryWindow)
        return transition(row.id, 'Failed', 'retry-window-ended')
      record(row.id)
      let response, provider
      try {
        response = await transport('https://api.resend.com/emails', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
          headers: {
            Authorization: 'Bearer ' + cfg.key,
            'Content-Type': 'application/json',
            'Idempotency-Key': 'krishna-yard/' + row.id,
            'User-Agent': 'KrishnaAlang/1.0',
          },
          body: row.payload,
        })
        if (response.ok) provider = (await response.json()).id
      } catch {
        return retry(row, 'network-or-timeout')
      }
      if (response.ok) {
        if (typeof provider !== 'string' || !provider || provider.length > 128)
          return retry(row, 'missing-provider-id')
        transition(row.id, 'Accepted', null, 0, provider)
        reconcile(provider)
        return
      }
      const code = response.status,
        reason = 'http-' + code
      if ([408, 409, 425, 429].includes(code) || code >= 500) {
        const header = response.headers.get('retry-after')
        const after = header
          ? Number.isFinite(+header)
            ? Number(header) * 1000
            : Date.parse(header) - now()
          : 0
        return retry(row, reason, after || 0)
      }
      transition(row.id, 'Failed', reason)
    } finally {
      running = false
    }
  }
  function start() {
    if (!cfg.enabled) {
      log('Staff email disabled. Check EMAIL SETUP.txt for configuration.')
      return
    }
    const run = () => tick().catch(() => console.error('Staff email queue error. Check SQLite availability.'))
    setInterval(run, 2000).unref()
    run()
  }
  return { start, enqueue, tick, webhook }
}
