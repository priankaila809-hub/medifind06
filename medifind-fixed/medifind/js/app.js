/* Router, navigation and user actions */
const ROUTES={'':(...a)=>me()?home(...a):welcome(),search,medicine,pharmacies,pharmacy,about,contact,login,register,forgot,emergency,reminders,'admin-inventory':adminInventory,request,cart,orders,track,order,account,profile,requests,reviews,notifications,
  'seller':sellerHome,'seller-application':sellerApplication,'seller-inventory':sellerInventory,'seller-orders':sellerOrders,'admin-application':adminApplication,
  admin:adminHome,'admin-users':adminUsers,'admin-pharmacies':adminPharmacies,'admin-approvals':adminApprovals,'admin-medicines':adminMedicines,'admin-orders':adminOrders,'admin-requests':adminRequests,'admin-reviews':adminReviews};
Object.assign(ROUTES,{reset:resetPage,'seller-requests':sellerRequests,'seller-profile':sellerProfile,'seller-medicine':sellerMedicine,'seller-medicines':sellerMedicines,'seller-sales':sellerSales,'seller-reviews':sellerReviews});
let toastTimer;
function toast(msg){const t=$('#toast');t.textContent=msg;t.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.style.display='none',2600)}

function chrome(page){
  const on=p=>page===p?'on':'',u=me(),n=db.cart.reduce((a,c)=>a+c.qty,0),dash=u?Auth.homeFor(u).slice(2):'';
  const links=u?[['','Home'],['search','Find Medicines'],['pharmacies','Pharmacies'],['about','About Us'],['contact','Contact']]:[['','Home'],['about','About Us'],['contact','Contact']];
  const nl=([p,l])=>`<a class="nl ${on(p)}" href="#/${p}">${l}</a>`;
  document.body.classList.toggle('out',!u);document.body.classList.toggle('sos',page==='emergency');
  $('#nav').className='top';
  $('#nav').innerHTML=`<div class="container"><a class="logo" href="#/"><i class="bi bi-capsule-pill"></i> MediFind</a>${links.map(nl).join('')}
  <a class="btn btn-em btn-sm" href="#/emergency"><i class="bi bi-exclamation-triangle-fill"></i> Emergency</a>
  ${u?`<a class="btn btn-s btn-sm" href="#/notifications" aria-label="Notifications"><i class="bi bi-bell"></i> ${unreadCount(u)}</a><a class="btn btn-s btn-sm" href="#/cart" aria-label="Cart"><i class="bi bi-bag"></i> ${n}</a><a class="btn btn-s btn-sm wide" href="#/${dash}">${u.role==='admin'?'Admin':'Dashboard'}</a><button class="btn btn-g btn-sm wide" data-act="logout">Log out</button>`:`<a class="btn btn-s btn-sm wide" href="#/login">Log in</a><a class="btn btn-g btn-sm wide" href="#/register">Sign Up</a>`}
  <details class="menu"><summary aria-label="Menu"><i class="bi bi-list"></i></summary><div>${links.map(nl).join('')}${u?`<a class="nl" href="#/${dash}">My ${u.role==='admin'?'admin panel':'dashboard'}</a><button class="btn btn-g" data-act="logout">Log out</button>`:'<a class="nl" href="#/login">Log in</a><a class="nl" href="#/register">Sign Up</a>'}</div></details></div>`;
  const tabs=u?[['','house-door','Home'],['search','search','Search'],['pharmacies','shop','Shops'],['cart','bag','Cart'],[dash,'person','Account']]
    :[['','house-door','Home'],['emergency','exclamation-triangle','Emergency'],['login','person','Log in'],['register','person-plus','Sign up']];
  $('#tabs').innerHTML=tabs.map(([p,i,l])=>`<a class="${on(p)}" href="#/${p}"><i class="bi bi-${i}"></i>${l}</a>`).join('');
}
$('#foot').innerHTML=`<div class="container"><div class="row g-3"><div class="col-md-5"><h5><i class="bi bi-capsule-pill"></i> MediFind</h5><p>Local medicine availability and home delivery around the university area.</p></div><div class="col-6 col-md-3"><h5>Links</h5><a href="#/search">Find Medicines</a><a href="#/pharmacies">Pharmacies</a><a href="#/about">About Us</a><a href="#/contact">Contact</a></div><div class="col-6 col-md-4"><h5>Contact</h5><p>Daffodil Smart City area, Dhaka<br>hello@medifind.test (sample)</p><button class="btn btn-sm btn-outline-light" data-act="reset">Reset demo data</button></div></div><hr><small>© 2026 MediFind, Team Novonex. No medical or dosage advice.</small></div>`;

