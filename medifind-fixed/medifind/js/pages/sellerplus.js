/* Seller medicines, sales and reviews. Supabase mapping: db.stock=pharmacy_stock, db.batches=medicine_batches, db.history=stock_history */
const lowAt=s=>s.low??5;
const sellable=(ph,m)=>db.batches.filter(b=>b.ph===ph&&b.med===m&&daysLeft(b.exp)>=0).reduce((a,b)=>a+b.qty,0);
const logStock=(ph,m,change,why)=>(db.history??=[]).unshift({ph,med:m,change,why,at:Date.now()});
function checkLowStock(){db.stock.forEach(s=>{const owner=pharm(s.ph)?.owner;if(!owner||s.archived||!med(s.med))return;const key=`low:${s.ph}:${s.med}`;
  if(sellable(s.ph,s.med)<=lowAt(s))notify(owner,`${med(s.med).name} is low or out of stock.`,{title:'Low stock',link:'#/seller-medicines',key});
  else db.notes=db.notes.filter(n=>n.key!==key)})}
const stockTag=s=>{const n=sellable(s.ph,s.med),dead=!n&&db.batches.some(b=>b.ph===s.ph&&b.med===s.med&&b.qty>0);
  return dead?'<span class="tag no">Expired</span>':!n?'<span class="tag no">Out of stock</span>':n<=lowAt(s)?'<span class="tag wa">Low stock</span>':'<span class="tag">In stock</span>'};
/* Revenue counts delivered orders, without the delivery fee. Profit only covers units with a known purchase price. */
function salesOf(ph){const done=db.orders.filter(o=>o.ph===ph&&o.status==='Delivered');let revenue=0,profit=0,units=0,known=0;const best={},day={},month={};
  done.forEach(o=>o.items.forEach(i=>{const v=i.price*i.qty,d=new Date(o.at+216e5).toISOString();revenue+=v;units+=i.qty;
    best[i.name]=(best[i.name]||0)+i.qty;day[d.slice(0,10)]=(day[d.slice(0,10)]||0)+v;month[d.slice(0,7)]=(month[d.slice(0,7)]||0)+v;
    (i.taken||[]).forEach(([,n,cost])=>{if(cost!=null){profit+=(i.price-cost)*n;known+=n}})}));
  return{done,revenue,profit,units,known,best,day,month}}
