/* ==========================================================================
   Denim Store Kochi — Secure Supabase Admin Authentication
   (No hardcoded passwords, no demo bypass, verifies public.profiles.role)
   ========================================================================== */

window.CrossCountryAuth = (() => {
  const SESSION_KEY = 'cc_admin_session';
  const SAVED_EMAIL_KEY = 'cc_saved_admin_email';

  function getClient() {
    return window.SupabaseBridge?.client || null;
  }

  function getInitials(name) {
    const parts = String(name || 'Admin').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function getSession() {
    try {
      const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(user, remember = true) {
    const payload = JSON.stringify({
      id: user.id,
      name: user.name,
      role: user.role,
      initials: user.initials || getInitials(user.name),
      email: user.email,
      authMode: 'supabase',
      loggedInAt: Date.now(),
    });
    if (remember) {
      localStorage.setItem(SESSION_KEY, payload);
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, payload);
      localStorage.removeItem(SESSION_KEY);
    }
  }

  function clearSession() {
    localStorage.removeItem(SESSION_KEY);
    sessionStorage.removeItem(SESSION_KEY);
  }

  async function logout() {
    try {
      const sb = getClient();
      if (sb) await sb.auth.signOut();
    } catch {
      // Clear local cache even if network signOut fails
    }
    clearSession();
    window.location.href = 'login.html';
  }

  /* Verify the currently signed-in Supabase user has role === 'admin' in public.profiles */
  async function fetchVerifiedAdminProfile(user) {
    const sb = getClient();
    if (!sb || !user?.id) {
      return { ok: false, reason: 'Supabase client is not configured.' };
    }

    const { data: profile, error } = await sb
      .from('profiles')
      .select('id, email, full_name, role')
      .eq('id', user.id)
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        reason:
          error.code === '42P01' || error.code === 'PGRST205'
            ? 'Table public.profiles not found yet. Run supabase/admin-rls.sql in Supabase SQL Editor.'
            : `Unable to verify admin role: ${error.message}`,
      };
    }

    if (!profile) {
      return {
        ok: false,
        reason:
          'No admin profile found for this user. Run the promotion SQL in supabase/admin-rls.sql.',
      };
    }

    if (String(profile.role).toLowerCase() !== 'admin') {
      return {
        ok: false,
        reason: `Access denied: your account role is "${profile.role}". Admin privileges are required.`,
      };
    }

    const fullName = profile.full_name || user.email.split('@')[0];
    return {
      ok: true,
      user: {
        id: user.id,
        email: profile.email || user.email,
        name: fullName,
        role: 'Admin',
        initials: getInitials(fullName),
      },
    };
  }

  /* Guard dashboard: requires live Supabase JWT session + verified admin role */
  async function verifyAdminSession() {
    const sb = getClient();
    if (!sb) {
      clearSession();
      window.location.replace('login.html');
      return null;
    }

    const { data, error } = await sb.auth.getSession();
    if (error || !data?.session?.user) {
      clearSession();
      window.location.replace('login.html');
      return null;
    }

    const check = await fetchVerifiedAdminProfile(data.session.user);
    if (!check.ok) {
      await sb.auth.signOut().catch(() => {});
      clearSession();
      window.location.replace(`login.html?reason=${encodeURIComponent(check.reason)}`);
      return null;
    }

    saveSession(check.user, Boolean(localStorage.getItem(SESSION_KEY)));
    return check.user;
  }

  /* Immediate fast redirect on dashboard load if no Supabase session cached */
  const currentScript = document.currentScript;
  if (currentScript && currentScript.dataset.requireAuth === 'true') {
    const sb = getClient();
    if (!sb) {
      clearSession();
      window.location.replace('login.html');
    } else {
      // Quick sync check so unauthenticated users don't see flash of dashboard
      const cached = getSession();
      if (!cached || cached.authMode !== 'supabase') {
        // Still check live Supabase session asynchronously before leaving
        sb.auth.getSession().then(({ data }) => {
          if (!data?.session?.user) {
            clearSession();
            window.location.replace('login.html');
          }
        });
      }
    }
  }

  /* ---------- Initialize login.html ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;

    const emailInput = document.getElementById('loginEmail');
    const passwordInput = document.getElementById('loginPassword');
    const rememberInput = document.getElementById('rememberMe');
    const alertBox = document.getElementById('loginAlert');
    const submitBtn = document.getElementById('loginSubmitBtn');
    const submitText = document.getElementById('submitBtnText');
    const submitArrow = document.getElementById('submitArrow');
    const submitSpinner = document.getElementById('submitSpinner');
    const toggleBtn = document.getElementById('togglePasswordBtn');
    const eyeShow = document.getElementById('eyeShowIcon');
    const eyeHide = document.getElementById('eyeHideIcon');
    const forgotBtn = document.getElementById('forgotPasswordBtn');

    // Safely pre-fill last remembered email (never store password in JS/localStorage)
    try {
      const savedEmail = localStorage.getItem(SAVED_EMAIL_KEY);
      if (savedEmail && !emailInput.value) {
        emailInput.value = savedEmail;
      }
    } catch {
      // Ignore storage errors
    }

    function showAlert(msg, type = 'error') {
      alertBox.textContent = msg;
      alertBox.className = `login-alert ${type}`;
    }

    function hideAlert() {
      alertBox.className = 'login-alert hidden';
      alertBox.textContent = '';
    }

    function setLoading(loading) {
      submitBtn.disabled = loading;
      submitText.textContent = loading ? 'Verifying...' : 'Sign In';
      submitArrow.classList.toggle('hidden', loading);
      submitSpinner.classList.toggle('hidden', !loading);
    }

    // Surface redirect reason from guard (e.g., non-admin role)
    const params = new URLSearchParams(window.location.search);
    const reasonParam = params.get('reason');
    if (reasonParam) {
      showAlert(reasonParam, 'error');
    }

    // If a valid Supabase Admin session is already active, jump straight to dashboard
    const sb = getClient();
    if (sb) {
      const { data } = await sb.auth.getSession();
      if (data?.session?.user) {
        const check = await fetchVerifiedAdminProfile(data.session.user);
        if (check.ok) {
          saveSession(check.user, true);
          window.location.replace('index.html');
          return;
        }
        await sb.auth.signOut().catch(() => {});
        clearSession();
        if (!reasonParam) showAlert(check.reason, 'error');
      }
    } else {
      showAlert('Supabase client is not configured. Check js/config.js.', 'error');
    }

    toggleBtn?.addEventListener('click', () => {
      const showing = passwordInput.type === 'text';
      passwordInput.type = showing ? 'password' : 'text';
      eyeShow.classList.toggle('hidden', !showing);
      eyeHide.classList.toggle('hidden', showing);
      toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });

    forgotBtn?.addEventListener('click', () => {
      showAlert(
        'Reset your Admin password inside Supabase Dashboard → Authentication → Users.',
        'info'
      );
    });

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      hideAlert();

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        showAlert('Please enter your Admin email and password.', 'error');
        return;
      }

      if (!sb) {
        showAlert('Supabase client is not initialized.', 'error');
        return;
      }

      setLoading(true);
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email, password });
        if (error || !data?.user) {
          setLoading(false);
          showAlert(error?.message || 'Invalid email or password.', 'error');
          passwordInput.focus();
          return;
        }

        // Verify this authenticated user has role === 'admin' in public.profiles
        const check = await fetchVerifiedAdminProfile(data.user);
        if (!check.ok) {
          await sb.auth.signOut().catch(() => {});
          clearSession();
          setLoading(false);
          showAlert(check.reason, 'error');
          return;
        }

        try {
          if (rememberInput?.checked) {
            localStorage.setItem(SAVED_EMAIL_KEY, check.user.email);
          } else {
            localStorage.removeItem(SAVED_EMAIL_KEY);
          }
        } catch {
          // Ignore storage errors
        }

        saveSession(check.user, Boolean(rememberInput?.checked));
        window.location.href = 'index.html';
      } catch (err) {
        setLoading(false);
        showAlert(err?.message || 'Unable to sign in right now.', 'error');
      }
    });
  });

  return {
    getSession,
    verifyAdminSession,
    logout,
    clearSession,
  };
})();
