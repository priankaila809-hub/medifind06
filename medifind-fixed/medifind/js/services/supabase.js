/* Connects the site to Supabase: loads pharmacies, medicines and stock, and keeps the login session. */
(function () {
  const { supabaseUrl, supabaseKey } = window.MEDIFIND_CONFIG || {};
  if (!supabaseUrl || !supabaseKey) return;

  const s = document.createElement('script');
  s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';
  s.onerror = () => toast('Could not load Supabase');

  s.onload = async () => {
    const sb = (window.SB = window.supabase.createClient(supabaseUrl, supabaseKey, {
      auth: { flowType: 'pkce' },
    }));
    let recovering = false;

    /* Replaces the demo catalogue with the database one. Runs again after login so an owner sees their own pharmacy. */
    window.loadCatalog = async () => {
      const res = await Promise.all(
        ['pharmacies', 'medicines', 'pharmacy_stock', 'stock_batches'].map((t) =>
          sb.from(t).select('*')
        )
      );
      const bad = res.find((r) => r.error);
      if (bad) {
        console.error('MediFind Supabase error:', bad.error);
        toast('Database error. Showing demo data.');
        return false;
      }

      const [ph, meds, stock, batches] = res.map((r) => r.data || []);
      if (!ph.length || !meds.length) {
        toast('Database is empty. Run 03_sample_data.sql or add data.');
        return false;
      }

      /* Build fresh pharmacy objects without leaking stale demo seed fields */
      db.pharmacies = ph.map((p) => ({
        id: p.id,
        owner: p.owner_id || undefined,
        name: p.name || '',
        address: p.address || '',
        phone: p.phone || '',
        open: p.open_hour ?? 9,
        close: p.close_hour ?? 22,
        km: Number(p.km ?? 1),
        base: Number(p.base_rating ?? 0),
        status: p.status || 'pending',
        hist: [],
      }));
      normalizeVerification();

      db.medicines = meds;
      db.stock = stock.map((x) => ({
        ph: x.pharmacy_id,
        med: x.medicine_id,
        price: Number(x.price),
        qty: 0,
      }));
      db.batches = batches.map((b) => ({
        id: b.id,
        ph: b.pharmacy_id,
        med: b.medicine_id,
        no: b.batch_no,
        mfg: b.mfg_date,
        exp: b.expiry_date,
        qty: b.quantity,
      }));

      db.cart = db.cart.filter((c) => item(c.ph, c.med));
      syncStock();

      const bar = document.querySelector('.demo-bar');
      if (bar) {
        bar.textContent =
          'Connected to Supabase (catalogue & auth live). Orders, reviews & reminders stay in this browser until wired to 05_fix_and_app_tables.sql.';
      }
      return true;
    };

    sb.auth.onAuthStateChange((ev) => {
      if (ev === 'PASSWORD_RECOVERY') {
        recovering = true;
        go('#/reset');
      } else if (ev === 'SIGNED_OUT') {
        db.session = null;
        db.cart = [];
        save();
      }
    });

    const { data, error } = await sb.auth.getSession();
    if (error) console.error('Session error:', error);
    const sess = data && data.session;

    if (sess && !recovering) {
      if (db.session !== sess.user.id || !me()) {
        const res = await Auth.adopt(sess.user);
        if (res && res.error) toast(res.error);
      } else {
        await window.loadCatalog();
      }
    } else {
      if (!sess) {
        db.session = null;
        db.cart = [];
      }
      await window.loadCatalog();
    }
    save();
    render(true);
    console.log('MediFind: catalogue loaded from Supabase');
  };

  document.head.append(s);
})();
