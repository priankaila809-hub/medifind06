const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $=s=>document.querySelector(s);
const wrap=(title,body,sub='')=>`<div class="container sec"><h2>${title}</h2>${sub?`<p class="mu">${sub}</p>`:''}${body}</div>`;
const openTag=p=>isOpen(p)?'<span class="tag">Open now</span>':'<span class="tag no">Closed</span>';
const nightTag=p=>isNight(p)?' <span class="tag wa"><i class="bi bi-moon-stars"></i> Night</span>':'';

const ART=`<svg viewBox="0 0 420 320" role="img" aria-label="Delivery rider on a green scooter carrying medicine">
<circle cx="215" cy="160" r="140" fill="#cfe3d7"/><path d="M40 270h350" stroke="#1f4d3c" stroke-width="4" stroke-linecap="round" opacity=".3"/>
<g fill="#1f4d3c"><circle cx="125" cy="252" r="30"/><circle cx="305" cy="252" r="30"/></g><g fill="#e4efe8"><circle cx="125" cy="252" r="12"/><circle cx="305" cy="252" r="12"/></g>
<path d="M105 225q10-45 70-40l25 45h55l30-80h25l-20 85q-10 20-40 20H160q-30-35-55-30z" fill="#2f7d5f"/>
<rect x="78" y="122" width="75" height="62" rx="8" fill="#c99a63"/><path d="M106 137h19v10h10v19h-10v10h-19v-10H96v-19h10z" fill="#fff"/>
<path d="M175 190q0-75 40-80l25 8 45 40-12 12-40-25-5 45 40 15-5 45h-18l-2-32-55-10z" fill="#2f5d4a"/>
<circle cx="232" cy="82" r="24" fill="#e8b48c"/><path d="M205 82q0-34 30-34t28 30z" fill="#2f7d5f"/><path d="M272 152h45" stroke="#1f4d3c" stroke-width="8" stroke-linecap="round"/>
<path d="M350 70a18 18 0 0 1 18 18c0 14-18 32-18 32s-18-18-18-32a18 18 0 0 1 18-18z" fill="#2f7d5f"/><circle cx="350" cy="88" r="6" fill="#fff"/></svg>`;

const searchBox=(q='')=>`<form class="search" data-form="search"><input class="form-control" name="q" value="${esc(q)}" placeholder="Search brand or generic, e.g. Napa" aria-label="Medicine name"><button class="btn btn-g px-4"><i class="bi bi-search"></i> <span class="hide-s">Search</span></button></form>`;

const phCard=p=>`<div class="col-md-6 col-lg-4"><div class="cd lift"><div class="d-flex gap-3 mb-2"><div class="ic"><i class="bi bi-shop"></i></div><div><h5 class="mb-0">${esc(p.name)}</h5><small class="mu"><i class="bi bi-geo-alt"></i> ${esc(p.address)} · ${p.km} km</small></div></div>
<p class="mb-2">${openTag(p)}${nightTag(p)} <span class="ms-2"><i class="bi bi-star-fill text-warning"></i> ${rating(p)}</span></p><a class="btn btn-s w-100" href="#/pharmacy/${p.id}">View Pharmacy</a></div></div>`;

function medCard(m){
  const s=db.stock.filter(x=>x.med===m.id&&x.qty>0&&pharm(x.ph)?.status==='approved');
  return `<div class="col-6 col-md-4 col-lg-3"><div class="cd lift"><div class="ic mb-2"><i class="bi bi-capsule"></i></div><h5 class="mb-0">${esc(m.name)}</h5><small class="mu">${esc(m.brand)} · ${esc(m.generic)}</small>
  <p class="my-2">${s.length?`<span class="price">৳${Math.min(...s.map(x=>x.price))}</span> <small class="mu">onwards</small><br><span class="tag">In ${s.length} shops</span>`:'<span class="tag no">Not available</span>'}</p><a class="btn btn-s w-100" href="#/medicine/${m.id}">View Details</a></div></div>`;
}

const steps=(list)=>`<div class="row g-3">${list.map(x=>`<div class="col-md"><div class="cd text-center"><div class="ic mx-auto mb-3"><i class="bi bi-${x[0]}"></i></div><h5>${x[1]}</h5><p class="mu mb-0">${x[2]}</p></div></div>`).join('')}</div>`;

