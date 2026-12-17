/* MediMate is loaded only when first opened, to keep the first page load small. */
const MEDIMATE_CONFIG={
  provider:'local',   // 'local' = rules in this browser. 'remote' = your server, added later.
  endpoint:''         // server URL for 'remote'. Never put an AI API key in this website.
};
(function(){
  const load=src=>new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>{s.remove();fail()};document.head.append(s)});
  let ready;
  document.querySelector('#mm-open').addEventListener('click',()=>{
    ready=ready||['tools','providers/'+MEDIMATE_CONFIG.provider,'ui'].reduce((p,f)=>p.then(()=>load(`js/medimate/${f}.js`)),Promise.resolve());
    ready.then(()=>MediMate.open()).catch(()=>{ready=null;toast('MediMate could not load. Check your connection and try again.')});
  });
})();
