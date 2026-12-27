'use strict'
const tabs = {
  requests: 'Inbox & orders',
  ships: 'Vessels',
  lots: 'Inventory',
  yards: 'Yards',
  reviews: 'Testimonials',
  posts: 'Updates & gallery',
  reports: 'Owner reports',
  settings: 'Site settings',
}
const singular = {
  requests: 'Request',
  ships: 'Vessel',
  lots: 'Lot',
  yards: 'Yard',
  reviews: 'Testimonial',
  posts: 'Post',
  reports: 'Owner report',
  settings: 'Site settings',
}
let tab
const lists = (kind) => dash[kind].map((x) => [x.id, x.name + ' · ' + x.id])
function fields(kind, x) {
  const f = (k, t, type = 'text', req = true, attrs = '') => field(k, t, x[k] ?? '', type, req, attrs)
  const dateField = (k, t) => field(k, t, x[k] || new Date().toISOString().slice(0, 10), 'date', true)
  const photo = (k = 'photo', title = 'Photograph', optional = false) => {
    const path = x[k] || ''
    return (
      '<div class="photoedit">' +
      (path ? '<img src="' + e(path) + '" alt="Preview">' : '<img hidden alt="Preview">') +
      '<label>' +
      title +
      (optional ? '' : ' *') +
      '<input type="hidden" name="' +
      k +
      '" value="' +
      e(path) +
      '"><input type="file" accept="image/jpeg,image/webp,image/png" ' +
      (!optional && !path ? 'required' : '') +
      '></label><small>JPEG, PNG or WebP' +
      (optional ? ' · Optional' : '') +
      '</small></div>'
    )
  }
  const choice = (k, t, n) => f(k, t, [['', 'Select…'], ...lists(n)])
  if (kind === 'settings')
    return (
      f('name', 'Business name') +
      f('contact', 'Contact person') +
      f('headline', 'Homepage headline', 'area') +
      f('intro', 'Homepage introduction', 'area') +
      f('location', 'Location') +
      f('about', 'Company profile', 'area') +
      f('address', 'Office address') +
      f('email', 'Email', 'email') +
      f('video', 'Yard video HTTPS link', 'url', false) +
      photo('hero', 'Slide 1') +
      photo('second', 'Slide 2', true) +
      photo('third', 'Slide 3', true) +
      photo('fourth', 'Slide 4', true) +
      photo('logo', 'Custom logo', true) +
      f('demo', 'Show demo notices', ['Yes', 'No']) +
      '<small>Replace all sample information, photographs and prices before removing demo notices.</small>'
    )
  const name = f('name', kind === 'posts' || kind === 'reports' ? 'Title' : 'Name')
  switch (kind) {
    case 'reviews':
      return (
        name +
        f('role', 'Client role') +
        f('place', 'City') +
        f('quote', 'Client feedback', 'area') +
        f('demo', 'Is this a fictional example?', ['Yes', 'No']) +
        f('lot', 'Related lot', [['', 'No linked lot'], ...lists('lots')], false)
      )
    case 'ships':
      return (
        name +
        f('country', 'Arriving from') +
        f('type', 'Vessel type') +
        f('imo', 'IMO number', 'text', false) +
        choice('yard', 'Yard', 'yards') +
        f('status', 'Stage', states) +
        f('arrival', 'Arrival or expected date', 'date') +
        f('ldt', 'Light displacement (tonnes)', 'number', true, 'min="1"') +
        f('expected', 'Expected recoveries', 'area', false) +
        f('notes', 'Public progress update', 'area', false) +
        '<small>Changes to stage or progress are added to the public timeline. Never enter private owner information.</small>' +
        photo()
      )
    case 'lots':
      return (
        name +
        choice('ship', 'Source vessel', 'ships') +
        f('category', 'Category', 'text', true, 'list="categories"') +
        '<datalist id="categories">' +
        opts(uniq(dash.lots.map((x) => x.category))) +
        '</datalist>' +
        f('condition', 'Condition') +
        f('spec', 'Grade, model and dimensions', 'area') +
        f('details', 'Description', 'area') +
        f('status', 'Availability', stock) +
        f('qty', 'Free quantity, excluding orders', 'number', true, 'min="0"') +
        f('unit', 'Unit (kg, tonne, set…)') +
        f('price', '₹ per unit, enter 0 for quote only', 'number', true, 'min="0"') +
        f('inspection', 'Inspection date', 'date', false) +
        f('document', 'Public test sheet HTTPS link', 'url', false) +
        photo()
      )
    case 'yards':
      return (
        name +
        f('plot', 'Plot') +
        f('address', 'Location') +
        f('map', 'Directions HTTPS link', 'url', false) +
        f('details', 'Overview', 'area') +
        f('facilities', 'Infrastructure', 'area') +
        f('safety', 'Safety & environment', 'area') +
        photo()
      )
    case 'posts':
      return (
        name +
        f('category', 'Section', Object.values(categories)) +
        dateField('date', 'Publication date') +
        f('details', 'Description', 'area') +
        f('document', 'Public certificate or document HTTPS link', 'url', false) +
        photo()
      )
    case 'reports':
      return (
        name +
        choice('ship', 'Vessel', 'ships') +
        dateField('date', 'Report date') +
        f('details', 'Owner update', 'area') +
        '<small>Anyone with this private link can view the report. Delete the report to revoke access.</small>'
      )
  }
}
function dashboardRow(x) {
  const req = tab === 'requests'
  let caption = {
    reviews: x.role + ' · ' + x.place,
    ships: x.type + ' · ' + date(x.arrival),
    lots: x.category + ' · ' + x.qty + ' ' + x.unit,
    yards: x.address,
    posts: x.category + ' · ' + date(x.date),
    reports: get('ships', x.ship)?.name + ' · ' + date(x.date),
    requests: x.name + ' · ' + x.email + ' · ' + date(x.created),
  }[tab]
  return (
    '<div class="record" data-search="' +
    e([x.id, x.name, x.category, x.type, x.status, x.context, x.email, caption].join(' ').toLowerCase()) +
    '">' +
    (x.photo ? img(x) : '') +
    '<div class="grow"><strong>' +
    e(req ? x.type + ' · ' + x.id : x.name) +
    '</strong><small>' +
    e(caption) +
    '</small></div>' +
    (x.status ? status(x.status) : '') +
    (tab === 'reports'
      ? button('copy', i('Copy', 16) + ' Owner link', 'text', absolute('owner/' + x.secret))
      : '') +
    (req
      ? button('review', 'Open', 'btn outline', x.id)
      : ico('edit', 'Pencil', x.id, 'Edit ' + x.name) + ico('delete', 'Trash2', x.id, 'Delete ' + x.name)) +
    '</div>'
  )
}
function filterAdmin() {
  const q = $('#adminSearch').value.toLowerCase()
  $$('.record').forEach((row) => (row.hidden = !row.dataset.search.includes(q)))
  $('#notFound').hidden = !!$('.record:not([hidden])')
}
async function adminPage() {
  if (!db.admin)
    return (
      '<section class="narrow block"><form class="stack panel" id="login">' +
      i('Lock', 29) +
      '<h1>Staff sign in</h1><p>Manage vessels, inventory and customer requests.</p>' +
      field('password', 'Admin password', '', 'password', true, 'autocomplete="current-password"') +
      send('Sign in') +
      '</form></section>'
    )
  dash = await api('dashboard')
  tab = Object.hasOwn(tabs, sub) ? sub : 'requests'
  const inbox = dash.requests.filter((r) => ['New', 'Placed'].includes(r.status)).length
  const list = dash[tab]
  return (
    '<div class="wrap block admin"><div class="row"><h1>Yard office</h1>' +
    button('logout', i('LogOut', 17) + ' Sign out', 'text') +
    '</div><nav class="tabs">' +
    Object.entries(tabs)
      .map(([k, t]) =>
        link(
          'admin/' + k,
          t + (k === 'requests' && inbox ? ' (' + inbox + ')' : ''),
          tab === k ? 'active' : '',
        ),
      )
      .join('') +
    '</nav>' +
    (tab === 'settings'
      ? '<form id="editor" data-id="site" class="stack panel settings">' +
        fields(tab, list) +
        send('Save changes') +
        '</form>'
      : '<div class="row toolbar"><label class="search">' +
        i('Search') +
        '<input type="search" id="adminSearch" aria-label="Search records" placeholder="Search ' +
        tabs[tab].toLowerCase() +
        '"></label><div class="actions">' +
        button('refresh', i('RotateCcw', 16) + ' Refresh', 'text') +
        (tab === 'requests'
          ? ''
          : button('edit', i('Plus') + ' Add ' + singular[tab].toLowerCase(), 'btn navy')) +
        '</div></div><div class="records">' +
        list.map(dashboardRow).join('') +
        '</div><div id="notFound" ' +
        (list.length ? 'hidden' : '') +
        '>' +
        empty('No records', 'New entries will appear here.') +
        '</div>') +
    '</div>'
  )
}
function review(r) {
  const options =
    r.type === 'Order'
      ? {
          Placed: ['Placed', 'Confirmed', 'Cancelled'],
          Confirmed: ['Confirmed', 'Ready', 'Cancelled'],
          Ready: ['Ready', 'Collected', 'Cancelled'],
        }[r.status]
      : r.type === 'Quote'
        ? ['New', 'In review', 'Quoted', 'Closed']
        : ['New', 'In review', 'Closed']
  const readonly = !options || ['Collected', 'Cancelled', 'Closed'].includes(r.status)
  const url = absolute(tracked(r))
  const email =
    'mailto:' +
    encodeURIComponent(r.email) +
    '?subject=' +
    encodeURIComponent('Update for ' + r.id) +
    '&body=' +
    encodeURIComponent((r.reply || 'View your request') + '\n' + url)
  dialog(
    'Customer request',
    requestSummary(r) +
      details([
        ['Contact', r.name],
        ['Email', r.email],
        ['Phone', r.phone],
        ['Company', r.company],
        ...(r.notification
          ? [
              [
                'Staff email',
                r.notification.state + (r.notification.reason ? ' · ' + r.notification.reason : ''),
              ],
              ['Attempts', String(r.notification.attempts)],
              ...(r.notification.state === 'Retry scheduled'
                ? [['Next retry', new Date(r.notification.due).toLocaleString()]]
                : []),
            ]
          : []),
      ]) +
      '<div class="actions">' +
      button('copy', i('Copy', 16) + ' Copy link', 'text', url) +
      '<a class="text" href="' +
      e(email) +
      '">' +
      i('Mail', 16) +
      ' Draft email</a></div>' +
      (readonly
        ? '<p class="pre">' + e(r.reply) + '</p>'
        : '<form class="stack padded" data-id="' +
          r.id +
          '" id="process">' +
          field('status', 'Update status', r.status, options, true) +
          (r.type === 'Quote'
            ? '<div id="offerTotal" ' +
              (r.status === 'Quoted' ? '' : 'hidden') +
              '>' +
              field(
                'total',
                'Full offer in ₹, including agreed charges',
                r.total || '',
                'number',
                false,
                'min="1"',
              ) +
              '</div>'
            : '') +
          field('reply', 'Reply on customer tracking page', r.reply, 'area') +
          '<small>Save first, then open the request again to draft an email. Cancellation restores the reserved quantity.</small>' +
          send('Save update') +
          '</form>'),
  )
}
async function adminAction(act, v) {
  if (act === 'logout') {
    await api('logout')
    dash = null
    await render()
    return
  }
  if (act === 'refresh') {
    await render(false)
    return
  }
  const x = v ? dash[tab].find((y) => y.id === v) : {}
  if (act === 'edit')
    dialog(
      (v ? 'Edit ' : 'Add ') + singular[tab].toLowerCase(),
      '<form class="stack" id="editor" data-id="' +
        v +
        '">' +
        fields(tab, x) +
        send('Save changes') +
        '</form>',
    )
  if (act === 'delete')
    dialog(
      'Delete ' + x.name + '?',
      '<form id="delete" data-id="' +
        v +
        '"><p>This removes the record. This cannot be undone.</p>' +
        send('Delete record') +
        '</form>',
    )
  if (act === 'review') review(x)
}
async function uploadPhoto(el) {
  const file = el.files[0]
  if (!file) return
  const group = el.closest('.photoedit'),
    submit = el.form.querySelector('[type=submit]')
  const dest = group.querySelector('input[type=hidden]')
  const err = el.form.querySelector('.error')
  err.textContent = ''
  submit.disabled = true
  el.disabled = true
  try {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20000000)
      throw Error('Choose a JPEG, WebP or PNG up to 20 MB.')
    const im = await createImageBitmap(file),
      ratio = Math.min(1, 2100 / Math.max(im.width, im.height))
    const c = document.createElement('canvas')
    c.width = im.width * ratio
    c.height = im.height * ratio
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(im, 0, 0, c.width, c.height)
    im.close()
    const r = await api('upload', { image: c.toDataURL('image/jpeg', 0.88).split(',')[1] })
    dest.value = r.path
    group.querySelector('img').src = r.path
    group.querySelector('img').hidden = false
  } catch (ex) {
    err.textContent = ex.message
    el.value = ''
  } finally {
    el.disabled = false
    submit.disabled = !!el.form?.querySelector('input[type=file]:disabled')
  }
}
async function adminSubmit(f, data) {
  const id = f.dataset.id
  if (f.id === 'login') {
    await api('login', data)
    await render()
    return
  }
  if (f.id === 'process') {
    const r = dash.requests.find((x) => x.id === id)
    await api('change', { ...data, version: r.version, total: Number(data.total), id })
  } else {
    for (const k of ['qty', 'price', 'ldt']) if (k in data) data[k] = Number(data[k])
    await api('edit', { kind: tab, rev: dash.rev, id, remove: f.id === 'delete', record: data })
  }
  await render(false)
  alertUser('Changes saved')
}
