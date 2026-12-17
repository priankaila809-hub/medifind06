/* Local data store and shared helpers. This is the only file that touches browser storage.
   For Supabase: load the tables into `db` here, and write changes from js/services/. */
const KEY='medifind-site-v3';

let db;
try{db=JSON.parse(localStorage.getItem(KEY))}catch(e){}
if(!db||!db.batches)db=seed();
const daysLeft=d=>Math.round((Date.parse(d)-Date.parse(today()))/864e5);
/* Sellable quantity = unexpired batches only, so expired stock is never offered. */
function syncStock(){db.stock.forEach(s=>s.qty=db.batches.filter(b=>b.ph===s.ph&&b.med===s.med&&daysLeft(b.exp)>=0).reduce((a,b)=>a+b.qty,0));db.stock.forEach(s=>{if(s.off||s.archived)s.qty=0})}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}};

const STATUSES=['Order Placed','Order Confirmed','Preparing Order','Ready','Out for Delivery','Delivered','Cancelled'];
const FEE=30;
const med=id=>db.medicines.find(m=>m.id==id);
const pharm=id=>db.pharmacies.find(p=>p.id==id);
const item=(ph,m)=>db.stock.find(s=>s.ph==ph&&s.med==m);
const me=()=>db.users.find(u=>u.id===db.session&&u.active);
const approved=()=>db.pharmacies.filter(p=>p.status==='approved');
const dhakaHour=()=>(new Date().getUTCHours()+6)%24;
const isOpen=p=>dhakaHour()>=p.open&&dhakaHour()<p.close;
const isNight=p=>p.close>=23;
const clock=h=>h===24?'midnight':((h%12)||12)+(h<12?' AM':' PM');
const hours=p=>p.open===0&&p.close===24?'Open 24 hours':clock(p.open)+' to '+clock(p.close);
const rating=p=>{const r=db.reviews.filter(x=>x.ph==p.id);return r.length?(r.reduce((a,x)=>a+x.rating,0)/r.length).toFixed(1):p.base.toFixed(1)};
/* In-app notification. o = {title, link (#/page), rel (related user/application), key (stops duplicates)} */
function notify(user,text,o={}){
  if(!user||(o.key&&db.notes.some(n=>n.user===user&&n.key===o.key)))return;
  db.notes.unshift({id:db.next++,user,text,title:o.title||'Update',link:o.link||'',rel:o.rel||'',key:o.key||'',at:Date.now(),read:false});
}
const unreadCount=u=>db.notes.filter(n=>n.user===u.id&&!n.read).length;
const notifyAdmins=(text,o)=>db.users.filter(u=>u.role==='admin'&&u.active).forEach(u=>notify(u.id,text,o));