function render(keepScroll){
  const [path,qs]=location.hash.slice(2).split('?'),[page,id]=path.split('/');
  const redirect=Auth.guard(page);
  if(redirect){if(!me())toast('Please log in to continue');return location.replace(redirect)}
  syncStock();checkReminders();Verify.checkBatchAlerts();checkLowStock();save();
  chrome(page);
  $('#app').innerHTML=(ROUTES[page]||notFound)(Number(id),new URLSearchParams(qs));
  if(keepScroll!==true)scrollTo(0,0);
}
const go=h=>{if(location.hash===h)render();else location.hash=h};

const ACTIONS={
  filter:el=>{F[el.dataset.v]=!F[el.dataset.v]},
  sort:el=>{F.sort=el.dataset.v},
  add:el=>{
    const ph=+el.dataset.ph,m=+el.dataset.med,s=item(ph,m);
    if(db.cart.length&&db.cart[0].ph!==ph){if(!confirm('An order can use one pharmacy only. Replace your cart?'))return;db.cart=[]}
    const c=db.cart.find(x=>x.med===m);
    if(!s||s.qty<=0)return toast('Out of stock');
    if(c){if(c.qty>=s.qty)return toast('No more stock');c.qty++}else db.cart.push({ph,med:m,qty:1});
    toast(med(m).name+' added to cart');
  },
  qty:el=>{const c=db.cart.find(x=>x.med==el.dataset.med),s=c&&item(c.ph,c.med);if(!c||!s)return;c.qty=Math.min(s.qty,c.qty+Number(el.dataset.v));db.cart=db.cart.filter(x=>x.qty>0)},
  cancel:el=>setStatus(db.orders.find(x=>x.id==el.dataset.v),'Cancelled'),
  advance:el=>{const o=db.orders.find(x=>x.id==el.dataset.v);setStatus(o,STATUSES[STATUSES.indexOf(o.status)+1])},
  delReview:el=>{const u=me(),r=db.reviews.find(x=>x.id==el.dataset.v);if(!r||!u||(r.userId!==u.id&&u.role!=='admin'))return toast('Not allowed');db.reviews=db.reviews.filter(x=>x.id!==r.id)},
  toggleUser:el=>{const u=db.users.find(x=>x.id==el.dataset.v);if(u)u.active=!u.active},
  togglePharm:el=>{const p=pharm(el.dataset.v);if(!p||p.appStatus!=='approved')return toast('Only an approved pharmacy can be enabled');Verify.log(p,p.status==='approved'?'disabled':'enabled','');p.status=p.status==='approved'?'disabled':'approved';if(p.status==='disabled'&&db.cart[0]?.ph===p.id)db.cart=[]},
  editMed:el=>{editing=+el.dataset.v},
  delMed:el=>{const id=+el.dataset.v;if(!confirm('Remove this medicine and its stock?'))return;db.medicines=db.medicines.filter(m=>m.id!==id);db.stock=db.stock.filter(s=>s.med!==id);db.batches=db.batches.filter(b=>b.med!==id);db.cart=db.cart.filter(c=>c.med!==id)},
  logout:async()=>{await Auth.logout();save();history.replaceState(null,'','#/');location.reload()},
  em:el=>{EM[el.dataset.v]=!EM[el.dataset.v]},
  editRem:el=>{remEdit=+el.dataset.v},
  delRem:el=>{if(confirm('Delete this reminder?'))db.reminders=db.reminders.filter(r=>r.id!=el.dataset.v||r.user!==db.session)},
  delBatch:el=>{if(!Verify.canManage(db.batches.find(b=>b.id==el.dataset.v)?.ph))return toast('Not allowed');if(confirm('Remove this batch?')){const rb=db.batches.find(b=>b.id==el.dataset.v);if(rb)logStock(rb.ph,rb.med,-rb.qty,'batch removed');db.batches=db.batches.filter(b=>b.id!=el.dataset.v);syncStock()}},
  reset:async()=>{if(!confirm('Reset local demo data?'))return;db=seed();if(remote()&&window.loadCatalog){await window.loadCatalog()}else{normalizeVerification();Verify.ensureDev()}LOC.results=[];save();go('#/')}
};
Object.assign(ACTIONS,VACTIONS,SPACTS,SPACTS2);
const ADMIN_ACTS=['toggleUser','togglePharm','delMed','editMed'];

