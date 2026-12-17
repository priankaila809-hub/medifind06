/* Facts MediMate may use. Every provider must get medicine facts from here, never invent them. */
const MediTools={
  find(text){
    const t=' '+text.toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ';
    const has=w=>t.includes(' '+w.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()+' ');
    const exact=db.medicines.filter(m=>has(m.name));
    if(exact.length)return exact;
    return db.medicines.filter(m=>has(m.generic)||has(m.name.split(/[ -]/)[0]));
  },
  /* same: matching verified ingredient, strength, form and release. differs: same ingredient only. */
  alternatives(m){
    const others=db.medicines.filter(x=>x.id!==m.id&&x.generic.toLowerCase()===m.generic.toLowerCase());
    const key=x=>[x.strength,x.form,x.release].join('|').toLowerCase().replace(/\s/g,'');
    const same=m.verified?others.filter(x=>x.verified&&key(x)===key(m)):[];
    return{same,differs:others.filter(x=>!same.includes(x))};
  },
  offers(medId){
    return db.stock.filter(s=>s.med===medId&&s.qty>0&&pharm(s.ph)?.status==='approved')
      .map(s=>({price:s.price,qty:s.qty,pharmacy:pharm(s.ph)})).sort((a,b)=>a.price-b.price);
  },
  nightPharmacies:()=>approved().filter(isNight)
};
