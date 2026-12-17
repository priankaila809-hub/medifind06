/* Pharmacy owner pages: verification dashboard, application form, and (after approval) inventory and orders */
const SELL=ok=>[['seller','speedometer2','Overview'],...(ok?[['seller-medicines','capsule','Medicines & Stock'],['seller-inventory','calendar-x','Inventory & Expiry'],['seller-orders','box-seam','Orders'],['seller-sales','graph-up','Sales'],['seller-reviews','star','Reviews'],['seller-requests','clipboard-plus','Requests'],['seller-profile','shop','Pharmacy profile']]:[]),['notifications','bell','Notifications']];
const TAGC={verified:'',approved:'',not_collected:'',submitted:'wa',needs_info:'wa',draft:'wa',pending:'wa',mismatch:'wa',not_found:'no',rejected:'no'};
const tagOf=(map,k)=>`<span class="tag ${TAGC[k]??'wa'}">${map[k]||k}</span>`;
let SERR='';
const formData=el=>Object.fromEntries(new FormData(el.closest('form')));
const seller=fn=>()=>{const u=me();
  if(u?.role!=='pharmacy')return narrow('Pharmacy owners only','<p class="text-center">Log in with a pharmacy owner account.</p><a class="btn btn-g w-100" href="#/login">Log in</a>');
  const p=Verify.mine(u);return p?fn(u,p):shell(CUST,'account','Pharmacy','<div class="cd">No pharmacy is linked to this account.</div>')};
const sellerShell=(u,page,title,body)=>shell(SELL(Verify.isApproved(u)),page,title,body);

function docList(p,edit){
  return Object.keys(DOC_KIND).map(k=>{
    const ds=Verify.docs(p.id,k);
    return `<div class="mb-3"><b>${DOC_KIND[k]}</b> <small class="mu">(PDF, JPG or PNG, max 400 KB, up to ${DOC_MAX[k]})</small>
    ${ds.map(d=>`<div class="line py-1"><span><i class="bi bi-file-earmark"></i> ${esc(d.name)}</span><span>${btn('openDoc',d.id,'Open')} ${edit?btn('delDoc',d.id,'Remove'):''}</span></div>`).join('')||'<div class="mu small">Nothing uploaded yet.</div>'}
    ${edit&&ds.length<DOC_MAX[k]?`<input class="form-control mt-1" type="file" data-doc="${k}" accept=".pdf,.jpg,.jpeg,.png" ${k==='photo'?'multiple':''} aria-label="Upload ${DOC_KIND[k]}">`:''}</div>`}).join('');
}
const attribution=p=>p.place?.source==='google'?'<small class="mu d-block">Location data © Google</small>':p.place?.source==='dev-test'?'<small class="mu d-block">Test listing (development mode only, not Google data)</small>':'';
function placeBlock(p){
  if(p.placeId){const f=placeFresh(p);
    return `<div class="line d-block"><b>${f?esc(p.place.name):'Google listing selected'}</b> ${tagOf(LOC_LABEL,p.locStatus)}<br>${f?`<small class="mu">${esc(p.place.address)}</small>`:'<small class="mu">Place ID saved. Listing details expired (Google allows caching them 30 days); search again to refresh.</small>'}${attribution(p)}</div>`}
  return `<div class="line d-block">${tagOf(LOC_LABEL,p.locStatus)} ${p.mapsUrl?'<small class="mu">Manual location submitted for the administrator to review.</small>':'<small class="mu">No listing chosen yet.</small>'}</div>`;
}
function appForm(p){
  const first=p.appStatus==='draft';
  return `<form id="vform" data-vform>
  <div class="cd mb-3"><h5>Pharmacy and owner</h5><div class="row"><div class="col-sm-6">${field('shop','Pharmacy name','text',p.name)}</div><div class="col-sm-6">${field('ownerName',"Owner's full name",'text',p.ownerName||'')}</div>
  <div class="col-sm-6">${field('phone','Contact number','tel',p.phone||'')}</div><div class="col-sm-6">${field('email','Email','email',p.email||'')}</div></div>${field('address','Complete pharmacy address','text',p.address||'')}</div>
  <div class="cd mb-3"><h5>Google Maps location</h5><p class="mu small">Search for your pharmacy and select your listing. A listing on Google Maps does not prove a legal licence; it is checked separately.</p>
  <div class="input-group mb-2"><input class="form-control" name="locq" value="${esc(LOC.q)}" placeholder="Pharmacy name and area" aria-label="Search Google Maps"><button type="button" class="btn btn-s" data-act="locSearch">Search</button></div>
  ${LOC.msg?`<p class="mu small">${esc(LOC.msg)}</p>`:''}
  ${LOC.results.map((r,i)=>`<div class="line"><div><b>${esc(r.name)}</b><br><small class="mu">${esc(r.address)}</small></div>${btn('locPick',i,'Select')}</div>`).join('')}
  ${LOC.results.length?(LOC.source==='google'?'<small class="mu d-block mb-2">Results © Google</small>':'<small class="mu d-block mb-2">Test listings (development mode only)</small>'):''}
  ${LOC.q&&!LOC.busy?`<p class="mb-2">${btn('locNone',0,'My pharmacy is not listed')}</p>`:''}${placeBlock(p)}
  <label class="form-label w-100 mt-2">Manual location (Google Maps link or coordinates). Use this if you cannot find your listing.<input class="form-control mt-1" name="mapsUrl" value="${esc(p.mapsUrl||'')}" placeholder="https://maps.google.com/... or 23.80, 90.40"></label></div>
  <div class="cd mb-3"><h5>Drug licence and pharmacist</h5><div class="row"><div class="col-sm-6">${field('licNo','Drug licence number','text',p.licNo||'')}</div><div class="col-sm-6">${field('licExp','Licence expiry date','date',p.licExp||'')}</div>
  <div class="col-sm-6">${field('phName','Pharmacist name','text',p.phName||'')}</div><div class="col-sm-6">${field('phReg','Pharmacist registration number','text',p.phReg||'')}</div><div class="col-sm-6">${field('phPhone','Pharmacist phone (optional)','tel',p.phPhone||'','')}</div></div></div>
  <div class="cd mb-3"><h5>Documents</h5>${docList(p,true)}</div>
  <p class="err" role="alert">${esc(SERR)}</p><button type="button" class="btn btn-s" data-act="appSave">Save draft</button> <button type="button" class="btn btn-g" data-act="appSubmit">${first?'Submit application':'Resubmit application'}</button></form>`;
}
const row=(l,v)=>`<div class="line"><span class="mu">${l}</span><span>${v||'—'}</span></div>`;
function appSummary(p){
  return `<div class="cd mb-3">${row('Pharmacy',esc(p.name))}${row('Owner',esc(p.ownerName))}${row('Contact',esc(p.phone)+' · '+esc(p.email))}${row('Address',esc(p.address))}${row('Licence number',esc(p.licNo))}${row('Licence expiry',esc(p.licExp))}${row('Pharmacist',esc(p.phName)+' ('+esc(p.phReg)+')')}</div>
  <div class="cd mb-3"><h5>Location</h5>${placeBlock(p)}</div><div class="cd">${docList(p,false)}</div>`;
}
const statusCards=p=>`<div class="row g-3 mb-3">${[['Application',tagOf(APP_LABEL,p.appStatus)],['Documents',p.appStatus==='submitted'?'<span class="tag wa">Documents Under Review</span>':'<span class="tag">Not under review</span>'],
  ['Location verification',tagOf(LOC_LABEL,p.locStatus)],['Licence verification',tagOf(LIC_LABEL,p.licStatus)]].map(([l,t])=>`<div class="col-6 col-md-3"><div class="cd"><small class="mu d-block mb-1">${l}</small>${t}</div></div>`).join('')}</div>`;