const FORMS={
  search:d=>{F.q=d.q;go('#/search?q='+encodeURIComponent(d.q))},
  login:async(d,form)=>{
    const r=await Auth.login(d.email,d.password);if(r.error)return formError(form,r.error);
    toast('Welcome, '+r.user.name);go(Auth.homeFor(r.user));
  },
  register:async(d,form)=>{
    const r=await Auth.register(d);if(r.error)return formError(form,r.error);
    if(r.notice){toast(r.notice);return go('#/login')}
    if(r.user.role==='pharmacy'){toast('Account created. Complete your pharmacy verification.');go('#/seller-application')}else{toast('Account created');go('#/account')}
  },
  newpass:async(d,form)=>{
    if(!window.SB)return formError(form,NOT_READY.error);
    if((d.password||'').length<6)return formError(form,'Password needs at least 6 characters.');
    if(d.password!==d.confirm)return formError(form,'The two passwords do not match.');
    const {error}=await SB.auth.updateUser({password:d.password});if(error)return formError(form,error.message);
    await SB.auth.signOut();db.session=null;save();toast('Password changed. Please log in.');go('#/login')},
  forgot:async(d,form)=>{const r=await Auth.resetPassword(d);if(r.error)return formError(form,r.error);if(r.sent){toast('Reset link sent. Check your email.');return go('#/login')}toast('Password changed. Please log in.');go('#/login')},
  emsearch:d=>{EM.q=d.q;render(true)},
  reminder:(d,form)=>{const r=saveReminder(remEdit,d);if(r.error)return formError(form,r.error);remEdit=0;toast('Reminder saved');render(true)},
  batch:(d,form)=>{const ph=me()?.role==='admin'?invPh:Verify.mine()?.id;if(!Verify.canManage(ph))return toast('Not allowed');const r=addBatch(ph,d);if(r.error)return formError(form,r.error);toast('Batch added');render(true)},
  request:d=>{const rid=db.next++;db.requests.unshift({id:rid,user:db.session,name:d.name,info:d.info,status:'Pending',at:Date.now()});notifyAdmins(`${me().name} requested ${d.name}.`,{title:'New medicine request',link:'#/admin-requests',rel:d.name,key:'req:'+rid});toast('Request saved in this demo');go('#/search')},
  review:(d,form)=>{
    if(!me())return toast('Log in to leave a review');
    db.reviews.unshift({id:db.next++,ph:+form.dataset.ph,userId:db.session,user:me().name,rating:+d.rating,text:d.text});toast('Review added');
  },
  profile:d=>{Object.assign(me(),{name:d.name,phone:d.phone,address:d.address});toast('Profile saved')},
  medicine:d=>{if(me()?.role!=='admin')return;d.verified=d.verified==='on';const m=med(editing);if(m)Object.assign(m,d);else db.medicines.push({id:db.next++,...d});editing=0;toast('Medicine saved')},
  contact:(d,form)=>{db.messages.push(d);form.reset();toast('Saved in this browser (demo)')},
  order:(d,form)=>{
    const r=placeOrder(d);if(r.error)return toast(r.error);
    toast('Order placed');go('#/track/'+r.order.id);
  }
};
const formError=(form,msg)=>{const e=form.querySelector('.err');if(e)e.textContent=msg;else toast(msg)};

document.addEventListener('click',e=>{
  const el=e.target.closest('[data-act]');if(!el)return;
  if(ADMIN_ACTS.includes(el.dataset.act)&&me()?.role!=='admin')return toast('Not allowed');
  ACTIONS[el.dataset.act](el);save();render(true);
});
document.addEventListener('change',e=>{
  const t=e.target;
  if(t.dataset.batch){const eb=db.batches.find(b=>b.id==t.dataset.batch);if(!eb||!Verify.canManage(eb.ph))return toast('Not allowed');const q=Number(t.value);if(Number.isInteger(q)&&q>=0){if(q!==eb.qty)logStock(eb.ph,eb.med,q-eb.qty,'quantity edited');eb.qty=q;syncStock()}}
  else if(t.dataset.invph!==undefined)invPh=Number(t.value);
  else if(t.dataset.order){const o=db.orders.find(x=>x.id==t.dataset.order);if(!o||!Verify.canManage(o.ph))return toast('Not allowed');if(t.value!==o.status)setStatus(o,t.value)}
  else if(t.dataset.request){const r=db.requests.find(x=>x.id==t.dataset.request);if(!r||me()?.role!=='admin')return;r.status=t.value;notify(r.user,`Your request for ${r.name}: ${r.status}`,{title:'Medicine request update',link:'#/requests',rel:r.name,key:`reqst:${r.id}:${r.status}`})}
  else return;
  save();render(true);
});
Object.assign(FORMS,SPFORMS);
document.addEventListener('submit',async e=>{
  const form=e.target.closest('[data-form]');if(!form)return;
  e.preventDefault();
  try{
    await FORMS[form.dataset.form](Object.fromEntries(new FormData(form)),form);
    save();
    if(['review','profile','medicine'].includes(form.dataset.form))render(true);
  }catch(err){
    formError(form,err?.message||'Something went wrong.');
  }
});
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-eye]');if(!b)return;
  const i=b.previousElementSibling,show=i.type==='password';
  i.type=show?'text':'password';b.setAttribute('aria-label',show?'Hide password':'Show password');b.innerHTML=`<i class="bi bi-eye${show?'-slash':''}"></i>`;
});
addEventListener('hashchange',render);
render();
