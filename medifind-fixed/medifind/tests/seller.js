/* Run: serve the site on :8000, then: cd tests && node seller.js */
const {JSDOM}=require('jsdom');
(async()=>{const d=await JSDOM.fromURL('http://localhost:8000/',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true});
await new Promise(r=>d.window.addEventListener('load',r));const w=d.window;let bad=0;
const T=(n,c)=>{const ok=w.eval(c);bad+=!ok;console.log((ok?'PASS ':'FAIL ')+n)};
w.eval("Auth.login('seller@demo.test','seller123');var P=Verify.mine().id");
T('seller adds two batches',"!addBatch(P,{med:5,no:'a',mfg:'',qty:'3',exp:addDays(90),price:'10',cost:'6'}).error&&!addBatch(P,{med:5,no:'b',mfg:'',qty:'4',exp:addDays(-1)}).error");
T('expired batch is not sellable',"sellable(P,5)===3&&item(P,5).qty===3");
T('low-stock alert, no duplicate',"checkLowStock(),checkLowStock(),db.notes.filter(n=>n.key==='low:'+P+':5').length===1");
T('oversell refused',"db.cart=[{ph:P,med:5,qty:4}],!!placeOrder({name:'x',phone:'1',address:'a'}).error");
T('order placed and stock reserved',"db.cart=[{ph:P,med:5,qty:2}],!placeOrder({name:'x',phone:'1',address:'a'}).error&&sellable(P,5)===1");
T('status cannot skip',"setStatus(db.orders[0],'Delivered')===false");
T('full status flow and profit',"STATUSES.slice(1,-1).forEach(s=>setStatus(db.orders[0],s)),db.orders[0].status==='Delivered'&&salesOf(P).profit===8");
T('another pharmacy is blocked',"!Verify.canManage(1)");
for(const p of ['seller','seller-medicines','seller-orders','seller-sales','seller-reviews','seller-inventory']){w.location.hash='#/'+p;w.eval('render()');T('page renders: '+p,"document.querySelector('#app .side')!==null")}
w.eval("Auth.logout();Auth.login('pending@demo.test','seller123')");
T('pending seller blocked',"Auth.guard('seller-medicines')==='#/seller'");
console.log(bad+' failed');process.exit(bad?1:0)})();
