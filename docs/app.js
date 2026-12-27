'use strict'
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)]
const app = $('#app'),
  modal = $('#modal')
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches,
  lastSlide = 0
let db,
  S,
  view,
  sub,
  detail,
  slide = 0,
  dash,
  seq = 0,
  filters = {},
  toastTimer
let cart = JSON.parse(null || '{}')
const e = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const i = (n, size = 19) =>
  '<svg width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  icons[n] +
  '</svg>'
const num = (n) => Number(n).toLocaleString('en-IN'),
  money = (n) => '₹' + num(n)
const date = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : 'To be confirmed'
const get = (kind, id) => db[kind].find((x) => x.id === id)
const link = (hash, label, cl = '') => '<a class="' + cl + '" href="#' + hash + '">' + label + '</a>'
const ext = (href, label, cl = 'text') =>
  '<a class="' +
  cl +
  '" target="_blank" rel="noopener" href="' +
  e(href) +
  '">' +
  label +
  i('ArrowUpRight', 16) +
  '</a>'
const button = (action, label, cl = 'btn', val = '', title = '') =>
  '<button type="button" class="' +
  cl +
  '" data-act="' +
  action +
  '" data-v="' +
  e(val) +
  '" ' +
  (title ? 'aria-label="' + e(title) + '" title="' + e(title) + '"' : '') +
  '>' +
  label +
  '</button>'
const ico = (a, n, v, title) => button(a, i(n), 'icon', v, title)
const img = (x, cl = '') =>
  '<img class="' + cl + '" loading="lazy" src="' + e(x.photo) + '" alt="' + e(x.name) + '">'
const opts = (a, v) =>
  a
    .map((o) => {
      const [id, label] = Array.isArray(o) ? o : [o, o]
      return '<option value="' + e(id) + '" ' + (id === v ? 'selected' : '') + '>' + e(label) + '</option>'
    })
    .join('')
function field(k, label, v = '', type = 'text', required = false, extra = '') {
  let attr = ' name="' + k + '" ' + (required ? 'required ' : '') + extra
  return (
    '<label>' +
    e(label) +
    (required ? ' *' : '') +
    (Array.isArray(type)
      ? '<select' + attr + '>' + opts(type, v) + '</select>'
      : type === 'area'
        ? '<textarea rows="4"' + attr + '>' + e(v) + '</textarea>'
        : '<input type="' + type + '" value="' + e(v) + '"' + attr + '>') +
    '</label>'
  )
}
const status = (t) =>
  '<span class="status ' +
  ({
    Available: 'green',
    Arrived: 'green',
    Completed: 'gray',
    Expected: 'blue',
    'Under recycling': 'orange',
    Sold: 'gray',
    Reserved: 'orange',
    Inspection: 'blue',
    Collected: 'green',
    Confirmed: 'green',
    Cancelled: 'gray',
    Ready: 'green',
  }[t] || 'blue') +
  '">' +
  e(t) +
  '</span>'
const meta = (icon, label) => '<span class="meta">' + i(icon, 16) + e(label) + '</span>'
const empty = (title, msg, cta = '') =>
  '<div class="empty">' + i('Anchor', 32) + '<h3>' + e(title) + '</h3><p>' + e(msg) + '</p>' + cta + '</div>'
const section = (title, to, text) =>
  '<div class="row heading"><h2>' +
  e(title) +
  '</h2>' +
  (to ? link(to, e(text) + i('ArrowRight', 18), 'text') : '') +
  '</div>'
const page = (title, desc = '', action = '') =>
  '<div class="pagehead"><div class="wrap row"><div><h1>' +
  e(title) +
  '</h1>' +
  (desc ? '<p>' + e(desc) + '</p>' : '') +
  '</div>' +
  action +
  '</div></div>'
const back = (to, title) => link(to, i('ArrowLeft', 17) + e(title), 'text back')
const details = (entries) =>
  '<dl>' + entries.map(([k, v]) => '<div><dt>' + e(k) + '</dt><dd>' + e(v) + '</dd></div>').join('') + '</dl>'
const grid = (arr, fn, cl = '') => '<div class="grid ' + cl + '">' + arr.map((x) => fn(x)).join('') + '</div>'
const send = (text) =>
  '<p class="error" role="alert"></p><button class="btn orange" type="submit">' +
  text +
  i('ArrowRight', 17) +
  '</button>'
