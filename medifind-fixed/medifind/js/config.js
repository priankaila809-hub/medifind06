/* Site settings. No secrets belong here: this file is public.
   devMode:true shows test accounts and test-only Google listings. Keep it false on the real site.
   (It is switched on automatically on localhost or when opening index.html from disk.)
   placesEndpoint: URL of your server function that calls Google Places (see VERIFICATION.md).
   The Google API key lives only on that server, never in this file. */
window.MEDIFIND_CONFIG={devMode:false,placesEndpoint:'',
  supabaseUrl:'https://gzanhxoxvyqsehnhsllg.supabase.co',   // e.g. https://xxxx.supabase.co
  supabaseKey:'sb_publishable_9O5_iigXhkxM9jSbdPxJLQ_GG3656mw'    // publishable / anon key ONLY, never service_role
};
