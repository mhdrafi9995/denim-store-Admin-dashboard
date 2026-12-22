/* ==========================================================================
   Cross Country Denim Store Admin — Application Logic
   (Semantic CSS classes — zero Tailwind CDN dependency)
   ========================================================================== */

(() => {
  const PAGE_SIZE = 5;

  const state = {
    products: [...window.DENIM_DATA.products],
    totalDisplayBase: 245,
    currentPage: 1,
    searchQuery: '',
    filterFit: 'All',
    filterStatus: 'All',
    selectedIds: new Set(),
    uploadedImageData: null,
    activeModalProductId: null,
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
    if (status === 'Draft') {
      return '<span class="status-badge status-draft">Draft</span>';
    }
    return '<span class="status-badge status-active">Active</span>';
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

  /* ---------- Render Top Products Card ---------- */
  function renderTopProducts() {
    const listEl = document.getElementById('topProductsList');
    if (!listEl) return;

    listEl.innerHTML = window.DENIM_DATA.topProducts
      .map(
        (item) => `
        <div class="top-product-row">
          <span class="top-rank">${item.rank}</span>
          <div class="thumb-box">
            <img src="${item.image}" alt="${escapeHtml(item.name)}" class="product-thumb-img" onerror="this.src='${fallbackThumb}'" />
          </div>
          <div class="top-product-name">${escapeHtml(item.name)}</div>
          <div class="top-product-stats">
            <div class="top-product-sold">${item.sold}</div>
            <div class="top-product-growth">${item.growth}</div>
          </div>
        </div>`
      )
      .join('');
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
      paginationInfo.textContent = 'Showing 0 products';
      paginationControls.innerHTML = '';
      return;
    }

    emptyState.classList.add('hidden');

    tbody.innerHTML = pageRows
      .map((p) => {
        const checked = state.selectedIds.has(p.id) ? 'checked' : '';
        const dots = p.colors
          .slice(0, 4)
          .map((hex) => `<span class="color-dot" style="background-color:${hex};"></span>`)
          .join('');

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
          <td><div class="dots-group">${dots}</div></td>
          <td class="stock-cell">${formatNumber(p.stock)}</td>
          <td class="rating-cell">${escapeHtml(p.rating)} <span class="star-gold">★</span></td>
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
    const totalShown =
      state.searchQuery || state.filterFit !== 'All' || state.filterStatus !== 'All'
        ? filtered.length
        : state.totalDisplayBase;
    paginationInfo.textContent = `Showing ${showFrom}–${showTo} of ${totalShown} products`;

    const displayPageCount =
      state.searchQuery || state.filterFit !== 'All' || state.filterStatus !== 'All'
        ? totalPages
        : Math.max(totalPages, 5);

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

  /* ---------- KPI Refresh ---------- */
  function updateKpisFromProducts(rangeKey = '30') {
    const base = window.DENIM_DATA.kpiByRange[rangeKey] || window.DENIM_DATA.kpiByRange['30'];
    const diffProducts = state.products.length - window.DENIM_DATA.products.length;
    const totalProductsCount = base.products + diffProducts;

    document.getElementById('kpiTotalProducts').textContent = formatNumber(totalProductsCount);
    document.getElementById('kpiProductsTrend').textContent = base.productsTrend;
    document.getElementById('kpiTotalStock').textContent = formatNumber(base.stock);
    document.getElementById('kpiStockTrend').textContent = base.stockTrend;
    document.getElementById('kpiTotalOrders').textContent = formatNumber(base.orders);
    document.getElementById('kpiOrdersTrend').textContent = base.ordersTrend;
    document.getElementById('kpiAvgRating').textContent = base.rating;
    state.totalDisplayBase = totalProductsCount;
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
    document.getElementById('formSubheading').textContent = `Updating ${product.code} details`;
    document.getElementById('saveBtnLabel').textContent = 'Update Product';
    document.getElementById('brandName').value = product.brand;
    document.getElementById('productName').value = product.name;
    document.getElementById('productFit').value = product.fit;
    document.getElementById('productFabric').value = product.fabric;
    document.getElementById('sizeRatio').value = product.sizeRatio;
    document.getElementById('productMoq').value = product.moq;
    document.getElementById('productCode').value = product.code;
    document.getElementById('productRating').value = product.rating;
    document.getElementById('stockQty').value = product.stock;
    document.getElementById('productStatus').value = product.status;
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
    document.getElementById('modalProductRating').textContent = `${product.rating} ★`;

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
      showToast('3 new wholesale inquiries awaiting review.', 'info');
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

    document.getElementById('productsTableBody')?.addEventListener('click', (e) => {
      const checkbox = e.target.closest('.row-checkbox');
      if (checkbox) {
        const id = Number(checkbox.dataset.id);
        if (checkbox.checked) state.selectedIds.add(id);
        else state.selectedIds.delete(id);
        return;
      }

      const editBtn = e.target.closest('.action-edit');
      if (editBtn) {
        const product = state.products.find((p) => p.id === Number(editBtn.dataset.id));
        if (product) populateFormForEdit(product);
        return;
      }

      const viewBtn = e.target.closest('.action-view');
      if (viewBtn) {
        const product = state.products.find((p) => p.id === Number(viewBtn.dataset.id));
        if (product) openViewModal(product);
        return;
      }

      const deleteBtn = e.target.closest('.action-delete');
      if (deleteBtn) {
        const id = Number(deleteBtn.dataset.id);
        const product = state.products.find((p) => p.id === id);
        if (!product) return;
        state.products = state.products.filter((p) => p.id !== id);
        state.selectedIds.delete(id);
        updateKpisFromProducts();
        renderTable();
        showToast(`Deleted "${product.name}".`, 'info');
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

    document.getElementById('productForm')?.addEventListener('submit', (e) => {
      e.preventDefault();

      const editingId = document.getElementById('editingProductId').value;
      const selectedColors = Array.from(document.querySelectorAll('#colorSwatches .color-swatch.selected')).map(
        (el) => el.dataset.color
      );

      const payload = {
        name: document.getElementById('productName').value.trim(),
        brand: document.getElementById('brandName').value,
        fit: document.getElementById('productFit').value,
        fabric: document.getElementById('productFabric').value,
        sizeRatio: document.getElementById('sizeRatio').value.trim(),
        moq: document.getElementById('productMoq').value.trim(),
        code: document.getElementById('productCode').value.trim().toUpperCase(),
        rating: document.getElementById('productRating').value,
        colors: selectedColors.length ? selectedColors : ['#1B3A66'],
        stock: Number(document.getElementById('stockQty').value) || 0,
        status: document.getElementById('productStatus').value,
        image: state.uploadedImageData || 'assets/images/product-straight-fit.png',
      };

      if (editingId) {
        const idx = state.products.findIndex((p) => p.id === Number(editingId));
        if (idx !== -1) {
          state.products[idx] = { ...state.products[idx], ...payload };
          showToast(`Updated "${payload.name}" successfully.`);
        }
      } else {
        const newId = Math.max(0, ...state.products.map((p) => p.id)) + 1;
        state.products.unshift({ id: newId, ...payload });
        state.currentPage = 1;
        showToast(`Added "${payload.name}" to catalog!`);
      }

      updateKpisFromProducts();
      renderTable();
      resetFormToAddMode();
      closeDrawer();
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
      const product = state.products.find((p) => p.id === state.activeModalProductId);
      closeViewModal();
      if (product) populateFormForEdit(product);
    });
  }

  /* ---------- Init ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    renderTopProducts();
    renderTable();
    window.DenimCharts?.init();
    bindEvents();
    if (window.lucide) {
      window.lucide.createIcons();
    }
  });
})();
