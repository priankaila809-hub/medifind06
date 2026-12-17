/* For later (not used now). Your server (for example a Supabase Edge Function) holds the API key,
   calls Gemini, Claude or another model with the medicine facts, and applies the safety rules there.
   It must answer with the same shape as providers/local.js. */
const MediProvider={
  label:'AI assistant. Check important answers with a pharmacist',
  async reply(text,context){
    const res=await fetch(MEDIMATE_CONFIG.endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({text,context}),signal:AbortSignal.timeout(20000)});
    if(!res.ok)throw new Error('MediMate request failed');
    return res.json();
  }
};
