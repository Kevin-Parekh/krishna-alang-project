import {readFileSync,writeFileSync,cpSync,mkdirSync} from 'node:fs'
const read=f=>readFileSync(f,'utf8')
const save=(f,s)=>writeFileSync('docs/'+f,s)
mkdirSync('docs',{recursive:true})
cpSync('public','docs',{recursive:true})
save('.nojekyll','')
save('index.html',read('public/index.html').replaceAll('="/','="./').replace('<body>',`<body>
<div class="preview">Interactive demo · Changes stay in this tab. No real orders or emails. <a href="#admin">Try the staff panel</a></div>`))
save('style.css',read('public/style.css').replaceAll('url(/','url(./')+
'\n.preview{background:#09243d;color:white;text-align:center;padding:7px 16px;font-size:13px}.preview a{font-weight:700;text-decoration:underline;margin-left:8px}')
let s=read('public/app.js')
const replace=(a,b,content)=>{const i=s.indexOf(a),j=s.indexOf(b,i);if(i<0||j<i)throw Error(a);s=s.slice(0,i)+content+'\n'+s.slice(j)}
replace('async function api(', 'function dialog(', read('seed.js').replace('export function seed','function seed')+'\n'+read('pages-adapter.js'))
replace('const contactFields =','const demoNotice =',`const contactFields=()=>'<input type="hidden" name="name" value="Demo buyer"><input type="hidden" name="email" value="buyer@example.org"><input type="hidden" name="phone" value=""><p class="notice">Please use sample details only. You can see the result in the staff demo.</p>'`)
replace('const demoNotice =','function reach(', "const demoNotice=()=>''")
replace('function trackPage(r)', 'async function render(', `function trackPage(r){
 if(!r)return page('Demo requests')+'<section class="wrap block">'+(example.requests.length?example.requests.map(q=>link(tracked(q),e(q.type+' · '+q.id),'timeline')).join(''):empty('No demo requests yet','Try the contact form or marketplace.',link('market','Explore marketplace','btn navy')))+'</section>'
 return '<section class="narrow block"><h1>Demo request</h1><div class="panel stack">'+requestSummary(r)+(r.reply?'<p>'+e(r.reply)+'</p>':'')+(r.status==='Quoted'?'<form id="accept">'+send('Accept demo offer')+'</form>':'')+'<small>Only visible in this tab until refresh. No order or message was sent.</small>'+link('admin','Review in staff panel','btn navy')+link('market','Explore marketplace','text')+'</div></section>'
}`)
s=s.replaceAll('/media/','./media/').replaceAll('/brand.svg','./brand.svg')
.replaceAll('Staff sign in','Staff demo').replaceAll('Staff portal','Staff demo')
.replaceAll('Track a request','Demo requests').replaceAll('Track a previous request','Your demo requests')
.replaceAll("location.origin + '/#'","location.origin + location.pathname + '#'")
.replaceAll("localStorage.getItem('cart')","null").replace("localStorage.setItem('cart', JSON.stringify(cart))",'')
.replaceAll('Request saved ·','Demo saved ·').replaceAll('Place order','Simulate order').replaceAll('Send quote request','Preview quote request').replaceAll('Send enquiry','Simulate enquiry')
save('app.js',s)
s=read('public/admin.js').replace("button('logout', i('LogOut', 17) + ' Sign out', 'text')","button('logout', 'Reset demo', 'text')").replace('Yard office</h1>','Yard office demo</h1>')
replace("      button('copy', i('Copy', 16) + ' Copy link'", "      (readonly", "      link(tracked(r),'View as buyer','text') + '</div>' +")
s=s.replace('Save first, then open the request again to draft an email. Cancellation restores the reserved quantity.','Save changes, then open the request again and select View as buyer.')
save('admin.js',s)
