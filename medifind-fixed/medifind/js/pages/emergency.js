/* Public emergency pharmacy finder. Links only to public pages. */
const EM={open:false,night:false,avail:false,q:''};
const mapLink=p=>'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.address+', Ashulia, Dhaka');
function emergency(){
  const q=EM.q.trim().toLowerCase();
  const list=approved().map(p=>({p,meds:db.stock.filter(s=>s.ph===p.id&&s.qty>0).map(s=>({s,m:med(s.med)})).filter(({m})=>m&&(!q||(m.name+' '+m.generic).toLowerCase().includes(q)))}))
    .filter(({p,meds})=>(!EM.open||isOpen(p))&&(!EM.night||isNight(p))&&((!EM.avail&&!q)||meds.length))
    .sort((a,b)=>isOpen(b.p)-isOpen(a.p)||a.p.km-b.p.km);
  const chip=(k,l)=>`<button class="chip ${EM[k]?'on':''}" data-act="em" data-v="${k}" aria-pressed="${EM[k]}">${l}</button>`;
  return `<div class="container sec"><h2 class="text-danger"><i class="bi bi-exclamation-triangle-fill"></i> Emergency Pharmacy</h2>
  <div class="notice">MediFind is not an emergency medical service and gives no medical advice. In a medical emergency call <a href="tel:999"><b>999</b></a> or go to the nearest hospital.<br><b>Sample data:</b> these shops and numbers are not real.</div>
  <form class="search my-3" data-form="emsearch"><input class="form-control" name="q" value="${esc(EM.q)}" placeholder="Medicine you need (optional)" aria-label="Medicine name"><button class="btn btn-g">Find</button></form>
  <div class="d-flex flex-wrap gap-2 mb-3">${chip('open','Open now')}${chip('night','Open at night')}${chip('avail','Available medicine')}</div>
  <div class="row g-3">${list.map(({p,meds})=>`<div class="col-md-6 col-lg-4"><div class="cd"><h5>${esc(p.name)}</h5><p class="mb-2">${openTag(p)}${nightTag(p)}</p>
  <p class="mb-2"><i class="bi bi-geo-alt"></i> ${esc(p.address)} · ${p.km} km<br><i class="bi bi-clock"></i> ${hours(p)}<br><i class="bi bi-telephone"></i> ${esc(p.phone)}</p>
  <div class="d-flex gap-2 mb-2"><a class="btn btn-em flex-fill" href="tel:${esc(p.phone.replace(/[^0-9+]/g,''))}"><i class="bi bi-telephone-fill"></i> Call</a><a class="btn btn-s flex-fill" target="_blank" rel="noopener" href="${mapLink(p)}"><i class="bi bi-signpost-2"></i> Directions</a></div>
  <details ${q?'open':''}><summary>Available medicines (${meds.length})</summary>${meds.map(({s,m})=>`<div class="line py-1"><span>${esc(m.name)} <small class="mu">${esc(m.strength)}</small></span><b>৳${s.price}</b></div>`).join('')||'<p class="mu mb-0">None listed.</p>'}</details></div></div>`).join('')
  ||'<div class="col-12"><div class="cd text-center">No pharmacy matches. Turn off a filter or check the spelling.</div></div>'}</div></div>`;
}
