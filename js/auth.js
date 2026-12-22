/* ==========================================================================
   Cross Country Denim Store Admin — Authentication Helper
   (Shared by login.html and index.html)
   ========================================================================== */

window.CrossCountryAuth = (() => {
  const SESSION_KEY = 'cc_admin_session';

  // Demo admin accounts
  const VALID_USERS = [
    {
      identifiers: ['admin@denimstorekochi.com', 'admin@crosscountry.com', 'admin', 'rafi', 'mr rafi'],
      password: 'admin123',
      name: 'MR Rafi',
      role: 'Admin',
      initials: 'MR',
      email: 'admin@denimstorekochi.com',
    },
  ];

  function getSession() {
    try {
      const raw =
        localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function saveSession(user, remember) {
    const payload = JSON.stringify({
      name: user.name,
      role: user.role,
      initials: user.initials,
      email: user.email,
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

  function logout() {
    clearSession();
    window.location.href = 'login.html';
  }

  function requireAuth() {
    const session = getSession();
    if (!session) {
      window.location.replace('login.html');
      return null;
    }
    return session;
  }

  function authenticate(identifier, password) {
    const idClean = String(identifier || '').trim().toLowerCase();
    const pwClean = String(password || '');
    return (
      VALID_USERS.find(
        (u) => u.identifiers.includes(idClean) && u.password === pwClean
      ) || null
    );
  }

  /* ---------- Auto-guard dashboard pages ---------- */
  const currentScript = document.currentScript;
  if (currentScript && currentScript.dataset.requireAuth === 'true') {
    requireAuth();
  }

  /* ---------- Initialize login.html interactions ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('loginForm');
    if (!loginForm) return;

    // If already signed in, jump straight to dashboard
    if (getSession()) {
      window.location.replace('index.html');
      return;
    }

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
    const fillDemoBtn = document.getElementById('fillDemoBtn');
    const forgotBtn = document.getElementById('forgotPasswordBtn');

    function showAlert(msg, type = 'error') {
      alertBox.textContent = msg;
      alertBox.className = `login-alert ${type}`;
    }

    function hideAlert() {
      alertBox.className = 'login-alert hidden';
      alertBox.textContent = '';
    }

    // Show / Hide password toggle
    toggleBtn?.addEventListener('click', () => {
      const showing = passwordInput.type === 'text';
      passwordInput.type = showing ? 'password' : 'text';
      eyeShow.classList.toggle('hidden', !showing);
      eyeHide.classList.toggle('hidden', showing);
      toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
    });

    // Fill demo credentials
    fillDemoBtn?.addEventListener('click', () => {
      emailInput.value = 'admin@denimstorekochi.com';
      passwordInput.value = 'admin123';
      hideAlert();
      emailInput.focus();
    });

    // Forgot password demo note
    forgotBtn?.addEventListener('click', () => {
      showAlert(
        'Demo mode: Use admin@denimstorekochi.com and password admin123 to sign in.',
        'info'
      );
    });

    // Form submission
    loginForm.addEventListener('submit', (e) => {
      e.preventDefault();
      hideAlert();

      const email = emailInput.value.trim();
      const password = passwordInput.value;

      if (!email || !password) {
        showAlert('Please enter both your email/username and password.', 'error');
        return;
      }

      // Brief loading state for polished feel
      submitBtn.disabled = true;
      submitText.textContent = 'Signing in...';
      submitArrow.classList.add('hidden');
      submitSpinner.classList.remove('hidden');

      setTimeout(() => {
        const user = authenticate(email, password);
        if (!user) {
          submitBtn.disabled = false;
          submitText.textContent = 'Sign In';
          submitArrow.classList.remove('hidden');
          submitSpinner.classList.add('hidden');
          showAlert(
            'Invalid credentials. Try admin@denimstorekochi.com / admin123.',
            'error'
          );
          passwordInput.focus();
          return;
        }

        saveSession(user, Boolean(rememberInput?.checked));
        window.location.href = 'index.html';
      }, 450);
    });
  });

  return {
    getSession,
    requireAuth,
    logout,
    clearSession,
  };
})();