function home(){return `<section class="hero"><div class="container"><div class="row align-items-center g-4"><div class="col-lg-7">
<h1>Find Your Medicine Without the Hassle.</h1><p class="mu fs-5">Search nearby pharmacies, compare medicine prices and get your medicines delivered to your doorstep.</p>${searchBox()}
<div class="mt-3">${emergencyBtn}</div></div><div class="col-lg-5">${ART}</div></div></div></section>
<div class="container sec"><h2 class="text-center mb-4">How It Works</h2>${steps([['search','1. Search for Your Medicine','Type a brand or generic name.'],['shop','2. Compare Nearby Pharmacies','See price, stock and distance.'],['scooter','3. Order for Home Delivery','Pay cash when it arrives.']])}</div>
<div class="container sec"><h2 class="mb-3">Popular Medicines</h2><div class="row g-3">${db.medicines.slice(0,8).map(medCard).join('')}</div></div>
<section class="soft sec"><div class="container"><h2 class="mb-3">Nearby Pharmacies</h2><div class="row g-3">${approved().sort((a,b)=>a.km-b.km).slice(0,3).map(phCard).join('')}</div></div></section>
<div class="container sec"><h2 class="text-center mb-4">Why Choose MediFind?</h2>${steps([['search-heart','Easy medicine search','Brand or generic.'],['tags','Price comparison','Lowest price first.'],['geo-alt','Local discovery','Shops around campus.'],['bag-check','Home delivery','Track every step.']])}</div>`}

const F={q:'',avail:false,open:false,night:false,sort:'price'};
function search(_,query){
  if(query.has('q'))F.q=query.get('q');
  if(query.has('night'))F.night=true;
  const chip=(k,l)=>`<button class="chip ${F[k]===true?'on':''}" data-act="filter" data-v="${k}">${l}</button>`;
  const sort=(k,l)=>`<button class="chip ${F.sort===k?'on':''}" data-act="sort" data-v="${k}">${l}</button>`;
  const q=F.q.trim().toLowerCase();
  const rows=db.stock.map(s=>({s,m:med(s.med),p:pharm(s.ph)})).filter(({s,m,p})=>m&&p&&p.status==='approved'
    &&(!q||(m.name+' '+m.generic+' '+m.brand).toLowerCase().includes(q))&&(!F.avail||s.qty>0)&&(!F.open||isOpen(p))&&(!F.night||isNight(p)))
    .sort((a,b)=>(b.s.qty>0)-(a.s.qty>0)||(F.sort==='price'?a.s.price-b.s.price:a.p.km-b.p.km));
  const none=!rows.some(r=>r.s.qty>0);
  return wrap('Find Medicines',`${searchBox(F.q)}<div class="d-flex flex-wrap gap-2 my-3">${chip('avail','Available only')}${chip('open','Open now')}${chip('night','Night pharmacies')}${sort('price','Lowest price')}${sort('near','Nearest')}</div>
  ${none?`<div class="cd mb-3 text-center"><div class="ic mx-auto mb-2"><i class="bi bi-emoji-frown"></i></div><h5>No shop has this in stock${F.open||F.night?' with these filters':''}</h5><p class="mu">Check the spelling, try the generic name, or ask pharmacies to stock it.</p><a class="btn btn-g" href="#/request?m=${encodeURIComponent(F.q)}">Request Medicine</a></div>`:''}
  <div class="row g-3">${rows.map(({s,m,p})=>`<div class="col-md-6 col-lg-4"><div class="cd lift"><div class="d-flex justify-content-between"><div><h5 class="mb-0"><a href="#/medicine/${m.id}">${esc(m.name)}</a></h5><small class="mu">${esc(m.brand)} · ${esc(m.generic)}</small></div><span class="price">৳${s.price}</span></div>
  <p class="my-2"><i class="bi bi-shop"></i> <a href="#/pharmacy/${p.id}">${esc(p.name)}</a><br><small class="mu">${esc(p.address)} · ${p.km} km</small></p><p>${s.qty?`<span class="tag">Available (${s.qty})</span>`:'<span class="tag no">Not available</span>'} ${openTag(p)}</p>
  ${orderBtn(s,m)}</div></div>`).join('')}</div>`);
}
const orderBtn=(s,m)=>s.qty?`<button class="btn btn-g w-100" data-act="add" data-ph="${s.ph}" data-med="${s.med}"><i class="bi bi-bag-plus"></i> Order</button>`:`<a class="btn btn-s w-100" href="#/request?m=${encodeURIComponent(m.name)}">Request Medicine</a>`;

function medicine(id){
  const m=med(id);if(!m)return notFound();
  const list=db.stock.filter(s=>s.med===m.id&&pharm(s.ph)?.status==='approved').sort((a,b)=>(b.qty>0)-(a.qty>0)||a.price-b.price);
  return wrap(esc(m.name),`<div class="cd mb-3"><div class="row g-2"><div class="col-sm-4"><small class="mu">Brand</small><br><b>${esc(m.brand)}</b></div><div class="col-sm-4"><small class="mu">Generic name</small><br><b>${esc(m.generic)}</b></div><div class="col-sm-4"><small class="mu">Form</small><br><b>${esc(m.form)}</b></div><div class="col-sm-4"><small class="mu">Strength</small><br><b>${esc(m.strength)}</b></div><div class="col-sm-4"><small class="mu">Release type</small><br><b>${esc(m.release)}</b></div></div></div>
  <div class="cd"><h5>Compare pharmacies</h5>${list.map(s=>{const p=pharm(s.ph);return `<div class="line"><div><a href="#/pharmacy/${p.id}"><b>${esc(p.name)}</b></a><br><small class="mu">${esc(p.address)} · ${p.km} km</small> ${openTag(p)}</div><div class="price">৳${s.price}</div><div>${s.qty?`<span class="tag">${s.qty} in stock</span>`:'<span class="tag no">Not available</span>'}</div><div style="min-width:150px">${orderBtn(s,m)}</div></div>`}).join('')||`<p>No pharmacy lists this medicine yet.</p><a class="btn btn-g" href="#/request?m=${encodeURIComponent(m.name)}">Request Medicine</a>`}</div>`,'Availability and price only. MediFind does not give medical or dosage advice.');
}
const pharmacies=()=>wrap('Pharmacies',`<div class="row g-3">${approved().sort((a,b)=>a.km-b.km).map(phCard).join('')}</div>`,'Shops around the university area.');

