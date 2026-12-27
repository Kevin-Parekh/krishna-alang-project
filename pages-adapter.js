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
