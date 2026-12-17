/* Pharmacy verification: application workflow, Google Maps location check, licence review,
   status history and test data. Browser-only checks here are NOT security; the same rules are
   enforced for real in supabase/schema.sql once Supabase is connected. */
const CFG=Object.assign({devMode:false,placesEndpoint:''},window.MEDIFIND_CONFIG||{});
const DEV=CFG.devMode===true||['localhost','127.0.0.1','[::1]',''].includes(location.hostname);
const APP_LABEL={draft:'Not submitted',submitted:'Application Pending',needs_info:'Additional Information Requested',approved:'Approved',rejected:'Rejected'};
const LOC_LABEL={verified:'Location Verified',mismatch:'Location Mismatch',not_found:'Listing Not Found',pending:'Verification Pending'};
const LIC_LABEL={pending:'Licence Review Pending',approved:'Licence Verified by Admin',rejected:'Licence Rejected',not_collected:'Not collected (sample pharmacy)'};
const DOC_KIND={licence:'Drug licence document',photo:'Pharmacy photograph',pharmacist:'Pharmacist certificate'};
const DOC_MAX={licence:2,photo:4,pharmacist:2},DOC_BYTES=400*1024,DOC_TYPES=['application/pdf','image/jpeg','image/png'];
const editable=p=>!!p&&['draft','needs_info','rejected'].includes(p.appStatus);

/* ---- Google Places: the key stays on the server. The browser only calls placesEndpoint. ---- */
const DEV_PLACES=[
  {id:'dev-place-1',name:'Test Pharmacy',address:'House 12, Road 3, Ashulia, Dhaka',lat:23.8897,lng:90.3190,businessStatus:'OPERATIONAL',phone:'01700000001'},
  {id:'dev-place-2',name:'Green Cross Medico',address:'Plot 8, Birulia Bazar, Dhaka',lat:23.8870,lng:90.3010,businessStatus:'OPERATIONAL',phone:'01700000002'},
  {id:'dev-place-3',name:'Test Pharmacy Annex',address:'Flat 4, Mirpur 10 Circle, Dhaka',lat:23.8069,lng:90.3687,businessStatus:'OPERATIONAL',phone:''},
  {id:'dev-place-5',name:'Karim Pharmacy',address:'House 12, Road 3, Ashulia, Dhaka, Bangladesh',lat:23.8897,lng:90.3191,businessStatus:'OPERATIONAL',phone:'01711111111'},
  {id:'dev-place-4',name:'Old Test Pharmacy',address:'House 12, Road 3, Ashulia, Dhaka',lat:23.8897,lng:90.3190,businessStatus:'CLOSED_PERMANENTLY',phone:''}];
const STOP=new Set('pharmacy pharma medico drug drugs house store stores and the medicine medical hall ltd limited chemist dhaka bangladesh road rd bazar bazaar market'.split(' '));
const words=s=>String(s||'').toLowerCase().match(/[a-z0-9]+/g)||[];
const toks=s=>{const w=words(s),k=w.filter(x=>!STOP.has(x));return new Set(k.length?k:w)};
const overlap=(a,b,size=Math.min)=>{const A=toks(a),B=toks(b);if(!A.size||!B.size)return 0;let n=0;A.forEach(w=>B.has(w)&&n++);return n/size(A.size,B.size)};   // names: share of the longer name; addresses: share of the shorter (map addresses are longer)
const digits=s=>String(s||'').replace(/\D/g,'').slice(-8);
const placeFresh=p=>!!p.place&&Date.now()-p.place.checkedAt<30*864e5;   // Google allows caching details for 30 days; only the Place ID may be kept long-term
let LOC={q:'',results:[],busy:false,msg:'',source:'',cache:{}};

