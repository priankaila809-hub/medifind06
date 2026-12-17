/* MediMate panel. It knows nothing about which AI provider is in use. */
const MediMate=(()=>{
  const box=document.createElement('section');
  box.id='mm';box.hidden=true;box.setAttribute('role','dialog');box.setAttribute('aria-label','MediMate assistant');
  box.innerHTML=`<header><div><b>MediMate</b><small>${MediProvider.label}</small></div><button type="button" data-mm="close" aria-label="Close">✕</button></header>
  <div class="mm-log" aria-live="polite"></div>
  <div class="mm-quick">${['Is Napa 500 available?','Alternatives to Seclo 20','Night pharmacies'].map(q=>`<button type="button" class="chip" data-mm="ask">${q}</button>`).join('')}</div>
  <form><input class="form-control" maxlength="200" aria-label="Your question" placeholder="Ask about a medicine"><button class="btn btn-g" aria-label="Send"><i class="bi bi-send"></i></button></form>`;
  document.body.append(box);
  const log=box.querySelector('.mm-log'),input=box.querySelector('input'),opener=document.querySelector('#mm-open');
  let context={};

  const medRow=id=>{
    const m=med(id);if(!m)return'';
    const o=MediTools.offers(id)[0];
    return `<a class="mm-med" href="#/medicine/${m.id}"><b>${esc(m.name)}</b> <small>${esc(m.strength)} · ${esc(m.form)}</small><br>${o?`৳${o.price} at ${esc(o.pharmacy.name)}<br><small>${esc(o.pharmacy.address)}</small>`:'<span class="tag no">Not available</span>'}</a>`;
  };
  const add=(html,who)=>{const d=document.createElement('div');d.className='mm-msg '+who;d.innerHTML=html;log.append(d);log.scrollTop=who==='me'?log.scrollHeight:d.offsetTop-log.offsetTop-8;return d};

  async function ask(text){
    add(esc(text),'me');
    const wait=add('Checking…','bot');
    try{
      const r=await MediProvider.reply(text,context);
      context=r.context||{};
      wait.innerHTML=esc(r.text)+(r.meds||[]).map(medRow).join('')+(r.links||[]).filter(([,h])=>h.startsWith('#/')).map(([l,h])=>`<a class="btn btn-s btn-sm mt-2" href="${esc(h)}">${esc(l)}</a>`).join('');
    }catch(e){wait.textContent='Sorry, I could not answer just now. Please try again, or use Find Medicines.'}
    log.scrollTop=wait.offsetTop-log.offsetTop-8;
  }
  const close=()=>{box.hidden=true;opener.hidden=false};
  box.addEventListener('submit',e=>{e.preventDefault();const t=input.value.trim();if(t){input.value='';ask(t)}});
  box.addEventListener('click',e=>{
    const b=e.target.closest('[data-mm]');
    if(b)b.dataset.mm==='close'?close():ask(b.textContent);
    else if(e.target.closest('a'))close();
  });
  box.addEventListener('keydown',e=>{if(e.key==='Escape'){close();opener.focus()}});
  add('Hi, I’m MediMate. Ask me to find a medicine by brand or generic name. I can’t prescribe or suggest doses.','bot');
  return{open(){box.hidden=false;opener.hidden=true;input.focus()}};
})();
