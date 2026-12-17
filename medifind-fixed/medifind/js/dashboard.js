/* Customer dashboard and admin panel */
const CUST=[['account','speedometer2','Overview'],['profile','person','My Profile'],['orders','box-seam','My Orders'],['requests','clipboard-plus','Medicine Requests'],['reminders','alarm','Medicine Reminders'],['reviews','star','My Reviews'],['notifications','bell','Notifications']];
const ADM=[['admin','speedometer2','Overview'],['admin-users','people','Users'],['admin-pharmacies','shop','Pharmacies'],['admin-approvals','patch-check','Approvals'],['admin-medicines','capsule','Medicines'],['admin-inventory','calendar-x','Inventory & Expiry'],['admin-orders','box-seam','Orders'],['admin-requests','clipboard-plus','Requests'],['admin-reviews','star','Reviews'],['notifications','bell','Notifications']];

function shell(menu,active,title,body){
  return `<div class="container sec"><div class="row g-3"><div class="col-lg-3"><div class="side">${menu.map(([r,i,l])=>`<a class="${r===active?'on':''}" href="#/${r}"><i class="bi bi-${i}"></i> ${l}</a>`).join('')}</div></div><div class="col-lg-9"><h3>${title}</h3>${body}</div></div></div>`;
}
const stats=list=>`<div class="row g-3 mb-3">${list.map(([n,l,i])=>`<div class="col-6 col-md-4"><div class="cd"><div class="ic mb-2"><i class="bi bi-${i}"></i></div><div class="price fs-3">${n}</div><small class="mu">${l}</small></div></div>`).join('')}</div>`;
const card=(rows,empty)=>`<div class="cd">${rows.join('')||`<p class="mu mb-0">${empty}</p>`}</div>`;
const date=t=>new Date(t).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'});
const openOrder=o=>!['Delivered','Cancelled'].includes(o.status);

/* ---------- customer ---------- */
const customer=fn=>(id,q)=>me()?fn(id,q):needLogin('open your dashboard');
const orderRow=o=>`<div class="line"><div><b>#${o.id}</b> ${esc(pharm(o.ph)?.name||'Unknown pharmacy')}<br><small class="mu">${date(o.at)}</small></div><span class="tag">${o.status}</span><b>৳${o.total}</b><div><a class="btn btn-s btn-sm" href="#/order/${o.id}">Details</a> <a class="btn btn-g btn-sm" href="#/track/${o.id}">Track</a></div></div>`;

