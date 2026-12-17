/* Cart, checkout, orders and tracking */
function cart(){
  const items=db.cart.map(c=>({c,s:item(c.ph,c.med)})).filter(x=>x.s);
  if(!items.length)return wrap('Your cart','<div class="cd text-center"><div class="ic mx-auto mb-2"><i class="bi bi-bag"></i></div><p>Your cart is empty.</p><a class="btn btn-g" href="#/search">Find medicines</a></div>');
  const p=pharm(items[0].c.ph),sub=items.reduce((a,x)=>a+x.c.qty*x.s.price,0),u=me();
  return wrap('Review your order',`<div class="row g-3"><div class="col-lg-7"><div class="cd"><h5>${esc(p.name)}</h5>${items.map(({c,s})=>`<div class="line"><div><b>${esc(med(c.med).name)}</b><br><small class="mu">৳${s.price} each</small></div>
  <div><button class="btn btn-s btn-sm" data-act="qty" data-med="${c.med}" data-v="-1" aria-label="Less">−</button> <b class="mx-2">${c.qty}</b> <button class="btn btn-s btn-sm" data-act="qty" data-med="${c.med}" data-v="1" aria-label="More">+</button></div><b>৳${c.qty*s.price}</b></div>`).join('')}
  <div class="line"><span>Subtotal</span><span>৳${sub}</span></div><div class="line"><span>Delivery</span><span>৳${FEE}</span></div><div class="line"><b>Total</b><span class="price">৳${sub+FEE}</span></div></div></div>
  <div class="col-lg-5"><div class="cd">${u?`<h5>Delivery details</h5><form data-form="order">${field('name','Name','text',u.name)}${field('phone','Phone','tel',u.phone)}${field('address','Delivery address','text',u.address)}<p><i class="bi bi-cash-coin"></i> Payment: <b>Cash on Delivery</b></p><button class="btn btn-g w-100">Place order</button></form>`:'<p>Log in to place your order. Your cart is kept.</p><a class="btn btn-g w-100" href="#/login">Log in</a>'}</div></div></div>`);
}
const myOrders=()=>db.orders.filter(o=>o.user===db.session);
function track(id){
  if(!me())return needLogin('track your order');
  const o=myOrders().find(x=>x.id==id);if(!o)return notFound();
  const at=STATUSES.indexOf(o.status),flow=o.status==='Cancelled'?['Order Placed','Cancelled']:STATUSES.slice(0,-1);
  return wrap('Order #'+o.id,`<div class="row g-3"><div class="col-md-6"><div class="cd"><h5>Tracking</h5><ul class="tl">${flow.map((s,i)=>{const done=o.status==='Cancelled'||i<=at;return `<li class="${done?'done':''}"><b class="d">${done?'<i class="bi bi-check"></i>':i+1}</b><span>${s}</span></li>`}).join('')}</ul>
  ${o.status==='Order Placed'?`<button class="btn btn-s" data-act="cancel" data-v="${o.id}">Cancel order</button>`:''}
  ${!['Delivered','Cancelled'].includes(o.status)?`<p class="mu small mt-3 mb-1">Demo control: no pharmacy is connected, so move the order forward yourself.</p><button class="btn btn-s btn-sm" data-act="advance" data-v="${o.id}">Simulate next status</button>`:''}</div></div>
  <div class="col-md-6"><div class="cd"><h5>${esc(pharm(o.ph)?.name||'Unknown pharmacy')}</h5>${o.items.map(i=>`<div class="line"><span>${esc(i.name)} × ${i.qty}</span><span>৳${i.price*i.qty}</span></div>`).join('')}<div class="line"><span>Delivery</span><span>৳${FEE}</span></div><div class="line"><b>Total (cash on delivery)</b><span class="price">৳${o.total}</span></div><p class="mb-0 mt-2"><i class="bi bi-geo-alt"></i> ${esc(o.address)}<br>${esc(o.name)}, ${esc(o.phone)}</p></div></div></div>`);
}
