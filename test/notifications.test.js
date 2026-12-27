import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { randomBytes, createHmac } from 'node:crypto'
import { config, notifications, validAddress } from '../notifications.js'
const key = 're_' + randomBytes(14).toString('hex')
const signing = randomBytes(32)
const settings = {
  EMAIL_NOTIFICATIONS: 'on',
  NOTIFICATION_FROM: 'alerts@demo.example',
  NOTIFICATION_TO: 'contact@example.org',
  RESEND_API_KEY: key,
  RESEND_WEBHOOK_SECRET: 'whsec_' + signing.toString('base64'),
  PUBLIC_ORIGIN: 'https://yard.example',
}
const sample = {
  id: 'KA-AAA0000001',
  type: 'Enquiry',
  name: 'Fake Buyer',
  message: 'Never export this',
  email: 'sample@somewhere.example',
  secret: 'test-only',
}
function fixture(t, transport, env = settings) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const logs = []
  let time = Date.now()
  const opts = { transport, now: () => time, log: (s) => logs.push(s) }
  const restart = () => notifications(db, config(env), opts)
  const queue = restart()
  const row = () => db.prepare('SELECT * FROM mail_queue').get()
  const event = (type, seconds = 0) => {
    const raw = Buffer.from(
      JSON.stringify({
        type: 'email.' + type,
        data: { email_id: 'demo-1' },
        created_at: new Date(time).toISOString(),
      }),
    )
    const stamp = String(Math.floor(time / 1000) + seconds)
    const signature = createHmac('sha256', signing)
      .update('msg_test.' + stamp + '.')
      .update(raw)
      .digest('base64')
    return [{ 'svix-id': 'msg_test', 'svix-timestamp': stamp, 'svix-signature': 'v1,' + signature }, raw]
  }
  return { queue, db, logs, row, restart, event, advance: (n) => (time += n) }
}
test('disabled or invalid configuration never contacts the provider', async (t) => {
  for (const env of [
    {},
    { ...settings, NOTIFICATION_TO: 'invalid-recipient' },
    { ...settings, RESEND_API_KEY: '' },
    { ...settings, NOTIFICATION_FROM: 'x\n@example.org' },
  ]) {
    const f = fixture(t, () => assert.fail('No calls expected'), env)
    f.queue.enqueue(sample)
    await f.queue.tick()
    assert.equal(f.row().state, 'Disabled')
    assert.equal(f.row().attempts, 0)
  }
  for (const s of ['x@y', 'not..valid@example.org', 'a@.example.org', 'x@a.b\r\nBcc:bad@example.org'])
    assert(!validAddress(s))
})
test('rollback, duplicates, throttling, safe payload, restart, authenticated callbacks', async (t) => {
  const calls = []
  const f = fixture(t, async (url, opts) => {
    calls.push({ url, opts })
    if (calls.length === 1) return new Response('', { status: 429, headers: { 'Retry-After': '60' } })
    return Response.json({ id: 'demo-1' })
  })
  f.db.exec('BEGIN')
  f.queue.enqueue(sample)
  f.db.exec('ROLLBACK')
  assert.equal(f.row(), undefined)
  f.queue.enqueue({ ...sample, type: 'Order' })
  assert.equal(f.row(), undefined)
  f.queue.enqueue(sample)
  f.queue.enqueue(sample)
  await Promise.all([f.queue.tick(), f.queue.tick()])
  assert.equal(f.row().state, 'Retry scheduled')
  f.advance(31000)
  await f.queue.tick()
  assert.equal(calls.length, 1)
  f.advance(30000)
  await f.restart().tick()
  assert.equal(f.row().state, 'Accepted')
  assert.equal(calls.length, 2)
  assert.equal(calls[0].url, 'https://api.resend.com/emails')
  assert.equal(calls[0].opts.body, calls[1].opts.body)
  assert.equal(calls[0].opts.headers['Idempotency-Key'], calls[1].opts.headers['Idempotency-Key'])
  const payload = JSON.parse(calls[0].opts.body)
  assert.deepEqual(payload.to, ['contact@example.org'])
  assert.match(payload.text, /#admin\/requests/)
  for (const x of [sample.name, sample.message, sample.email, sample.secret, key]) {
    assert(!calls[0].opts.body.includes(x))
    assert(!f.logs.join('').includes(x))
  }
  const [headers, raw] = f.event('delivered')
  assert(!f.queue.webhook(headers, Buffer.from(raw + ' ')))
  assert(!f.queue.webhook(...f.event('delivered', -600)))
  assert(f.queue.webhook(headers, raw))
  const count = f.logs.length
  assert(f.queue.webhook(headers, raw))
  assert.equal(count, f.logs.length)
  assert.equal(f.row().state, 'Delivered')
  await f.queue.tick()
  assert.equal(calls.length, 2)
})
test('permanent rejection is logged without provider content and not retried', async (t) => {
  const f = fixture(t, async () => new Response('sensitive provider details', { status: 403 }))
  f.queue.enqueue({ ...sample, type: 'Quote' })
  await f.queue.tick()
  f.advance(7200000)
  await f.queue.tick()
  assert.equal(f.row().state, 'Failed')
  assert.equal(f.row().attempts, 1)
  assert(!f.logs.join('').includes('sensitive provider'))
})
test('timeout followed by a long outage is held outside the safe retry window', async (t) => {
  const f = fixture(t, async () => {
    throw Error('network outage')
  })
  f.queue.enqueue(sample)
  await f.queue.tick()
  f.advance(24 * 3600000)
  await f.restart().tick()
  assert.equal(f.row().reason, 'retry-window-ended')
})
test('an authenticated early bounce is reconciled and never retried', async (t) => {
  const f = fixture(t, async () => Response.json({ id: 'demo-1' }))
  f.queue.enqueue(sample)
  assert(f.queue.webhook(...f.event('bounced')))
  await f.queue.tick()
  assert.equal(f.row().state, 'Bounced')
})