const values = (f) => Object.fromEntries(new FormData(f))
const alertUser = (m) => {
  clearTimeout(toastTimer)
  $('#toast').textContent = m
  $('#toast').classList.add('show')
  toastTimer = setTimeout(() => $('#toast').classList.remove('show'), 3400)
}
function seed() {
  const day = (d) => new Date(Date.now() + d * 86400000).toISOString().slice(0, 10)
  const photo = (n) => './media/' + n + '.webp'
  const settings = {
    id: 'site',
    name: 'Krishna Alang Project',
    contact: 'Krishna Parekh',
    location: 'Alang, Gujarat, India',
    address: 'Bhavnagar, Gujarat, India',
    email: 'contact@example.org',
    logo: '',
    hero: photo('alang7'),
    second: photo('alang0'),
    third: photo('alang3'),
    fourth: photo('alang1'),
    headline: 'Ship recycling &\nmarine salvage',
    intro: 'Explore vessels at our Alang yards and source recovered steel, machinery and marine equipment.',
    about:
      'Based on the Gulf of Khambhat, our two yards take vessels from arrival through dismantling to material recovery. Our team records where each lot came from and arranges inspections before collection.',
    demo: 'Yes',
    video: '',
  }
  const yards = [
    {
      id: 'Y1',
      name: 'Alang Yard',
      plot: 'A-01',
      photo: photo('alang0'),
      details:
        'Our main waterfront facility handles bulk carriers and tankers. The cutting area connects to separate storage for reusable equipment and metals.',
      facilities: 'Heavy lift cranes • Winches • Cutting floor • Weighbridge',
      safety: 'Controlled access, spill containment and a dedicated waste segregation area.',
      map: '',
      address: 'Alang, Bhavnagar, Gujarat',
    },
    {
      id: 'Y2',
      name: 'Sosiya Yard',
      plot: 'S-02',
      photo: photo('alang1'),
      details:
        'Our northern facility specialises in recovering machinery and preparing steel for dispatch. Visit by appointment to inspect equipment.',
      facilities: 'Workshop • Equipment testing bay • Covered stores • Loading gantry',
      safety: 'Visitor induction, protective equipment and supervised inspection areas.',
      map: '',
      address: 'Sosiya, Bhavnagar, Gujarat',
    },
  ]
  const ships = [
    [
      'MV Ocean Crest',
      'Bulk carrier',
      'Under recycling',
      -24,
      18450,
      'Y1',
      'Steel plates, anchor chain and deck machinery',
      'Deck equipment removed. Hull sections are being sorted by thickness.',
    ],
    [
      'MT Coral Bay',
      'Oil tanker',
      'Expected',
      12,
      22600,
      'Y2',
      'Pumps, valves and structural steel',
      'Arrival window pending final clearance.',
    ],
    [
      'MV Eastern Star',
      'Container ship',
      'Arrived',
      -2,
      14620,
      'Y1',
      'Switchgear, copper and generator sets',
      'Awaiting equipment survey at the yard.',
    ],
    [
      'MV Pearl Coast',
      'Passenger ship',
      'Completed',
      -245,
      12500,
      'Y2',
      'Fittings, bells and electrical equipment',
      'Recovery complete. Selected fittings are in the warehouse.',
    ],
    [
      'MV Aruna',
      'Bulk carrier',
      'Under recycling',
      -65,
      17200,
      'Y2',
      'Winches, pumps and non-ferrous metals',
      'Machinery inspection in progress.',
    ],
    [
      'MV Saffron',
      'General cargo',
      'Completed',
      -180,
      8450,
      'Y1',
      'Marine generators and propulsion equipment',
      'Inspection and segregation complete.',
    ],
  ].map(([name, type, status, d, ldt, yard, expected, notes], i) => ({
    id: 'V' + (i + 1),
    name,
    type,
    country: ['Japan', 'United Arab Emirates', 'South Korea', 'Italy', 'Greece', 'Singapore'][i],
    status,
    arrival: day(d),
    ldt,
    yard,
    expected,
    notes,
    imo: '',
    photo: photo('ships' + i),
    updated: day(-1),
    history: [{ date: day(-1), status, notes }],
  }))
  const lots = [
    [
      'Steel plates · 12 mm',
      'Steel',
      'V1',
      48,
      'tonne',
      36500,
      'Available',
      'Reclaimed',
      'Mild steel | 12 mm thick | Mixed lengths 3–6 m',
      'Clean-cut plates. Select the preferred sizes during inspection.',
    ],
    [
      '250 kVA diesel generator',
      'Machinery',
      'V6',
      1,
      'unit',
      485000,
      'Available',
      'Tested',
      '250 kVA | 415 V | 50 Hz | Three phase',
      'Marine auxiliary generator removed from the engine room with its alternator, skid and control panel. The yard logged a visual check, a no-load run and a load test. Arrange a viewing to review the inspection record and confirm compatibility with your installation.',
    ],
    [
      'Stud link anchor chain',
      'Deck equipment',
      'V1',
      12,
      'length',
      52000,
      'Available',
      'Used',
      '64 mm | 27.5 m per length | Steel',
      'Sold in complete lengths for inspection and repurposing.',
    ],
    [
      'Bronze propeller',
      'Non-ferrous',
      'V6',
      1,
      'unit',
      0,
      'Available',
      'Used',
      'Four blades | 2.4 m diameter | Bronze',
      'Available for workshop inspection by appointment.',
    ],
    [
      'Centrifugal pump',
      'Machinery',
      'V5',
      3,
      'unit',
      45000,
      'Available',
      'Tested',
      '15 kW | 150 mm inlet | Electric motor',
      'Base-mounted unit with motor and coupling.',
    ],
    [
      'Recovered copper wire',
      'Non-ferrous',
      'V5',
      850,
      'kg',
      745,
      'Available',
      'Sorted',
      'Bare copper | Uninsulated | Sold by weight',
      'Sorted coils for metal recovery.',
    ],
    [
      'Deck mooring winch',
      'Deck equipment',
      'V1',
      1,
      'unit',
      0,
      'Inspection',
      'Untested',
      'Hydraulic | Twin drum | Steel cable',
      'Awaiting inspection before release.',
    ],
    [
      'Marine switchboard',
      'Electrical',
      'V3',
      1,
      'unit',
      0,
      'Expected',
      'Untested',
      '440 V | Floor mounted',
      'Subject to recovery and inspection.',
    ],
    [
      'Brass ship bell',
      'Fittings',
      'V4',
      2,
      'unit',
      14500,
      'Available',
      'Used',
      'Brass | 24 cm | Wall mount',
      'Original fittings with clapper and mounting bracket.',
    ],
  ].map(([name, category, ship, qty, unit, price, status, condition, spec, details], i) => ({
    id: 'L' + (101 + i),
    name,
    category,
    ship,
    qty,
    unit,
    price,
    status,
    condition,
    spec,
    details,
    photo: photo('products' + i),
    updated: day(0),
    inspection: status === 'Available' ? day(-1) : '',
    document: '',
  }))
  const posts = [
    [
      'Yard gallery',
      'Equipment inspection',
      'Supervisors log identifying marks, dimensions and inspection results before a lot is released.',
      2,
    ],
    [
      'Yard gallery',
      'Steel sorting and dispatch',
      'A gantry crane moves recovered steel into the inspection and loading area.',
      3,
    ],
    [
      'Market update',
      'Steel availability this week',
      'A new batch of 12 mm plate from MV Ocean Crest has cleared inspection. Request a quote with your preferred lengths and destination.',
      3,
    ],
    [
      'Market update',
      'Viewing recovered machinery',
      'Generator and pump viewings are open by appointment. Share the lot number with our team to arrange access.',
      2,
    ],
    [
      'Standards',
      'Safety and visitor induction',
      'Arrange a visit in advance. Our team provides site induction and accompanies visitors through designated viewing areas. Request current documentation from the yard office.',
      2,
    ],
    [
      'Standards',
      'Environmental records',
      'Ask for the yard’s current waste records and documentation scope when arranging an audit.',
      0,
    ],
  ].map(([category, name, details, p], i) => ({
    id: 'P' + i,
    category,
    name,
    details,
    photo: photo('yard' + p),
    date: day(-i),
    document: '',
  }))
  const reviews = [
    [
      'Westport Fabrication',
      'Steel procurement',
      'Rajkot',
      'We needed plates in two thicknesses. The lot references let us agree on sizes with the yard before we sent our truck.',
      'L101',
    ],
    [
      'Harbour Works',
      'Plant operations',
      'Surat',
      'We checked the generator rating and source vessel online. Our engineer reviewed the test record at Alang before arranging collection.',
      'L102',
    ],
    [
      'Coastal Repair Co.',
      'Marine maintenance',
      'Kochi',
      'The yard grouped our pump and deck equipment enquiry into one quote with freight to Kochi.',
      'L105',
    ],
  ].map(([name, role, place, quote, lot], i) => ({ id: 'T' + i, name, role, place, quote, lot, demo: 'Yes' }))
  ships[5].history = [
    {
      status: 'Completed',
      date: day(-36),
      notes: 'Generator set released to the equipment store after inspection.',
    },
    {
      status: 'Under recycling',
      date: day(-124),
      notes: 'Auxiliary generator recovered with its control panel and alternator.',
    },
    { status: 'Arrived', date: day(-180), notes: 'Arrived from Singapore. Engine room equipment recorded.' },
  ]
  lots[1].inspection = day(-36)
  return { settings, yards, ships, lots, posts, reports: [], reviews }
}