const account=customer(()=>{
  const u=me(),o=myOrders();
  const extra=u.role==='pharmacy'?'<div class="cd mb-3">This is your customer view. <a href="#/seller">Open your pharmacy dashboard</a> for verification, stock and orders.</div>':'';
  return shell(CUST,'account','Welcome, '+esc(u.name),extra+stats([[o.length,'Total orders','box-seam'],[o.filter(openOrder).length,'Active orders','truck'],[db.requests.filter(r=>r.user===u.id&&r.status==='Pending').length,'Pending requests','clipboard-plus']])+`<div class="cd mb-3">${searchBox()}<div class="d-flex flex-wrap gap-2 mt-3"><a class="btn btn-em" href="#/emergency">Emergency pharmacy</a><a class="btn btn-s" href="#/reminders">Medicine reminders</a><a class="btn btn-s" href="#/notifications">Notifications (${unreadCount(u)} new)</a></div></div>`+'<h5>Recent orders</h5>'+card(o.slice(0,5).map(orderRow),'No orders yet.'));
});
const orders=customer(()=>shell(CUST,'orders','My Orders',card(myOrders().map(orderRow),'No orders yet.')));
const order=customer(id=>{
  const o=myOrders().find(x=>x.id===id);if(!o)return notFound();
  return shell(CUST,'orders','Order #'+o.id,`<div class="cd"><p><span class="tag">${o.status}</span> <span class="mu">${date(o.at)}</span></p><p><b>${esc(pharm(o.ph)?.name||'Unknown pharmacy')}</b></p>${o.items.map(i=>`<div class="line"><span>${esc(i.name)} × ${i.qty}</span><span>৳${i.price*i.qty}</span></div>`).join('')}<div class="line"><span>Delivery</span><span>৳${FEE}</span></div><div class="line"><b>Total (cash on delivery)</b><span class="price">৳${o.total}</span></div><p class="mt-2">${esc(o.name)}, ${esc(o.phone)}<br>${esc(o.address)}</p><a class="btn btn-g" href="#/track/${o.id}">Track order</a></div>`);
});
const profile=customer(()=>{const u=me();return shell(CUST,'profile','My Profile',`<div class="cd"><form data-form="profile">${field('name','Name','text',u.name)}${field('phone','Phone','tel',u.phone||'')}${field('address','Address','text',u.address||'')}<p class="mu">Email: ${esc(u.email)}</p><button class="btn btn-g">Save changes</button></form></div>`)});
const requests=customer(()=>shell(CUST,'requests','Medicine Requests',`<a class="btn btn-g mb-3" href="#/request">New request</a>`+card(db.requests.filter(r=>r.user===db.session).map(r=>`<div class="line"><div><b>${esc(r.name)}</b><br><small class="mu">${esc(r.info)} ${date(r.at)}</small></div><span class="tag ${r.status==='Pending'?'wa':''}">${r.status}</span></div>`),'No requests yet.')));
const reviews=customer(()=>shell(CUST,'reviews','My Reviews',`<p class="mu">To add a review, open a pharmacy from the <a href="#/pharmacies">pharmacy list</a>.</p>`+card(db.reviews.filter(r=>r.userId===db.session).map(r=>`<div class="line"><div><b>${esc(pharm(r.ph)?.name||'Unknown pharmacy')}</b> <span class="text-warning">${'★'.repeat(r.rating)}</span><br><span class="mu">${esc(r.text)}</span></div><button class="btn btn-s btn-sm" data-act="delReview" data-v="${r.id}">Delete</button></div>`),'You have not written any reviews.')));
const menuFor=u=>u.role==='admin'?ADM:u.role==='pharmacy'?SELL(Verify.isApproved(u)):CUST;
const notifications=customer(()=>{
  const u=me(),list=db.notes.filter(n=>n.user===u.id),unread=list.filter(n=>!n.read).length;
  return shell(menuFor(u),'notifications','Notifications',(unread?`<p>${unread} unread. ${btn('readAll',0,'Mark all as read')}</p>`:'')+
    card(list.map(n=>`<button type="button" class="line w-100 text-start bg-white border-0 ${n.read?'':'fw-semibold'}" data-act="openNote" data-v="${n.id}"><div>${n.read?'':'<span class="tag wa">New</span> '}<b>${esc(n.title||'Update')}</b><br>${esc(n.text)}<br><small class="mu">${n.rel?esc(n.rel)+' · ':''}${date(n.at)}</small></div>${n.link?'<i class="bi bi-chevron-right"></i>':''}</button>`),'No notifications.'));
});

/* ---------- admin ---------- */
const admin=fn=>()=>me()?.role==='admin'?fn():narrow('Admins only','<p class="text-center">Log in with an admin account.<br><small class="mu">Demo admin: admin@demo.test / admin123</small></p><a class="btn btn-g w-100" href="#/login">Log in</a>');
const btn=(act,v,label,cls='btn-s')=>`<button class="btn ${cls} btn-sm" data-act="${act}" data-v="${v}">${label}</button>`;
const options=(list,now)=>list.map(x=>`<option ${x===now?'selected':''}>${x}</option>`).join('');
const who=id=>db.users.find(u=>u.id===id)?.name||'Removed user';

const adminHome=admin(()=>shell(ADM,'admin','Admin Overview',stats([
  [db.users.filter(u=>u.role==='customer').length,'Total customers','people'],[approved().length,'Registered pharmacies','shop'],
  [db.medicines.length,'Total medicines','capsule'],
  [db.orders.length,'Total orders','box-seam'],[db.pharmacies.filter(p=>p.appStatus==='submitted').length,'Pending approvals','hourglass-split'],[db.requests.filter(r=>r.status==='Pending').length,'Pending requests','clipboard-plus']])));
