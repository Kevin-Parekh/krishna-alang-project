import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, join, extname } from 'node:path'
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { loadEnvFile } from 'node:process'
import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { config, notifications, validAddress } from './notifications.js'
import { seed } from './seed.js'

const base = fileURLToPath(new URL('.', import.meta.url))
if (existsSync(join(base, '.env'))) loadEnvFile(join(base, '.env'))
const data = resolve(process.env.DATA_DIR || join(base, 'data')),
  port = Number(process.env.PORT || 4180)
const host = process.env.HOST || '127.0.0.1',
  origin = process.env.PUBLIC_ORIGIN
if (
  !['localhost', '127.0.0.1'].includes(host) &&
  (!origin?.startsWith('https://') || !process.env.ADMIN_PASSWORD)
)
  throw Error('Set PUBLIC_ORIGIN (https) and ADMIN_PASSWORD for a non-local deployment behind a TLS proxy.')
const token = (n = 18) => randomBytes(n).toString('hex')
mkdirSync(join(data, 'uploads'), { recursive: true, mode: 0o700 })
const passFile = join(data, 'local-password.txt')
if (!process.env.ADMIN_PASSWORD && !existsSync(passFile)) writeFileSync(passFile, token(12), { mode: 0o600 })
const salt = randomBytes(16)
function credentials() {
  const p = process.env.ADMIN_PASSWORD || readFileSync(passFile, 'utf8').trim()
  if (p.length < 12) throw Error('Use an admin password with at least 12 characters.')
  return scryptSync(p, salt, 32)
}
const hash = credentials()
const db = new DatabaseSync(join(data, 'yard.sqlite'))
db.exec(
  'PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, body TEXT); CREATE TABLE IF NOT EXISTS requests(id TEXT PRIMARY KEY,body TEXT);',
)
db.prepare('INSERT OR IGNORE INTO state VALUES(1,?)').run(JSON.stringify({ ...seed(), rev: 1 }))
const mail = notifications(db, config(process.env))
db.exec(`CREATE TABLE IF NOT EXISTS submission_guard(
  nonce TEXT PRIMARY KEY, fingerprint TEXT, request_id TEXT, address TEXT, ip TEXT, added INTEGER
);
CREATE INDEX IF NOT EXISTS guard_time ON submission_guard(added);`)
const read = () => {
  const state = JSON.parse(db.prepare('SELECT body FROM state WHERE id=1').get().body)
  // Ignore obsolete contact channels from databases created by older versions.
  state.settings = Object.fromEntries(
    schemas.settings
      .split(' ')
      .map((k) => [k, state.settings[k]])
      .concat([['id', 'site']]),
  )
  return state
}
function save(s) {
  s.rev++
  db.prepare('UPDATE state SET body=? WHERE id=1').run(JSON.stringify(s))
}
const load = (id) => JSON.parse(db.prepare('SELECT body FROM requests WHERE id=?').get(id)?.body || 'null')
const store = (r) => db.prepare('INSERT OR REPLACE INTO requests VALUES(?,?)').run(r.id, JSON.stringify(r))
const fail = (msg, status = 400) => {
  throw Object.assign(Error(msg), { status })
}
const check = (value, msg = 'Check the required fields.', status) => value || fail(msg, status)
const str = (s, max = 240, required = false) => {
  check(
    typeof s === 'string' && s.trim().length <= max && (!required || s.trim()),
    'Missing or invalid text (limit ' + max + ' characters).',
  )
  return s.trim()
}
const integer = (n, min = 0, max = 100000000) => {
  check(Number.isSafeInteger(n) && n >= min && n <= max, 'Invalid quantity, weight or price.')
  return n
}
const today = () => new Date().toISOString().slice(0, 10)
const find = (a, id) =>
  check(
    a.find((x) => x.id === id),
    'Record unavailable. Refresh and try again.',
    404,
  )
const sessions = new Map(),
  limits = new Map()