// Browser-only demo for GitHub Pages. No API calls, account or customer storage.
const example = seed()
example.admin = true
example.requests = []
const key = () => crypto.randomUUID().replaceAll('-','').slice(0,12).toUpperCase()
const todayDemo = () => new Date().toISOString().slice(0,10)
function demoStock(r,delta=-1){
  const lots=r.items.map(a=>example.lots.find(x=>x.id===a.id))
  if(lots.some((lot,n)=>!lot||(delta<0&&(lot.status!=='Available'||r.items[n].qty>lot.qty))))throw Error('Check available stock.')
  lots.forEach((x,n)=>{x.qty+=delta*r.items[n].qty;x.status=x.qty?'Available':'Reserved'})
}
async function api(path,b={}){
  if(path==='public'||path==='dashboard')return structuredClone(example)
  if(path==='logout'){location.replace(location.pathname);location.reload();return}
  if(path==='request'){
    const items=(b.items||[]).map(i=>({...example.lots.find(x=>x.id===i.id),qty:i.qty}))
    const r={id:'KA-'+key(),secret:key(),type:b.type,status:'New',created:new Date().toISOString(),name:'Demo buyer',email:'buyer@example.org',company:'Demo company',phone:'',message:b.message,context:b.context,destination:b.destination,items,total:0,reply:''}
    if(r.type==='Order'){demoStock(r);r.status='Placed';r.total=b.total}
    example.requests.unshift(r);return r
  }
  if(path==='track'||path==='change'){
    const r=example.requests.find(x=>x.id===b.id)
    if(!r)throw Error('Demo records last until the page is refreshed.')
    if(path==='track')return r
    if(b.accept){demoStock(r);r.type='Order'}
    if(b.status==='Cancelled')demoStock(r,1)
    if(b.status==='Collected')for(const item of r.items){const x=example.lots.find(l=>l.id===item.id);if(x&&!x.qty)x.status='Sold'}
    if(b.status==='Quoted'){if(!b.total)throw Error('Enter the offer total.');r.total=b.total}
    r.status=b.status;r.reply=b.reply??r.reply;return r
  }
  if(path==='upload')return {path:'data:image/jpeg;base64,'+b.image}
  if(path==='owner'){
    const report=example.reports.find(x=>x.secret===b.secret)
    if(!report)throw Error('This report is available only in the original demo tab.')
    return {...report,vessel:example.ships.find(x=>x.id===report.ship).name}
  }
  if(path==='edit'){
    const a=example[b.kind]
    if(b.remove){
      if([...example.ships,...example.lots,...example.reports,...example.requests.flatMap(r=>r.items)].some(x=>x.ship===b.id||x.yard===b.id||x.id===b.id&&example.requests.some(r=>r.items.some(i=>i.id===b.id))))throw Error('This record has linked entries.')
      a.splice(a.findIndex(x=>x.id===b.id),1);return
    }
    const record=b.record
    for(const k of ['map','video','document'])if(record[k]&&!record[k].startsWith('https://'))throw Error('Use an HTTPS address.')
    if(b.kind==='settings'){Object.assign(a,record,{demo:'Yes'});return}
    const old=a.find(x=>x.id===b.id)
    const x={...old,...record,id:b.id||key(),updated:todayDemo()}
    if(b.kind==='ships')x.history=[{status:x.status,notes:x.notes,date:x.updated},...(old?.history||[])]
    if(b.kind==='reports')x.secret=old?.secret||key()
    if(b.kind==='reviews')x.demo='Yes'
    if(old)Object.assign(old,x);else a.unshift(x)
    return
  }
  throw Error('This action requires the full server.')
}

function dialog(title, body, cl = '') {
  modal.className = cl
  modal.innerHTML =
    '<div class="row modalhead"><h2>' + e(title) + '</h2>' + ico('close', 'X', '', 'Close') + '</div>' + body
  modal.showModal()
  modal.scrollTop = 0
}
function brand() {
  return link(
    'home',
    '<img src="' +
      e(S.logo || './brand.svg') +
      '" alt=""><span>' +
      (S.name === 'Krishna Alang Project' ? 'Krishna <small>Alang Project</small>' : e(S.name)) +
      '</span>',
    'brand',
  )
}
const routes = [
  ['home', 'Home'],
  ['about', 'About us'],
  ['services', 'Services'],
  ['ships', 'Vessels'],
  ['market', 'Marketplace'],
  ['reviews', 'Testimonials'],
]
function header() {
  const total = Object.keys(cart).length
  $('#header').innerHTML =
    '<div class="wrap bar">' +
    brand() +
    '<nav id="nav">' +
    routes.map(([to, n]) => link(to, n, view === to ? 'current' : '')).join('') +
    link('contact', 'Contact us', 'mobile') +
    link('admin', 'Staff demo', 'mobile') +
    '</nav><div class="actions">' +
    link('cart', i('ShoppingCart', 22) + '<b>' + total + '</b><span class="sr">Basket</span>', 'basket') +
    link('contact', 'Contact us ' + i('ArrowUpRight', 18), 'btn navy desktop') +
    button('menu', i('Menu', 24), 'icon mobile', '', 'Menu') +
    '</div></div>'
}
function footer() {
  $('#footer').innerHTML =
    '<div class="wrap"><div class="footgrid"><div>' +
    brand() +
    '<p>' +
    e(S.contact) +
    '<br>' +
    e(S.address) +
    '</p>' +
    '<a href="mailto:' +
    e(S.email) +
    '">' +
    e(S.email) +
    '</a></div><div><strong>Explore</strong>' +
    routes
      .slice(1)
      .map(([r, n]) => link(r, n))
      .join('') +
    '</div><div><strong>Resources</strong>' +
    link('yards', 'Our yards') +
    link('equipment', 'B2B equipment') +
    link('credits', 'Photo credits') +
    '' +
    link('posts/updates', 'Market updates') +
    link('posts/gallery', 'Yard gallery') +
    link('posts/standards', 'Safety & standards') +
    link('track', 'Demo requests') +
    '</div><div><strong>Get in touch</strong>' +
    link('contact/offer', 'Offer a vessel') +
    link('contact/visit', 'Arrange a visit') +
    link('contact/feedback', 'Share feedback') +
    link('admin', i('Lock', 14) + ' Staff demo') +
    '</div></div><div class="row legal"><span>© ' +
    new Date().getFullYear() +
    ' ' +
    e(S.name) +
    '</span>' +
    (S.demo === 'Yes' ? '<span>Demonstration site · Sample ships, inventory and prices</span>' : '') +
    '</div></div>'
}
function hero() {
  const photos = [S.hero, S.second, S.third, S.fourth].filter(Boolean)
  slide = (slide + photos.length) % photos.length
  return (
    '<img class="heroimg" fetchpriority="high" src="' +
    e(photos[slide]) +
    '" alt="' +
    'Ship recycling at Alang' +
    '"><div class="wrap herobody"><div class="herocopy"><div class="place">' +
    i('MapPin', 17) +
    e(S.location) +
    '</div><h1>' +
    e(S.headline) +
    '</h1><p>' +
    e(S.intro) +
    '</p><div class="actions">' +
    link('market', 'Explore marketplace ' + i('ArrowRight', 20), 'btn orange') +
    link('contact/offer', i('Ship', 20) + ' Offer a vessel', 'btn glass') +
    '</div></div>' +
    (photos.length > 1
      ? '<div class="slidebar"><div class="segments">' +
        photos
          .map((p, j) => button('slide', '', slide === j ? 'on' : '', j, 'Show photograph ' + (j + 1)))
          .join('') +
        '</div><div class="arrows">' +
        link('credits', i('Camera', 16) + ' Alang', 'credit') +
        button('pause', paused ? '▶' : 'Ⅱ', 'icon', '', paused ? 'Play slideshow' : 'Pause slideshow') +
        ico('slide', 'ChevronLeft', slide - 1, 'Previous photograph') +
        ico('slide', 'ChevronRight', slide + 1, 'Next photograph') +
        '</div></div>'
      : '') +
    '</div>'
  )
}
const yardFor = (x) => get('yards', x.yard)
function shipCard(x) {
  return link(
    'ships/' + x.id,
    '<div class="cover">' +
      img(x) +
      status(x.status) +
      '</div><div class="cardbody"><div class="row"><h3>' +
      e(x.name) +
      '</h3>' +
      i('ArrowUpRight', 21) +
      '</div><p>' +
      e(x.type) +
      ' · ' +
      e(x.country) +
      ' · ' +
      num(x.ldt) +
      ' LDT</p><div class="row facts">' +
      meta('MapPin', yardFor(x).name) +
      meta('CalendarDays', date(x.arrival)) +
      '</div></div>',
    'card ship',
  )
}
const price = (x) => (x.price ? money(x.price) + ' <small>/ ' + e(x.unit) + '</small>' : 'Price on request')
const addBtn = (x, compact = false) =>
  x.status === 'Available'
    ? cart[x.id]
      ? link('cart', i('Check') + (compact ? '' : ' View basket'), 'btn pale')
      : button(
          'add',
          i(compact ? 'Plus' : 'ShoppingCart') + (compact ? '' : ' Add to basket'),
          'btn ' + (compact ? 'pale' : 'orange'),
          x.id,
          'Add ' + x.name + ' to basket',
        )
    : button(
        'interest',
        i('Mail') + (compact ? '' : ' Register interest'),
        'btn pale',
        x.id,
        'Register interest in ' + x.name,
      )
