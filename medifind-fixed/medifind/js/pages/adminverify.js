/* Admin pharmacy approval: dashboard counts, application list, detailed review */
const adminA=fn=>(id,q)=>admin(()=>fn(id,q))();
const apps=()=>db.pharmacies.filter(p=>p.appStatus&&p.appStatus!=='draft');
const mark=b=>b===null||b===undefined?'<span class="mu">n/a</span>':b?'<span class="text-success"><i class="bi bi-check-circle-fill"></i> match</span>':'<span class="text-danger"><i class="bi bi-x-circle-fill"></i> differs</span>';
const FILTERS=[['all','All'],['submitted','Pending'],['needs_info','Info requested'],['approved','Approved'],['rejected','Rejected']];

const adminApprovals=adminA((_,q)=>{
  const f=q.get('s')||'all',all=apps(),list=all.filter(p=>f==='all'||p.appStatus===f).sort((a,b)=>(b.submittedAt||0)-(a.submittedAt||0));
  const review=all.filter(p=>p.appStatus==='submitted'&&(p.licStatus==='pending'||!Verify.docs(p.id,'licence').length)).length;
  return shell(ADM,'admin-approvals','Pharmacy Applications',stats([[all.length,'Total applications','inboxes'],[all.filter(p=>p.appStatus==='submitted').length,'Pending','hourglass-split'],
    [all.filter(p=>p.appStatus==='approved').length,'Approved','patch-check'],[all.filter(p=>p.appStatus==='rejected').length,'Rejected','x-octagon'],[review,'Need document review','file-earmark-medical']])+
    `<p>${FILTERS.map(([k,l])=>`<a class="btn btn-sm ${f===k?'btn-g':'btn-s'}" href="#/admin-approvals?s=${k}">${l}</a>`).join(' ')}</p>`+
    card(list.map(p=>`<div class="line"><div><b>${esc(p.name)}</b><br><small class="mu">Owner: ${esc(who(p.owner))} · ${p.submittedAt?date(p.submittedAt):'sample pharmacy'}</small></div><div>${tagOf(APP_LABEL,p.appStatus)}<br>${tagOf(LOC_LABEL,p.locStatus)} ${tagOf(LIC_LABEL,p.licStatus)}</div><a class="btn btn-g btn-sm" href="#/admin-application/${p.id}">Review</a></div>`),'No applications here.'));
});

function mapBlock(p,c,fresh){
  if(!p.placeId)return '<p class="mb-1">No Google listing selected.</p>';
  const id=`<small class="mu">Place ID: ${esc(p.placeId)}</small>${attribution(p)}`;
  if(!fresh||!c)return '<p class="mu">Listing details expired (Google 30-day cache limit). Only the Place ID is kept.</p>'+id;
  const r=(l,a,b,m)=>`<tr><td>${l}</td><td>${a}</td><td>${b}</td><td>${m}</td></tr>`,pl=p.place;
  return `<div class="table-responsive"><table class="table table-sm"><tr><th></th><th>Submitted</th><th>Map listing</th><th></th></tr>`+
    r('Name',esc(p.name),esc(pl.name),mark(c.name))+r('Address',esc(p.address),esc(pl.address),mark(c.address))+r('Phone',esc(p.phone),esc(pl.phone||'—'),mark(c.phone))+
    r('Business status','',esc(pl.businessStatus||'—'),mark(c.open))+r('Coordinates','',pl.lat+', '+pl.lng,'')+`</table></div>`+id;
}