let medQ='',medF='all';
const okSeller=fn=>seller((u,p)=>Verify.isApproved(u)?fn(u,p):sellerHome());
const num=(label,k,med,val,step=1)=>`<label class="small">${label}<input class="form-control form-control-sm qty" type="number" min="0" step="${step}" value="${val}" data-sp="${k}" data-med="${med}"></label>`;
const sellerMedicines=okSeller((u,p)=>{
  const list=db.stock.filter(s=>s.ph===p.id&&med(s.med)).filter(s=>{const m=med(s.med),n=sellable(p.id,s.med);
    return `${m.name} ${m.brand} ${m.generic}`.toLowerCase().includes(medQ.toLowerCase())&&(medF==='archived'?s.archived:!s.archived&&(medF==='all'||(medF==='low'?n>0&&n<=lowAt(s):!n)))});
  return sellerShell(u,'seller-medicines','Medicines and stock',`<p><a class="btn btn-g" href="#/seller-inventory">Add stock or a batch</a> <a class="btn btn-s" href="#/seller-medicine">Add new medicine</a></p>
  <div class="d-flex gap-2 flex-wrap mb-3"><input class="form-control w-auto flex-grow-1" placeholder="Search, then press Enter" value="${esc(medQ)}" data-sp="q" aria-label="Search medicines">
  <select class="form-select w-auto" data-sp="f" aria-label="Filter">${[['all','All active'],['low','Low stock'],['out','Out of stock'],['archived','Archived']].map(([v,l])=>`<option value="${v}" ${v===medF?'selected':''}>${l}</option>`).join('')}</select></div>`+
  card(list.map(s=>{const m=med(s.med);return `<div class="line"><div>${m.image?'<img src="'+esc(m.image)+'" alt="" style="height:36px;border-radius:6px;margin-right:8px;vertical-align:middle">':''}<b>${esc(m.name)}</b> ${stockTag(s)}${s.off?' <span class="tag wa">Unavailable</span>':''}<br><small class="mu">${esc(m.generic)} · ${esc(m.strength)} · ${sellable(p.id,s.med)} sellable</small></div>
  <div class="d-flex gap-2 flex-wrap align-items-end">${num('Price ৳','price',s.med,s.price,'any')}${num('Low at','low',s.med,lowAt(s))}${btn('spAvail',s.med,s.off?'Make available':'Make unavailable')}${btn('spArchive',s.med,s.archived?'Restore':'Archive')}${m.by===u.id?`<a class="btn btn-s btn-sm" href="#/seller-medicine/${m.id}">Edit</a>`:''}</div></div>`}),'No medicines match.')+
  '<h5 class="mt-3">Stock history</h5>'+card((db.history||[]).filter(h=>h.ph===p.id).slice(0,15).map(h=>`<div class="line"><span>${esc(med(h.med)?.name||'Removed medicine')}: ${h.change>0?'+':''}${h.change} (${h.why})</span><small class="mu">${date(h.at)}</small></div>`),'No changes recorded yet.'));
});
const sellerSales=okSeller((u,p)=>{const s=salesOf(p.id),rows=(o,f)=>card(Object.entries(o).map(([k,v])=>`<div class="line"><span>${esc(k)}</span><b>${f(v)}</b></div>`),'No sales yet.'),tk=v=>'৳'+v;
  return sellerShell(u,'seller-sales','Sales history',stats([[tk(s.revenue),'Revenue','cash'],[s.known?tk(s.profit):'—',`Gross profit (${s.known} of ${s.units} units have cost)`,'graph-up'],[s.done.length,'Completed orders','check2-circle']])+
  '<h5>Daily revenue</h5>'+rows(s.day,tk)+'<h5 class="mt-3">Monthly revenue</h5>'+rows(s.month,tk)+'<h5 class="mt-3">Best sellers</h5>'+rows(Object.fromEntries(Object.entries(s.best).sort((a,b)=>b[1]-a[1]).slice(0,5)),v=>v+' sold')+
  '<h5 class="mt-3">Delivered orders</h5>'+card(s.done.map(orderLine),'No sales yet.'))});
const orderLine=o=>`<div class="line"><span>#${o.id} ${esc(o.name)}<br><small class="mu">${date(o.at)}</small></span><span class="tag">${o.status}</span><b>৳${o.total}</b></div>`;
const sellerReviews=okSeller((u,p)=>sellerShell(u,'seller-reviews','Reviews',card(db.reviews.filter(r=>r.ph===p.id).map(r=>`<div class="line d-block"><b>${esc(r.user)}</b> <span class="text-warning">${'★'.repeat(r.rating)}</span><br>${esc(r.text)}</div>`),'No reviews yet.')));
const myStock=m=>{const p=Verify.mine();return p&&Verify.canManage(p.id)?item(p.id,m):null};
const SPACTS={
  spAvail:el=>{const s=myStock(+el.dataset.v);if(s)s.off=!s.off;syncStock()},
  spArchive:el=>{const s=myStock(+el.dataset.v);if(s)s.archived=!s.archived;syncStock()},
  spOrder:el=>{const o=db.orders.find(x=>x.id==el.dataset.v);if(o&&Verify.canManage(o.ph))setStatus(o,el.dataset.to)},
  spPaid:el=>{const o=db.orders.find(x=>x.id==el.dataset.v);if(o&&Verify.canManage(o.ph)&&o.status==='Delivered')o.paid=true}
};
document.addEventListener('change',e=>{const t=e.target,k=t.dataset.sp;if(!k)return;
  if(k==='q')medQ=t.value;else if(k==='f')medF=t.value;else{const s=myStock(+t.dataset.med),v=Number(t.value);
    if(!s||t.value===''||v<0||(k==='price'&&!v)||(k==='low'&&!Number.isInteger(v)))toast('Enter a valid number');else s[k]=v}
  save();render(true)});