const Verify={
  mine:u=>db.pharmacies.find(p=>p.owner===(u||me())?.id),
  isApproved(u){const p=Verify.mine(u);return !!p&&p.status==='approved'},
  /* May this user manage stock/orders of pharmacy `ph`? Approved owner of that pharmacy, or admin. */
  canManage(ph){const u=me(),p=pharm(ph);if(!u)return false;if(u.role==='admin')return true;return u.role==='pharmacy'&&!!p&&p.owner===u.id&&p.status==='approved'},
  docs:(pid,kind)=>db.docs.filter(d=>d.ph===pid&&(!kind||d.kind===kind)),
  log(p,action,note,to){const a=me();p.hist.push({at:Date.now(),by:a?.id||0,byName:a?.name||'System',role:a?.role||'',action,from:p.appStatus,to:to||p.appStatus,note:note||''})},

  /* location comparison: result is our own verdict; it never approves anything */
  checks(p,pl){
    if(!pl)return null;
    return{name:overlap(p.name,pl.name,Math.max)>=0.6,address:overlap(p.address,pl.address)>=0.5,
      phone:pl.phone&&p.phone?digits(pl.phone)===digits(p.phone):null,open:!pl.businessStatus||pl.businessStatus==='OPERATIONAL'};
  },
  compare(p,pl){const c=Verify.checks(p,pl);return !c?'not_found':c.name&&c.address&&c.open?'verified':'mismatch'},
  recheck(p){if(p.placeId&&p.place)p.locStatus=Verify.compare(p,p.place)},
  async search(q){
    q=q.trim();if(q.length<4)return{results:[],error:'Type at least 4 characters (name and area).'};
    if(LOC.cache[q])return LOC.cache[q];                                   // no repeat paid requests
    let r;
    if(CFG.placesEndpoint){
      try{
        const headers={'Content-Type':'application/json'};
        if(window.SB){const {data}=await SB.auth.getSession();if(data?.session?.access_token)headers.Authorization='Bearer '+data.session.access_token}
        if(CFG.supabaseKey)headers.apikey=CFG.supabaseKey;
        const res=await fetch(CFG.placesEndpoint,{method:'POST',headers,body:JSON.stringify({action:'search',query:q})});
        if(!res.ok)throw 0;const j=await res.json();r={source:'google',results:(j.results||[]).slice(0,5)}
      }catch(e){return{results:[],error:'Google Maps search is not available right now. Submit your location manually.'}}
    }else if(DEV){const t=toks(q);r={source:'dev-test',results:DEV_PLACES.filter(x=>[...toks(x.name+' '+x.address)].some(w=>t.has(w)))}}
    else return{results:[],error:'Google Maps search is not set up yet. Submit your location manually.'};
    return LOC.cache[q]=r;
  },
  pick(p,pl,source){p.placeId=pl.id;p.place={...pl,source,checkedAt:Date.now()};p.locStatus=Verify.compare(p,pl);p.manualLoc=false},
  notFound(p){if(!p)return;p.placeId='';p.place=null;p.locStatus='not_found'},

  /* seller edits */
  saveDraft(d){
    const p=Verify.mine();if(!editable(p))return{error:'This application cannot be edited right now.'};
    Object.assign(p,{name:(d.shop||'').trim(),ownerName:(d.ownerName||'').trim(),phone:(d.phone||'').trim(),email:(d.email||'').trim(),address:(d.address||'').trim(),
      licNo:(d.licNo||'').trim(),licExp:d.licExp||'',phName:(d.phName||'').trim(),phReg:(d.phReg||'').trim(),phPhone:(d.phPhone||'').trim(),mapsUrl:(d.mapsUrl||'').trim()});
    if(p.mapsUrl&&!p.placeId)p.manualLoc=true;
    Verify.recheck(p);return{p};
  },
  submit(d){
    const r=Verify.saveDraft(d);if(r.error)return r;const p=r.p,e=[];
    [['name','pharmacy name'],['ownerName',"owner's full name"],['phone','contact number'],['email','email'],['address','full address'],['licNo','drug licence number'],['phName','pharmacist name'],['phReg','pharmacist registration number']]
      .forEach(([k,l])=>{if(!p[k])e.push('enter the '+l)});
    if(!p.licExp)e.push('enter the licence expiry date');else if(p.licExp<=today())e.push('the licence has expired; submit a valid licence');
    if(!p.placeId&&!p.mapsUrl)e.push('choose your Google Maps listing or enter a manual location');
    if(!Verify.docs(p.id,'licence').length)e.push('upload the drug licence document');
    if(!Verify.docs(p.id,'photo').length)e.push('upload at least one pharmacy photograph');
    if(!Verify.docs(p.id,'pharmacist').length)e.push('upload the pharmacist certificate');
    if(e.length)return{error:'Please '+e.join('; ')+'.'};
    const first=p.appStatus==='draft';
    p.submitCount=(p.submitCount||0)+1;p.reason='';p.licStatus='pending';p.licNote='';
    Verify.log(p,first?'submitted':'resubmitted','','submitted');p.appStatus='submitted';p.status='pending';p.submittedAt=Date.now();
    const n=p.submitCount;
    notify(p.owner,`Your application for ${p.name} was submitted and is waiting for review.`,{title:'Application submitted',link:'#/seller',rel:p.name,key:`sub:${p.id}:${n}`});
    notifyAdmins(first?`${p.name} applied for verification.`:`${who(p.owner)} updated and resubmitted ${p.name}.`,
      {title:first?'New pharmacy application':'Seller resubmission',link:'#/admin-application/'+p.id,rel:p.name+' · '+who(p.owner),key:`${first?'app':'resub'}:${p.id}:${n}`});
    return{p};
  },
  async addDoc(kind,file){
    const p=Verify.mine();if(!editable(p))return{error:'Documents cannot be changed right now.'};
    if(!DOC_KIND[kind])return{error:'Unknown document type.'};
    if(!DOC_TYPES.includes(file.type))return{error:'Only PDF, JPG or PNG files are accepted.'};
    if(file.size>DOC_BYTES)return{error:'This demo accepts files up to 400 KB. Real storage will allow larger files.'};
    if(Verify.docs(p.id,kind).length>=DOC_MAX[kind])return{error:`You can add up to ${DOC_MAX[kind]} file(s) for this item. Remove one first.`};
    const data=await new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result);f.onerror=no;f.readAsDataURL(file)});
    const d={id:db.next++,ph:p.id,kind,name:file.name.slice(0,60),mime:file.type,size:file.size,data,at:Date.now()};
    db.docs.push(d);
    try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){db.docs.pop();return{error:'Browser storage is full. Remove a file or reset demo data.'}}
    return{doc:d};
  },
  delDoc(id){const d=db.docs.find(x=>x.id==id),p=Verify.mine();if(!d||!p||d.ph!==p.id||!editable(p))return;db.docs=db.docs.filter(x=>x!==d)},
  /* a document may be opened by its owner or an admin only */
  openDoc(id){
    const d=db.docs.find(x=>x.id==id),u=me();if(!d||!u)return false;
    if(u.role!=='admin'&&pharm(d.ph)?.owner!==u.id)return false;
    const [,b]=d.data.split(','),bin=atob(b),a=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)a[i]=bin.charCodeAt(i);
    open(URL.createObjectURL(new Blob([a],{type:d.mime})),'_blank');return true;
  },

  /* admin decisions */
  decide(pid,action,note){
    const a=me();if(a?.role!=='admin')return{error:'Only administrators can do this.'};
    const p=pharm(pid);if(!p)return{error:'Application not found.'};
    note=(note||'').trim();
    if(p.appStatus!=='submitted')return{error:`Invalid change: this application is "${APP_LABEL[p.appStatus]}", so it cannot be ${action==='approve'?'approved':action==='reject'?'rejected':'sent back'} now.`};
    const o=p.owner,key=a=>`${a}:${p.id}:${p.submitCount}`;
    if(action==='approve'){
      if(p.licStatus!=='approved')return{error:'Verify the licence (against DGDA records) before approving.'};
      Verify.log(p,'approved',note,'approved');p.appStatus='approved';p.status='approved';p.base=p.base||4;p.reason='';p.reviewedBy=a.id;p.reviewedAt=Date.now();
      notify(o,`${p.name} was approved. Your full pharmacy dashboard is now open.`,{title:'Application approved',link:'#/seller',rel:p.name,key:key('approved')});
    }else if(action==='reject'||action==='info'){
      if(!note)return{error:action==='reject'?'A rejection reason is required.':'Write what additional information the seller must provide.'};
      const rej=action==='reject',to=rej?'rejected':'needs_info';
      Verify.log(p,rej?'rejected':'info_requested',note,to);p.appStatus=to;p.status=rej?'rejected':'pending';p.reason=note;p.reviewedBy=a.id;p.reviewedAt=Date.now();
      notify(o,rej?`${p.name} was rejected: ${note}`:`More information is needed for ${p.name}: ${note}`,
        {title:rej?'Application rejected':'Additional documents requested',link:'#/seller-application',rel:p.name,key:key(to)});
    }else return{error:'Unknown action.'};
    return{p};
  },
  setLicence(pid,result,note){
    const a=me();if(a?.role!=='admin')return{error:'Only administrators can do this.'};
    const p=pharm(pid);if(!p||p.appStatus!=='submitted')return{error:'Licence can only be reviewed while an application is waiting for review.'};
    note=(note||'').trim();
    if(result==='rejected'&&!note)return{error:'Give a reason when rejecting the licence.'};
    if(result==='approved'&&p.licExp<=today())return{error:'The licence expiry date has passed.'};
    Verify.log(p,'licence_'+result,note);p.licStatus=result;p.licNote=note;p.licBy=a.id;p.licAt=Date.now();return{p};
  },

  /* test-only data: never created on the live site (DEV is false there) */
  ensureDev(){
    if(!DEV||db.users.some(u=>u.email==='seller@demo.test'))return;
    const PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
    const mk=(email,name,shop,o)=>{
      const u={id:db.next++,name,email,password:'seller123',phone:'01700000'+String(db.next).slice(-3),address:o.address,role:'pharmacy',active:true};db.users.push(u);
      const st=o.st||'draft';
      const p={id:db.next++,owner:u.id,name:shop,ownerName:name,email,address:o.address,phone:u.phone,km:1.2,open:9,close:22,base:0,licNo:o.licNo,licExp:addDays(o.expDays),
        phName:o.ph,phReg:o.reg,phPhone:u.phone,mapsUrl:'',appStatus:st,status:st==='approved'?'approved':st==='rejected'?'rejected':'pending',
        locStatus:'pending',licStatus:o.lic,licNote:o.licNote||'',reason:o.reason||'',submitCount:1,submittedAt:Date.now()-o.ago*864e5,hist:[],placeId:'',place:null,manualLoc:false};
      db.pharmacies.push(p);
      ['licence','photo','pharmacist'].forEach(k=>db.docs.push({id:db.next++,ph:p.id,kind:k,name:'sample-'+k+'.png',mime:'image/png',size:70,data:PNG,at:p.submittedAt}));
      if(o.place)Verify.pick(p,DEV_PLACES.find(x=>x.id===o.place),'dev-test');else if(o.notFound){Verify.notFound(p);p.mapsUrl='23.80,90.40 (owner-supplied)';p.manualLoc=true}
      p.hist.push({at:p.submittedAt,by:u.id,byName:name,role:'pharmacy',action:'submitted',from:'draft',to:'submitted',note:''});
      return p;
    };
    const ok=mk('seller@demo.test','Test Pharmacy Owner','Test Pharmacy',{address:'House 12, Road 3, Ashulia, Dhaka',licNo:'DA-TEST-0001',expDays:400,ph:'Dr. Test Pharmacist',reg:'PH-0001',st:'approved',lic:'approved',place:'dev-place-1',ago:20});
    ok.hist.push({at:Date.now()-19*864e5,by:2,byName:'Demo Admin',role:'admin',action:'approved',from:'submitted',to:'approved',note:'Sample approval'});ok.reviewedBy=2;ok.base=4;
    db.medicines.slice(0,4).forEach((m,i)=>{db.stock.push({ph:ok.id,med:m.id,price:20+i*5,qty:0});db.batches.push({id:db.next++,ph:ok.id,med:m.id,no:'T-'+(i+1),mfg:addDays(-100),exp:addDays([10,25,200,-2][i]),qty:20+i})});
    const pend=mk('pending@demo.test','Rafiq Hasan','Green Cross Medico',{address:'Plot 8, Birulia Bazar, Dhaka',licNo:'DA-TEST-0002',expDays:300,ph:'Dr. Sample Two',reg:'PH-0002',st:'submitted',lic:'pending',place:'dev-place-2',ago:2});
    const rej=mk('rejected@demo.test','Nasrin Akter','Corner Drugs',{address:'Unlisted lane, Hostel Road, Dhaka',licNo:'DA-TEST-0003',expDays:-30,ph:'Sample Three',reg:'PH-0003',st:'rejected',lic:'rejected',licNote:'Licence expired',reason:'The drug licence has expired. Please upload a renewed licence and resubmit.',notFound:true,ago:6});
    rej.hist.push({at:Date.now()-5*864e5,by:2,byName:'Demo Admin',role:'admin',action:'rejected',from:'submitted',to:'rejected',note:rej.reason});
    const info=mk('info@demo.test','Imran Khan','Test Pharmacy Annex',{address:'Mirpur 10, Dhaka',licNo:'DA-TEST-0004',expDays:200,ph:'Sample Four',reg:'PH-0004',st:'needs_info',lic:'pending',reason:'The pharmacist certificate is unreadable. Upload a clearer copy.',place:'dev-place-1',ago:4});
    info.hist.push({at:Date.now()-3*864e5,by:2,byName:'Demo Admin',role:'admin',action:'info_requested',from:'submitted',to:'needs_info',note:info.reason});
    notifyAdmins(`${pend.name} applied for verification.`,{title:'New pharmacy application',link:'#/admin-application/'+pend.id,rel:pend.name+' · Rafiq Hasan',key:`app:${pend.id}:1`});
    save();
  },
  /* stock expiry alerts for approved pharmacy owners (when the app is open) */
  checkBatchAlerts(){
    db.batches.forEach(b=>{const p=pharm(b.ph),l=expiryLevel(b.exp);if(!p||!p.owner||p.status!=='approved'||!l||b.qty<=0)return;
      notify(p.owner,`${med(b.med)?.name||'A medicine'} (batch ${b.no||'—'}) ${l==='expired'?'has expired':'expires on '+b.exp}. Remove or sell it.`,{title:'Medicine expiry alert',link:'#/seller-inventory',rel:p.name,key:`batch:${b.id}:${l}`})});
  }
};
/* old data saved before this feature: add the new fields; owners waiting under the old rule can now log in */
function normalizeVerification(){
  db.docs=db.docs||[];
  db.pharmacies.forEach(p=>{p.hist=p.hist||[];if(p.appStatus)return;
    const s=p.status;p.appStatus=s==='approved'||s==='disabled'?'approved':s==='rejected'?'rejected':'draft';
    p.licStatus=p.appStatus==='approved'?'not_collected':'pending';p.locStatus='pending';p.reason=p.reason||(s==='rejected'?'Rejected before the new verification process. Please resubmit with documents.':'');p.submitCount=0});
  db.users.forEach(u=>{if(u.role==='pharmacy'&&!u.active&&db.pharmacies.some(p=>p.owner===u.id&&['draft','rejected'].includes(p.appStatus)))u.active=true});
  db.notes.forEach(n=>{n.title=n.title||'Update'});
}
normalizeVerification();Verify.ensureDev();save();