function limit(key, n) {
  const now = Date.now(),
    b = limits.get(key)
  if (!b || b.end < now) limits.set(key, { count: 1, end: now + 600000 })
  else check(++b.count <= n, 'Too many attempts. Try again in ten minutes.', 429)
}
setInterval(() => {
  for (const [k, v] of sessions) if (v < Date.now()) sessions.delete(k)
  for (const [k, v] of limits) if (v.end < Date.now()) limits.delete(k)
}, 600000).unref()
const schemas = {
  yards: 'name plot photo details facilities safety address map',
  ships: 'name photo type country imo yard status arrival ldt expected notes',
  lots: 'name category ship photo qty price unit status condition spec details inspection document',
  posts: 'name category photo date details document',
  reviews: 'name role place quote demo lot',
  settings:
    'name contact headline intro hero second third fourth location email address about demo video logo',
  reports: 'name ship date details',
}
function edit(s, b) {
  const k = b.kind
  check(Object.hasOwn(schemas, k))
  const a = k === 'settings' ? [s.settings] : s[k],
    old = b.id ? find(a, b.id) : null
  check(k !== 'settings' || old)
  if (b.remove) {
    check(k !== 'settings' && old)
    check(
      !(
        (k === 'yards' && s.ships.some((x) => x.yard === b.id)) ||
        (k === 'ships' && [...s.lots, ...s.reports].some((x) => x.ship === b.id))
      ),
      'Move the linked vessels, lots or reports before deleting.',
    )
    if (k === 'lots')
      check(
        !db
          .prepare('SELECT body FROM requests')
          .all()
          .some((row) => {
            const r = JSON.parse(row.body)
            return (
              !['Collected', 'Cancelled', 'Closed'].includes(r.status) && r.items.some((x) => x.id === b.id)
            )
          }),
        'Resolve open requests for this lot before deleting.',
      )
    a.splice(a.indexOf(old), 1)
    save(s)
    return {}
  }
  const x = { id: old?.id || k[0].toUpperCase() + token(4).toUpperCase(), updated: today() }
  for (const field of schemas[k].split(' ')) {
    const v = b.record[field] ?? ''
    if (['qty', 'ldt', 'price'].includes(field)) {
      x[field] = integer(v, field === 'ldt' ? 1 : 0)
      continue
    }
    x[field] = str(
      v,
      ['details', 'about', 'notes', 'expected', 'spec'].includes(field) ? 5000 : 1000,
      [
        'name',
        'photo',
        'type',
        'unit',
        'status',
        'category',
        'headline',
        'hero',
        'arrival',
        'date',
        'plot',
        'email',
      ].includes(field),
    )
    if (['logo', 'hero', 'second', 'third', 'fourth', 'photo'].includes(field) && v)
      check(/^\/(media|uploads)\/[\w.-]+\.(webp|jpg)$/.test(v), 'Use a local photo.')
    if (['document', 'map', 'video'].includes(field) && v)
      check(/^https:\/\/[^\s]+$/.test(v), 'Use an HTTPS link.')
    if (['date', 'arrival', 'inspection'].includes(field) && v)
      check(/^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(Date.parse(v)), 'Invalid date.')
  }
  if (k === 'reviews') {
    check(x.quote && ['Yes', 'No'].includes(x.demo))
    if (x.lot) find(s.lots, x.lot)
  }
  if (k === 'settings') {
    check(['Yes', 'No'].includes(x.demo))
    check(validAddress(x.email), 'Enter a valid contact email.')
  }
  if (k === 'ships') {
    find(s.yards, x.yard)
    check(['Expected', 'Arrived', 'Under recycling', 'Completed'].includes(x.status))
    x.history = old?.history || []
    if (x.status !== old?.status || x.notes !== old?.notes)
      x.history.unshift({ date: today(), status: x.status, notes: x.notes })
  }
  if (k === 'lots') {
    find(s.ships, x.ship)
    check(['Expected', 'Inspection', 'Available', 'Reserved', 'Sold'].includes(x.status))
    if (x.status === 'Available')
      check(
        x.qty && x.inspection && x.inspection <= today(),
        'Available stock needs a positive quantity and completed inspection date.',
      )
    if (x.status === 'Sold') x.qty = 0
    if (old && ['ship', 'unit', 'name'].some((f) => x[f] !== old[f])) {
      check(
        !db
          .prepare('SELECT body FROM requests')
          .all()
          .some((row) => {
            const r = JSON.parse(row.body)
            return (
              !['Collected', 'Cancelled', 'Closed'].includes(r.status) && r.items.some((i) => i.id === x.id)
            )
          }),
        'Resolve open requests before changing the lot identity.',
      )
    }
  }
  if (k === 'reports') {
    find(s.ships, x.ship)
    x.secret = old?.secret || token()
  }
  if (k === 'posts') check(['Standards', 'Yard gallery', 'Market update'].includes(x.category))
  if (k === 'settings') s.settings = x
  else if (old) a[a.indexOf(old)] = x
  else a.unshift(x)
  save(s)
  return { id: x.id }
}
function reserve(s, r) {
  for (const i of r.items) {
    const l = find(s.lots, i.id)
    check(
      l.status === 'Available' && l.qty >= i.qty,
      'Stock changed for ' + l.name + '. Refresh your basket.',
      409,
    )
    l.qty -= i.qty
    if (!l.qty) l.status = 'Reserved'
    l.updated = today()
  }
  save(s)
}
const digest = (value) => createHash('sha256').update(value).digest('hex')
function createRequest(s, b, remote) {
  check(!b.homepage, 'Invalid submission.')
  check(
    !b.nonce || (typeof b.nonce === 'string' && /^[a-f0-9-]{32,64}$/i.test(b.nonce)),
    'Invalid submission key.',
  )
  const nonce = digest(b.nonce || token())

  const r = {
    id: 'KA-' + token(5).toUpperCase(),
    secret: token(),
    created: new Date().toISOString(),
    status: 'New',
    items: [],
    reply: '',
    total: 0,
  }
  for (const f of ['name', 'email', 'phone', 'company', 'type', 'message', 'destination', 'context'])
    r[f] = str(b[f] ?? '', f === 'message' ? 4000 : 240, ['name', 'email', 'type'].includes(f))
  check(validAddress(r.email), 'Enter a valid email address.')
  check(r.name.length <= 120 && /\p{L}/u.test(r.name), 'Enter your name.')
  for (const field of ['name', 'company', 'destination', 'context', 'phone', 'type'])
    check(!/[\x00-\x1f\x7f]/.test(r[field]), 'Invalid character in contact information.')
  check(!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(r.message), 'Invalid message.')
  check(
    !r.phone || (/^[+\d() .-]{7,28}$/.test(r.phone) && /^\d{7,15}$/.test(r.phone.replace(/\D/g, ''))),
    'Check your contact number.',
  )
  check((r.message.match(/https?:\/\//gi) || []).length <= 4, 'Please include at most four links.')
  check(
    b.items === undefined ||
      (Array.isArray(b.items) &&
        b.items.length <= 100 &&
        b.items.every((i) => i && typeof i.id === 'string' && Number.isSafeInteger(i.qty))),
    'Invalid basket.',
  )
  const now = Date.now(),
    tenMin = 600000
  const address = digest(r.email.toLowerCase()),
    ip = digest(remote)
  const fingerprint = digest(
    JSON.stringify([
      address,
      r.type,
      r.name,
      r.company,
      r.phone,
      r.message,
      r.destination,
      r.context,
      (b.items || []).map((i) => [i.id, i.qty]),
      b.total,
    ]),
  )
  db.prepare('DELETE FROM submission_guard WHERE added<?').run(now - 86400000)
  const prior = db.prepare('SELECT request_id,fingerprint FROM submission_guard WHERE nonce=?').get(nonce)
  if (prior) {
    check(
      prior.fingerprint === fingerprint,
      'This form was already submitted. Refresh to start a new one.',
      409,
    )
    const prev = load(prior.request_id)
    return { id: prev.id, secret: prev.secret }
  }
  check(
    !db
      .prepare('SELECT 1 FROM submission_guard WHERE fingerprint=? AND added>?')
      .get(fingerprint, now - 120000),
    'An identical request was just received. Please check your tracking link.',
    409,
  )
  const counts = db
    .prepare(
      'SELECT SUM(address=?) AS sender, SUM(ip=?) AS source, COUNT(*) AS total FROM submission_guard WHERE added>?',
    )
    .get(address, ip, now - tenMin)
  check(
    counts.sender < 5 && counts.source < 20 && counts.total < 100,
    'Too many requests. Try again in ten minutes.',
    429,
  )

  check(
    [
      'Order',
      'Quote',
      'Offer a vessel',
      'Yard visit',
      'Documentation',
      'Stock alert',
      'Enquiry',
      'Market updates',
      'Feedback',
    ].includes(r.type),
  )
  if (['Order', 'Quote'].includes(r.type)) {
    check(Array.isArray(b.items) && b.items.length && b.items.length <= 100)
    for (const i of b.items) {
      const l = find(s.lots, i.id),
        qty = integer(i.qty, 1)
      check(
        !r.items.some((x) => x.id === l.id) && l.status === 'Available' && l.qty >= qty,
        'Review the available stock for ' + l.name + '.',
        409,
      )
      r.items.push({ id: l.id, name: l.name, unit: l.unit, qty, price: l.price })
      r.total += qty * l.price
    }
    if (r.type === 'Order') {
      check(
        r.items.every((i) => i.price > 0) && r.total === b.total && r.phone,
        'Price changed or phone missing. Check your basket.',
        409,
      )
      reserve(s, r)
      r.status = 'Placed'
    } else {
      r.total = 0
      check(r.destination, 'Enter a destination for your quotation.')
    }
  } else check(r.message || ['Stock alert', 'Market updates'].includes(r.type), 'Enter a message.')
  db.prepare('INSERT INTO requests VALUES(?,?)').run(r.id, JSON.stringify(r))
  db.prepare('INSERT INTO submission_guard VALUES (?,?,?,?,?,?)').run(
    nonce,
    fingerprint,
    r.id,
    address,
    ip,
    now,
  )
  mail.enqueue(r)
  return { id: r.id, secret: r.secret }
}
function changeRequest(s, b, admin) {
  const r = check(load(str(b.id)), 'Reference unavailable.', 404)
  const next = b.status
  if (b.accept) {
    check(
      r.secret === b.secret &&
        r.status === 'Quoted' &&
        next === 'Placed' &&
        b.total === r.total &&
        b.version === r.version,
      'This offer is unavailable or changed. Refresh to review it.',
      409,
    )
    reserve(s, r)
    r.type = 'Order'
    r.accepted = true
  } else {
    check(admin, 'Sign in again.', 401)
    check(b.version === r.version, 'This request changed. Refresh the page.', 409)
    const opts =
      r.type === 'Order'
        ? {
            Placed: ['Placed', 'Confirmed', 'Cancelled'],
            Confirmed: ['Confirmed', 'Ready', 'Cancelled'],
            Ready: ['Ready', 'Collected', 'Cancelled'],
          }[r.status]
        : r.type === 'Quote'
          ? ['New', 'In review', 'Quoted', 'Closed']
          : ['New', 'In review', 'Closed']
    check(
      opts?.includes(next) && !['Collected', 'Cancelled', 'Closed'].includes(r.status),
      'Invalid transition.',
    )
    r.reply = str(b.reply || '', 4000)
    if (next === 'Quoted') r.total = integer(b.total, 1, 10000000000000)
    if (r.type === 'Order' && ['Cancelled', 'Collected'].includes(next)) {
      for (const i of r.items) {
        const l = find(s.lots, i.id)
        if (next === 'Cancelled') {
          l.qty += i.qty
          if (['Reserved', 'Sold'].includes(l.status)) l.status = 'Available'
        } else if (l.qty === 0 && l.status === 'Reserved') {
          const rest = db
            .prepare('SELECT body FROM requests')
            .all()
            .some((row) => {
              const o = JSON.parse(row.body)
              return (
                o.id !== r.id &&
                ['Placed', 'Confirmed', 'Ready'].includes(o.status) &&
                o.items.some((it) => it.id === l.id)
              )
            })
          if (!rest) l.status = 'Sold'
        }
        l.updated = today()
      }
      save(s)
    }
  }
  r.version = token(8)
  r.status = next
  r.updated = new Date().toISOString()
  store(r)
  return r
}
function api(route, b, req, res) {
  const sid = req.headers.cookie?.match(/(?:^|; )yard_session=([a-f0-9]+)/)?.[1]
  const admin = sessions.get(sid) > Date.now(),
    ip = req.socket.remoteAddress
  const cookie = (v, age) =>
    res.setHeader(
      'Set-Cookie',
      'yard_session=' +
        v +
        '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
        age +
        (origin?.startsWith('https:') ? '; Secure' : ''),
    )
  if (route === 'login') {
    limit('login' + ip, 12)
    check(timingSafeEqual(hash, scryptSync(str(b.password), salt, 32)), 'Incorrect password.', 401)
    const key = token(32)
    sessions.set(key, Date.now() + 28800000)
    cookie(key, 28800)
    return {}
  }
  if (route === 'logout') {
    sessions.delete(sid)
    cookie('', 0)
    return {}
  }
  const s = read()
  if (route === 'public') {
    delete s.reports
    return { ...s, admin }
  }
  if (route === 'request') {
    const forwarded = req.headers['x-real-ip']
    const source =
      process.env.TRUST_LOCAL_PROXY === 'yes' &&
      ['127.0.0.1', '::1'].includes(ip) &&
      typeof forwarded === 'string' &&
      isIP(forwarded)
        ? forwarded
        : ip
    limit('submit' + source, 60)
    return createRequest(s, b, source)
  }
  if (route === 'track') {
    const r = load(str(b.id))
    check(r && r.secret === b.secret, 'Invalid tracking link.', 404)
    return r
  }
  if (route === 'owner') {
    const r = check(
      s.reports.find((x) => x.secret === b.secret),
      'Invalid or expired owner link.',
      404,
    )
    return { ...r, vessel: find(s.ships, r.ship).name }
  }
  if (route === 'change') return changeRequest(s, b, admin)
  check(admin, 'Sign in to continue.', 401)
  if (route === 'dashboard')
    return {
      ...s,
      requests: db
        .prepare(
          `SELECT r.body,q.state,q.attempts,q.reason,q.due FROM requests r
          LEFT JOIN mail_queue q ON r.id=q.id ORDER BY r.rowid DESC`,
        )
        .all()
        .map(({ body, state, attempts, reason, due }) => ({
          ...JSON.parse(body),
          notification: state ? { state, attempts, reason, due } : null,
        })),
    }
  if (route === 'edit') {
    check(s.rev === b.rev, 'Records changed. Refresh before editing.', 409)
    return edit(s, b)
  }
  if (route === 'upload') {
    const buf = Buffer.from(str(b.image, 6500000), 'base64')
    check(buf.length < 4800000 && buf.readUInt16BE(0) === 65496, 'Choose a smaller JPEG photo.')
    const f = token(10) + '.jpg'
    writeFileSync(join(data, 'uploads', f), buf)
    return { path: '/uploads/' + f }
  }
  fail('Missing endpoint', 404)
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain',
}
createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  )
  res.setHeader('Cache-Control', 'no-store')
  try {
    const path = req.url.split('?')[0]
    if (path === '/api/resend-webhook') {
      check(req.method === 'POST', 'POST required.', 405)
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        check(size <= 65536, 'Event too large.', 413)
        chunks.push(chunk)
      }
      check(mail.webhook(req.headers, Buffer.concat(chunks)), 'Invalid event.', 401)
      res.writeHead(204)
      res.end()
      return
    }
    if (path.startsWith('/api/')) {
      res.setHeader('Content-Type', 'application/json')
      check(
        req.method === 'POST' && req.headers['content-type'] === 'application/json',
        'Use JSON POST.',
        405,
      )
      const allowed = origin || 'http://' + req.headers.host
      check(
        (origin || ['127.0.0.1:' + port, 'localhost:' + port].includes(req.headers.host)) &&
          (!req.headers.origin || req.headers.origin === allowed),
        'Origin mismatch.',
        403,
      )
      let size = 0,
        buffs = []
      for await (const c of req) {
        size += c.length
        check(size < (path === '/api/upload' ? 6600000 : 65536), 'File too large.', 413)
        buffs.push(c)
      }
      let body
      try {
        body = JSON.parse(Buffer.concat(buffs).toString())
        check(body && typeof body === 'object')
      } catch {
        fail('Invalid input.')
      }
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = api(path.slice(5), body, req, res)
        db.exec('COMMIT')
        res.end(JSON.stringify(result))
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    } else {
      const p = path === '/' ? '/index.html' : path
      check(/^\/(?:media\/|uploads\/)?[\w-]+\.[a-z0-9]+$/.test(p) && types[extname(p)], 'Not found', 404)
      const file = join(p.startsWith('/uploads/') ? data : join(base, 'public'), p)
      check(existsSync(file), 'Not found', 404)
      res.setHeader('Content-Type', types[extname(p)])
      if (/webp|woff2|jpg/.test(p)) res.setHeader('Cache-Control', 'public,max-age=3600')
      res.end(readFileSync(file))
    }
  } catch (e) {
    if (!e.status) console.error(e)
    res.writeHead(e.status || 500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: e.status ? e.message : 'Could not complete the request.' }))
  }
}).listen(port, host, () => {
  mail.start()
  console.log(
    'Krishna Alang Project running at ' +
      (origin || 'http://' + host + ':' + port) +
      (process.env.ADMIN_PASSWORD ? '' : '\nLocal staff password in ' + passFile),
  )
})