const adminUsers=admin(()=>shell(ADM,'admin-users','User Management',card(db.users.filter(u=>u.role!=='admin').map(u=>`<div class="line"><div><b>${esc(u.name)}</b> <span class="tag">${u.role}</span><br><small class="mu">${esc(u.email)}</small></div>${btn('toggleUser',u.id,u.active?'Disable':'Enable')}</div>`),'No users.')));
const adminPharmacies=admin(()=>shell(ADM,'admin-pharmacies','Pharmacy Management',card(db.pharmacies.filter(p=>['approved','disabled'].includes(p.status)).map(p=>`<div class="line"><div><b>${esc(p.name)}</b><br><small class="mu">${esc(p.address)} · ${hours(p)}</small></div><span class="tag ${p.status==='approved'?'':'no'}">${p.status}</span>${btn('togglePharm',p.id,p.status==='approved'?'Disable':'Enable')}</div>`),'No pharmacies.')));
let editing=0;
const adminMedicines=admin(()=>{const m=med(editing)||{};return shell(ADM,'admin-medicines','Medicine Management',`<div class="cd mb-3"><h5>${m.id?'Update':'Add'} medicine</h5><form data-form="medicine" class="row">${[['name','Medicine name'],['brand','Brand'],['generic','Generic name'],['form','Form (tablet, syrup...)'],['strength','Strength (e.g. 500 mg)'],['release','Release type (Immediate, Extended...)']].map(([k,l])=>`<div class="col-sm-6">${field(k,l,'text',m[k]||'')}</div>`).join('')}<label class="mb-3"><input type="checkbox" name="verified" ${m.verified?'checked':''}> Ingredient, strength and form checked (MediMate may match it)</label><div><button class="btn btn-g">${m.id?'Save':'Add'}</button> ${m.id?btn('editMed',0,'Cancel'):''}</div></form></div>`+card(db.medicines.map(m=>`<div class="line"><div><b>${esc(m.name)}</b><br><small class="mu">${esc(m.brand)} · ${esc(m.generic)} · ${esc(m.strength)}</small> <span class="tag ${m.verified?'':'wa'}">${m.verified?'Verified':'Unverified'}</span></div><div>${btn('editMed',m.id,'Edit')} ${btn('delMed',m.id,'Remove')}</div></div>`),'No medicines.'))});
const adminOrders=admin(()=>shell(ADM,'admin-orders','Order Management',card(db.orders.map(o=>`<div class="line"><div><b>#${o.id}</b> ${esc(o.name)} · ৳${o.total}<br><small class="mu">${esc(pharm(o.ph)?.name||'Unknown pharmacy')} · ${o.items.map(i=>esc(i.name)+' × '+i.qty).join(', ')}<br>${esc(o.address)}</small></div>${openOrder(o)?`<select class="form-select w-auto" data-order="${o.id}" aria-label="Status">${options(STATUSES,o.status)}</select>`:`<span class="tag">${o.status}</span>`}</div>`),'No orders yet.')));
const adminRequests=admin(()=>shell(ADM,'admin-requests','Medicine Request Management',card(db.requests.map(r=>`<div class="line"><div><b>${esc(r.name)}</b><br><small class="mu">${esc(who(r.user))} · ${esc(r.info)} · ${date(r.at)}</small></div><select class="form-select w-auto" data-request="${r.id}" aria-label="Status">${options(['Pending','Now stocked','Closed'],r.status)}</select></div>`),'No requests yet.')));
const adminReviews=admin(()=>shell(ADM,'admin-reviews','Review Management',card(db.reviews.map(r=>`<div class="line"><div><b>${esc(pharm(r.ph)?.name||'Unknown pharmacy')}</b> <span class="text-warning">${'★'.repeat(r.rating)}</span><br><span class="mu">${esc(r.user)}: ${esc(r.text)}</span></div>${btn('delReview',r.id,'Remove')}</div>`),'No reviews.')));