function lotCard(x) {
  return (
    '<article class="card lot">' +
    link(
      'market/' + x.id,
      '<div class="cover">' +
        img(x) +
        status(x.status) +
        '</div><div class="cardbody"><small>' +
        e(x.category) +
        ' · ' +
        x.id +
        '</small><h3>' +
        e(x.name) +
        '</h3><p>' +
        e(x.condition) +
        ' · ' +
        num(x.qty) +
        ' ' +
        e(x.unit) +
        (x.qty !== 1 && x.unit !== 'kg' ? 's' : '') +
        '</p></div>',
    ) +
    '<div class="row cost"><strong>' +
    price(x) +
    '</strong>' +
    addBtn(x, true) +
    '</div></article>'
  )
}
function home() {
  const active = [
    ...db.ships.filter((x) => x.status !== 'Completed'),
    ...db.ships.filter((x) => x.status === 'Completed'),
  ].slice(0, 3)
  return (
    '<section class="hero">' +
    hero() +
    '</section><section class="wrap block">' +
    section('Vessel activity', 'ships', 'View all vessels') +
    grid(active, shipCard) +
    '</section><section class="wash"><div class="wrap block">' +
    section('Available in the marketplace', 'market', 'Browse all lots') +
    grid(db.lots.filter((x) => x.status === 'Available').slice(0, 4), lotCard, 'four') +
    '</div></section><section class="wrap block split story"><img loading="lazy" src="./media/alang4.webp" alt="Shoreline at Alang"><div><h2>Our recycling yards</h2><p>' +
    e(S.about) +
    '</p>' +
    link('yards', 'Explore our yards ' + i('ArrowRight'), 'btn navy') +
    '</div></section>'
  )
}
function filterBar(config, placeholder) {
  return (
    '<form id="filters" class="filters"><label class="search">' +
    i('Search', 20) +
    '<input type="search" name="q" placeholder="' +
    placeholder +
    '" aria-label="' +
    placeholder +
    '" value="' +
    e(filters.q) +
    '"></label>' +
    Object.entries(config)
      .map(
        ([k, [label, arr]]) =>
          '<select name="' +
          k +
          '" aria-label="' +
          label +
          '">' +
          opts([['', label], ...arr], filters[k]) +
          '</select>',
      )
      .join('') +
    button('clear', 'Reset', 'text') +
    '</form><div id="results"></div>'
  )
}
const uniq = (a) => [...new Set(a)]
const states = ['Expected', 'Arrived', 'Under recycling', 'Completed']
const stock = ['Available', 'Expected', 'Inspection', 'Reserved', 'Sold']
function browse(isShip) {
  const config = isShip
    ? {
        status: ['All stages', states],
        yard: ['All yards', db.yards.map((y) => [y.id, y.name])],
        country: ['All origins', uniq(db.ships.map((x) => x.country))],
        type: ['All types', uniq(db.ships.map((x) => x.type))],
        sort: ['Latest first', ['Largest first', 'Name A–Z', 'Arrival date']],
      }
    : {
        category: ['All categories', uniq(db.lots.map((x) => x.category))],
        status: ['All stock', stock],
        ship: ['All vessels', db.ships.map((x) => [x.id, x.name])],
        sort: ['Featured', ['Price low to high', 'Price high to low', 'Name A–Z']],
      }
  return (
    (isShip
      ? page(
          'Vessel register',
          'Follow arrivals, dismantling progress and completed projects.',
          link('contact/offer', i('Ship') + ' Offer a vessel', 'btn navy'),
        )
      : page(
          'Marketplace',
          'Source recovered materials and equipment by vessel or specification.',
          link('equipment', 'B2B equipment ' + i('ArrowRight'), 'btn navy'),
        )) +
    '<section class="wrap block">' +
    filterBar(config, isShip ? 'Search name or IMO' : 'Search lots, grades or models') +
    '</section>'
  )
}
function results() {
  const ship = view === 'ships'
  const list = db[ship ? 'ships' : 'lots'].filter((x) =>
    Object.entries(filters).every(
      ([f, v]) =>
        !v ||
        f === 'sort' ||
        (f === 'q' ? Object.values(x).join(' ').toLowerCase().includes(v.toLowerCase().trim()) : x[f] === v),
    ),
  )
  const sort = {
    'Largest first': (a, b) => b.ldt - a.ldt,
    'Name A–Z': (a, b) => a.name.localeCompare(b.name),
    'Arrival date': (a, b) => b.arrival.localeCompare(a.arrival),
    'Price low to high': (a, b) => (a.price || Infinity) - (b.price || Infinity),
    'Price high to low': (a, b) => b.price - a.price,
  }
  if (sort[filters.sort]) list.sort(sort[filters.sort])
  else if (!ship) list.sort((a, b) => stock.indexOf(a.status) - stock.indexOf(b.status))
  else list.sort((a, b) => b.updated.localeCompare(a.updated))
  $('#results').innerHTML =
    '<p class="summary">' +
    list.length +
    (ship ? ' vessels · ' + num(list.reduce((a, b) => a + b.ldt, 0)) + ' LDT' : ' lots') +
    '</p>' +
    (list.length
      ? grid(list, ship ? shipCard : lotCard, ship ? '' : 'four')
      : empty(
          'No matches',
          'Try a different term or clear your filters.',
          button('clear', 'Clear filters', 'btn navy'),
        ))
}
function shipPage(x) {
  const y = yardFor(x),
    lots = db.lots.filter((l) => l.ship === x.id)
  return (
    '<section class="wrap block">' +
    back('ships', 'Vessel register') +
    '<div class="split">' +
    img(x) +
    '<div>' +
    status(x.status) +
    '<h1>' +
    e(x.name) +
    '</h1>' +
    details([
      ['Arriving from', x.country],
      ['Vessel type', x.type],
      ['IMO number', x.imo || 'Undisclosed'],
      ['Light displacement', num(x.ldt) + ' tonnes'],
      ['Yard', y.name + ' · ' + y.plot],
      [x.status === 'Expected' ? 'Expected arrival' : 'Arrived', date(x.arrival)],
    ]) +
    '<h3>Expected recoveries</h3><p>' +
    e(x.expected) +
    '</p>' +
    button('shipInterest', 'Follow this vessel ' + i('Mail'), 'btn navy', x.id) +
    '</div></div><div class="block">' +
    section('Yard updates') +
    x.history
      .map(
        (h) =>
          '<div class="timeline">' +
          status(h.status) +
          '<p>' +
          e(h.notes) +
          '</p><small>' +
          date(h.date) +
          '</small></div>',
      )
      .join('') +
    '</div>' +
    section('Lots from this vessel', 'market', 'All lots') +
    (lots.length
      ? grid(lots, lotCard, 'four')
      : empty(
          'No lots listed yet',
          'Register interest to hear from the yard when items become available.',
          button('shipInterest', 'Register interest', 'btn navy', x.id),
        )) +
    '</section>'
  )
}
function lotPage(x) {
  const ship = get('ships', x.ship),
    yard = yardFor(ship)
  return (
    '<section class="wrap block">' +
    back('market', 'Marketplace') +
    '<div class="split product">' +
    img(x) +
    '<div>' +
    status(x.status) +
    '<h1>' +
    e(x.name) +
    '</h1><div class="big">' +
    price(x) +
    '</div><p>' +
    e(x.details) +
    '</p>' +
    details([
      ['Lot reference', x.id],
      ['Condition', x.condition],
      ['Specifications', x.spec],
      [x.status === 'Available' ? 'Available quantity' : 'Lot quantity', x.qty + ' × ' + x.unit],
      ['Inspection', x.inspection ? date(x.inspection) : 'Pending'],
      ['Collection', yard.name + ' · ' + yard.plot],
      ['Last updated', date(x.updated)],
    ]) +
    '<div class="row"><span>Source vessel</span>' +
    link('ships/' + ship.id, e(ship.name) + i('ArrowUpRight', 16), 'text') +
    '</div>' +
    (x.document ? ext(x.document, 'View documents') : '') +
    '<div class="actions padded">' +
    addBtn(x) +
    button('visit', 'Arrange inspection', 'btn outline', x.id) +
    '</div></div></div></section>'
  )
}
function yards() {
  return (
    page('Our yards', 'Explore facilities along the Alang–Sosiya coast.') +
    '<section class="wrap block">' +
    db.yards
      .map(
        (y) =>
          '<article class="split yard">' +
          img(y) +
          '<div>' +
          meta('MapPin', y.address) +
          '<h2>' +
          e(y.name) +
          '</h2><strong>Plot ' +
          e(y.plot) +
          '</strong><p>' +
          e(y.details) +
          '</p><h3>Infrastructure</h3><p>' +
          e(y.facilities) +
          '</p><h3>Safety & environment</h3><p>' +
          e(y.safety) +
          '</p><div class="actions">' +
          button('yardvisit', 'Visit yard', 'btn navy', y.id) +
          button('yardships', 'View vessels', 'btn outline', y.id) +
          (y.map ? ext(y.map, 'Directions') : '') +
          '</div></div></article>',
      )
      .join('') +
    link('posts/gallery', 'View yard gallery ' + i('ArrowRight'), 'text') +
    '</section>'
  )
}
const categories = { updates: 'Market update', standards: 'Standards', gallery: 'Yard gallery' }
function posts(t) {
  const list = db.posts
    .filter((x) => x.category === categories[t])
    .sort((a, b) => b.date.localeCompare(a.date))
  return (
    page(
      { updates: 'Market updates', standards: 'Safety & standards', gallery: 'Yard gallery' }[t],
      '',
      t === 'updates'
        ? button('subscribe', 'Request updates', 'btn navy')
        : t === 'standards'
          ? link('contact/docs', 'Request documents', 'btn navy')
          : '',
    ) +
    '<section class="wrap block">' +
    (list.length
      ? grid(
          list,
          (x) =>
            '<article class="card post">' +
            button('photo', img(x), 'photo', x.id, 'Enlarge ' + x.name) +
            '<div class="cardbody"><small>' +
            date(x.date) +
            '</small><h3>' +
            e(x.name) +
            '</h3><p class="pre">' +
            e(x.details) +
            '</p>' +
            (x.document ? ext(x.document, 'View document') : '') +
            '</div></article>',
        )
      : empty('No entries yet', 'Check back for new posts.')) +
    '</section>'
  )
}
function about() {
  return (
    page('About ' + S.name) +
    '<section class="wrap block"><div class="split story"><img src="./media/alang3.webp" alt="Yard inspection"><div><h2>From vessel to recovered material</h2><p class="pre">' +
    e(S.about) +
    '</p><div class="actions">' +
    link('contact/offer', 'Offer a vessel', 'btn navy') +
    (S.video ? ext(S.video, 'Yard tour') : '') +
    '</div></div></div><div class="block">' +
    section('How we recycle ships') +
    [
      'Vessel assessment and arrival planning',
      'Yard preparation and equipment survey',
      'Dismantling and material segregation',
      'Inspection, grading and release for collection',
    ]
      .map((t, n) => '<div class="timeline"><strong>0' + (n + 1) + '</strong><h3>' + t + '</h3></div>')
      .join('') +
    '</div><div class="actions">' +
    link('posts/gallery', 'Yard gallery', 'btn outline') +
    link('posts/standards', 'Safety & standards', 'btn outline') +
    link('posts/updates', 'Market updates', 'btn outline') +
    '</div></section>'
  )
}
const types = {
  offer: 'Offer a vessel',
  visit: 'Yard visit',
  docs: 'Documentation',
  feedback: 'Feedback',
  general: 'Enquiry',
}
const contactFields=()=>'<input type="hidden" name="name" value="Demo buyer"><input type="hidden" name="email" value="buyer@example.org"><input type="hidden" name="phone" value=""><p class="notice">Please use sample details only. You can see the result in the staff demo.</p>'
const demoNotice=()=>''
function reach(type = 'Enquiry', context = '') {
  const alert = ['Stock alert', 'Market updates'].includes(type)
  return (
    '<form id="request" class="stack">' +
    (context ? '<strong>' + e(context) + '</strong>' : '') +
    '<input type="hidden" name="context" value="' +
    e(context) +
    '">' +
    (alert
      ? '<input type="hidden" name="type" value="' + type + '">'
      : field('type', 'Reason for contacting us', type, Object.values(types), true)) +
    contactFields() +
    field(
      'message',
      type === 'Offer a vessel'
        ? 'Vessel name, IMO, size and delivery window'
        : type === 'Yard visit'
          ? 'Preferred date and purpose'
          : 'Message',
      '',
      'area',
      !alert,
    ) +
    demoNotice() +
    send(alert ? 'Register interest' : 'Simulate enquiry') +
    '</form>'
  )
}
function contact() {
  return (
    '<section class="wrap block split contact"><div><h1>Contact us</h1><h3>' +
    e(S.contact) +
    '</h3><p>Talk to the team about vessel recycling, available stock or a yard visit.</p><p>' +
    meta('MapPin', S.address) +
    '</p><p><a href="mailto:' +
    e(S.email) +
    '">' +
    meta('Mail', S.email) +
    '</a></p>' +
    '<p>' +
    link('track', 'Your demo requests ' + i('ArrowRight', 16), 'text') +
    '</p></div><div class="panel">' +
    reach(types[sub]) +
    '</div></section>'
  )
}
function saveCart() {
  
  header()
}
function basket() {
  const lines = Object.entries(cart).map(([id, qty]) => ({ id, qty, x: get('lots', id) }))
  const invalid = lines.some((l) => !l.x || l.x.status !== 'Available' || l.x.qty < l.qty)
  const total = lines.reduce((t, l) => t + (l.x?.price || 0) * l.qty, 0)
  return { lines, invalid, total, order: !invalid && lines.every((l) => l.x.price) }
}
function cartPage() {
  const { lines, invalid, total, order } = basket()
  return (
    page('Your basket') +
    '<div class="wrap block">' +
    (lines.length
      ? '<div class="checkout"><div>' +
        lines
          .map(
            ({ x, id, qty }) =>
              '<div class="line">' +
              (x ? img(x) : '') +
              '<div>' +
              (x ? link('market/' + x.id, e(x.name), 'strong') : 'Removed lot') +
              '<small>' +
              e(id) +
              ' · ' +
              (x ? price(x) : '') +
              '</small>' +
              (x?.status !== 'Available' || x.qty < qty ? '<p class="error">Unavailable quantity</p>' : '') +
              '</div><div class="quantity">' +
              ico('minus', 'Minus', id, 'Reduce quantity') +
              '<input type="number" data-qty="' +
              e(id) +
              '" aria-label="Quantity" value="' +
              qty +
              '" min="1" max="' +
              (x?.qty || 1) +
              '">' +
              ico('plus', 'Plus', id, 'Increase quantity') +
              '</div>' +
              ico('remove', 'Trash2', id, 'Remove lot') +
              '</div>',
          )
          .join('') +
        back('market', 'Continue browsing') +
        '</div><aside class="panel stack"><h3>Summary</h3><div class="row"><span>Lots</span><strong>' +
        lines.length +
        '</strong></div><div class="row"><span>' +
        (order ? 'Collection total' : 'Priced items') +
        '</span><strong>' +
        money(total) +
        '</strong></div>' +
        (invalid
          ? '<p class="error">Reduce quantities or remove unavailable lots to continue.</p>'
          : (order
              ? button('checkout', 'Order for collection', 'btn orange', 'Order')
              : '<p>Unpriced items require a quotation.</p>') +
            button('checkout', 'Request a quote', 'btn navy', 'Quote')) +
        '<small>Need delivery? Request a quote with your destination.</small></aside></div>'
      : empty(
          'Your basket is empty',
          'Choose available lots to request a quote or place an order.',
          link('market', 'Explore marketplace', 'btn navy'),
        )) +
    '</div>'
  )
}
function checkout(type) {
  const { lines, total } = basket()
  dialog(
    type === 'Order' ? 'Order for collection' : 'Request a quote',
    '<form id="checkout" class="stack"><input type="hidden" name="type" value="' +
      type +
      '">' +
      lines
        .map(
          ({ x, qty }) =>
            '<div class="row"><strong>' +
            e(x.name) +
            '</strong><span>' +
            qty +
            ' × ' +
            e(x.unit) +
            '</span></div>',
        )
        .join('') +
      (type === 'Order'
        ? '<p>Pay ' + money(total) + ' at collection. Wait for yard confirmation before travelling.</p>'
        : field('destination', 'Delivery city or yard pickup', '', 'text', true)) +
      contactFields(type === 'Order') +
      field('message', 'Notes', '', 'area') +
      demoNotice() +
      send(type === 'Order' ? 'Simulate order' : 'Preview quote request') +
      '</form>',
  )
}
const tracked = (r) => 'track/' + r.id + '/' + r.secret
const absolute = (r) => location.origin + location.pathname + '#' + r
function requestSummary(r) {
  return (
    '<div class="row"><h3>' +
    e(r.type) +
    '</h3>' +
    status(r.status) +
    '</div><p class="muted">' +
    e(r.id) +
    ' · ' +
    date(r.created) +
    '</p>' +
    (r.context ? '<p>' + e(r.context) + '</p>' : '') +
    r.items
      .map(
        (a) =>
          '<div class="row timeline"><span>' +
          e(a.name) +
          ' (' +
          e(a.id) +
          ')</span><strong>' +
          a.qty +
          ' × ' +
          e(a.unit) +
          '</strong></div>',
      )
      .join('') +
    (r.destination ? '<p>Destination · ' + e(r.destination) + '</p>' : '') +
    (r.total ? '<h3>' + (r.status === 'Quoted' ? 'Offer' : 'Total') + ' ' + money(r.total) + '</h3>' : '') +
    '<p class="pre">' +
    e(r.message) +
    '</p>'
  )
}
function trackPage(r){
 if(!r)return page('Demo requests')+'<section class="wrap block">'+(example.requests.length?example.requests.map(q=>link(tracked(q),e(q.type+' · '+q.id),'timeline')).join(''):empty('No demo requests yet','Try the contact form or marketplace.',link('market','Explore marketplace','btn navy')))+'</section>'
 return '<section class="narrow block"><h1>Demo request</h1><div class="panel stack">'+requestSummary(r)+(r.reply?'<p>'+e(r.reply)+'</p>':'')+(r.status==='Quoted'?'<form id="accept">'+send('Accept demo offer')+'</form>':'')+'<small>Only visible in this tab until refresh. No order or message was sent.</small>'+link('admin','Review in staff panel','btn navy')+link('market','Explore marketplace','text')+'</div></section>'
}
async function render(reset = true) {
  const id = ++seq
  if (modal.open) modal.close()
  ;[view, sub, detail] = (location.hash.slice(1) || 'home').split('/')
  if (reset) {
    filters = {}
    window.scrollTo(0, 0)
  }
  try {
    const data = await api('public')
    if (id !== seq) return
    db = data
    S = db.settings
    header()
    footer()
    let html = ''
    switch (view) {
      case 'home':
        slide = 0
        lastSlide = Date.now()
        html = home() + highlight()
        break
      case 'services':
        html = services()
        break
      case 'equipment':
        html = equipment()
        break
      case 'reviews':
        html = reviews()
        break
      case 'credits':
        html = credits()
        break
      case 'ships':
        html = sub ? shipPage(get('ships', sub)) : browse(true)
        break
      case 'market':
        html = sub
          ? lotPage(get('lots', sub)) + (sub === 'L102' ? story() : '') + contactBar()
          : browse(false) + contactBar()
        break
      case 'yards':
        html = yards() + contactBar()
        break
      case 'about':
        html = about() + contactBar()
        break
      case 'contact':
        html = contact()
        break
      case 'posts':
        html = (sub === 'gallery' ? realGallery() : '') + posts(sub)
        break
      case 'cart':
        html = cartPage()
        break
      case 'admin':
        html = await adminPage()
        break
      case 'track':
        detail = sub ? await api('track', { id: sub, secret: detail }) : null
        html = trackPage(detail)
        break
      case 'owner': {
        const r = await api('owner', { secret: sub })
        html =
          '<section class="narrow block"><h1>' +
          e(r.vessel) +
          '</h1><div class="panel"><small>Private shipowner report · ' +
          date(r.date) +
          '</small><h2>' +
          e(r.name) +
          '</h2><p class="pre">' +
          e(r.details) +
          '</p>' +
          button('print', 'Print report', 'btn navy') +
          '</div></section>'
        break
      }
      default:
        throw Error('This address is unavailable.')
    }
    if (id !== seq) return
    app.innerHTML = html
    if ($('#filters')) {
      if (sub === undefined && view === 'ships' && sessionStorage.yard) {
        filters.yard = sessionStorage.yard
        $('#filters').elements.yard.value = filters.yard
        delete sessionStorage.yard
      }
      results()
    }
    document.title = ($('#app h1')?.textContent.replaceAll('\n', ' ') || 'Ship recycling') + ' | ' + S.name
  } catch (err) {
    app.innerHTML =
      '<section class="wrap block">' +
      empty('Unable to open this page', err.message, link('home', 'Go home', 'btn navy')) +
      '</section>'
    console.error(err)
  }
}
function changeQty(id, q) {
  const max = get('lots', id)?.qty || 0
  if (!Number.isInteger(q) || q < 1 || q > max) alertUser('Choose a quantity between 1 and ' + max + '.')
  else cart[id] = q
  saveCart()
  app.innerHTML = cartPage()
}
document.addEventListener('click', async (ev) => {
  const a = ev.target.closest('a')
  if (a) {
    $('#nav')?.classList.remove('open')
    if (a.hash === location.hash && a.origin === location.origin && a.hash) render()
    return
  }
  if (ev.target === modal && ev.clientX < modal.getBoundingClientRect().left) modal.close()
  const btn = ev.target.closest('[data-act]')
  if (!btn) return
  const { act, v } = btn.dataset
  try {
    switch (act) {
      case 'menu':
        $('#nav').classList.toggle('open')
        break
      case 'close':
        modal.close()
        break
      case 'pause':
        paused = !paused
        btn.textContent = paused ? '▶' : 'Ⅱ'
        btn.setAttribute('aria-label', paused ? 'Play slideshow' : 'Pause slideshow')
        btn.title = btn.getAttribute('aria-label')
        break
      case 'slide':
        moveSlide(Number(v))
        break
      case 'clear':
        filters = {}
        $('#filters').reset()
        $$('#filters input,#filters select').forEach((el) => (el.value = ''))
        results()
        break
      case 'add':
        cart[v] = 1
        saveCart()
        btn.outerHTML = link('cart', i('Check') + (btn.closest('.cost') ? '' : ' View basket'), 'btn pale')
        alertUser('Added to basket')
        break
      case 'minus':
        changeQty(v, cart[v] - 1)
        break
      case 'plus':
        changeQty(v, cart[v] + 1)
        break
      case 'remove':
        delete cart[v]
        saveCart()
        app.innerHTML = cartPage()
        break
      case 'checkout':
        checkout(v)
        break
      case 'shipInterest':
      case 'interest':
      case 'visit':
      case 'yardvisit': {
        const x = get(act === 'shipInterest' ? 'ships' : act === 'yardvisit' ? 'yards' : 'lots', v)
        const visit = act.toLowerCase().includes('visit')
        dialog(
          visit ? 'Arrange a visit' : 'Register interest',
          reach(visit ? 'Yard visit' : 'Stock alert', x.name + ' · ' + x.id),
        )
        break
      }
      case 'yardships':
        sessionStorage.yard = v
        location.hash = 'ships'
        break
      case 'subscribe':
        dialog('Market updates', reach('Market updates'))
        break
      case 'photo':
        dialog(get('posts', v).name, img(get('posts', v)), 'wide')
        break
      case 'copy':
        await navigator.clipboard.writeText(v)
        alertUser('Private link copied')
        break
      case 'print':
        window.print()
        break
      default:
        await adminAction(act, v)
    }
  } catch (err) {
    alertUser(err.message)
  }
})
document.addEventListener('input', (ev) => {
  if (ev.target.closest('#filters')) {
    filters = values($('#filters'))
    results()
  }
  if (ev.target.id === 'adminSearch') filterAdmin()
})
document.addEventListener('change', (ev) => {
  const el = ev.target
  if (el.dataset.qty) changeQty(el.dataset.qty, Number(el.value))
  if (el.type === 'file') uploadPhoto(el)
  if (el.name === 'status' && $('#offerTotal')) $('#offerTotal').hidden = el.value !== 'Quoted'
})
document.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  const f = ev.target,
    data = values(f),
    submit = f.querySelector('button[type=submit]'),
    error = f.querySelector('.error')
  if (!submit || submit.disabled) return
  submit.disabled = true
  error.textContent = ''
  try {
    if (['checkout', 'request'].includes(f.id)) {
      if (f.id === 'checkout') {
        data.items = basket().lines.map(({ id, qty }) => ({ id, qty }))
        data.total = basket().total
      }
      f.dataset.nonce ||= crypto.randomUUID()
      data.nonce = f.dataset.nonce
      const r = await api('request', data)
      if (f.id === 'checkout') {
        cart = {}
        saveCart()
      }
      location.hash = tracked(r)
      alertUser('Demo saved · ' + r.id)
    } else if (f.id === 'track') {
      const m = data.url.match(/#track\/(KA-[A-F0-9]+)\/([a-f0-9]+)$/)
      if (!m) throw Error('Paste the full private tracking link.')
      location.hash = 'track/' + m[1] + '/' + m[2]
    } else if (f.id === 'accept') {
      await api('change', {
        id: detail.id,
        secret: detail.secret,
        total: detail.total,
        version: detail.version,
        accept: true,
        status: 'Placed',
      })
      await render()
      alertUser('Quote accepted. Order placed.')
    } else await adminSubmit(f, data)
  } catch (err) {
    error.textContent = err.message
  } finally {
    submit.disabled = false
  }
})
window.addEventListener('hashchange', () => render())
window.addEventListener('DOMContentLoaded', () => render())
function moveSlide(n) {
  const area = $('.hero')
  if (!area) return
  const photos = [S.hero, S.second, S.third, S.fourth].filter(Boolean)
  slide = (n + photos.length) % photos.length
  lastSlide = Date.now()
  const current = $('.heroimg'),
    next = current.cloneNode()
  next.src = photos[slide]
  next.classList.add('incoming')
  current.before(next)
  current.classList.add('departing')
  setTimeout(() => {
    current.remove()
    next.classList.remove('incoming')
  }, 720)
  $$('.segments button').forEach((b, j) => b.classList.toggle('on', j === slide))
  const [prev, after] = $$('.arrows [data-act=slide]')
  if (prev) {
    prev.dataset.v = slide - 1
    after.dataset.v = slide + 1
  }
}
setInterval(() => {
  if (
    !paused &&
    !document.hidden &&
    view === 'home' &&
    $('.segments') &&
    !modal.open &&
    Date.now() - lastSlide > 7000
  )
    moveSlide(slide + 1)
}, 500)
const photosAlang = [
  [
    7,
    'Acergy Eagle at Alang',
    'Alang ship breaking yard 3',
    'Ravi Bambhaniya',
    'CC0',
    'publicdomain/zero/1.0',
  ],
  [
    0,
    'Chemical tanker dismantling',
    'Chemical tanker undergoing ship recycling at Alang, Gujarat, India',
    'Nayeemgms',
    'CC BY 4.0',
    'licenses/by/4.0',
  ],
  [
    3,
    'A vessel at the shoreline',
    "ASIA'S BIGGEST SHIP BREAKING YARD, ALANG",
    'Bambhaniya Ravikumar',
    'CC BY-SA 4.0',
    'licenses/by-sa/4.0',
  ],
  [
    1,
    'Beached vessel',
    'End of the life vessel beached in ship recycling yard',
    'Nayeem Noor',
    'CC BY-SA 4.0',
    'licenses/by-sa/4.0',
  ],
  [4, 'Machinery at the yard', 'Ship machinery', 'Zecinmac', 'CC BY-SA 4.0', 'licenses/by-sa/4.0'],
]
function realGallery() {
  return (
    '<section class="wrap block">' +
    section('Alang in photographs', 'credits', 'Photo credits') +
    grid(
      photosAlang,
      ([n, name]) =>
        '<a class="card" href="./media/alang' +
        n +
        '.webp" target="_blank" rel="noopener"><div class="cover">' +
        img({ photo: './media/alang' + n + '.webp', name }) +
        '</div><div class="cardbody"><h3>' +
        name +
        '</h3></div></a>',
    ) +
    '</section>'
  )
}
function credits() {
  return (
    page(
      'Photographs of Alang',
      'These photographs document the area. They do not establish ownership of the yards or an endorsement by the photographers.',
    ) +
    '<section class="wrap block">' +
    grid(
      photosAlang,
      ([n, name, file, author, license, url]) =>
        '<article class="card"><div class="cover">' +
        img({ name, photo: './media/alang' + n + '.webp' }) +
        '</div><div class="cardbody"><h3>' +
        name +
        '</h3><p>By ' +
        author +
        '</p>' +
        ext(
          'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file.replaceAll(' ', '_')) + '.jpg',
          'Wikimedia Commons',
        ) +
        '<br>' +
        ext('https://creativecommons.org/' + url + '/', license) +
        '</div></article>',
    ) +
    '<p>Images have been converted to WebP, resized and cropped for display. Each adaptation retains the licence listed above. Sample vessel listings, product photos and demo journal illustrations were AI-generated.</p></section>'
  )
}
function contactBar() {
  return (
    '<section class="wash"><div class="wrap row contactbar"><div><h3>' +
    e(S.contact) +
    '</h3><span>' +
    e(S.address) +
    '</span></div><a class="text" href="mailto:' +
    e(S.email) +
    '">' +
    i('Mail') +
    e(S.email) +
    '</a>' +
    link('contact', 'Send an enquiry ' + i('ArrowUpRight'), 'btn navy') +
    '</div></section>'
  )
}
function services() {
  const items = [
    [
      'Offer a vessel',
      'Share the vessel type, IMO number and proposed delivery window. Our team will review the ship particulars and discuss a handover at Alang.',
      'contact/offer',
      'Start a vessel enquiry',
      1,
    ],
    [
      'Ship recycling',
      'Track the ship from arrival through equipment recovery, hull dismantling and sorting. Shipowners can request a private progress report.',
      'ships',
      'Explore the vessel register',
      0,
    ],
    [
      'Equipment recovery',
      'Review the machinery removed from a vessel, check its condition and arrange an inspection with the yard.',
      'equipment',
      'Source equipment',
      4,
    ],
    [
      'Materials and resale',
      'Select steel, non-ferrous metal or marine equipment. Order priced stock for pickup or ask for a combined quotation including delivery.',
      'market',
      'Visit the marketplace',
      3,
    ],
  ]
  return (
    page(
      'Our services',
      'Ship recycling and B2B supply in Alang, Bhavnagar.',
      link('yards', 'Our yards ' + i('ArrowRight'), 'btn navy'),
    ) +
    '<div class="wrap block">' +
    items
      .map(
        ([title, desc, path, label, n]) =>
          '<article class="split yard">' +
          img({ photo: './media/alang' + n + '.webp', name: title }) +
          '<div><h2>' +
          title +
          '</h2><p>' +
          desc +
          '</p>' +
          link(path, label + i('ArrowRight'), 'text') +
          '</div></article>',
      )
      .join('') +
    '</div>' +
    contactBar()
  )
}
function reviews() {
  return (
    page('Client testimonials', 'Experiences from procurement teams, workshops and industrial buyers.') +
    '<section class="wrap block">' +
    (db.reviews.some((x) => x.demo === 'Yes')
      ? '<p class="notice">Sample testimonials are fictional examples. They do not represent actual clients or endorsements.</p>'
      : '') +
    grid(
      db.reviews,
      (r) =>
        '<article class="panel review">' +
        (r.demo === 'Yes' ? '<small>Sample testimonial</small>' : '') +
        '<blockquote>“' +
        e(r.quote) +
        '”</blockquote><h3>' +
        e(r.name) +
        '</h3><p>' +
        e(r.role) +
        ' · ' +
        e(r.place) +
        '</p>' +
        (get('lots', r.lot)
          ? link('market/' + r.lot, e(get('lots', r.lot).name) + i('ArrowUpRight', 16), 'text')
          : '') +
        '</article>',
    ) +
    '<div class="padded">' +
    link('contact/feedback', 'Share feedback', 'btn navy') +
    '</div></section>' +
    contactBar()
  )
}
function featured() {
  return get('lots', 'L102') || db.lots.find((x) => x.category === 'Machinery')
}
function highlight() {
  const x = featured()
  return (
    (x
      ? '<section class="wash"><div class="wrap split story block"><div><h2>Equipment for resale</h2><p>Follow the ' +
        e(x.name) +
        ' from ' +
        e(get('ships', x.ship).name) +
        ' to the inspection floor. Review the specifications and request a delivered price.</p><div class="actions">' +
        link('market/' + x.id, 'View equipment ' + i('ArrowRight'), 'btn navy') +
        link('equipment', 'All B2B equipment', 'text') +
        '</div></div>' +
        img(x) +
        '</div></section>'
      : '') + contactBar()
  )
}
function equipment() {
  const items = db.lots.filter((x) => !['Steel', 'Non-ferrous'].includes(x.category))
  return (
    page(
      'B2B equipment',
      'Marine machinery, electrical systems and deck equipment recovered at Alang.',
      link('market', 'All materials ' + i('ArrowRight'), 'btn navy'),
    ) +
    '<section class="wrap block">' +
    section('Available to buy') +
    grid(
      items.filter((x) => x.status === 'Available'),
      lotCard,
      'four',
    ) +
    '<div class="padded">' +
    section('Awaiting recovery or inspection') +
    '<p>Register interest in a specific item. The yard can contact you once its quantity and condition are confirmed.</p>' +
    grid(
      items.filter((x) => ['Expected', 'Inspection'].includes(x.status)),
      lotCard,
      'four',
    ) +
    '</div></section>' +
    highlight()
  )
}
function story() {
  const lot = get('lots', 'L102'),
    ship = get('ships', lot.ship)
  if (S.demo !== 'Yes' || lot.ship !== 'V6') return ''
  return (
    '<section class="wrap block">' +
    section('From engine room to resale') +
    '<p>Example transaction · Sample specifications and price</p>' +
    [
      [
        'Arrival',
        ship.name +
          ' arrived from ' +
          ship.country +
          ' on ' +
          date(ship.arrival) +
          '. The team identified the generator during the engine room survey.',
      ],
      ['Recovery', 'The alternator, skid and control panel were recorded together as lot ' + lot.id + '.'],
      [
        'Inspection',
        'The yard recorded testing on ' +
          date(lot.inspection) +
          '. Request the test sheet and confirm the rating with your engineer before ordering.',
      ],
      [
        'Purchase',
        'Add the generator to your basket. Choose payment on collection or request a quote for freight to your facility. Save the private link to track the yard’s response.',
      ],
    ]
      .map(
        ([title, desc]) =>
          '<div class="timeline"><strong>' + e(title) + '</strong><p>' + e(desc) + '</p></div>',
      )
      .join('') +
    '</section>'
  )
}
modal.addEventListener('close', () => {
  if (!modal.open) modal.replaceChildren()
})
