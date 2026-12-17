/* Orders, inventory and reminders. UI code calls these; only they change the records. */
function placeOrder(d){
  syncStock();
  if(!db.cart.length||db.cart.some(c=>{const s=item(c.ph,c.med);return !s||s.qty<c.qty}))return{error:'Stock changed. Please update your cart.'};
  const ph=db.cart[0].ph;
  const items=db.cart.map(c=>{
    let need=c.qty;const taken=[];
    // first expiry, first out
    db.batches.filter(b=>b.ph===ph&&b.med===c.med&&b.qty>0&&daysLeft(b.exp)>=0).sort((a,b)=>a.exp.localeCompare(b.exp))
      .forEach(b=>{const n=Math.min(need,b.qty);if(n){b.qty-=n;need-=n;taken.push([b.id,n,b.cost])}});
    return{med:c.med,name:med(c.med)?.name||'Medicine',price:item(ph,c.med).price,qty:c.qty,taken};
  });
  const o={id:db.next++,user:db.session,ph,items,total:items.reduce((a,i)=>a+i.price*i.qty,FEE),name:d.name,phone:d.phone,address:d.address,status:STATUSES[0],at:Date.now()};
  db.orders.unshift(o);db.cart=[];items.forEach(i=>logStock(ph,i.med,-i.qty,'sold, order #'+o.id));syncStock();
  notify(o.user,`Order #${o.id} placed.`,{title:'Order placed',link:'#/order/'+o.id,rel:'Order #'+o.id,key:'ordnew:'+o.id});
  const owner=pharm(ph)?.owner;if(owner)notify(owner,`New order #${o.id} from ${o.name}: ৳${o.total}.`,{title:'New customer order',link:'#/seller-orders',rel:'Order #'+o.id,key:'ordseller:'+o.id});
  return{order:o};
}
function setStatus(o,status){
  if(!o)return false;
  const from=STATUSES.indexOf(o.status),ok=status==='Cancelled'?from>=0&&from<STATUSES.indexOf('Out for Delivery'):from>=0&&o.status!=='Cancelled'&&STATUSES.indexOf(status)===from+1&&status!=='Cancelled';
  if(!ok)return false;
  if(status==='Cancelled')o.items.forEach(i=>(i.taken||[]).forEach(([id,n])=>{const b=db.batches.find(x=>x.id===id);if(b)b.qty+=n}));if(status==='Cancelled')o.items.forEach(i=>logStock(o.ph,i.med,i.qty,'order #'+o.id+' cancelled'));
  o.status=status;syncStock();notify(o.user,`Order #${o.id}: ${status}`,{title:'Order status changed',link:'#/order/'+o.id,rel:'Order #'+o.id,key:`ord:${o.id}:${status}`});
  const owner=pharm(o.ph)?.owner;if(status==='Cancelled'&&owner)notify(owner,`Order #${o.id} was cancelled.`,{title:'Order cancelled',link:'#/seller-orders',rel:'Order #'+o.id,key:'ordcx:'+o.id});
}
function addBatch(ph,d){
  const m=+d.med,qty=+d.qty;
  if(!med(m)||!d.exp||!Number.isInteger(qty)||qty<0)return{error:'Choose a medicine, a whole quantity and an expiry date.'};
  if(d.cost&&!(+d.cost>=0))return{error:'Purchase price cannot be negative.'};
  if(d.mfg&&d.mfg>=d.exp)return{error:'Manufacturing date must be before expiry date.'};
  let s=item(ph,m);
  if(!s){if(!(+d.price>0))return{error:'Enter a price for this new medicine.'};db.stock.push(s={ph,med:m,price:+d.price,qty:0})}
  else if(+d.price>0)s.price=+d.price;
  db.batches.push({id:db.next++,ph,med:m,no:d.no.trim(),mfg:d.mfg,exp:d.exp,qty,cost:d.cost?+d.cost:undefined});logStock(ph,m,qty,'batch added');syncStock();
  return{};
}
const expiryLevel=d=>{const n=daysLeft(d);return n<0?'expired':n<=7?7:n<=15?15:n<=30?30:0};
function saveReminder(id,d){
  if(!d.name.trim()||!d.exp)return{error:'Enter the medicine name and expiry date.'};
  const r=db.reminders.find(x=>x.id===id&&x.user===db.session);
  if(r)Object.assign(r,{name:d.name.trim(),exp:d.exp,sent:0});
  else db.reminders.push({id:db.next++,user:db.session,name:d.name.trim(),exp:d.exp,sent:0});
  checkReminders();return{};
}
/* Runs whenever the app is open. Alerts when the app is closed need a server later. */
function checkReminders(){
  if(!db.session)return;
  db.reminders.filter(r=>r.user===db.session).forEach(r=>{
    const level=expiryLevel(r.exp);
    if(!level||r.sent===level)return;
    notify(r.user,level==='expired'?`${r.name} has expired (${r.exp}). Do not use it; ask a pharmacist how to dispose of it.`:`${r.name} expires in ${daysLeft(r.exp)} day(s), on ${r.exp}.`,{title:'Medicine expiry alert',link:'#/reminders',rel:r.name,key:`rem:${r.id}:${level}`});
    r.sent=level;
  });
}
