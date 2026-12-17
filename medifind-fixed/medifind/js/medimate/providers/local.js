/* Provider contract: { label, reply(text, context) -> Promise<{text, meds?:[id], links?:[[label,href]], context?}> }
   The interface only shows prices and stock from MediTools, based on the medicine ids returned. */
const MediProvider={
  label:'Basic mode: built-in rules, no AI connected',
  async reply(text,context={}){
    const t=text.toLowerCase(),is=r=>r.test(t);
    const ask='Please ask a registered pharmacist or your prescribing clinician.';

    if(is(/suicid|kill myself|end my life|hurt myself|self.?harm/))
      return{text:'I am really sorry you are feeling this way. You deserve help right now. Please call 999 (national emergency number) or go to the nearest hospital, and ask someone you trust to stay with you.'};
    if(is(/overdose|took too (much|many)|poison|can.?t breathe|difficulty breathing|chest pain|unconscious|fainted|seizure|severe bleeding/))
      return{text:'This may be an emergency. Call 999 or go to the nearest hospital now. Do not wait for an online answer.'};
    if(is(/dos(e|age|ing)|how (much|many|often)|should i|can i (take|use|give|mix)|safe|pregnan|breast.?feed|side.?effect|interact|prescri|recommend|i have |i am sick|i feel|my (child|baby|head|stomach)|medicine for /))
      return{text:'I can’t advise on doses, symptoms, safety or what you should take. '+ask+' I can help you find a medicine you already know the name of.'};
    if(is(/night|24 ?hour|open late|emergency/))
      return{text:'Pharmacies open late: '+MediTools.nightPharmacies().map(p=>`${p.name}, ${p.address} (${hours(p)})`).join('; ')+'.',links:[['See open pharmacies','#/emergency']]};
    if(is(/(what|meaning).*(generic|brand name)|brand.*generic/))
      return{text:'The generic name is the active ingredient. The brand name is what a company calls its product. Two brands with one ingredient can still differ in strength, form or how they release, so do not swap them without checking.'};
    if(is(/(what|meaning).*(extended|delayed|release)/))
      return{text:'Release type describes how quickly a medicine releases its ingredient. Extended release works over a longer time, and delayed release starts later. They are not automatically interchangeable with immediate release.'};

    let found=MediTools.find(text);
    const followUp=is(/alternative|substitute|instead|same|other brand|price|cheap|available|stock|where|differen|compare|used for|what is it/);
    if(!found.length&&followUp&&context.med)found=[med(context.med)].filter(Boolean);
    if(!found.length)return{text:'I don’t have a record matching that. Check the spelling, or try a generic name such as “paracetamol”. You can also ask pharmacies to stock it.',links:[['Request a medicine','#/request']]};

    const ids=list=>list.map(m=>m.id),m=found[0],next={med:found.length===1?m.id:undefined};
    if(is(/alternative|substitute|instead|same as|other brand|replace/)){
      if(found.length>1)return{text:'Which one do you mean? Ask again with the exact name, for example “alternatives to '+m.name+'”.',meds:ids(found)};
      if(!m.verified)return{text:`The record for ${m.name} is not verified, so I can’t match alternatives. ${ask}`,meds:[m.id]};
      const{same,differs}=MediTools.alternatives(m);
      return{text:(same.length?`Records with the same ingredient, strength, form and release as ${m.name} are listed below. This does not confirm you can swap them. ${ask}`:`I found no verified match for ${m.name}. ${ask}`)+(differs.length?` Not equivalent: ${differs.map(d=>`${d.name} (${d.strength}, ${d.form}, ${d.release} release${d.verified?'':', unverified'})`).join('; ')}.`:''),meds:ids(same),context:next};
    }
    if(is(/differen|compare| vs |versus/)){
      const list=[...new Set(found.flatMap(x=>{const a=MediTools.alternatives(x);return[x,...a.same,...a.differs]}))];
      return{text:'Here is how these records differ: '+list.map(x=>`${x.name}: ${x.generic}, ${x.strength}, ${x.form}, ${x.release} release${x.verified?'':' (unverified)'}`).join('; ')+'. '+ask,meds:ids(found),context:next};
    }
    if(is(/used for|what is|tell me about/)){
      const info={'paracetamol':'a pain and fever reliever','omeprazole':'a medicine that reduces stomach acid','fexofenadine':'an antihistamine used for allergy','montelukast':'used in managing asthma and allergy','azithromycin':'an antibiotic, which needs a prescription','ciprofloxacin':'an antibiotic, which needs a prescription','oral rehydration salts':'used to replace fluid and salts','human insulin':'used to manage blood sugar in diabetes, under a clinician’s care'}[m.generic.toLowerCase()];
      return{text:info?`${m.generic} is ${info}. This is general information, not advice for you. ${ask}`:`I don’t have general information about ${m.generic}. ${ask}`,meds:ids(found),context:next};
    }
    const any=found.some(x=>MediTools.offers(x.id).length);
    return{text:any?'Here is what the sample inventory shows:':'None of these are in stock right now. You can send a request.',meds:ids(found),context:next,links:any?[]:[['Request medicine','#/request?m='+encodeURIComponent(m.name)]]};
  }
};
