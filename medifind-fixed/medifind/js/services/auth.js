/* Authentication and roles. Browser checks are UX only; Supabase RLS enforces real security. */
const PUBLIC_PAGES = ['', 'emergency', 'login', 'register', 'forgot', 'reset', 'about', 'contact'];
/* true when js/config.js has a Supabase URL and key: accounts then live in Supabase, not in this browser */
const remote = () => !!(MEDIFIND_CONFIG.supabaseUrl && MEDIFIND_CONFIG.supabaseKey);
const NOT_READY = { error: 'Connecting to the database. Please try again in a moment.' };

const Auth = {
  homeFor: (u) => (u.role === 'admin' ? '#/admin' : u.role === 'pharmacy' ? '#/seller' : '#/account'),
  find: (email) => db.users.find((u) => u.email === email.trim().toLowerCase()),

  /* Returns the page to redirect to, or '' when access is allowed. */
  guard(page) {
    const u = me();
    if (!u) return PUBLIC_PAGES.includes(page) ? '' : '#/login';
    if (page.startsWith('admin') && u.role !== 'admin') return '#/account';
    if (page.startsWith('seller')) {
      if (u.role !== 'pharmacy') return Auth.homeFor(u);
      if (page.startsWith('seller-') && page !== 'seller-application' && !Verify.isApproved(u)) {
        return '#/seller';
      }
    }
    return ['login', 'register', 'forgot'].includes(page) ? Auth.homeFor(u) : '';
  },

  /* Supabase mode: copy the signed-in user and their profile (role comes from the database) into the local store */
  async adopt(au) {
    const { data: p, error } = await SB.from('profiles').select('*').eq('id', au.id).single();
    if (error || !p) {
      return { error: 'Your profile could not be loaded. ' + (error ? error.message : '') };
    }
    if (!p.active) {
      await SB.auth.signOut();
      return { error: 'This account is disabled.' };
    }
    const rec = {
      id: au.id,
      name: p.name || '',
      email: au.email,
      phone: p.phone || '',
      address: p.address || '',
      role: p.role,
      active: true,
    };
    let u = db.users.find((x) => x.id === au.id);
    if (u) Object.assign(u, rec);
    else db.users.push((u = rec));
    db.session = u.id;
    if (window.loadCatalog) await window.loadCatalog();
    return { user: u };
  },

  async remoteLogin(email, password) {
    if (!window.SB) return NOT_READY;
    const { data, error } = await SB.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) return { error: error.message };
    return Auth.adopt(data.user);
  },

  async remoteRegister(d, email, owner) {
    if (!window.SB) return NOT_READY;
    const shop = owner ? d.shop.trim() : '';
    const { data, error } = await SB.auth.signUp({
      email,
      password: d.password,
      options: {
        data: {
          name: d.name.trim(),
          phone: d.phone,
          address: d.address,
          role: owner ? 'pharmacy' : 'customer',
          shop,
        },
      },
    });
    if (error) return { error: error.message };

    /* If email confirmation is ON, data.session is null; handle_new_user() creates the pending pharmacy row */
    if (!data.session) {
      return { notice: 'Account created. Open the confirmation email, click the link, then log in.' };
    }

    /* Fallback insert only if trigger did not already create a pharmacy row for this owner */
    if (owner) {
      const { data: existing } = await SB.from('pharmacies')
        .select('id')
        .eq('owner_id', data.user.id)
        .limit(1);
      if (!existing || !existing.length) {
        const { error: e2 } = await SB.from('pharmacies').insert({
          owner_id: data.user.id,
          name: shop,
          address: d.address,
          phone: d.phone,
          status: 'pending',
        });
        if (e2) return { error: 'Account created, but the pharmacy could not be saved: ' + e2.message };
      }
    }
    return Auth.adopt(data.user);
  },

  login(email, password) {
    if (remote()) return Auth.remoteLogin(email, password);
    const u = Auth.find(email);
    if (!u || u.password !== password) return { error: 'Wrong email or password.' };
    if (!u.active) return { error: 'This account is disabled.' };
    db.session = u.id;
    return { user: u };
  },

  register(d) {
    const email = d.email.trim().toLowerCase();
    const owner = d.role === 'pharmacy';
    if (!remote() && Auth.find(email)) return { error: 'That email already has an account.' };
    if (!d.name.trim() || !d.address.trim()) return { error: 'Please fill in your name and address.' };
    if (d.password.length < 6) return { error: 'Password needs at least 6 characters.' };
    if (d.password !== d.confirm) return { error: 'The two passwords do not match.' };
    if (owner && !d.shop.trim()) return { error: 'Enter the pharmacy name.' };
    if (remote()) return Auth.remoteRegister(d, email, owner);

    const u = {
      id: db.next++,
      name: d.name.trim(),
      email,
      password: d.password,
      phone: d.phone,
      address: d.address,
      role: owner ? 'pharmacy' : 'customer',
      active: true,
    };
    db.users.push(u);
    if (owner) {
      db.pharmacies.push({
        id: db.next++,
        owner: u.id,
        name: d.shop.trim(),
        ownerName: u.name,
        email,
        address: d.address,
        km: 1,
        open: 9,
        close: 22,
        base: 0,
        phone: d.phone,
        status: 'pending',
        appStatus: 'draft',
        locStatus: 'pending',
        licStatus: 'pending',
        reason: '',
        submitCount: 0,
        hist: [],
        placeId: '',
        place: null,
      });
      notifyAdmins(`${u.name} registered as a pharmacy owner (${d.shop.trim()}).`, {
        title: 'New seller registration',
        link: '#/admin-users',
        rel: u.name,
        key: 'reg:' + u.id,
      });
    }
    db.session = u.id;
    return { user: u };
  },

  resetPassword(d) {
    if (remote()) {
      if (!window.SB) return Promise.resolve(NOT_READY);
      return SB.auth
        .resetPasswordForEmail(d.email.trim().toLowerCase(), {
          redirectTo: location.origin + location.pathname,
        })
        .then((r) => (r.error ? { error: r.error.message } : { sent: true }));
    }
    const u = Auth.find(d.email);
    if (d.password !== d.confirm) return { error: 'The two passwords do not match.' };
    if (!u || u.role === 'admin') return { error: 'No customer account with that email in this browser.' };
    u.password = d.password;
    return { user: u };
  },

  logout() {
    db.session = null;
    db.cart = [];
    return remote() && window.SB ? SB.auth.signOut() : undefined;
  },
};