const sellerHome=seller((u,p)=>{
  if(Verify.isApproved(u)){
    const mine=db.orders.filter(o=>o.ph===p.id),st=db.stock.filter(x=>x.ph===p.id&&!x.archived),q=x=>sellable(p.id,x.med);
    return sellerShell(u,'seller','Welcome, '+esc(u.name),`<div class="cd mb-3"><span class="tag">Approved pharmacy</span> <b>${esc(p.name)}</b> <a class="btn btn-g btn-sm" href="#/seller-inventory">Manage inventory</a></div>`+stats([[st.length,'Total medicines','capsule'],[st.filter(x=>x.qty>0).length,'Available','check2-circle'],[st.filter(x=>q(x)>0&&q(x)<=lowAt(x)).length,'Low stock','exclamation-circle'],[st.filter(x=>!q(x)).length,'Out of stock','x-circle'],
      [mine.filter(openOrder).length,'Pending orders','truck'],[mine.filter(o=>o.status==='Delivered').length,'Completed orders','box-seam'],['৳'+salesOf(p.id).revenue,'Total sales','cash'],[db.batches.filter(b=>b.ph===p.id&&b.qty>0&&expiryLevel(b.exp)).length,'Expiry alerts','calendar-x'],[unreadCount(u),'<a href="#/notifications">New notifications</a>','bell']])+
      '<h5>Recent orders</h5>'+card(mine.slice(0,5).map(orderLine),'No orders yet.')+'<h5 class="mt-3">Recently added batches</h5>'+card(db.batches.filter(b=>b.ph===p.id&&med(b.med)).sort((a,b)=>b.id-a.id).slice(0,5).map(b=>`<div class="line"><span>${esc(med(b.med).name)} × ${b.qty}</span><small class="mu">Exp ${b.exp}</small></div>`),'No batches yet.'));
  }
  const msg={draft:['Complete your application','Fill in your pharmacy details and upload your documents, then submit.'],submitted:['Application Pending','An administrator is reviewing your documents. You will be notified of the decision.'],
    needs_info:['Additional information requested','Please update your application as described below and resubmit.'],rejected:['Application rejected','Read the reason below, correct your application and resubmit.']}[p.appStatus];
  return sellerShell(u,'seller','Verification status',`<div class="cd mb-3"><h5>${msg[0]}</h5><p class="mb-2">${msg[1]}</p>
    ${p.reason?`<div class="alert alert-warning mb-2"><b>${p.appStatus==='rejected'?'Rejection reason':'Administrator note'}:</b> ${esc(p.reason)}</div>`:''}
    ${p.licNote&&p.licStatus==='rejected'?`<div class="alert alert-warning mb-2"><b>Licence note:</b> ${esc(p.licNote)}</div>`:''}
    <a class="btn btn-g" href="#/seller-application">${editable(p)?(p.appStatus==='draft'?'Complete application':'Update and resubmit'):'View my application'}</a></div>${statusCards(p)}
    <div class="cd"><i class="bi bi-lock"></i> Until you are approved you cannot manage live inventory, accept orders or appear in the pharmacy list. Location and licence are checked separately.</div>`);
});
const sellerApplication=seller((u,p)=>sellerShell(u,'seller-application','Pharmacy verification',
  (p.reason&&editable(p)?`<div class="alert alert-warning"><b>${p.appStatus==='rejected'?'Rejection reason':'Administrator note'}:</b> ${esc(p.reason)}</div>`:'')+statusCards(p)+(editable(p)?appForm(p):appSummary(p))));