function pharmacy(id){
  const p=pharm(id);if(!p||p.status!=='approved')return notFound();
  const rev=db.reviews.filter(r=>r.ph===p.id),st=db.stock.filter(s=>s.ph===p.id&&s.qty>0);
  return `<div class="container sec"><div class="cd mb-3" style="background:linear-gradient(135deg,#2f7d5f,#1f4d3c);color:#fff"><i class="bi bi-hospital" style="font-size:56px"></i><h2 class="text-white mb-1">${esc(p.name)}</h2>
  <p class="mb-2"><i class="bi bi-geo-alt"></i> ${esc(p.address)}<br><i class="bi bi-telephone"></i> ${esc(p.phone)} (sample)<br><i class="bi bi-clock"></i> ${hours(p)} · Night service: ${isNight(p)?'Yes':'No'}</p>${openTag(p)} <span class="ms-2"><i class="bi bi-star-fill text-warning"></i> ${rating(p)}</span></div>
  <div class="row g-3"><div class="col-lg-8"><div class="cd"><h5>Available medicines</h5>${st.map(s=>{const m=med(s.med);return `<div class="line"><div><a href="#/medicine/${m.id}"><b>${esc(m.name)}</b></a><br><small class="mu">${esc(m.generic)}</small></div><span class="price">৳${s.price}</span><div style="width:110px">${orderBtn(s,m)}</div></div>`}).join('')||'<p class="mu">Nothing in stock right now.</p>'}</div></div>
  <div class="col-lg-4"><div class="cd"><h5>Customer reviews</h5>${rev.map(r=>`<div class="line d-block"><b>${esc(r.user)}</b> <span class="text-warning">${'★'.repeat(r.rating)}</span><br><span class="mu">${esc(r.text)}</span></div>`).join('')||'<p class="mu">No reviews yet.</p>'}
  <form data-form="review" data-ph="${p.id}" class="mt-3"><select class="form-select mb-2" name="rating">${[5,4,3,2,1].map(n=>`<option value="${n}">${n} stars</option>`).join('')}</select><textarea class="form-control mb-2" name="text" placeholder="Your experience" required></textarea><button class="btn btn-g w-100">Submit review</button></form></div></div></div></div>`;
}
const about=()=>wrap('About Us',`<div class="cd mb-3"><p>MediFind helps students and residents around our university area check which nearby pharmacy has a medicine before walking there, especially at night.</p><p class="mb-0">It is a course project for Desktop & Web Programming at Daffodil International University, by team Novonex (Group 06). Pharmacy owners are planned to manage stock in a separate JavaFX desktop app.</p></div>${steps([['clock','Save time','No more shop-to-shop searching.'],['moon-stars','Night help','See who is open late.'],['graph-up','Show demand','Requests tell shops what people need.']])}`);

const field=(name,label,type='text',value='',extra='required')=>`<label class="form-label w-100 mb-3">${label}<input class="form-control mt-1" type="${type}" name="${name}" value="${esc(value)}" ${extra}></label>`;
const narrow=(title,inner)=>`<div class="container sec" style="max-width:520px"><div class="cd"><div class="ic mx-auto mb-2"><i class="bi bi-capsule-pill"></i></div><h3 class="text-center">${title}</h3>${inner}</div></div>`;

const contact=()=>narrow('Contact us',`<form data-form="contact">${field('name','Name')}${field('email','Email','email')}<label class="form-label w-100 mb-3">Message<textarea class="form-control mt-1" name="text" required></textarea></label><button class="btn btn-g w-100">Send</button></form><p class="mu small mt-2 mb-0">Demo only: the message stays in this browser and is not sent to anyone.</p>`);
function request(_,query){
  if(!me())return needLogin('send a medicine request');
  return narrow('Request a medicine',`<form data-form="request">${field('name','Medicine name','text',query.get('m')||'')}<label class="form-label w-100 mb-3">Extra information (optional)<textarea class="form-control mt-1" name="info"></textarea></label><button class="btn btn-g w-100">Submit request</button></form>`);
}
const needLogin=what=>narrow('Please log in',`<p class="text-center">Log in to ${what}.</p><a class="btn btn-g w-100" href="#/login">Log in</a>`);
const notFound=()=>wrap('Page not found','<a class="btn btn-g" href="#/">Back to home</a>');