const adminApplication=adminA(id=>{
  const p=pharm(id);if(!p||!p.appStatus||p.appStatus==='draft')return shell(ADM,'admin-approvals','Application not found','<a class="btn btn-g" href="#/admin-approvals">Back to applications</a>');
  const o=db.users.find(u=>u.id===p.owner)||{},c=Verify.checks(p,p.place),open=p.appStatus==='submitted',fresh=placeFresh(p);
  const docs=k=>Verify.docs(p.id,k).map(d=>`<div class="line py-1"><span><i class="bi bi-file-earmark"></i> ${esc(d.name)} <small class="mu">${date(d.at)}</small></span><span>${btn('openDoc',d.id,'Open')}</span></div>`).join('')||'<p class="mu mb-0">Nothing uploaded.</p>';
  const exp=p.licExp&&p.licExp<=today();
  return shell(ADM,'admin-approvals',esc(p.name),`<p><a href="#/admin-approvals">← All applications</a> · ${tagOf(APP_LABEL,p.appStatus)} <span class="mu">Submitted ${p.submittedAt?date(p.submittedAt):'—'} · attempt ${p.submitCount||1}</span></p>
  ${p.reason?`<div class="alert alert-warning"><b>Last decision note:</b> ${esc(p.reason)}</div>`:''}
  <div class="row g-3 mb-3"><div class="col-md-6"><div class="cd"><h5>Pharmacy</h5>${row('Name',esc(p.name))}${row('Address',esc(p.address))}${row('Phone',esc(p.phone))}${row('Email',esc(p.email))}</div></div>
  <div class="col-md-6"><div class="cd"><h5>Owner account</h5>${row('Full name',esc(p.ownerName))}${row('Account name',esc(o.name))}${row('Account email',esc(o.email))}${row('Account phone',esc(o.phone))}</div></div></div>
  <div class="cd mb-3"><h5>Google Maps location check ${tagOf(LOC_LABEL,p.locStatus)}</h5><p class="mu small">This only compares a map listing with the submitted details. It does not prove the pharmacy is licensed, and it never approves anything.</p>
  ${mapBlock(p,c,fresh)}
  ${p.mapsUrl?`<p class="mb-0 mt-2"><b>Manual location from seller:</b> ${esc(p.mapsUrl)}</p>`:''}</div>
  <div class="cd mb-3"><h5>Licence verification ${tagOf(LIC_LABEL,p.licStatus)}</h5><p class="mu small">Check the number and expiry against official DGDA records yourself. MediFind does not verify licences automatically.</p>
  ${row('Licence number',esc(p.licNo))}${row('Expiry date',esc(p.licExp)+(exp?' <span class="tag no">Expired</span>':''))}${p.licNote?row('Licence note',esc(p.licNote)):''}<h6 class="mt-3">Licence documents</h6>${docs('licence')}</div>
  <div class="cd mb-3"><h5>Pharmacist</h5>${row('Name',esc(p.phName))}${row('Registration number',esc(p.phReg))}${row('Phone',esc(p.phPhone))}<h6 class="mt-3">Pharmacist certificate</h6>${docs('pharmacist')}</div>
  <div class="cd mb-3"><h5>Pharmacy photographs</h5>${Verify.docs(p.id,'photo').map(d=>`<img src="${/^data:image\//.test(d.data)?esc(d.data):''}" alt="${esc(d.name)}" style="height:90px;margin:4px;border-radius:8px;border:1px solid #ddd">`).join('')||'<p class="mu mb-0">None.</p>'}</div>
  ${open?`<div class="cd mb-3"><h5>Decision</h5><label class="form-label w-100">Note or reason (required to reject, request information, or reject the licence)<textarea class="form-control mt-1" id="note" rows="2"></textarea></label>
   <p class="mb-2">Licence: <button class="btn btn-s btn-sm" data-act="licDecide" data-v="${p.id}:approved">Licence verified</button> <button class="btn btn-s btn-sm" data-act="licDecide" data-v="${p.id}:rejected">Licence not verified</button></p>
   <button class="btn btn-g" data-act="decide" data-v="${p.id}:approve">Approve</button> <button class="btn btn-s" data-act="decide" data-v="${p.id}:reject">Reject</button> <button class="btn btn-s" data-act="decide" data-v="${p.id}:info">Request additional information</button></div>`:`<div class="cd mb-3 mu">No decision is possible while the status is "${APP_LABEL[p.appStatus]}".</div>`}
  <div class="cd"><h5>History</h5>${(p.hist||[]).slice().reverse().map(h=>`<div class="line"><div><b>${esc(h.action.replace('_',' '))}</b> <small class="mu">${esc(h.from)} → ${esc(h.to)}</small>${h.note?`<br>${esc(h.note)}`:''}</div><small class="mu">${esc(h.byName)} (ID ${h.by}) · ${date(h.at)}</small></div>`).join('')||'<p class="mu mb-0">No history yet.</p>'}</div>`);
});

Object.assign(VACTIONS,{
  decide:el=>{const [id,a]=el.dataset.v.split(':'),r=Verify.decide(+id,a,$('#note')?.value);if(r.error)toast(r.error);else toast('Application '+({approve:'approved',reject:'rejected',info:'sent back for more information'})[a])},
  licDecide:el=>{const [id,a]=el.dataset.v.split(':'),r=Verify.setLicence(+id,a,$('#note')?.value);if(r.error)toast(r.error);else toast('Licence marked '+(a==='approved'?'verified':'not verified'))}
});
