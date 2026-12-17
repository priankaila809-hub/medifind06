/* Customer reminders and admin inventory with expiry alerts */
const expiryTag=d=>{const l=expiryLevel(d),n=daysLeft(d);return l==='expired'?'<span class="tag no">Expired</span>':l?`<span class="tag ${l===7?'no':'wa'}">${n} day(s) left</span>`:'<span class="tag">OK</span>'};
let remEdit=0,invPh=1;
const reminders=customer(()=>{
  const mine=db.reminders.filter(r=>r.user===db.session).sort((a,b)=>a.exp.localeCompare(b.exp)),r=mine.find(x=>x.id===remEdit)||{};
  return shell(CUST,'reminders','Medicine Reminders',`<div class="cd mb-3"><form data-form="reminder">${field('name','Medicine name','text',r.name||'')}${field('exp','Expiry date (printed on the pack)','date',r.exp||'')}<p class="err" role="alert"></p><button class="btn btn-g">${r.id?'Save changes':'Add reminder'}</button> ${r.id?btn('editRem',0,'Cancel'):''}</form><p class="mu small mt-2 mb-0">You get an alert 30, 15 and 7 days before, and on expiry, whenever you open MediFind.</p></div>`
  +card(mine.map(x=>`<div class="line"><div><b>${esc(x.name)}</b><br><small class="mu">Expires ${x.exp}</small></div>${expiryTag(x.exp)}<div>${btn('editRem',x.id,'Edit')} ${btn('delRem',x.id,'Delete')}</div></div>`),'No reminders yet. Add your first medicine above.'));
});
const inventoryView=(menu,active,ph,picker)=>{
  const rows=db.batches.filter(b=>b.ph===ph&&med(b.med)).sort((a,b)=>a.exp.localeCompare(b.exp));
  const count=l=>rows.filter(b=>b.qty>0&&expiryLevel(b.exp)===l).length;
  return shell(menu,active,'Inventory & Expiry',`<p class="mu">Stand-in for the pharmacy desktop app. Expired batches are never offered to customers.</p>
  ${picker}
  <div class="row g-2 my-2">${[[30,'16–30 days'],[15,'8–15 days'],[7,'0–7 days'],['expired','Expired']].map(([l,t])=>`<div class="col-6 col-md-3"><div class="cd alert-${l}"><div class="price fs-3">${count(l)}</div><small>${l==='expired'?t:'Expiring in '+t}</small></div></div>`).join('')}</div>
  <div class="cd mb-3"><h5>Add a batch</h5><form data-form="batch" class="row g-2"><label class="col-sm-6">Medicine name<select class="form-select" name="med">${db.medicines.map(m=>`<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>
  <label class="col-sm-6">Available quantity<input class="form-control" type="number" name="qty" min="0" step="1" required></label><label class="col-sm-6">Expiry date<input class="form-control" type="date" name="exp" required></label><label class="col-sm-6">Manufacturing date (optional)<input class="form-control" type="date" name="mfg"></label>
  <label class="col-sm-6">Batch number (optional)<input class="form-control" name="no" maxlength="30"></label><label class="col-sm-6">Price ৳ (needed if new here)<input class="form-control" type="number" name="price" min="1"></label><label class="col-sm-6">Purchase price ৳ (optional)<input class="form-control" type="number" name="cost" min="0" step="any"></label><div><p class="err" role="alert"></p><button class="btn btn-g">Add batch</button></div></form></div>`
  +card(rows.map(b=>`<div class="line"><div><b>${esc(med(b.med).name)}</b><br><small class="mu">Batch ${esc(b.no||'—')} · Exp ${b.exp}</small></div>${expiryTag(b.exp)}<label class="small">Qty <input class="form-control form-control-sm qty" type="number" min="0" value="${b.qty}" data-batch="${b.id}"></label>${btn('delBatch',b.id,'Remove')}</div>`),'No stock recorded for this pharmacy.'));
};
const adminInventory=admin(()=>inventoryView(ADM,'admin-inventory',invPh,`  <label class="form-label w-100">Pharmacy<select class="form-select" data-invph>${db.pharmacies.filter(p=>p.status!=='rejected').map(p=>`<option value="${p.id}" ${p.id===invPh?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>`));
