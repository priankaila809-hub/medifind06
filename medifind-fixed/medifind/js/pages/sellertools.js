/* Seller tools: medicine requests, pharmacy profile, add/edit medicine with image.
   There is no admin approval step: changes apply immediately. Medicines a seller adds or edits start as
   "unverified" until a pharmacist/admin ticks Verified in Medicines, so they are never matched as alternatives before that. */
let MEDIMG='';
const sellerRequests=okSeller((u,p)=>{
  const row=r=>`<div class="line"><div><b>${esc(r.name)}</b> <span class="tag ${r.status==='Pending'?'wa':''}">${esc(r.status)}</span><br><small class="mu">${esc(r.info)} · ${date(r.at)}</small></div>${r.status==='Pending'?btn('spStock',r.id,'I will stock this','btn-g'):''}</div>`;
  return sellerShell(u,'seller-requests','Medicine requests','<p class="mu">Medicines customers asked for. Mark one when you will stock it and the customer is notified.</p>'+
    card(db.requests.filter(r=>r.status==='Pending').map(row),'No open requests.')+'<h5 class="mt-3">Recent</h5>'+card(db.requests.filter(r=>r.status!=='Pending').slice(0,10).map(row),'Nothing yet.'))});
const sellerProfile=okSeller((u,p)=>sellerShell(u,'seller-profile','Pharmacy profile',`<div class="cd"><form data-form="spProfile">
  ${field('shop','Pharmacy name','text',p.name)}${field('phone','Contact number','tel',p.phone||'')}${field('address','Address','text',p.address||'')}
  <div class="row"><div class="col-6">${field('open','Opens (hour, 0 to 23)','number',p.open,'required min="0" max="23" step="1"')}</div><div class="col-6">${field('close','Closes (hour, 1 to 24)','number',p.close,'required min="1" max="24" step="1"')}</div></div>
  <button class="btn btn-g">Save profile</button></form></div>`));
const sellerMedicine=okSeller((u,p)=>{
  const id=+location.hash.slice(2).split('?')[0].split('/')[1]||0,m=id?med(id):null;
  if(id&&(!m||m.by!==u.id))return sellerShell(u,'seller-medicines','Medicine',card(['<p>You can edit only medicines you added yourself.</p><a class="btn btn-g" href="#/seller-medicines">Back</a>'],''));
  const s=m&&item(p.id,m.id);MEDIMG=m?.image||'';
  return sellerShell(u,'seller-medicines',m?'Edit medicine':'Add new medicine',`<div class="cd"><form data-form="spMedicine"><input type="hidden" name="id" value="${m?m.id:''}"><input type="hidden" name="image" value="${esc(MEDIMG)}"><div class="row">
  ${[['name','Medicine name'],['brand','Brand'],['generic','Generic name'],['form','Form (tablet, syrup...)'],['strength','Strength (e.g. 500 mg)'],['release','Release type (Immediate, Extended...)']].map(([k,l])=>`<div class="col-sm-6">${field(k,l,'text',m?.[k]||'',k==='brand'?'':'required')}</div>`).join('')}
  <div class="col-sm-6">${field('price','Your price (৳)','number',s?s.price:'','required min="0.01" step="any"')}</div></div>
  <label class="form-label w-100 mb-3">Photo (JPG, PNG or WebP, max 150 KB)<input class="form-control mt-1" type="file" data-img accept="image/jpeg,image/png,image/webp"></label>
  <div class="mi-prev mb-3">${MEDIMG?`<img src="${esc(MEDIMG)}" alt="" style="max-height:90px;border-radius:8px">`:''}</div>
  <p class="mu small">New or edited medicines show as unverified until a pharmacist or admin verifies them. Add a batch in Inventory &amp; Expiry to put it in stock.</p>
  <button class="btn btn-g">${m?'Save changes':'Add medicine'}</button> <a class="btn btn-s" href="#/seller-medicines">Cancel</a></form></div>`)});
const SPFORMS={
  spProfile:d=>{const p=Verify.mine();if(!p||!Verify.canManage(p.id))return;const o=+d.open,c=+d.close;
    if(!d.shop.trim()||!d.address.trim())return toast('Enter the pharmacy name and address');
    if(!Number.isInteger(o)||!Number.isInteger(c)||o<0||o>23||c<1||c>24)return toast('Opening and closing hours must be whole hours');
    Object.assign(p,{name:d.shop.trim(),phone:d.phone.trim(),address:d.address.trim(),open:o,close:c});toast('Profile saved')},
  spMedicine:d=>{const u=me(),p=Verify.mine();if(!p||!Verify.canManage(p.id))return;
    if(['name','generic','form','strength','release'].some(k=>!String(d[k]||'').trim()))return toast('Fill in name, generic, form, strength and release type');
    if(!(+d.price>0))return toast('Enter a price above zero');
    let m=d.id?med(+d.id):null;if(m&&m.by!==u.id)return toast('Not allowed');
    const f={name:d.name.trim(),brand:(d.brand||'').trim(),generic:d.generic.trim(),form:d.form.trim(),strength:d.strength.trim(),release:d.release.trim(),image:d.image||''};
    if(m)Object.assign(m,f,{verified:false});else{m={id:db.next++,...f,verified:false,by:u.id};db.medicines.push(m)}
    const s=item(p.id,m.id);if(s)s.price=+d.price;else db.stock.push({ph:p.id,med:m.id,price:+d.price,qty:0});
    toast('Medicine saved. Add a batch to put it in stock.');go('#/seller-medicines')}
};
const SPACTS2={
  spStock:el=>{const p=Verify.mine(),r=db.requests.find(x=>x.id==el.dataset.v);if(!p||!Verify.canManage(p.id)||!r||r.status!=='Pending')return;
    r.status='Now stocked';notify(r.user,`${p.name} will stock ${r.name}.`,{title:'Medicine request update',link:'#/requests',rel:r.name,key:`reqst:${r.id}:${p.id}`})}
};
document.addEventListener('change',e=>{const t=e.target;if(!t.matches||!t.matches('[data-img]'))return;const f=t.files[0];if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>150*1024){toast('Use a JPG, PNG or WebP image under 150 KB');t.value='';return}
  const r=new FileReader();r.onload=()=>{MEDIMG=r.result;const form=t.closest('form');form.elements.image.value=MEDIMG;form.querySelector('.mi-prev').innerHTML=`<img src="${MEDIMG}" alt="" style="max-height:90px;border-radius:8px">`};r.readAsDataURL(f)});
