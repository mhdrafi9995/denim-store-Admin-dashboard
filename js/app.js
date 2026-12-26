/* ==========================================================================
   Cross Country Denim Store Admin — Application Logic
   (Semantic CSS classes — zero Tailwind CDN dependency)
   ========================================================================== */

(() => {
  const PAGE_SIZE = 5;

  const state = {
    products: [],
    enquiries: [],
    enquiriesSource: 'loading',
    enquiriesError: '',
    enquiriesPage: 1,
    enquirySearchQuery: '',
    dataSource: 'loading', // 'supabase' once live Table loads
    dbRole: 'anon',
    currentPage: 1,
    searchQuery: '',
    filterFit: 'All',
    filterStatus: 'All',
    selectedIds: new Set(),
    uploadedImageData: null,
    uploadedImageFile: null,
    removeExistingImage: false,
    activeModalProductId: null,
    pendingDeleteProduct: null,
    isSaving: false,
  };

  /* ---------- Utility Helpers ---------- */
  function formatNumber(num) {
    return Number(num || 0).toLocaleString('en-US');
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const variant =
      type === 'error' ? 'toast-error' : type === 'info' ? 'toast-info' : 'toast-success';

    const toast = document.createElement('div');
    toast.className = `toast-item ${variant}`;
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, 2600);
  }

  function getStatusBadge(status) {
    if (status === 'Out of Stock') {
      return '<span class="status-badge status-draft">Out of Stock</span>';
    }
    if (status === 'Low Stock') {
      return '<span class="status-badge status-low">Low Stock</span>';
    }
    if (status === 'Inactive' || status === 'Draft' || status === false) {
      return `<span class="status-badge status-draft">${status === false ? 'Out of Stock' : escapeHtml(status)}</span>`;
    }
    return '<span class="status-badge status-active">Active</span>';
  }

  function setSelectValueCaseInsensitive(selectEl, value) {
    if (!selectEl) return;
    const target = String(value || '').trim();
    if (!target) return;
    const match = Array.from(selectEl.options).find(
      (opt) => opt.value.toLowerCase() === target.toLowerCase()
    );
    if (match) {
      selectEl.value = match.value;
    } else {
      const opt = document.createElement('option');
      opt.value = target;
      opt.textContent = target;
      selectEl.appendChild(opt);
      selectEl.value = target;
    }
  }

  function formatTwoLineName(name) {
    const words = name.trim().split(' ');
    if (words.length <= 2) return escapeHtml(name);
    const firstLine = words.slice(0, 2).join(' ');
    const secondLine = words.slice(2).join(' ');
    return `${escapeHtml(firstLine)}<br />${escapeHtml(secondLine)}`;
  }

  function formatBrandLines(brand) {
    const words = brand.trim().split(' ');
    if (words.length === 2) {
      return `${escapeHtml(words[0])}<br />${escapeHtml(words[1])}`;
    }
    return escapeHtml(brand);
  }

  /* ---------- Fallback SVG Image ---------- */
  const fallbackThumb =
    'data:image/svg+xml;charset=UTF-8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="8" fill="#F1F5F9"/><path d="M22 14h20l3 36h-9l-4-20-4 20h-9l3-36z" fill="#1E3A5F"/></svg>`
    );

  /* ---------- Render Top Products Card (Live from Supabase products) ---------- */
  function renderTopProducts() {
    const listEl = document.getElementById('topProductsList');
    if (!listEl) return;

    if (!state.products.length) {
      listEl.innerHTML =
        '<div class="top-product-row"><div class="top-product-name" style="color:#94a3b8;font-weight:500;">No products in Supabase table yet. Click Add Product to create your first item.</div></div>';
      return;
    }

    const sorted = [...state.products]
      .sort((a, b) => (Number(b.stock) || 0) - (Number(a.stock) || 0))
      .slice(0, 3);

    listEl.innerHTML = sorted
      .map(
        (item, idx) => `
        <div class="top-product-row">
          <span class="top-rank">${idx + 1}</span>
          <div class="thumb-box">
            <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.name)}" class="product-thumb-img" onerror="this.src='${fallbackThumb}'" />
          </div>
          <div class="top-product-name">${escapeHtml(item.brand)}\n${escapeHtml(item.fit)}</div>
          <div class="top-product-stats">
            <div class="top-product-sold">${formatNumber(item.stock)} pcs</div>
            <div class="top-product-growth">${escapeHtml(item.code)}</div>
          </div>
        </div>`
      )
      .join('');
  }

  /* ---------- Compute Live Stock by Color for Donut Chart ---------- */
  function computeStockByColorData() {
    if (!state.products.length) return [];

    const palette = {
      Blue: '#2563EB',
      'Dark Blue': '#1B3A66',
      Grey: '#94A3B8',
      Beige: '#D3BE9B',
      Black: '#0F172A',
    };

    const counts = {};
    let total = 0;

    state.products.forEach((p) => {
      const cols = Array.isArray(p.colors) && p.colors.length ? p.colors : ['#1B3A66'];
      const perColorStock = Math.max(1, Number(p.stock) || 0) / cols.length;
      cols.forEach((hex) => {
        const label = window.SupabaseService?.colorHexToLabel(hex) || 'Blue';
        counts[label] = (counts[label] || 0) + perColorStock;
        total += perColorStock;
      });
    });

    if (total <= 0) return [];

    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, val]) => ({
        name,
        percentage: Math.round((val / total) * 100),
        color: palette[name] || '#4A6B91',
      }));
  }

  /* ---------- Filtered Products ---------- */
  function getFilteredProducts() {
    const q = state.searchQuery.trim().toLowerCase();
    return state.products.filter((p) => {
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.fit.toLowerCase().includes(q) ||
        p.fabric.toLowerCase().includes(q);

      const matchesFit = state.filterFit === 'All' || p.fit === state.filterFit;
      const matchesStatus = state.filterStatus === 'All' || p.status === state.filterStatus;
      return matchesQuery && matchesFit && matchesStatus;
    });
  }

  /* ---------- Render Products Table ---------- */
  function renderTable() {
    const tbody = document.getElementById('productsTableBody');
    const emptyState = document.getElementById('emptyTableState');
    const paginationInfo = document.getElementById('paginationInfo');
    const paginationControls = document.getElementById('paginationControls');
    const selectAllCheckbox = document.getElementById('selectAllCheckbox');

    const filtered = getFilteredProducts();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.currentPage > totalPages) state.currentPage = totalPages;

    const startIdx = (state.currentPage - 1) * PAGE_SIZE;
    const pageRows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyState.classList.remove('hidden');
      const titleEl = emptyState.querySelector('.empty-title');
      const subEl = emptyState.querySelector('.empty-sub');
      if (state.products.length === 0 && state.dataSource === 'supabase') {
        if (titleEl) {
          titleEl.textContent = `0 products returned from public."Table" (role: ${state.dbRole})`;
        }
        if (subEl) {
          subEl.textContent =
            state.dbRole === 'anon'
              ? 'No Supabase Auth session active — requests use "anon" role. Add an RLS SELECT policy or sign out and sign in with your Supabase Auth user.'
              : 'Signed in as "authenticated", but RLS returned 0 rows. Verify the SELECT policy on public."Table" allows authenticated users.';
        }
      } else if (state.dataSource === 'error') {
        if (titleEl) titleEl.textContent = 'Unable to load products from Supabase';
        if (subEl) subEl.textContent = 'Open browser DevTools Console (F12) to inspect the Supabase error details.';
      } else {
        if (titleEl) titleEl.textContent = 'No products found';
        if (subEl) subEl.textContent = 'Try adjusting your search or filter criteria.';
      }
      paginationInfo.textContent = 'Showing 0 products';
      paginationControls.innerHTML = '';
      return;
    }

    emptyState.classList.add('hidden');

    tbody.innerHTML = pageRows
      .map((p) => {
        const checked = state.selectedIds.has(p.id) ? 'checked' : '';
        const dots = p.colors
          .slice(0, 5)
          .map((hex) => `<span class="color-dot" style="background-color:${hex};"></span>`)
          .join('');
        const ratingDisplay = p.rating ? `${escapeHtml(p.rating)} <span class="star-gold">★</span>` : '—';

        return `
        <tr data-id="${p.id}">
          <td>
            <input type="checkbox" class="custom-checkbox row-checkbox" data-id="${p.id}" ${checked} aria-label="Select ${escapeHtml(p.name)}" />
          </td>
          <td>
            <div class="prod-cell">
              <div class="thumb-box thumb-box-sm">
                <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="product-thumb-img" onerror="this.src='${fallbackThumb}'" />
              </div>
              <div class="prod-cell-name">${formatTwoLineName(p.name)}</div>
            </div>
          </td>
          <td class="brand-cell">${formatBrandLines(p.brand)}</td>
          <td>${escapeHtml(p.fit)}</td>
          <td>${escapeHtml(p.fabric)}</td>
          <td>${escapeHtml(p.sizeRatio)}</td>
          <td>${escapeHtml(p.moq)}</td>
          <td class="code-cell">${escapeHtml(p.code)}</td>
          <td title="${escapeHtml(p.colorsText || '')}"><div class="dots-group">${dots}</div></td>
          <td class="stock-cell">${formatNumber(p.stock)}</td>
          <td class="rating-cell">${ratingDisplay}</td>
          <td>${getStatusBadge(p.status)}</td>
          <td>
            <div class="actions-group">
              <button type="button" class="action-btn action-edit" data-id="${p.id}" title="Edit">
                <i data-lucide="pencil"></i>
              </button>
              <button type="button" class="action-btn action-view" data-id="${p.id}" title="View">
                <i data-lucide="eye"></i>
              </button>
              <button type="button" class="action-btn action-delete" data-id="${p.id}" title="Delete">
                <i data-lucide="trash-2"></i>
              </button>
            </div>
          </td>
        </tr>`;
      })
      .join('');

    selectAllCheckbox.checked = pageRows.length > 0 && pageRows.every((p) => state.selectedIds.has(p.id));

    const showFrom = startIdx + 1;
    const showTo = Math.min(startIdx + pageRows.length, filtered.length);
    paginationInfo.textContent = `Showing ${showFrom}–${showTo} of ${filtered.length} products`;

    let html = `
      <button type="button" data-page="${Math.max(1, state.currentPage - 1)}" ${state.currentPage === 1 ? 'disabled' : ''}
        class="page-btn" aria-label="Previous page">←</button>`;

    for (let i = 1; i <= totalPages; i++) {
      const isActive = i === state.currentPage;
      html += `
        <button type="button" data-page="${i}"
          class="page-btn ${isActive ? 'active' : ''}">${i}</button>`;
    }

    html += `
      <button type="button" data-page="${Math.min(totalPages, state.currentPage + 1)}"
        class="page-btn" aria-label="Next page">→</button>`;

    paginationControls.innerHTML = html;

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  /* ---------- KPI & Charts Refresh (Live from Supabase Table) ---------- */
  function updateKpisFromProducts() {
    const totalProductsCount = state.products.length;
    const ratedProducts = state.products.filter((p) => p.rating != null && !Number.isNaN(Number(p.rating)));
    const avgRatingVal = ratedProducts.length
      ? (ratedProducts.reduce((acc, p) => acc + Number(p.rating), 0) / ratedProducts.length).toFixed(1)
      : '—';
    const lowStockCount = state.products.filter(
      (p) => Number(p.stock) <= Number(p.lowStockThreshold || 300)
    ).length;

    document.getElementById('kpiTotalProducts').textContent = formatNumber(totalProductsCount);
    document.getElementById('kpiProductsTrend').textContent =
      state.dataSource === 'supabase' ? 'Live DB' : 'Connecting...';
    document.getElementById('kpiAvgRating').textContent = avgRatingVal;

    const bellBadge = document.querySelector('#notificationBtn .bell-badge');
    if (bellBadge) {
      bellBadge.textContent = String(lowStockCount);
      bellBadge.style.display = lowStockCount > 0 ? 'flex' : 'none';
    }

    renderNotificationMenu();
    renderTopProducts();
    window.DenimCharts?.renderStockByColor(computeStockByColorData());
  }

  /* ---------- Low Stock Notifications Dropdown ---------- */
  function renderNotificationMenu() {
    const listEl = document.getElementById('notificationList');
    const pillEl = document.getElementById('notifCountPill');
    if (!listEl) return;

    const lowItems = state.products
      .filter((p) => Number(p.stock) <= Number(p.lowStockThreshold || 300))
      .sort((a, b) => Number(a.stock) - Number(b.stock));

    if (pillEl) {
      pillEl.textContent = lowItems.length > 0 ? `${lowItems.length} Low` : 'All Good';
      pillEl.classList.toggle('is-ok', lowItems.length === 0);
    }

    if (lowItems.length === 0) {
      listEl.innerHTML = '<div class="notif-empty">All products are well stocked.</div>';
      return;
    }

    listEl.innerHTML = lowItems
      .map((p) => {
        const subParts = [`${formatNumber(p.stock)} Pcs`];
        if (p.code) subParts.unshift(p.code);
        return `
        <button type="button" class="notif-item" data-id="${escapeHtml(p.id)}">
          <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)}" class="notif-thumb" onerror="this.src='${fallbackThumb}'" />
          <div class="notif-meta">
            <div class="notif-name">${escapeHtml(p.brand)} ${escapeHtml(p.fit)}</div>
            <div class="notif-sub">${escapeHtml(subParts.join(' · '))}</div>
          </div>
          ${getStatusBadge(p.status)}
        </button>`;
      })
      .join('');
  }

  /* ---------- Apply Signed-In Profile to UI ---------- */
  function applyActiveUserProfile() {
    const session = window.CrossCountryAuth?.getSession?.();
    if (!session) return;

    document.querySelectorAll('.user-avatar, .header-user-avatar').forEach((el) => {
      el.textContent = session.initials || 'MR';
    });
    document.querySelectorAll('.user-name, .header-user-name').forEach((el) => {
      el.textContent = session.name || 'MR Rafi';
    });
    document.querySelectorAll('.user-role, .header-user-role').forEach((el) => {
      el.textContent = session.role || 'Admin';
    });
  }

  /* ---------- Shimmer Skeleton Loading State ---------- */
  function showLoadingSkeletons() {
    state.isLoading = true;

    // 1. KPI cards shimmer (Total Products, Total Enquiries, New Enquiries, Avg Rating)
    const kpiProducts = document.getElementById('kpiTotalProducts');
    const kpiProductsTrend = document.getElementById('kpiProductsTrend');
    const kpiRating = document.getElementById('kpiAvgRating');
    const kpiTotalEnq = document.getElementById('kpiTotalEnquiries');
    const kpiNewEnq = document.getElementById('kpiNewEnquiries');

    if (kpiProducts) kpiProducts.innerHTML = '<span class="shimmer-box shimmer-box-dark kpi-shimmer-val"></span>';
    if (kpiProductsTrend) kpiProductsTrend.innerHTML = '<span class="shimmer-box shimmer-box-dark kpi-shimmer-trend"></span>';
    if (kpiTotalEnq) kpiTotalEnq.innerHTML = '<span class="shimmer-box kpi-shimmer-val"></span>';
    if (kpiNewEnq) kpiNewEnq.innerHTML = '<span class="shimmer-box kpi-shimmer-val"></span>';
    if (kpiRating) kpiRating.innerHTML = '<span class="shimmer-box" style="width:36px;height:18px;"></span>';

    // 2. Top Products shimmer rows (3 items)
    const topEl = document.getElementById('topProductsList');
    if (topEl) {
      topEl.innerHTML = [1, 2, 3]
        .map(
          () => `
          <div class="top-shimmer-row" aria-hidden="true">
            <span class="shimmer-box" style="width:12px;height:12px;"></span>
            <span class="shimmer-box" style="width:40px;height:40px;border-radius:8px;flex-shrink:0;"></span>
            <div class="top-shimmer-lines">
              <span class="shimmer-box" style="width:82%;height:11px;"></span>
              <span class="shimmer-box" style="width:54%;height:10px;"></span>
            </div>
            <div class="top-shimmer-stats">
              <span class="shimmer-box" style="width:46px;height:11px;"></span>
              <span class="shimmer-box" style="width:32px;height:9px;"></span>
            </div>
          </div>`
        )
        .join('');
    }

    // 3. Stock by Color donut + legend shimmer
    const donutWrap = document.querySelector('.donut-wrap');
    if (donutWrap && !donutWrap.querySelector('.donut-shimmer-overlay')) {
      const overlay = document.createElement('div');
      overlay.className = 'donut-shimmer-overlay';
      overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = '<div class="shimmer-box donut-shimmer-ring"></div>';
      donutWrap.appendChild(overlay);
    }

    const legendEl = document.getElementById('colorLegendList');
    if (legendEl) {
      legendEl.innerHTML = [74, 88, 62, 68, 56]
        .map(
          (w) => `
          <li class="color-legend-item" aria-hidden="true">
            <span class="color-legend-left">
              <span class="shimmer-box shimmer-circle" style="width:8px;height:8px;"></span>
              <span class="shimmer-box" style="width:${w}px;height:10px;"></span>
            </span>
            <span class="shimmer-box" style="width:26px;height:10px;"></span>
          </li>`
        )
        .join('');
    }

    // 4. Products Management table shimmer rows (5 rows)
    const tbody = document.getElementById('productsTableBody');
    const emptyState = document.getElementById('emptyTableState');
    const paginationInfo = document.getElementById('paginationInfo');
    const paginationControls = document.getElementById('paginationControls');
    const selectAllCheckbox = document.getElementById('selectAllCheckbox');

    if (emptyState) emptyState.classList.add('hidden');
    if (selectAllCheckbox) selectAllCheckbox.checked = false;
    if (paginationInfo) {
      paginationInfo.innerHTML = '<span class="shimmer-box" style="width:148px;height:11px;"></span>';
    }
    if (paginationControls) {
      paginationControls.innerHTML = [1, 2, 3]
        .map(() => '<span class="shimmer-box" style="width:26px;height:26px;border-radius:7px;"></span>')
        .join('');
    }

    if (tbody) {
      tbody.innerHTML = [1, 2, 3, 4, 5]
        .map(
          (i) => `
          <tr class="skeleton-row" aria-hidden="true">
            <td><span class="shimmer-box" style="width:14px;height:14px;border-radius:4px;"></span></td>
            <td>
              <div class="prod-cell">
                <span class="shimmer-box" style="width:34px;height:34px;border-radius:8px;flex-shrink:0;"></span>
                <div style="display:flex;flex-direction:column;gap:5px;">
                  <span class="shimmer-box" style="width:${96 + (i % 2) * 18}px;height:10px;"></span>
                  <span class="shimmer-box" style="width:${64 + (i % 3) * 10}px;height:9px;"></span>
                </div>
              </div>
            </td>
            <td><span class="shimmer-box" style="width:54px;height:10px;"></span></td>
            <td><span class="shimmer-box" style="width:58px;height:10px;"></span></td>
            <td><span class="shimmer-box" style="width:54px;height:10px;"></span></td>
            <td><span class="shimmer-box" style="width:42px;height:10px;"></span></td>
            <td><span class="shimmer-box" style="width:36px;height:10px;"></span></td>
            <td><span class="shimmer-box" style="width:40px;height:10px;"></span></td>
            <td>
              <span class="skeleton-dots">
                <span class="shimmer-box shimmer-circle" style="width:9px;height:9px;"></span>
                <span class="shimmer-box shimmer-circle" style="width:9px;height:9px;"></span>
                <span class="shimmer-box shimmer-circle" style="width:9px;height:9px;"></span>
                <span class="shimmer-box shimmer-circle" style="width:9px;height:9px;"></span>
              </span>
            </td>
            <td><span class="shimmer-box" style="width:34px;height:11px;"></span></td>
            <td><span class="shimmer-box" style="width:20px;height:10px;"></span></td>
            <td><span class="shimmer-box shimmer-pill" style="width:48px;height:19px;"></span></td>
            <td>
              <span class="skeleton-actions">
                <span class="shimmer-box" style="width:18px;height:18px;border-radius:5px;"></span>
                <span class="shimmer-box" style="width:18px;height:18px;border-radius:5px;"></span>
                <span class="shimmer-box" style="width:18px;height:18px;border-radius:5px;"></span>
              </span>
            </td>
          </tr>`
        )
        .join('');
    }
  }

  function hideLoadingSkeletons() {
    state.isLoading = false;
    document.querySelector('.donut-shimmer-overlay')?.remove();
    const tbody = document.getElementById('productsTableBody');
    if (tbody) {
      tbody.classList.remove('shimmer-reveal');
      void tbody.offsetWidth;
      tbody.classList.add('shimmer-reveal');
    }
  }

  /* ---------- Load Products From Supabase public."Table" (NO Demo Fallback) ---------- */
  async function loadProductsFromSupabase(showSuccessToast = false, showSkeleton = true) {
    if (!window.SupabaseService || !window.SupabaseService.isConfigured()) {
      hideLoadingSkeletons();
      showToast('Supabase configuration is missing in js/config.js.', 'error');
      return;
    }

    if (showSkeleton) {
      showLoadingSkeletons();
    }

    const res = await window.SupabaseService.fetchProducts();
    hideLoadingSkeletons();

    if (res.ok) {
      state.dataSource = 'supabase';
      state.dbRole = res.role || 'anon';
      state.products = res.products;
      updateKpisFromProducts();
      renderTable();
      console.info(
        `[Supabase] Connected to "${res.tableName}" as "${state.dbRole}" — ${res.products.length} row(s).`
      );
      if (res.products.length === 0) {
        showToast(
          `Connected as "${state.dbRole}" — 0 rows visible on public."Table" (RLS policy required).`,
          'info'
        );
      } else if (showSuccessToast) {
        showToast(`Loaded ${res.products.length} product(s) from Supabase.`);
      }
      return;
    }

    state.dataSource = 'error';
    state.dbRole = res.role || 'anon';
    state.products = [];
    updateKpisFromProducts();
    renderTable();
    console.error('[Supabase] Fetch error:', res.message, res.error);
    showToast(res.message, 'error');
  }

  /* ---------- Drawer / Sidebar Controls ---------- */
  const sidebar = document.getElementById('sidebar');
  const drawer = document.getElementById('addProductDrawer');
  const backdrop = document.getElementById('mobileBackdrop');

  function openSidebar() {
    sidebar.classList.add('is-open');
    backdrop.classList.remove('hidden');
  }

  function closeSidebar() {
    sidebar.classList.remove('is-open');
    if (!drawer.classList.contains('is-open')) {
      backdrop.classList.add('hidden');
    }
  }

  function openDrawer() {
    drawer.classList.add('is-open');
    backdrop.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setTimeout(() => document.getElementById('brandName')?.focus(), 120);
  }

  function closeDrawer() {
    drawer.classList.remove('is-open');
    if (!sidebar.classList.contains('is-open')) {
      backdrop.classList.add('hidden');
      document.body.style.overflow = '';
    }
  }

  /* ---------- Form Helpers ---------- */
  function updateStatusDot() {
    const val = document.getElementById('productStatus').value;
    const dot = document.getElementById('statusDotIndicator');
    dot.className = 'status-dot-indicator';
    if (val === 'Low Stock') dot.classList.add('status-dot-low');
    else if (val === 'Draft') dot.classList.add('status-dot-draft');
  }

  function resetFormToAddMode() {
    document.getElementById('editingProductId').value = '';
    document.getElementById('formHeading').textContent = 'Add New Product';
    document.getElementById('formSubheading').textContent = 'Fill in the details to add a new product';
    document.getElementById('saveBtnLabel').textContent = 'Save Product';
    document.getElementById('brandName').value = 'Cross Country';
    document.getElementById('productFit').value = 'Straight Fit';
    document.getElementById('productFabric').value = 'Non Lycra';
    document.getElementById('sizeRatio').value = '28-36';
    document.getElementById('productMoq').value = '5 Pcs';
    document.getElementById('productRating').value = '5.0';
    document.getElementById('productStatus').value = 'Active';
    updateStatusDot();
    clearImagePreview();
    document.querySelectorAll('#colorSwatches .color-swatch').forEach((btn) => btn.classList.add('selected'));
  }

  function populateFormForEdit(product) {
    document.getElementById('editingProductId').value = product.id;
    document.getElementById('formHeading').textContent = 'Edit Product';
    document.getElementById('formSubheading').textContent = `Updating ${product.code || product.brand} (ID: ${product.id})`;
    document.getElementById('saveBtnLabel').textContent = 'Update Product';
    setSelectValueCaseInsensitive(document.getElementById('brandName'), product.brand);
    setSelectValueCaseInsensitive(document.getElementById('productFit'), product.fit);
    setSelectValueCaseInsensitive(document.getElementById('productFabric'), product.fabric);
    document.getElementById('sizeRatio').value = product.sizeRatio;
    document.getElementById('productMoq').value = product.moq;
    setSelectValueCaseInsensitive(
      document.getElementById('productStatus'),
      product.stock <= 0 ? 'Draft' : product.status === 'Low Stock' ? 'Low Stock' : 'Active'
    );
    updateStatusDot();

    document.querySelectorAll('#colorSwatches .color-swatch').forEach((btn) => {
      const hex = btn.dataset.color.toUpperCase();
      const matched = product.colors.some((c) => c.toUpperCase() === hex);
      btn.classList.toggle('selected', matched);
    });

    state.uploadedImageFile = null;
    state.removeExistingImage = false;
    setUploadProgress(null);

    if (product.imageUrl) {
      state.uploadedImageData = product.imageUrl;
      document.getElementById('uploadPlaceholder').classList.add('hidden');
      document.getElementById('uploadPreviewWrap').classList.remove('hidden');
      document.getElementById('uploadPreviewImg').src = product.imageUrl;
      const fileLabel = product.imagePath ? product.imagePath.split('/').pop() : `${product.code.toLowerCase()}.jpg`;
      document.getElementById('uploadFileName').textContent = fileLabel;
      const statusText = document.getElementById('uploadStatusText');
      if (statusText) {
        statusText.textContent = 'Uploaded in Supabase Storage';
        statusText.className = 'upload-ready';
      }
    } else {
      clearImagePreview();
    }

    openDrawer();
  }

  /* ---------- Image Upload & Progress Helpers ---------- */
  function setUploadProgress(percent, label = '', isError = false) {
    const wrap = document.getElementById('uploadProgressWrap');
    const bar = document.getElementById('uploadProgressBar');
    const text = document.getElementById('uploadProgressLabel');
    if (!wrap || !bar || !text) return;

    if (percent === null) {
      wrap.classList.add('hidden');
      bar.style.width = '0%';
      text.textContent = '';
      text.classList.remove('upload-error-text');
      return;
    }

    wrap.classList.remove('hidden');
    bar.style.width = `${Math.max(0, Math.min(100, percent))}%`;
    bar.style.background = isError
      ? '#e11d48'
      : 'linear-gradient(90deg, #2563eb 0%, #1d4ed8 100%)';
    text.textContent = label || `${percent}%`;
    text.classList.toggle('upload-error-text', Boolean(isError));
  }

  function clearImagePreview(markRemoveExisting = false) {
    state.uploadedImageData = null;
    state.uploadedImageFile = null;
    state.removeExistingImage = Boolean(markRemoveExisting);
    document.getElementById('productImageInput').value = '';
    document.getElementById('uploadPlaceholder').classList.remove('hidden');
    document.getElementById('uploadPreviewWrap').classList.add('hidden');
    document.getElementById('uploadPreviewImg').src = '';
    const statusText = document.getElementById('uploadStatusText');
    if (statusText) {
      statusText.textContent = 'Ready to upload';
      statusText.className = 'upload-ready';
    }
    setUploadProgress(null);
  }

  function handleImageFile(file) {
    const check = window.SupabaseService?.validateImageFile
      ? window.SupabaseService.validateImageFile(file)
      : { ok: Boolean(file && file.type.startsWith('image/')), message: 'Invalid image file.' };

    if (!check.ok) {
      showToast(check.message, 'error');
      setUploadProgress(100, check.message, true);
      return;
    }

    state.uploadedImageFile = file;
    state.removeExistingImage = false;
    setUploadProgress(null);
    const reader = new FileReader();
    reader.onload = (e) => {
      state.uploadedImageData = e.target.result;
      document.getElementById('uploadPlaceholder').classList.add('hidden');
      document.getElementById('uploadPreviewWrap').classList.remove('hidden');
      document.getElementById('uploadPreviewImg').src = e.target.result;
      document.getElementById('uploadFileName').textContent = file.name;
      const statusText = document.getElementById('uploadStatusText');
      if (statusText) {
        statusText.textContent = `${(file.size / 1024).toFixed(0)} KB · Ready to upload`;
        statusText.className = 'upload-ready';
      }
    };
    reader.readAsDataURL(file);
  }

  /* ---------- View Modal ---------- */
  function openViewModal(product) {
    state.activeModalProductId = product.id;
    document.getElementById('modalProductName').textContent = product.name;
    document.getElementById('modalProductCode').textContent = `Code: ${product.code}`;
    document.getElementById('modalProductBrand').textContent = product.brand;
    document.getElementById('modalProductImg').src = product.image || fallbackThumb;
    document.getElementById('modalProductStock').textContent = `${formatNumber(product.stock)} Pcs`;
    document.getElementById('modalProductFit').textContent = product.fit;
    document.getElementById('modalProductFabric').textContent = product.fabric;
    document.getElementById('modalProductSize').textContent = product.sizeRatio;
    document.getElementById('modalProductMoq').textContent = product.moq;
    document.getElementById('modalProductRating').textContent = product.rating ? `${product.rating} ★` : '—';

    const stockInput = document.getElementById('modalStockInput');
    if (stockInput) stockInput.value = product.stock;

    document.getElementById('modalProductStatus').innerHTML = getStatusBadge(product.status);
    document.getElementById('modalProductColors').innerHTML = product.colors
      .map((c) => `<span class="color-dot" style="width:14px;height:14px;background-color:${c};"></span>`)
      .join('');

    document.getElementById('viewModal').classList.remove('hidden');
  }

  function closeViewModal() {
    document.getElementById('viewModal').classList.add('hidden');
  }

  /* ---------- Delete Confirmation Modal (YES / NO) ---------- */
  function openDeleteModal(product) {
    state.pendingDeleteProduct = product;
    const label = document.getElementById('deleteProductLabel');
    if (label) {
      label.textContent = `${product.brand} ${product.fit} (${product.code})`;
    }
    const yesBtn = document.getElementById('confirmDeleteYesBtn');
    if (yesBtn) {
      yesBtn.disabled = false;
      yesBtn.textContent = 'Yes, Delete';
    }
    document.getElementById('deleteModal')?.classList.remove('hidden');
  }

  function closeDeleteModal() {
    state.pendingDeleteProduct = null;
    document.getElementById('deleteModal')?.classList.add('hidden');
  }

  /* ---------- Bind Events ---------- */
  function bindEvents() {
    document.getElementById('openSidebarBtn')?.addEventListener('click', openSidebar);
    document.getElementById('closeSidebarBtn')?.addEventListener('click', closeSidebar);
    document.getElementById('openDrawerBtn')?.addEventListener('click', () => {
      resetFormToAddMode();
      openDrawer();
    });
    document.getElementById('closeDrawerBtn')?.addEventListener('click', closeDrawer);
    document.getElementById('closeDrawerTopBtn')?.addEventListener('click', closeDrawer);
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (drawer.classList.contains('is-open')) closeDrawer();
        if (sidebar.classList.contains('is-open')) closeSidebar();
        document.getElementById('notificationMenu')?.classList.add('hidden');
        document.getElementById('notificationBtn')?.setAttribute('aria-expanded', 'false');
        closeViewModal();
        closeDeleteModal();
      }
    });
    document.getElementById('sidebarAddProductBtn')?.addEventListener('click', () => {
      closeSidebar();
      resetFormToAddMode();
      openDrawer();
    });
    document.getElementById('tableAddProductBtn')?.addEventListener('click', () => {
      resetFormToAddMode();
      openDrawer();
    });
    backdrop?.addEventListener('click', () => {
      closeSidebar();
      closeDrawer();
    });

    document.querySelectorAll('a.nav-item').forEach((link) => {
      link.addEventListener('click', () => {
        document.querySelectorAll('a.nav-item').forEach((l) => l.classList.remove('active'));
        link.classList.add('active');
        if (window.innerWidth < 1024) closeSidebar();
      });
    });

    const notifBtn = document.getElementById('notificationBtn');
    const notifMenu = document.getElementById('notificationMenu');
    notifBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      renderNotificationMenu();
      const willOpen = notifMenu?.classList.contains('hidden');
      notifMenu?.classList.toggle('hidden');
      notifBtn.setAttribute('aria-expanded', String(Boolean(willOpen)));
    });
    document.getElementById('notificationList')?.addEventListener('click', (e) => {
      const item = e.target.closest('.notif-item');
      if (!item) return;
      const product = state.products.find((p) => String(p.id) === String(item.dataset.id));
      notifMenu?.classList.add('hidden');
      notifBtn?.setAttribute('aria-expanded', 'false');
      if (product) openViewModal(product);
    });
    document.getElementById('logoutBtn')?.addEventListener('click', () => {
      if (window.CrossCountryAuth) {
        window.CrossCountryAuth.logout();
      } else {
        showToast('Logged out of Cross Country Admin (demo).', 'info');
      }
    });
    document.getElementById('viewAllTopBtn')?.addEventListener('click', () => {
      document.getElementById('products').scrollIntoView({ behavior: 'smooth' });
    });

    const dateRangeBtn = document.getElementById('dateRangeBtn');
    const dateRangeMenu = document.getElementById('dateRangeMenu');
    dateRangeBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      dateRangeMenu.classList.toggle('hidden');
    });
    dateRangeMenu?.querySelectorAll('button').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById('dateRangeLabel').textContent = btn.textContent;
        dateRangeMenu.querySelectorAll('button').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        dateRangeMenu.classList.add('hidden');
        updateKpisFromProducts();
      });
    });

    document.getElementById('salesRangeSelect')?.addEventListener('change', (e) => {
      window.DenimCharts?.renderSalesOverview(e.target.value);
    });

    const handleSearch = (val) => {
      state.searchQuery = val;
      state.currentPage = 1;
      document.getElementById('globalSearchInput').value = val;
      document.getElementById('tableSearchInput').value = val;
      renderTable();
    };
    document.getElementById('globalSearchInput')?.addEventListener('input', (e) => handleSearch(e.target.value));
    document.getElementById('tableSearchInput')?.addEventListener('input', (e) => handleSearch(e.target.value));

    const filterBtn = document.getElementById('filterBtn');
    const filterMenu = document.getElementById('filterMenu');
    filterBtn?.addEventListener('click', (e) => {
      e.stopPropagation();
      filterMenu.classList.toggle('hidden');
    });
    document.getElementById('applyFiltersBtn')?.addEventListener('click', () => {
      state.filterFit = document.getElementById('filterFit').value;
      state.filterStatus = document.getElementById('filterStatus').value;
      state.currentPage = 1;
      const activeCount = (state.filterFit !== 'All' ? 1 : 0) + (state.filterStatus !== 'All' ? 1 : 0);
      document.getElementById('filterBtnLabel').textContent = activeCount ? `Filter (${activeCount})` : 'Filter';
      filterMenu.classList.add('hidden');
      renderTable();
    });
    document.getElementById('resetFiltersBtn')?.addEventListener('click', () => {
      state.filterFit = 'All';
      state.filterStatus = 'All';
      document.getElementById('filterFit').value = 'All';
      document.getElementById('filterStatus').value = 'All';
      document.getElementById('filterBtnLabel').textContent = 'Filter';
      filterMenu.classList.add('hidden');
      state.currentPage = 1;
      renderTable();
    });

    document.addEventListener('click', (e) => {
      if (!dateRangeMenu?.contains(e.target) && !dateRangeBtn?.contains(e.target)) {
        dateRangeMenu?.classList.add('hidden');
      }
      if (!filterMenu?.contains(e.target) && !filterBtn?.contains(e.target)) {
        filterMenu?.classList.add('hidden');
      }
      if (!notifMenu?.contains(e.target) && !notifBtn?.contains(e.target)) {
        notifMenu?.classList.add('hidden');
        notifBtn?.setAttribute('aria-expanded', 'false');
      }
    });

    document.getElementById('selectAllCheckbox')?.addEventListener('change', (e) => {
      const checked = e.target.checked;
      document.querySelectorAll('.row-checkbox').forEach((cb) => {
        const id = Number(cb.dataset.id);
        cb.checked = checked;
        if (checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
      });
    });

    document.getElementById('productsTableBody')?.addEventListener('click', async (e) => {
      const checkbox = e.target.closest('.row-checkbox');
      if (checkbox) {
        const id = isNaN(Number(checkbox.dataset.id)) ? checkbox.dataset.id : Number(checkbox.dataset.id);
        if (checkbox.checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        return;
      }

      const editBtn = e.target.closest('.action-edit');
      if (editBtn) {
        const product = state.products.find((p) => String(p.id) === String(editBtn.dataset.id));
        if (product) populateFormForEdit(product);
        return;
      }

      const viewBtn = e.target.closest('.action-view');
      if (viewBtn) {
        const product = state.products.find((p) => String(p.id) === String(viewBtn.dataset.id));
        if (product) openViewModal(product);
        return;
      }

      const deleteBtn = e.target.closest('.action-delete');
      if (deleteBtn) {
        const rawId = deleteBtn.dataset.id;
        const product = state.products.find((p) => String(p.id) === String(rawId));
        if (!product) return;
        openDeleteModal(product);
      }
    });

    document.getElementById('paginationControls')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;
      state.currentPage = Number(btn.dataset.page);
      renderTable();
    });

    document.querySelectorAll('#colorSwatches .color-swatch').forEach((btn) => {
      btn.addEventListener('click', () => btn.classList.toggle('selected'));
    });

    document.getElementById('productStatus')?.addEventListener('change', updateStatusDot);

    const dropzone = document.getElementById('uploadDropzone');
    const fileInput = document.getElementById('productImageInput');

    dropzone?.addEventListener('click', (e) => {
      if (e.target.closest('#removeUploadBtn')) return;
      fileInput.click();
    });
    fileInput?.addEventListener('change', (e) => {
      if (e.target.files?.[0]) handleImageFile(e.target.files[0]);
    });
    document.getElementById('removeUploadBtn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const editingId = document.getElementById('editingProductId').value;
      clearImagePreview(Boolean(editingId));
    });
    ['dragenter', 'dragover'].forEach((evt) => {
      dropzone?.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.add('dropzone-active');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropzone?.addEventListener(evt, (e) => {
        e.preventDefault();
        dropzone.classList.remove('dropzone-active');
      });
    });
    dropzone?.addEventListener('drop', (e) => {
      if (e.dataTransfer?.files?.[0]) handleImageFile(e.dataTransfer.files[0]);
    });

    document.getElementById('productForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (state.isSaving) return;

      const saveBtn = document.getElementById('saveProductBtn');
      const saveLabel = document.getElementById('saveBtnLabel');
      const editingId = document.getElementById('editingProductId').value;
      const selectedColors = Array.from(document.querySelectorAll('#colorSwatches .color-swatch.selected')).map(
        (el) => el.dataset.color
      );

      const previousProduct = editingId
        ? state.products.find((p) => String(p.id) === String(editingId))
        : null;

      // Preserve original Colors text (e.g. "5 COLOURS") when editing without changing swatches
      let colorsTextOverride = '';
      if (previousProduct && previousProduct.colorsText) {
        const prevSet = [...previousProduct.colors].map((c) => c.toUpperCase()).sort().join(',');
        const nextSet = [...selectedColors].map((c) => c.toUpperCase()).sort().join(',');
        if (prevSet === nextSet) {
          colorsTextOverride = previousProduct.colorsText;
        }
      }

      const payload = {
        brand: document.getElementById('brandName').value,
        fit: document.getElementById('productFit').value,
        fabric: document.getElementById('productFabric').value,
        sizeRatio: document.getElementById('sizeRatio').value.trim(),
        moq: document.getElementById('productMoq').value.trim(),
        // Preserve existing Code & Stock on Edit; on Add default Code='' and Stock=0
        code: previousProduct ? previousProduct.code : '',
        colors: selectedColors,
        colorsText: colorsTextOverride,
        stock: previousProduct ? previousProduct.stock : 0,
        removeImage: state.removeExistingImage,
      };

      state.isSaving = true;
      saveBtn.disabled = true;
      saveLabel.textContent = editingId ? 'Updating...' : 'Saving...';

      const onProgress = (pct, msg) => {
        setUploadProgress(pct, msg, false);
        saveLabel.textContent = pct < 100 ? `${pct}%` : editingId ? 'Updated!' : 'Saved!';
      };

      let succeeded = false;
      try {
        if (editingId) {
          const updated = await window.SupabaseService.updateProduct(
            editingId,
            payload,
            state.uploadedImageFile,
            previousProduct,
            onProgress
          );
          showToast(`Updated "${updated.code || updated.brand}" in Supabase!`);
        } else {
          const created = await window.SupabaseService.addProduct(
            payload,
            state.uploadedImageFile,
            onProgress
          );
          state.currentPage = 1;
          showToast(`Saved "${created.code || created.brand}" (ID: ${created.id}) to Supabase!`);
        }

        succeeded = true;
        await loadProductsFromSupabase(false, false);
        resetFormToAddMode();
        closeDrawer();
      } catch (err) {
        const info = window.SupabaseService.classifyError(err);
        setUploadProgress(100, info.message, true);
        showToast(info.message, 'error');
        console.error('[Supabase] Save error:', err);
      } finally {
        state.isSaving = false;
        saveBtn.disabled = false;
        if (!succeeded) {
          saveLabel.textContent = editingId ? 'Update Product' : 'Save Product';
        }
      }
    });

    document.getElementById('cancelProductBtn')?.addEventListener('click', () => {
      resetFormToAddMode();
      closeDrawer();
    });

    document.getElementById('closeViewModalBtn')?.addEventListener('click', closeViewModal);
    document.getElementById('modalCloseFooterBtn')?.addEventListener('click', closeViewModal);
    document.getElementById('viewModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'viewModal') closeViewModal();
    });

    // Delete YES / NO Modal controls
    document.getElementById('cancelDeleteNoBtn')?.addEventListener('click', closeDeleteModal);
    document.getElementById('deleteModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'deleteModal') closeDeleteModal();
    });
    document.getElementById('confirmDeleteYesBtn')?.addEventListener('click', async () => {
      const product = state.pendingDeleteProduct;
      if (!product) return;

      const yesBtn = document.getElementById('confirmDeleteYesBtn');
      yesBtn.disabled = true;
      yesBtn.textContent = 'Deleting...';

      try {
        await window.SupabaseService.deleteProduct(product.id, product.imagePath);
        closeDeleteModal();
        showToast(`Deleted "${product.brand} ${product.fit}" (${product.code}) from Supabase.`);
        await loadProductsFromSupabase(false, false);
      } catch (err) {
        yesBtn.disabled = false;
        yesBtn.textContent = 'Yes, Delete';
        const info = window.SupabaseService.classifyError(err);
        showToast(info.message, 'error');
      }
    });
    document.getElementById('modalEditBtn')?.addEventListener('click', () => {
      const product = state.products.find((p) => String(p.id) === String(state.activeModalProductId));
      closeViewModal();
      if (product) populateFormForEdit(product);
    });

    document.getElementById('modalSaveStockBtn')?.addEventListener('click', async () => {
      const product = state.products.find((p) => String(p.id) === String(state.activeModalProductId));
      const input = document.getElementById('modalStockInput');
      const btn = document.getElementById('modalSaveStockBtn');
      if (!product || !input) return;

      const newQty = Math.max(0, Number(input.value) || 0);
      btn.disabled = true;
      btn.textContent = 'Saving...';

      try {
        const updated = await window.SupabaseService.updateStock(product.id, newQty);
        document.getElementById('modalProductStock').textContent = `${formatNumber(updated.stock)} Pcs`;
        document.getElementById('modalProductStatus').innerHTML = getStatusBadge(updated.status);
        await loadProductsFromSupabase(false);
        showToast(`Stock updated to ${formatNumber(updated.stock)} Pcs in Supabase Table!`);
      } catch (err) {
        const info = window.SupabaseService.classifyError(err);
        showToast(info.message, 'error');
        console.error('[Supabase] Stock update error:', err);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Update Stock';
      }
    });
  }

  /* ---------- Enquiry Management (Live from public.enquiries) ---------- */
  const ENQUIRY_STATUSES = ['New', 'Contacted', 'Converted', 'Cancelled'];

  function formatEnquiryDateTime(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  function showEnquiriesSkeleton() {
    const tbody = document.getElementById('enquiriesTableBody');
    const emptyEl = document.getElementById('emptyEnquiriesState');
    if (emptyEl) emptyEl.classList.add('hidden');
    if (!tbody) return;
    tbody.innerHTML = [1, 2, 3]
      .map(
        () => `
        <tr aria-hidden="true">
          <td><span class="shimmer-box" style="width:118px;height:13px;"></span></td>
          <td><span class="shimmer-box" style="width:102px;height:13px;"></span></td>
          <td><span class="shimmer-box" style="width:94px;height:13px;"></span></td>
          <td><span class="shimmer-box" style="width:96px;height:13px;"></span></td>
          <td><span class="shimmer-box" style="width:112px;height:13px;"></span></td>
          <td><span class="shimmer-box" style="width:108px;height:13px;"></span></td>
          <td><span class="shimmer-box shimmer-pill" style="width:94px;height:24px;"></span></td>
        </tr>`
      )
      .join('');
  }

  function syncEnquiryKpisFromState() {
    const totalEl = document.getElementById('kpiTotalEnquiries');
    const newEl = document.getElementById('kpiNewEnquiries');
    if (totalEl) totalEl.textContent = formatNumber(state.enquiries.length);
    if (newEl) {
      const newCount = state.enquiries.filter((e) => e.status === 'New').length;
      newEl.textContent = formatNumber(newCount);
    }
  }

  function getFilteredEnquiries() {
    const q = state.enquirySearchQuery.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return state.enquiries.filter((enq) => {
      if (!q) return true;
      const shopMatch = String(enq.shopName || '').toLowerCase().includes(q);
      const phoneRaw = String(enq.mobile || '').toLowerCase();
      const phoneDigits = phoneRaw.replace(/\D/g, '');
      const phoneMatch = phoneRaw.includes(q) || (qDigits.length > 0 && phoneDigits.includes(qDigits));
      return shopMatch || phoneMatch;
    });
  }

  function renderEnquiriesTable() {
    const tbody = document.getElementById('enquiriesTableBody');
    const emptyEl = document.getElementById('emptyEnquiriesState');
    const infoEl = document.getElementById('enquiriesPaginationInfo');
    const controlsEl = document.getElementById('enquiriesPaginationControls');
    if (!tbody || !emptyEl || !infoEl || !controlsEl) return;

    const filtered = getFilteredEnquiries();
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (state.enquiriesPage > totalPages) state.enquiriesPage = totalPages;

    const startIdx = (state.enquiriesPage - 1) * PAGE_SIZE;
    const rows = filtered.slice(startIdx, startIdx + PAGE_SIZE);

    if (filtered.length === 0) {
      tbody.innerHTML = '';
      emptyEl.classList.remove('hidden');
      const titleEl = emptyEl.querySelector('.empty-title');
      const subEl = emptyEl.querySelector('.empty-sub');
      if (state.enquiriesSource === 'error') {
        if (titleEl) titleEl.textContent = 'Unable to load enquiries from Supabase';
        if (subEl) {
          subEl.textContent =
            state.enquiriesError ||
            'Check RLS SELECT policy on public.enquiries (run supabase/enquiries-rls.sql).';
        }
      } else if (state.enquirySearchQuery.trim()) {
        if (titleEl) titleEl.textContent = 'No matching enquiries';
        if (subEl) subEl.textContent = 'Try searching another shop name or phone number.';
      } else {
        if (titleEl) titleEl.textContent = '0 enquiries returned from public.enquiries';
        if (subEl) {
          subEl.textContent =
            'If records exist in Supabase Table Editor, run supabase/enquiries-rls.sql so Admin can SELECT them.';
        }
      }
      infoEl.textContent = 'Showing 0 enquiries';
      controlsEl.innerHTML = '';
      return;
    }

    emptyEl.classList.add('hidden');

    tbody.innerHTML = rows
      .map((enq) => {
        const cleanDigits = String(enq.mobile || '').replace(/\D/g, '');
        const waNumber = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
        const phoneHtml = enq.mobile
          ? `<a href="https://wa.me/${escapeHtml(waNumber)}" target="_blank" rel="noopener noreferrer" style="color:#1e3a5f;font-weight:600;white-space:nowrap;">${escapeHtml(enq.mobile)}</a>`
          : '—';

        const reqDisplay = enq.requirement || '—';

        const statusOptions = ENQUIRY_STATUSES.map(
          (st) => `<option value="${st}" ${enq.status === st ? 'selected' : ''}>${st}</option>`
        ).join('');

        return `
        <tr data-enquiry-id="${escapeHtml(enq.id)}">
          <td class="brand-cell">${escapeHtml(enq.shopName || '—')}</td>
          <td>${phoneHtml}</td>
          <td>${escapeHtml(enq.location || '—')}</td>
          <td>${escapeHtml(enq.category || '—')}</td>
          <td>${escapeHtml(reqDisplay)}</td>
          <td style="white-space:nowrap;">${escapeHtml(formatEnquiryDateTime(enq.createdAt))}</td>
          <td>
            <select class="form-input form-select enquiry-status-select" data-id="${escapeHtml(enq.id)}" aria-label="Update status for ${escapeHtml(enq.shopName || 'enquiry')}" style="min-width:118px;padding:4px 26px 4px 8px;height:30px;font-size:12px;">
              ${statusOptions}
            </select>
          </td>
        </tr>`;
      })
      .join('');

    const showFrom = startIdx + 1;
    const showTo = Math.min(startIdx + rows.length, filtered.length);
    infoEl.textContent = `Showing ${showFrom}–${showTo} of ${filtered.length} enquiries`;

    let html = `
      <button type="button" data-page="${Math.max(1, state.enquiriesPage - 1)}" ${state.enquiriesPage === 1 ? 'disabled' : ''}
        class="page-btn" aria-label="Previous enquiries page">←</button>`;
    for (let i = 1; i <= totalPages; i++) {
      html += `
        <button type="button" data-page="${i}"
          class="page-btn ${i === state.enquiriesPage ? 'active' : ''}">${i}</button>`;
    }
    html += `
      <button type="button" data-page="${Math.min(totalPages, state.enquiriesPage + 1)}" ${state.enquiriesPage === totalPages ? 'disabled' : ''}
        class="page-btn" aria-label="Next enquiries page">→</button>`;
    controlsEl.innerHTML = html;
  }

  async function loadEnquiries(showSkeleton = false) {
    const totalEl = document.getElementById('kpiTotalEnquiries');
    const newEl = document.getElementById('kpiNewEnquiries');
    if (!window.SupabaseService?.fetchEnquiries) return;

    if (showSkeleton) showEnquiriesSkeleton();

    const res = await window.SupabaseService.fetchEnquiries();
    if (res.ok) {
      state.enquiriesSource = 'supabase';
      state.enquiriesError = '';
      state.enquiries = res.enquiries;
      syncEnquiryKpisFromState();
      renderEnquiriesTable();
    } else {
      state.enquiriesSource = 'error';
      state.enquiriesError = res.message || 'Unknown error while fetching public.enquiries.';
      state.enquiries = [];
      if (totalEl) totalEl.textContent = '—';
      if (newEl) newEl.textContent = '—';
      showToast(`Enquiries error: ${state.enquiriesError}`, 'error');
      renderEnquiriesTable();
    }
  }

  function bindEnquiryEvents() {
    document.getElementById('enquirySearchInput')?.addEventListener('input', (e) => {
      state.enquirySearchQuery = e.target.value;
      state.enquiriesPage = 1;
      renderEnquiriesTable();
    });

    document.getElementById('refreshEnquiriesBtn')?.addEventListener('click', () => {
      loadEnquiries(true);
    });

    document.getElementById('enquiriesPaginationControls')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;
      state.enquiriesPage = Number(btn.dataset.page);
      renderEnquiriesTable();
    });

    document.getElementById('enquiriesTableBody')?.addEventListener('change', async (e) => {
      const select = e.target.closest('.enquiry-status-select');
      if (!select) return;

      const enqId = select.dataset.id;
      const nextStatus = select.value;
      const target = state.enquiries.find((item) => String(item.id) === String(enqId));
      const prevStatus = target?.status || 'New';

      select.disabled = true;
      try {
        const updated = await window.SupabaseService.updateEnquiryStatus(enqId, nextStatus);
        if (target) target.status = updated.status;
        syncEnquiryKpisFromState();
        showToast(`Enquiry status updated to "${updated.status}".`);
      } catch (err) {
        select.value = prevStatus;
        const info = window.SupabaseService.classifyError(err);
        showToast(info.message, 'error');
      } finally {
        select.disabled = false;
      }
    });
  }

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    // Show shimmer skeleton immediately before auth check & Supabase fetch
    showLoadingSkeletons();
    showEnquiriesSkeleton();

    // Enforce verified Supabase Auth + Admin role before fetching protected stock data
    if (window.CrossCountryAuth?.verifyAdminSession) {
      const adminUser = await window.CrossCountryAuth.verifyAdminSession();
      if (!adminUser) return;
    }
    applyActiveUserProfile();
    window.DenimCharts?.init();
    bindEvents();
    bindEnquiryEvents();
    if (window.lucide) {
      window.lucide.createIcons();
    }
    loadProductsFromSupabase(false, true);
    loadEnquiries(false);
    window.SupabaseService?.subscribeEnquiries?.(() => {
      loadEnquiries(false);
    });
  });
})();
