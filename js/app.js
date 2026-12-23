/* ==========================================================================
   Cross Country Denim Store Admin — Application Logic
   (Semantic CSS classes — zero Tailwind CDN dependency)
   ========================================================================== */

(() => {
  const PAGE_SIZE = 5;

  const state = {
    products: [],
    dataSource: 'loading', // 'supabase' once live Table loads
    dbRole: 'anon',
    totalDisplayBase: 0,
    currentPage: 1,
    searchQuery: '',
    filterFit: 'All',
    filterStatus: 'All',
    selectedIds: new Set(),
    uploadedImageData: null,
    uploadedImageFile: null,
    activeModalProductId: null,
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
    if (status === 'Low Stock') {
      return '<span class="status-badge status-low">Low Stock</span>';
    }
    if (status === 'Inactive' || status === 'Draft' || status === false) {
      return `<span class="status-badge status-draft">${status === false ? 'Inactive' : escapeHtml(status)}</span>`;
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
            <img src="${item.image}" alt="${escapeHtml(item.name)}" class="product-thumb-img" onerror="this.src='${fallbackThumb}'" />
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
                <img src="${p.image}" alt="${escapeHtml(p.name)}" class="product-thumb-img" onerror="this.src='${fallbackThumb}'" />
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

    const displayPageCount = totalPages;

    let html = `
      <button type="button" data-page="${Math.max(1, state.currentPage - 1)}" ${state.currentPage === 1 ? 'disabled' : ''}
        class="page-btn" aria-label="Previous page">←</button>`;

    for (let i = 1; i <= displayPageCount; i++) {
      const isActive = i === state.currentPage;
      const isDemoOnly = i > totalPages;
      html += `
        <button type="button" data-page="${i}" data-demo="${isDemoOnly}"
          class="page-btn ${isActive ? 'active' : ''}">${i}</button>`;
    }

    html += `
      <button type="button" data-page="${Math.min(displayPageCount, state.currentPage + 1)}"
        class="page-btn" aria-label="Next page">→</button>`;

    paginationControls.innerHTML = html;

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  /* ---------- KPI & Charts Refresh (Live from Supabase Table) ---------- */
  function updateKpisFromProducts() {
    const totalProductsCount = state.products.length;
    const totalStockSum = state.products.reduce((acc, p) => acc + (Number(p.stock) || 0), 0);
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
    document.getElementById('kpiTotalStock').textContent = formatNumber(totalStockSum);
    document.getElementById('kpiStockTrend').textContent = lowStockCount
      ? `${lowStockCount} Low`
      : totalProductsCount
        ? 'Healthy'
        : '0 Pcs';
    document.getElementById('kpiAvgRating').textContent = avgRatingVal;
    state.totalDisplayBase = totalProductsCount;

    const bellBadge = document.querySelector('#notificationBtn .bell-badge');
    if (bellBadge) {
      bellBadge.textContent = String(lowStockCount);
      bellBadge.style.display = lowStockCount > 0 ? 'flex' : 'none';
    }

    renderTopProducts();
    window.DenimCharts?.renderStockByColor(computeStockByColorData());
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

  /* ---------- Load Products From Supabase public."Table" (NO Demo Fallback) ---------- */
  async function loadProductsFromSupabase(showSuccessToast = false) {
    if (!window.SupabaseService || !window.SupabaseService.isConfigured()) {
      showToast('Supabase configuration is missing in js/config.js.', 'error');
      return;
    }

    const res = await window.SupabaseService.fetchProducts();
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
    setTimeout(() => document.getElementById('productName')?.focus(), 120);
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
    document.getElementById('productName').value = '';
    document.getElementById('productFit').value = 'Straight Fit';
    document.getElementById('productFabric').value = 'Non Lycra';
    document.getElementById('sizeRatio').value = '28-36';
    document.getElementById('productMoq').value = '5 Pcs';
    document.getElementById('productCode').value = '';
    document.getElementById('productRating').value = '5.0';
    document.getElementById('stockQty').value = '';
    document.getElementById('productStatus').value = 'Active';
    updateStatusDot();
    clearImagePreview();
    document.querySelectorAll('#colorSwatches .color-swatch').forEach((btn) => btn.classList.add('selected'));
  }

  function populateFormForEdit(product) {
    document.getElementById('editingProductId').value = product.id;
    document.getElementById('formHeading').textContent = 'Edit Product';
    document.getElementById('formSubheading').textContent = `Updating ${product.code} (ID: ${product.id})`;
    document.getElementById('saveBtnLabel').textContent = 'Update Product';
    setSelectValueCaseInsensitive(document.getElementById('brandName'), product.brand);
    document.getElementById('productName').value = product.name;
    setSelectValueCaseInsensitive(document.getElementById('productFit'), product.fit);
    setSelectValueCaseInsensitive(document.getElementById('productFabric'), product.fabric);
    document.getElementById('sizeRatio').value = product.sizeRatio;
    document.getElementById('productMoq').value = product.moq;
    document.getElementById('productCode').value = product.code;
    document.getElementById('stockQty').value = product.stock;
    setSelectValueCaseInsensitive(
      document.getElementById('productStatus'),
      product.statusBool === false ? 'Draft' : 'Active'
    );
    updateStatusDot();

    document.querySelectorAll('#colorSwatches .color-swatch').forEach((btn) => {
      const hex = btn.dataset.color.toUpperCase();
      const matched = product.colors.some((c) => c.toUpperCase() === hex);
      btn.classList.toggle('selected', matched);
    });

    if (product.image) {
      state.uploadedImageData = product.image;
      document.getElementById('uploadPlaceholder').classList.add('hidden');
      document.getElementById('uploadPreviewWrap').classList.remove('hidden');
      document.getElementById('uploadPreviewImg').src = product.image;
      document.getElementById('uploadFileName').textContent = `${product.code.toLowerCase()}.png`;
    }

    openDrawer();
  }

  /* ---------- Image Upload ---------- */
  function clearImagePreview() {
    state.uploadedImageData = null;
    state.uploadedImageFile = null;
    document.getElementById('productImageInput').value = '';
    document.getElementById('uploadPlaceholder').classList.remove('hidden');
    document.getElementById('uploadPreviewWrap').classList.add('hidden');
    document.getElementById('uploadPreviewImg').src = '';
  }

  function handleImageFile(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please select a valid JPG, PNG, or WebP image.', 'error');
      return;
    }
    state.uploadedImageFile = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      state.uploadedImageData = e.target.result;
      document.getElementById('uploadPlaceholder').classList.add('hidden');
      document.getElementById('uploadPreviewWrap').classList.remove('hidden');
      document.getElementById('uploadPreviewImg').src = e.target.result;
      document.getElementById('uploadFileName').textContent = file.name;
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
        closeViewModal();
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

    document.getElementById('notificationBtn')?.addEventListener('click', () => {
      const lowItems = state.products.filter(
        (p) => Number(p.stock) <= Number(p.lowStockThreshold || 300)
      );
      if (lowItems.length > 0) {
        const names = lowItems.slice(0, 3).map((p) => `${p.code} (${p.stock})`).join(', ');
        showToast(`Low stock alert (${lowItems.length}): ${names}`, 'info');
      } else {
        showToast('All products are well stocked.', 'success');
      }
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
        updateKpisFromProducts(btn.dataset.range);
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

        try {
          deleteBtn.disabled = true;
          await window.SupabaseService.deleteProduct(product.id);
          showToast(`Deleted "${product.name}" (Code: ${product.code}) from Supabase.`);
          await loadProductsFromSupabase(false);
        } catch (err) {
          deleteBtn.disabled = false;
          const info = window.SupabaseService.classifyError(err);
          showToast(info.message, 'error');
        }
      }
    });

    document.getElementById('paginationControls')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.page-btn');
      if (!btn || btn.disabled) return;
      const page = Number(btn.dataset.page);
      if (btn.dataset.demo === 'true') {
        showToast(`Showing demo pagination page ${page} (add more products to populate).`, 'info');
        return;
      }
      state.currentPage = page;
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
      clearImagePreview();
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
        code: document.getElementById('productCode').value.trim().toUpperCase(),
        colors: selectedColors,
        colorsText: colorsTextOverride,
        stock: document.getElementById('stockQty').value,
        status: document.getElementById('productStatus').value,
      };

      state.isSaving = true;
      saveBtn.disabled = true;
      saveLabel.textContent = editingId ? 'Updating...' : 'Saving...';

      try {
        if (editingId) {
          const updated = await window.SupabaseService.updateProduct(editingId, payload);
          showToast(`Updated "${updated.code}" in Supabase Table!`);
        } else {
          const created = await window.SupabaseService.addProduct(payload);
          state.currentPage = 1;
          showToast(`Saved "${created.code}" (ID: ${created.id}) to Supabase Table!`);
        }

        await loadProductsFromSupabase(false);
        resetFormToAddMode();
        closeDrawer();
      } catch (err) {
        const info = window.SupabaseService.classifyError(err);
        showToast(info.message, 'error');
        console.error('[Supabase] Save error:', err);
      } finally {
        state.isSaving = false;
        saveBtn.disabled = false;
        saveLabel.textContent = editingId ? 'Update Product' : 'Save Product';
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

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', async () => {
    // Enforce verified Supabase Auth + Admin role before fetching protected stock data
    if (window.CrossCountryAuth?.verifyAdminSession) {
      const adminUser = await window.CrossCountryAuth.verifyAdminSession();
      if (!adminUser) return;
    }
    applyActiveUserProfile();
    window.DenimCharts?.init();
    renderTopProducts();
    renderTable();
    bindEvents();
    if (window.lucide) {
      window.lucide.createIcons();
    }
    loadProductsFromSupabase(false);
  });
})();