const sellerInventory=seller((u,p)=>Verify.isApproved(u)?inventoryView(SELL(true),'seller-inventory',p.id,''):sellerHome());
const sellerOrders=seller((u,p)=>{
  if(!Verify.isApproved(u))return sellerHome();
  const act=(o,to,l)=>`<button class="btn btn-s" data-act="spOrder" data-v="${o.id}" data-to="${to}">${l}</button>`;
  return sellerShell(u,'seller-orders','Orders',card(db.orders.filter(o=>o.ph===p.id).map(o=>{const i=STATUSES.indexOf(o.status),next=openOrder(o)?STATUSES[i+1]:'';
    return `<div class="line"><div><b>#${o.id}</b> ${esc(o.name)} · ৳${o.total} <span class="tag">${o.status}</span><br><small class="mu">${o.items.map(x=>esc(x.name)+' × '+x.qty).join(', ')}<br>${esc(o.address)} · ${esc(o.phone)}<br>${date(o.at)} · Cash on delivery: ${o.paid?'Payment Collected':'Payment Pending'}</small></div><div class="d-flex gap-2 flex-wrap">${next?act(o,next,i?'Mark '+next:'Accept'):''}${next&&i<3?act(o,'Cancelled',i?'Cancel':'Reject'):''}${o.status==='Delivered'&&!o.paid?btn('spPaid',o.id,'Mark cash collected'):''}</div></div>`}),'No orders yet.'));
});
const VACTIONS={
  locSearch:el=>{if(LOC.busy)return;const d=formData(el);Verify.saveDraft(d);LOC.q=(d.locq||'').trim();LOC.busy=true;LOC.msg='Searching…';LOC.results=[];
    Verify.search(LOC.q).then(r=>{LOC.busy=false;LOC.results=r.results||[];LOC.source=r.source||'';LOC.msg=r.error||(LOC.results.length?'Select your pharmacy:':'No listing found. Choose "My pharmacy is not listed" and enter a manual location.');render(true)})},
  locPick:el=>{Verify.saveDraft(formData(el));const p=Verify.mine(),pl=LOC.results[+el.dataset.v];if(!p||!pl||!editable(p))return;Verify.pick(p,pl,LOC.source);LOC.results=[];LOC.msg=''},
  locNone:el=>{Verify.saveDraft(formData(el));const p=Verify.mine();if(!editable(p))return;Verify.notFound(p);LOC.results=[];LOC.msg='Enter your location manually below; an administrator will review it.'},
  appSave:el=>{const r=Verify.saveDraft(formData(el));SERR=r.error||'';if(!r.error)toast('Draft saved')},
  appSubmit:el=>{const r=Verify.submit(formData(el));SERR=r.error||'';if(!r.error){toast('Application submitted');LOC={q:'',results:[],busy:false,msg:'',source:'',cache:LOC.cache};go('#/seller')}},
  delDoc:el=>Verify.delDoc(el.dataset.v),
  openDoc:el=>{if(!Verify.openDoc(el.dataset.v))toast('You cannot open this document')},
  openNote:el=>{const u=me();if(!u)return;const n=db.notes.find(x=>x.id==el.dataset.v&&x.user===u.id);if(!n)return;n.read=true;if(n.link)go(n.link)},
  readAll:()=>{const u=me();if(!u)return;db.notes.forEach(n=>{if(n.user===u.id)n.read=true})}
};
document.addEventListener('change',async e=>{
  const t=e.target;if(!t.dataset.doc)return;
  const f=$('#vform');if(f)Verify.saveDraft(Object.fromEntries(new FormData(f)));
  let err='';for(const file of t.files){const r=await Verify.addDoc(t.dataset.doc,file);if(r.error){err=r.error;break}}
  t.value='';SERR=err;if(err)toast(err);save();render(true);
});
document.addEventListener('submit',e=>{if(e.target.closest('[data-vform]'))e.preventDefault()});
