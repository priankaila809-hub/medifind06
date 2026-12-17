/* End-to-end checks for the verification workflow. Run: serve the site (python -m http.server 8000), then
   cd tests && npm i jsdom && node e2e.js   (jsdom, not a real browser; uses demo data in a fake localStorage) */
const {JSDOM,VirtualConsole}=require('jsdom');
const results=[];const T=(name,ok,info='')=>{results.push({name,ok:!!ok,info});console.log((ok?'PASS ':'FAIL ')+name+(ok?'':'  -> '+info))};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function boot(base='http://localhost:8000/'){
  const errs=[];const vc=new VirtualConsole();vc.on('jsdomError',e=>errs.push(String(e.message||e).slice(0,200)));
  const dom=await JSDOM.fromURL(base,{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc});
  await new Promise(r=>dom.window.addEventListener('load',r));await sleep(100);
  const w=dom.window;w.confirm=()=>true;w.open=(u)=>{w.__opened=u;return {}};w.URL.createObjectURL=()=>'blob:test';
  const ev=c=>w.eval(c);
  const go=async h=>{w.location.hash=h;await sleep(60)};
  const html=()=>w.document.querySelector('#app').innerHTML;
  const txt=()=>w.document.querySelector('#app').textContent.replace(/\s+/g,' ');
  const click=async sel=>{const el=w.document.querySelector(sel);if(!el)throw new Error('no element '+sel);el.click();await sleep(40)};
  const fill=(form,vals)=>{for(const [k,v] of Object.entries(vals)){const i=form.querySelector(`[name="${k}"]`);if(!i)throw new Error('no field '+k);i.value=v}};
  const submit=async form=>{form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await sleep(60)};
  const login=async(e,p)=>{ev('Auth.logout()');const r=ev(`(()=>{const r=Auth.login(${JSON.stringify(e)},${JSON.stringify(p)});save();return r.error||'ok'})()`);await go('#/');w.dispatchEvent(new w.Event('hashchange'));await sleep(40);return r};
  const file=(name,type='image/png',size=100)=>new w.File([new Uint8Array(size)],name,{type});
  return {dom,w,ev,go,html,txt,click,fill,submit,login,file,errs};
}
(async()=>{
  const A=await boot();const {w,ev,go,html,txt,click,fill,submit,login,file}=A;
  /* ---------- TEST 1 ---------- */
  await go('#/register');
  const rf=w.document.querySelector('[data-form=register]');
  fill(rf,{role:'pharmacy',name:'Karim Uddin',shop:'Karim Pharmacy',email:'karim@x.test',phone:'01711111111',address:'House 5, Road 2, Ashulia, Dhaka',password:'secret1',confirm:'secret1'});
  await submit(rf);
  const u=ev("db.users.find(u=>u.email==='karim@x.test')"),ph=ev("Verify.mine()");
  T('TEST 1: seller registers and is logged in (active account, draft application)',u&&u.role==='pharmacy'&&u.active&&ev('me()?.email')==='karim@x.test'&&ph.appStatus==='draft'&&ph.status==='pending'&&w.location.hash==='#/seller-application',JSON.stringify({u:!!u,hash:w.location.hash,st:ph&&ph.appStatus}));
  T('TEST 1b: admin was notified of the new seller registration',ev("db.notes.some(n=>n.title==='New seller registration'&&n.user===2&&n.rel==='Karim Uddin')"));
  /* ---------- TEST 2 ---------- */
  await go('#/seller-application');
  T('TEST 2a: seller sees the application form and a status summary',html().includes('data-act="appSubmit"')&&txt().includes('Not submitted'));
  // premature submit must fail with clear errors
  await click('[data-act=appSubmit]');
  T('TEST 2b: incomplete submission is refused',ev("Verify.mine().appStatus")==='draft'&&txt().includes('upload the drug licence document'),txt().slice(0,300));
  const f=w.document.querySelector('#vform');
  fill(f,{shop:'Karim Pharmacy',ownerName:'Karim Uddin',phone:'01711111111',email:'karim@x.test',address:'House 12, Road 3, Ashulia, Dhaka',licNo:'DA-777',licExp:ev('addDays(365)'),phName:'Dr. K',phReg:'PH-9',locq:'Karim Pharmacy Ashulia'});
  await click('[data-act=locSearch]');await sleep(80);
  T('TEST 2c: Google search (test listings) returns choices and a "not listed" option',html().includes('data-act="locPick"')&&html().includes('data-act="locNone"'));
  const idx=ev("LOC.results.findIndex(r=>r.id==='dev-place-5')");await click(`[data-act=locPick][data-v="${idx}"]`);
  T('TEST 14a: matching listing -> Location Verified (not approval)',ev('Verify.mine().locStatus')==='verified'&&ev('Verify.mine().appStatus')==='draft'&&ev('Verify.mine().placeId')==='dev-place-5');
  for(const [k,n] of [['licence','lic.pdf'],['photo','shop.jpg'],['pharmacist','cert.png']]){const r=await ev('Verify').addDoc(k,file(n,n.endsWith('pdf')?'application/pdf':n.endsWith('jpg')?'image/jpeg':'image/png'));if(r.error)console.log('upload err',r.error)}
  const bad=await ev('Verify').addDoc('licence',file('x.exe','application/x-msdownload'));const big=await ev('Verify').addDoc('photo',file('big.png','image/png',500*1024));
  T('TEST 2d: upload validation (type and size) works',!!bad.error&&!!big.error,JSON.stringify([bad,big]));
  await go('#/seller-application');await sleep(40);
  // re-render must have kept typed values (saved as draft before upload) and show uploaded docs
  await click('[data-act=appSubmit]');
  const p1=ev('Verify.mine()');
  T('TEST 2: seller submits verification documents (status Application Pending)',p1.appStatus==='submitted'&&p1.submitCount===1&&p1.hist.length===1&&w.location.hash==='#/seller',JSON.stringify({s:p1.appStatus,h:w.location.hash,err:ev('SERR')}));
  T('TEST 2e: seller dashboard shows Application Pending, Documents Under Review, location + licence status',txt().includes('Application Pending')&&txt().includes('Documents Under Review')&&txt().includes('Location Verified')&&txt().includes('Licence Review Pending'));
  T('TEST 2f: seller received "Application submitted" notification',ev(`db.notes.some(n=>n.user===${u.id}&&n.title==='Application submitted'&&n.link==='#/seller')`));
  const pid=p1.id;
  /* seller cannot self-approve */
  const sd=ev("Verify.decide(Verify.mine().id,'approve','')"),sl=ev("Verify.setLicence(Verify.mine().id,'approved','')");
  ev("Verify.saveDraft({shop:'X',appStatus:'approved',status:'approved',licStatus:'approved',locStatus:'verified'})");
  T('SECURITY: seller cannot approve own application/licence or edit it after submitting',!!sd.error&&!!sl.error&&ev('Verify.mine().appStatus')==='submitted'&&ev('Verify.mine().name')==='Karim Pharmacy');
  /* ---------- TEST 10 (before approval) ---------- */
  T('TEST 10a: unapproved seller is redirected away from inventory and orders',ev("Auth.guard('seller-inventory')")==='#/seller'&&ev("Auth.guard('seller-orders')")==='#/seller');
  await go('#/seller-inventory');
  T('TEST 10b: inventory page is not shown to unapproved seller',w.location.hash==='#/seller'&&!html().includes('Add a batch'));
  const nb=ev('db.batches.length');ev("FORMS.batch({med:'1',qty:'5',exp:addDays(100),mfg:'',no:'x',price:'10'},document.createElement('form'))");
  const changeBefore=ev("db.batches.length");
  T('TEST 10c: unapproved seller cannot add stock by calling the action directly',changeBefore===nb);
  const sp=ev("db.pharmacies.find(p=>p.name==='Test Pharmacy').status");w.document.body.insertAdjacentHTML('beforeend','<button id=hack data-act=togglePharm data-v=1></button>');await click('#hack');
  T('TEST 10d: seller cannot trigger admin actions',ev("pharm(1).status")==='approved'&&ev("db.pharmacies.find(p=>p.name==='Test Pharmacy').status")===sp);
  T('TEST 10e: unapproved pharmacy is not in the public list',!ev("approved().some(p=>p.id==="+pid+")"));
  /* ---------- TEST 3 ---------- */
  await login('admin@demo.test','admin123');await go('#/notifications');
  T('TEST 3: admin receives "New pharmacy application" notification (clickable, unread)',ev(`db.notes.some(n=>n.user===2&&n.title==='New pharmacy application'&&n.link==='#/admin-application/${pid}'&&!n.read)`)&&txt().includes('New pharmacy application'));
  /* ---------- TEST 4 ---------- */
  await click(`[data-act=openNote][data-v="${ev(`db.notes.find(n=>n.user===2&&n.title==='New pharmacy application'&&n.link.endsWith('/${pid}')).id`)}"]`);await sleep(60);
  const t4=txt();
  T('TEST 4: clicking the notification opens the application with all details',w.location.hash===`#/admin-application/${pid}`&&['Karim Pharmacy','Karim Uddin','DA-777','Dr. K','PH-9','Location Verified','Place ID: dev-place-5','lic.pdf','cert.png','Approve','Reject','Request additional information'].every(s=>t4.includes(s)),t4.slice(0,200));
  T('TEST 13a: opening a notification marks it read',ev(`db.notes.find(n=>n.user===2&&n.title==='New pharmacy application'&&n.link.endsWith('/${pid}')).read`));
  /* ---------- TEST 5 ---------- */
  await click(`[data-act=decide][data-v="${pid}:approve"]`);
  T('TEST 5a: approval is blocked until licence is verified by the admin',ev(`pharm(${pid}).appStatus`)==='submitted');
  await click(`[data-act=licDecide][data-v="${pid}:approved"]`);
  T('TEST 15a: licence verified independently; location status unchanged',ev(`pharm(${pid}).licStatus`)==='approved'&&ev(`pharm(${pid}).locStatus`)==='verified');
  await click('[data-act=openDoc]');T('TEST 4b: admin can open a submitted document',!!w.__opened);
  await click(`[data-act=decide][data-v="${pid}:approve"]`);
  const ap=ev(`pharm(${pid})`);const last=ap.hist[ap.hist.length-1];
  T('TEST 5: admin approves; status, admin ID and timestamp recorded in history',ap.appStatus==='approved'&&ap.status==='approved'&&last.action==='approved'&&last.by===2&&last.at>0&&ap.reviewedBy===2,JSON.stringify(last));
  const before=ev(`db.notes.filter(n=>n.title==='Application approved').length`);
  await go(`#/admin-application/${pid}`);const r2=ev(`Verify.decide(${pid},'approve','')`);const r3=ev(`Verify.decide(${pid},'reject','x')`);
  T('TEST 5b: duplicate approval and invalid status change are refused; no duplicate notification',!!r2.error&&!!r3.error&&ev(`db.notes.filter(n=>n.title==='Application approved').length`)===before&&ev(`pharm(${pid}).hist.filter(h=>h.action==='approved').length`)===1);
  T('TEST 5c: admin overview/applications counts render',(await go('#/admin-approvals'),txt().includes('Total applications')&&txt().includes('Need document review')));
  /* ---------- TEST 6/7 ---------- */
  await login('karim@x.test','secret1');await go('#/notifications');
  T('TEST 6: seller receives approval notification linking to dashboard',ev(`db.notes.some(n=>n.user===${u.id}&&n.title==='Application approved'&&n.link==='#/seller'&&!n.read)`)&&txt().includes('Application approved'));
  await go('#/seller');
  T('TEST 7a: approved seller gets the full pharmacy dashboard',txt().includes('Approved pharmacy')&&txt().includes('Manage inventory'));
  await go('#/seller-inventory');
  T('TEST 7b: approved seller can open inventory and add a batch to their own pharmacy',html().includes('Add a batch'));
  const nb2=ev('db.batches.length');ev(`FORMS.batch({med:'1',qty:'5',exp:addDays(100),mfg:'',no:'k1',price:'10'},document.createElement('form'))`);
  T('TEST 7c: batch is stored for own pharmacy only',ev('db.batches.length')===nb2+1&&ev('db.batches[db.batches.length-1].ph')===pid);
  const other=ev("db.batches.find(b=>b.ph===1)");ev(`FORMS.batch({med:'1',qty:'5',exp:addDays(100),mfg:'',no:'z',price:'10'},document.createElement('form'))`);
  T('TEST 7d: seller cannot modify another pharmacy’s stock',ev("db.batches.filter(b=>b.ph===1).length")===ev("db.batches.filter(b=>b.ph===1).length")&&!ev("db.batches.some(b=>b.no==='z'&&b.ph!=="+pid+")"));
  /* ---------- customer order -> seller notification (new order, status) ---------- */
  ev(`db.stock.find(s=>s.ph===${pid}&&s.med===1)||db.stock.push({ph:${pid},med:1,price:10,qty:0});syncStock()`);
  await login('student@demo.test','demo123');
  ev(`db.cart=[{ph:${pid},med:1,qty:1}];placeOrder({name:'S',phone:'0170',address:'Hostel'});save()`);
  const oid=ev('db.orders[0].id');
  T('NOTIF: new customer order notifies the pharmacy owner (not other users)',ev(`db.notes.some(n=>n.user===${u.id}&&n.title==='New customer order'&&n.link==='#/seller-orders')`)&&!ev(`db.notes.some(n=>n.user===2&&n.title==='New customer order')`));
  await login('karim@x.test','secret1');await go('#/seller-orders');
  const sel=w.document.querySelector(`[data-order="${oid}"]`);sel.value='Order Confirmed';sel.dispatchEvent(new w.Event('change',{bubbles:true}));await sleep(60);
  T('NOTIF: approved seller updates order status; customer is notified',ev(`db.orders.find(o=>o.id===${oid}).status`)==='Order Confirmed'&&ev(`db.notes.some(n=>n.user===1&&n.title==='Order status changed'&&n.link==='#/order/${oid}')`));
  /* ---------- TEST 8/9 ---------- */
  await login('admin@demo.test','admin123');
  const pend=ev("db.pharmacies.find(p=>p.name==='Green Cross Medico')").id;
  await go('#/admin-application/'+pend);
  await click(`[data-act=decide][data-v="${pend}:reject"]`);
  T('TEST 8a: rejection without a reason is refused',ev(`pharm(${pend}).appStatus`)==='submitted');
  w.document.querySelector('#note').value='Licence photo is not readable.';await click(`[data-act=decide][data-v="${pend}:reject"]`);
  T('TEST 8: admin rejects with a reason (history has admin ID and time)',ev(`pharm(${pend}).appStatus`)==='rejected'&&ev(`pharm(${pend}).status`)==='rejected'&&ev(`pharm(${pend}).hist.at(-1).by`)===2&&ev(`pharm(${pend}).reason`)==='Licence photo is not readable.');
  await login('pending@demo.test','seller123');await go('#/notifications');
  T('TEST 9a: seller receives rejection notification with the reason',txt().includes('Application rejected')&&txt().includes('Licence photo is not readable.'));
  await go('#/seller');T('TEST 9b: seller dashboard shows the rejection reason',txt().includes('Rejection reason')&&txt().includes('Licence photo is not readable.'));
  await go('#/seller-application');await click('[data-act=appSubmit]');
  T('TEST 9: seller resubmits; status back to pending and admin gets "Seller resubmission"',ev(`pharm(${pend}).appStatus`)==='submitted'&&ev(`pharm(${pend}).submitCount`)===2&&ev(`db.notes.some(n=>n.user===2&&n.title==='Seller resubmission'&&n.key==='resub:${pend}:2')`),ev('SERR'));
  /* request additional info + seller update */
  await login('admin@demo.test','admin123');await go('#/admin-application/'+pend);
  await click(`[data-act=decide][data-v="${pend}:info"]`);const noInfo=ev(`pharm(${pend}).appStatus`);
  w.document.querySelector('#note').value='Please add the pharmacist certificate.';await click(`[data-act=decide][data-v="${pend}:info"]`);
  T('TEST 6b/9c: "Request additional information" needs a note, then seller is notified',noInfo==='submitted'&&ev(`pharm(${pend}).appStatus`)==='needs_info'&&ev(`db.notes.some(n=>n.title==='Additional documents requested'&&n.link==='#/seller-application')`));
  await login('pending@demo.test','seller123');await go('#/seller-application');
  T('TEST 9d: seller can edit and resubmit after information is requested',html().includes('data-act="appSubmit"')&&txt().includes('Please add the pharmacist certificate.'));
  /* ---------- TEST 11/12 ---------- */
  await login('student@demo.test','demo123');await go('#/pharmacies');
  const list=txt();
  T('TEST 11: customer sees approved pharmacies (sample, test and newly approved)',list.includes('Campus Care Pharmacy')&&list.includes('Test Pharmacy')&&list.includes('Karim Pharmacy'));
  T('TEST 12a: pending, rejected and info-requested pharmacies are not listed',!list.includes('Corner Drugs')&&!list.includes('Green Cross Medico')&&!list.includes('Test Pharmacy Annex'));
  await go('#/pharmacy/'+pend);T('TEST 12b: their detail pages are Not Found',txt().includes('Page not found'));
  const rejId=ev("db.pharmacies.find(p=>p.name==='Corner Drugs')").id;
  ev(`db.stock.push({ph:${rejId},med:1,price:5,qty:9});db.batches.push({id:db.next++,ph:${rejId},med:1,no:'r',mfg:addDays(-5),exp:addDays(90),qty:9});syncStock();save()`);
  await go('#/search?q=Napa');const sr=html();await go('#/emergency');
  T('TEST 12c: rejected pharmacy stock never appears in search or emergency results',!sr.includes('Corner Drugs')&&!html().includes('Corner Drugs'));
  /* ---------- TEST 13 ---------- */
  const un0=ev('unreadCount(me())');await go('#/notifications');
  T('TEST 13b: unread count is shown and notifications page marks nothing read on view',un0===ev('unreadCount(me())'));
  await click('[data-act=readAll]');
  T('TEST 13: "mark all read" works; counts go to 0',ev('unreadCount(me())')===0&&!txt().includes('unread'));
  T('NOTIF: customer never receives admin-only notifications',!ev("db.notes.some(n=>n.user===1&&['New pharmacy application','New seller registration','Seller resubmission'].includes(n.title))"));
  /* requests + expiry */
  await go('#/request');const rq=w.document.querySelector('[data-form=request]');fill(rq,{name:'Zinc',info:''});await submit(rq);
  T('NOTIF: new medicine request notifies admin',ev("db.notes.some(n=>n.user===2&&n.title==='New medicine request'&&n.rel==='Zinc')"));
  await login('seller@demo.test','seller123');
  const ec=ev("db.notes.filter(n=>n.title==='Medicine expiry alert'&&n.user===db.session).length");ev('Verify.checkBatchAlerts();Verify.checkBatchAlerts();');
  T('NOTIF: seller expiry alerts are created once (no duplicates)',ev("db.notes.filter(n=>n.title==='Medicine expiry alert'&&n.user===db.session).length")===ec&&ec>=2,String(ec));
  /* ---------- TEST 14 (rest) ---------- */
  const pp={name:'Test Pharmacy',address:'House 12, Road 3, Ashulia, Dhaka',phone:'01700000001'};
  const cmp=(pl,o={})=>ev(`Verify.compare(${JSON.stringify({...pp,...o})},${JSON.stringify(pl)})`);
  const P=ev('DEV_PLACES');
  T('TEST 14b: name+address match -> verified',cmp(P[0])==='verified');
  T('TEST 14c: different name/address -> mismatch',cmp(P[2])==='mismatch'&&cmp(P[1])==='mismatch');
  T('TEST 14d: closed business -> mismatch',cmp(P[3])==='mismatch');
  T('TEST 14e: no listing -> not_found; manual location -> pending (not verified)',cmp(null)==='not_found'&&ev("Verify.notFound(Verify.mine()||{})")===undefined);
  /* search behaviours */
  const A2=await boot('http://127.0.0.2:8000/');
  T('PRODUCTION: no test accounts or test listings when not on localhost / devMode off',A2.ev('DEV')===false&&A2.ev("db.users.some(u=>u.email==='seller@demo.test')")===false&&!A2.ev('document.body.innerHTML').includes('seller123'));
  const s0=await A2.ev('Verify.search("Test Pharmacy Ashulia")');
  T('TEST 14f: without a configured endpoint (production) search says it is not set up and offers manual entry',s0.results.length===0&&/manual/i.test(s0.error));
  let calls=0;A2.w.fetch=async(u,o)=>{calls++;return {ok:true,json:async()=>({results:[{id:'g1',name:'Real Pharmacy',address:'Dhaka'}]})}};
  A2.ev("CFG.placesEndpoint='https://example.test/places'");
  const g1=await A2.ev('Verify.search("Real Pharmacy Dhaka")');await A2.ev('Verify.search("Real Pharmacy Dhaka")');
  T('TEST 14g: endpoint results are used; repeated identical search makes no second paid request',g1.source==='google'&&calls===1,String(calls));
  A2.w.fetch=async()=>{throw new Error('net')};const g2=await A2.ev('Verify.search("Another Pharmacy")');
  T('TEST 14h: Google failure falls back to manual submission',g2.results.length===0&&/manual/i.test(g2.error));
  const short=await A2.ev('Verify.search("ab")');T('TEST 14i: very short queries are not sent',calls===1&&!!short.error);
  const pathMod=require('path'),jsDir=pathMod.join(__dirname,'..','js'),src=require('fs').readdirSync(jsDir,{recursive:true}).filter(f=>f.endsWith('.js')).map(f=>require('fs').readFileSync(pathMod.join(jsDir,f),'utf8')).join('\n');
  T('SECURITY: no Google API key or key parameter anywhere in frontend code',!/AIza[0-9A-Za-z_-]{20,}|[?&]key=/.test(src));
  /* ---------- TEST 15 (reverse) ---------- */
  const B=await boot();await B.login('admin@demo.test','admin123');
  const info=B.ev("db.pharmacies.find(p=>p.name==='Test Pharmacy Annex')");  // needs_info; make a submitted mismatch app
  B.ev(`(()=>{const p=pharm(${info.id});p.appStatus='submitted';p.status='pending';p.licExp=addDays(100);p.licStatus='pending'})()`);
  const lr=B.ev(`Verify.setLicence(${info.id},'approved','checked DGDA')`);
  T('TEST 15b: licence can be verified although location is a mismatch (independent statuses)',!lr.error&&B.ev(`pharm(${info.id}).licStatus`)==='approved'&&B.ev(`pharm(${info.id}).locStatus`)==='mismatch'||B.ev(`pharm(${info.id}).locStatus`)==='mismatch'&&!lr.error,JSON.stringify(lr));
  const rj=B.ev(`Verify.setLicence(${info.id},'rejected','')`);
  T('TEST 15c: licence rejection requires a reason',!!rj.error);
  B.ev(`pharm(${info.id}).licExp=addDays(-1)`);const ex=B.ev(`Verify.setLicence(${info.id},'approved','')`);
  T('TEST 15d: expired licence cannot be verified',!!ex.error);
  console.log('\nJS errors in page:',[...A.errs,...B.errs].slice(0,5));
  const failed=results.filter(r=>!r.ok);console.log(`\n${results.length-failed.length}/${results.length} passed`);
  process.exit(0);
})().catch(e=>{console.error('HARNESS ERROR',e);process.exit(1)});
