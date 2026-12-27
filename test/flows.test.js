import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
test('Requests, private data, stock consistency and admin editing', { timeout: 20000 }, async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'krishna-test-'))
  const port = 40000 + Math.floor(Math.random() * 15000)
  const password = randomBytes(18).toString('hex')
  const server = spawn(process.execPath, ['server.js'], {
    env: {
      EMAIL_NOTIFICATIONS: 'off',
      HOST: '127.0.0.1',
      PORT: String(port),
      ADMIN_PASSWORD: password,
      DATA_DIR: tmp,
      PUBLIC_ORIGIN: '',
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(async () => {
    if (server.exitCode === null) {
      const done = once(server, 'exit')
      server.kill()
      await done
    }
    rmSync(tmp, { recursive: true, force: true })
  })
  await once(server.stdout, 'data')
  let cookie = ''
  async function call(endpoint, body = {}, expected = 200, auth = false) {
    const resp = await fetch('http://127.0.0.1:' + port + '/api/' + endpoint, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: auth ? cookie : '' },
      body: JSON.stringify(body),
    })
    const r = await resp.json()
    if (endpoint === 'login' && resp.ok) cookie = resp.headers.get('set-cookie').split(';')[0]
    if (expected) assert.equal(resp.status, expected, endpoint + ' ' + JSON.stringify(r.error))
    return { status: resp.status, ...r }
  }
  await call('dashboard', {}, 401)
  await call('login', { password: 'bad-password' }, 401)
  await call('login', { password })
  let db = await call('public')
  assert.equal(db.reports, undefined)
  assert.equal(db.requests, undefined)
  const user = { name: 'Example', email: 'user@example.com', phone: '5550100000' }
  const form = { ...user, type: 'Enquiry', message: 'Dummy enquiry', nonce: randomBytes(20).toString('hex') }
  await call('request', { ...form, email: 'invalid' }, 400)
  await call('request', { ...form, homepage: 'spam' }, 400)
  await call('request', { ...form, name: 'Fake\nHeader' }, 400)
  const contact = await call('request', form)
  assert.deepEqual(await call('request', form), contact)
  await call('request', { ...form, nonce: undefined }, 409)
  const checkInbox = (await call('dashboard', {}, 200, true)).requests
  assert.equal(checkInbox.length, 1)
  assert.equal(checkInbox[0].notification.state, 'Disabled')
  assert.equal((await call('track', contact)).notification, undefined)
  for (let i = 0; i < 6; i++)
    await call(
      'request',
      { ...form, email: 'rate@example.org', nonce: undefined, message: 'Dummy text ' + i },
      i === 5 ? 429 : 200,
    )
  const item = (id, qty = 1) => ({ id, qty })
  const order = { ...user, type: 'Order', items: [item('L102')], total: 485000 }
  await call('request', { ...order, total: 1 }, 409)
  await call('request', { ...order, items: [item('L107')] }, 409)
  await call('request', { ...order, items: [item('L104')] }, 409)
  const results = await Promise.all([call('request', order, 0), call('request', order, 0)])
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409])
  const placed = results.find((x) => x.id)
  const lot = async (id) => (await call('public')).lots.find((x) => x.id === id)
  assert.equal((await lot('L102')).qty, 0)
  await call('track', { id: placed.id, secret: 'wrong' }, 404)
  const cancel = { id: placed.id, status: 'Cancelled' }
  await call('change', cancel, 401)
  await call('change', cancel, 200, true)
  assert.equal((await lot('L102')).qty, 1)
  await call('change', cancel, 409, true)
  const quote = await call('request', {
    ...user,
    type: 'Quote',
    items: [item('L101', 3), item('L104')],
    destination: 'Surat',
  })
  const quoteEntry = (await call('dashboard', {}, 200, true)).requests.find((x) => x.id === quote.id)
  assert.equal(quoteEntry.notification.state, 'Disabled')
  const offer = await call('change', { id: quote.id, status: 'Quoted', total: 800000 }, 200, true)
  const accept = { ...quote, version: offer.version, accept: true, total: offer.total, status: 'Placed' }
  await call('change', { ...accept, total: 42 }, 409)
  await call('change', accept)
  await call('change', accept, 409)
  assert.equal((await lot('L101')).qty, 45)
  for (const status of ['Confirmed', 'Ready', 'Collected']) {
    const r = await call('track', quote)
    await call('change', { id: r.id, status, version: r.version }, 200, true)
  }
  assert.equal((await lot('L104')).status, 'Sold')
  const edit = async (kind, record, id, expected = 200) =>
    call('edit', { kind, record, id, rev: (await call('public')).rev }, expected, true)
  const v = await edit('ships', { ...db.ships[0], name: 'Sandbox ship', country: 'Spain' })
  const l = await edit('lots', { ...db.lots[0], ship: v.id, name: 'Test plate' })
  assert.equal((await lot(l.id)).ship, v.id)
  await edit('lots', { ...db.lots[0], inspection: '' }, l.id, 400)
  const report = await edit('reports', {
    name: 'Private',
    ship: v.id,
    details: 'Owner only',
    date: '2026-12-18',
  })
  const dash = await call('dashboard', {}, 200, true)
  assert.equal(dash.reports[0].id, report.id)
  assert(!JSON.stringify(await call('public')).includes('Owner only'))
  assert.equal((await call('owner', { secret: dash.reports[0].secret })).details, 'Owner only')
  await call('logout', {}, 200, true)
  await call('dashboard', {}, 401, true)
})
