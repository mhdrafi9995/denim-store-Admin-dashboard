'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Bell,
  Box,
  Calendar,
  ChevronDown,
  Eye,
  Mail,
  Menu,
  MessageSquare,
  PackageSearch,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Star,
  Trash2,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import {
  colorHexToLabel,
  fromDbProduct,
  generateUniqueImagePath,
  parseStockInt2,
  PRODUCT_SELECT_COLUMNS,
  PRODUCTS_TABLE,
  STORAGE_BUCKET,
  toDbProduct,
  validateImageFile,
  type DbProductRow,
  type Product,
  type ProductPayload,
} from '@/types/product';
import {
  ENQUIRY_STATUSES,
  formatEnquiryDateTime,
  type Enquiry,
  type EnquiryStatus,
} from '@/types/enquiry';
import Sidebar from './Sidebar';
import AddProductDrawer from './AddProductDrawer';
import ViewProductModal from './ViewProductModal';
import { KpiSparkline, SalesOverviewChart, StockByColorChart } from './Charts';

const PAGE_SIZE = 5;

interface EnquiryStats {
  total: number | null;
  newCount: number | null;
}

interface DashboardClientProps {
  initialProducts: Product[];
  initialEnquiries: Enquiry[];
  initialEnquiryStats: EnquiryStats;
  initialEnquiriesError: string | null;
  initialError: string | null;
  adminUser: { name: string; email: string; role: string; initials: string };
}

export default function DashboardClient({
  initialProducts,
  initialEnquiries,
  initialEnquiryStats,
  initialEnquiriesError,
  initialError,
  adminUser,
}: DashboardClientProps) {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [enquiries, setEnquiries] = useState<Enquiry[]>(initialEnquiries);
  const [enquiriesError, setEnquiriesError] = useState<string | null>(initialEnquiriesError);
  const [enquirySearch, setEnquirySearch] = useState('');
  const [enquiryPage, setEnquiryPage] = useState(1);
  const [updatingEnquiryId, setUpdatingEnquiryId] = useState<string | number | null>(null);
  const [refreshingEnquiries, setRefreshingEnquiries] = useState(false);
  const [enquiryStats, setEnquiryStats] = useState<EnquiryStats>(initialEnquiryStats);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingProduct, setViewingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; label: string; error?: boolean } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterFit, setFilterFit] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [salesRange, setSalesRange] = useState<'6m' | '12m'>('6m');
  const [currentPage, setCurrentPage] = useState(1);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(
    initialError ? { message: initialError, type: 'error' } : null
  );

  function showToast(message: string, type: 'success' | 'error' | 'info' = 'success') {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }

  const refreshEnquiryStats = useCallback(async () => {
    setRefreshingEnquiries(true);
    try {
      const res = await fetch('/api/enquiries', { cache: 'no-store' });
      const json = (await res.json()) as {
        enquiries?: Enquiry[];
        stats?: EnquiryStats;
        error?: string;
      };
      if (!res.ok || !json.enquiries || !json.stats) {
        const msg = json.error || `HTTP ${res.status}: Unable to load enquiries.`;
        setEnquiriesError(msg);
        showToast(msg, 'error');
        return;
      }
      setEnquiriesError(null);
      setEnquiries(json.enquiries);
      setEnquiryStats(json.stats);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load enquiries.';
      setEnquiriesError(msg);
      showToast(msg, 'error');
    } finally {
      setRefreshingEnquiries(false);
    }
  }, []);

  async function handleEnquiryStatusChange(id: string | number, nextStatus: EnquiryStatus) {
    setUpdatingEnquiryId(id);
    try {
      const res = await fetch(`/api/enquiries/${encodeURIComponent(String(id))}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = (await res.json()) as { enquiry?: Enquiry; error?: string };
      if (!res.ok || !json.enquiry) {
        throw new Error(json.error || 'Status update failed.');
      }

      const updated = json.enquiry;
      setEnquiries((prev) => {
        const nextList = prev.map((item) => (item.id === id ? updated : item));
        setEnquiryStats({
          total: nextList.length,
          newCount: nextList.filter((e) => e.status === 'New').length,
        });
        return nextList;
      });
      showToast(`Enquiry status updated to "${updated.status}".`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setUpdatingEnquiryId(null);
    }
  }

  useEffect(() => {
    const channel = supabase
      .channel('enquiries-stats-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'enquiries' }, () => {
        void refreshEnquiryStats();
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [supabase, refreshEnquiryStats]);

  async function refreshProducts() {
    setRefreshing(true);
    try {
      const [{ data, error }] = await Promise.all([
        supabase
          .from(PRODUCTS_TABLE)
          .select(PRODUCT_SELECT_COLUMNS)
          .order('id', { ascending: false }),
        refreshEnquiryStats(),
      ]);

      if (error) {
        showToast(error.message, 'error');
        return;
      }
      setProducts(((data as DbProductRow[]) || []).map(fromDbProduct));
    } finally {
      setRefreshing(false);
    }
  }

  async function handleSaveProduct(
    payload: ProductPayload,
    editingId: number | null,
    imageFile: File | null,
    previousProduct: Product | null
  ) {
    setSaving(true);
    setUploadProgress(null);
    let uploaded: { url: string; path: string } | null = null;

    try {
      if (imageFile) {
        const check = validateImageFile(imageFile);
        if (!check.ok) throw new Error(check.message);
        setUploadProgress({ percent: 45, label: 'Uploading image to Storage...' });
        const filePath = generateUniqueImagePath(payload.code, check.ext);
        const { error: uploadErr } = await supabase.storage
          .from(STORAGE_BUCKET)
          .upload(filePath, imageFile, {
            cacheControl: '3600',
            upsert: false,
            contentType: imageFile.type === 'image/jpg' ? 'image/jpeg' : imageFile.type,
          });
        if (uploadErr) throw uploadErr;
        const { data: urlData } = supabase.storage.from(STORAGE_BUCKET).getPublicUrl(filePath);
        uploaded = { url: urlData.publicUrl, path: filePath };
        setUploadProgress({ percent: 80, label: 'Saving product details...' });
      } else {
        setUploadProgress({ percent: 65, label: 'Saving product details...' });
      }

      const nextPayload: ProductPayload = { ...payload };
      if (uploaded) {
        nextPayload.imageUrl = uploaded.url;
        nextPayload.imagePath = uploaded.path;
      } else if (payload.removeImage) {
        nextPayload.imageUrl = null;
        nextPayload.imagePath = null;
      } else if (editingId !== null && previousProduct) {
        nextPayload.imageUrl = previousProduct.imageUrl;
        nextPayload.imagePath = previousProduct.imagePath;
      }

      const row = toDbProduct(nextPayload);
      if (editingId !== null) {
        const { error } = await supabase.from(PRODUCTS_TABLE).update(row).eq('id', editingId);
        if (error) {
          if (uploaded?.path) await supabase.storage.from(STORAGE_BUCKET).remove([uploaded.path]);
          throw error;
        }
        // Delete old Storage image ONLY AFTER DB update succeeds
        if (previousProduct?.imagePath && (uploaded || payload.removeImage)) {
          await supabase.storage.from(STORAGE_BUCKET).remove([previousProduct.imagePath]);
        }
        showToast(`Updated "${row.Code || row.Brand}" in Supabase.`);
      } else {
        const { error } = await supabase.from(PRODUCTS_TABLE).insert(row);
        if (error) {
          if (uploaded?.path) await supabase.storage.from(STORAGE_BUCKET).remove([uploaded.path]);
          throw error;
        }
        showToast(`Saved "${row.Code || row.Brand}" to Supabase!`);
        setCurrentPage(1);
      }

      setUploadProgress({ percent: 100, label: 'Complete!' });
      await refreshProducts();
      setDrawerOpen(false);
      setEditingProduct(null);
      setUploadProgress(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save product.';
      setUploadProgress({ percent: 100, label: msg, error: true });
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateStock(id: number, newStock: number) {
    try {
      const qty = parseStockInt2(newStock);
      if (qty === null) throw new Error('Stock must be an integer between 0 and 32767.');
      const { data, error } = await supabase
        .from(PRODUCTS_TABLE)
        .update({ Stock: qty })
        .eq('id', id)
        .select(PRODUCT_SELECT_COLUMNS)
        .single();
      if (error) throw error;
      const updated = fromDbProduct(data as DbProductRow);
      setViewingProduct(updated);
      await refreshProducts();
      showToast(`Stock updated to ${qty.toLocaleString()} Pcs.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Stock update failed.', 'error');
    }
  }

  async function confirmDelete() {
    if (!deletingProduct) return;
    setDeleting(true);
    try {
      const { error } = await supabase.from(PRODUCTS_TABLE).delete().eq('id', deletingProduct.id);
      if (error) throw error;
      if (deletingProduct.imagePath) {
        await supabase.storage.from(STORAGE_BUCKET).remove([deletingProduct.imagePath]);
      }
      const code = deletingProduct.code;
      setDeletingProduct(null);
      await refreshProducts();
      showToast(`Deleted "${code}" from Supabase.`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace('/login');
    router.refresh();
  }

  // Computed metrics from live Supabase rows
  const lowStockItems = useMemo(
    () =>
      products
        .filter((p) => p.stock <= p.lowStockThreshold)
        .sort((a, b) => a.stock - b.stock),
    [products]
  );
  const lowStockCount = lowStockItems.length;
  const topProducts = useMemo(
    () => [...products].sort((a, b) => b.stock - a.stock).slice(0, 3),
    [products]
  );
  const stockByColor = useMemo(() => {
    const palette: Record<string, string> = {
      Blue: '#2563EB',
      'Dark Blue': '#1B3A66',
      Grey: '#94A3B8',
      Beige: '#D3BE9B',
      Black: '#0F172A',
    };
    const counts: Record<string, number> = {};
    let total = 0;
    products.forEach((p) => {
      const cols = p.colors.length ? p.colors : ['#1B3A66'];
      const share = Math.max(1, p.stock) / cols.length;
      cols.forEach((hex) => {
        const label = colorHexToLabel(hex);
        counts[label] = (counts[label] || 0) + share;
        total += share;
      });
    });
    if (!total) return [];
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, val]) => ({
        name,
        percentage: Math.round((val / total) * 100),
        color: palette[name] || '#4A6B91',
      }));
  }, [products]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchQ =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.fit.toLowerCase().includes(q);
      const matchFit = filterFit === 'All' || p.fit.toLowerCase() === filterFit.toLowerCase();
      const matchStatus = filterStatus === 'All' || p.status === filterStatus;
      return matchQ && matchFit && matchStatus;
    });
  }, [products, searchQuery, filterFit, filterStatus]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const filteredEnquiries = useMemo(() => {
    const q = enquirySearch.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, '');
    return enquiries.filter((enq) => {
      if (!q) return true;
      const shopMatch = enq.shopName.toLowerCase().includes(q);
      const phoneRaw = enq.mobile.toLowerCase();
      const phoneDigits = phoneRaw.replace(/\D/g, '');
      return shopMatch || phoneRaw.includes(q) || (qDigits.length > 0 && phoneDigits.includes(qDigits));
    });
  }, [enquiries, enquirySearch]);

  const totalEnquiryPages = Math.max(1, Math.ceil(filteredEnquiries.length / PAGE_SIZE));
  const safeEnquiryPage = Math.min(enquiryPage, totalEnquiryPages);
  const enquiryPageRows = filteredEnquiries.slice(
    (safeEnquiryPage - 1) * PAGE_SIZE,
    safeEnquiryPage * PAGE_SIZE
  );

  return (
    <>
      {(sidebarOpen || drawerOpen) && (
        <div
          className="mobile-backdrop"
          onClick={() => {
            setSidebarOpen(false);
            setDrawerOpen(false);
          }}
        />
      )}

      <div className="app-shell">
        <Sidebar
          isOpen={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
          onAddProduct={() => {
            setEditingProduct(null);
            setDrawerOpen(true);
          }}
          onLogout={handleLogout}
          adminUser={adminUser}
        />

        <main className="main-content">
          <header className="top-header">
            <div className="top-header-left">
              <button
                type="button"
                className="icon-menu-btn"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
              >
                <Menu />
              </button>
              <div className="global-search-wrap">
                <Search className="search-icon" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder="Search products, orders..."
                  className="global-search-input"
                />
              </div>
            </div>

            <div className="top-header-right">
              <div className="dropdown-anchor">
                <button
                  type="button"
                  className="bell-btn"
                  aria-label="Low stock alerts"
                  aria-expanded={notifOpen}
                  onClick={() => setNotifOpen((open) => !open)}
                >
                  <Bell />
                  {lowStockCount > 0 && <span className="bell-badge">{lowStockCount}</span>}
                </button>

                {notifOpen && (
                  <div className="dropdown-menu notif-menu" role="region" aria-label="Low stock alerts">
                    <div className="notif-head">
                      <span className="notif-title">Low Stock Alerts</span>
                      <span className={`notif-count-pill ${lowStockCount === 0 ? 'is-ok' : ''}`}>
                        {lowStockCount > 0 ? `${lowStockCount} Low` : 'All Good'}
                      </span>
                    </div>
                    <div className="notif-list custom-scroll">
                      {lowStockItems.length > 0 ? (
                        lowStockItems.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className="notif-item"
                            onClick={() => {
                              setNotifOpen(false);
                              setViewingProduct(item);
                            }}
                          >
                            <img src={item.image} alt={item.name} className="notif-thumb" />
                            <div className="notif-meta">
                              <div className="notif-name">{item.brand} {item.fit}</div>
                              <div className="notif-sub">
                                {[item.code, `${item.stock.toLocaleString()} Pcs`].filter(Boolean).join(' · ')}
                              </div>
                            </div>
                            <span
                              className={`status-badge ${
                                item.stock <= 0 ? 'status-draft' : 'status-low'
                              }`}
                            >
                              {item.status}
                            </span>
                          </button>
                        ))
                      ) : (
                        <div className="notif-empty">All products are well stocked.</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="header-user-chip">
                <div className="header-user-avatar">{adminUser.initials}</div>
                <div className="header-user-meta">
                  <div className="header-user-name">{adminUser.name}</div>
                  <div className="header-user-role">{adminUser.role}</div>
                </div>
              </div>
            </div>
          </header>

          <div className="dashboard-body">
            <section id="dashboard" className="page-header">
              <div>
                <h1 className="page-title">Dashboard</h1>
                <p className="page-subtitle">Welcome back! Here&apos;s what&apos;s happening with your store.</p>
              </div>
              <button type="button" className="date-range-btn" onClick={refreshProducts}>
                <Calendar />
                <span>{refreshing ? 'Syncing...' : 'Last 30 Days'}</span>
                <ChevronDown />
              </button>
            </section>

            {/* KPI Cards */}
            <section className="kpi-grid">
              <div className="kpi-card kpi-card-dark">
                <div className="kpi-top">
                  <div className="kpi-icon kpi-icon-blue"><ShoppingBag /></div>
                  <div className="kpi-info">
                    <div className="kpi-label">Total Products</div>
                    <div className="kpi-value-row">
                      <span className="kpi-value">{products.length.toLocaleString()}</span>
                      <span className="kpi-trend">Live DB</span>
                    </div>
                  </div>
                </div>
                <KpiSparkline data={[22, 30, 26, 38, 42, 58, 52, 66]} lineColor="#3B82F6" fillTop="rgba(59,130,246,0.42)" fillBottom="rgba(11,24,44,0)" />
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <div className="kpi-icon kpi-icon-violet"><MessageSquare /></div>
                  <div className="kpi-info">
                    <div className="kpi-label">Total Enquiries</div>
                    <div className="kpi-value-row">
                      <span className="kpi-value">
                        {enquiryStats.total !== null ? enquiryStats.total.toLocaleString() : '—'}
                      </span>
                      <span className="kpi-trend">Live DB</span>
                    </div>
                  </div>
                </div>
                <KpiSparkline data={[18, 28, 34, 29, 44, 38, 50, 48]} lineColor="#8B5CF6" fillTop="rgba(139,92,246,0.25)" fillBottom="rgba(139,92,246,0)" />
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <div className="kpi-icon kpi-icon-emerald"><Mail /></div>
                  <div className="kpi-info">
                    <div className="kpi-label">New Enquiries</div>
                    <div className="kpi-value-row">
                      <span className="kpi-value">
                        {enquiryStats.newCount !== null ? enquiryStats.newCount.toLocaleString() : '—'}
                      </span>
                      <span className="kpi-trend">New</span>
                    </div>
                  </div>
                </div>
                <KpiSparkline data={[20, 24, 35, 32, 48, 56, 52, 68]} lineColor="#22C55E" fillTop="rgba(34,197,94,0.25)" fillBottom="rgba(34,197,94,0)" />
              </div>

              <div className="kpi-card">
                <div className="kpi-top">
                  <div className="kpi-icon kpi-icon-amber"><Star /></div>
                  <div className="kpi-info">
                    <div className="kpi-label">Avg Rating</div>
                    <div className="kpi-value-row">
                      <span className="kpi-value">—</span>
                    </div>
                  </div>
                </div>
                <KpiSparkline data={[24, 28, 25, 32, 42, 38, 48, 52]} lineColor="#F59E0B" fillTop="rgba(245,158,11,0.25)" fillBottom="rgba(245,158,11,0)" />
              </div>
            </section>

            {/* Analytics Row */}
            <section id="analytics" className="analytics-grid">
              <div className="card analytics-sales">
                <div className="card-head">
                  <h2 className="card-title">Sales Overview</h2>
                  <div className="sales-select-wrap">
                    <select
                      className="sales-range-select"
                      value={salesRange}
                      onChange={(e) => setSalesRange(e.target.value as '6m' | '12m')}
                    >
                      <option value="6m">Last 6 Months</option>
                      <option value="12m">Last 12 Months</option>
                    </select>
                    <ChevronDown className="select-chevron" />
                  </div>
                </div>
                <SalesOverviewChart range={salesRange} />
              </div>

              <div className="card">
                <div className="card-head">
                  <h2 className="card-title">Top Products</h2>
                  <a href="#products" className="view-all-btn">View All →</a>
                </div>
                <div className="top-products-list">
                  {topProducts.length ? (
                    topProducts.map((p, idx) => (
                      <div key={p.id} className="top-product-row">
                        <span className="top-rank">{idx + 1}</span>
                        <div className="thumb-box">
                          <img src={p.image} alt={p.name} className="product-thumb-img" />
                        </div>
                        <div className="top-product-name">
                          {p.brand}
                          {'\n'}
                          {p.fit}
                        </div>
                        <div className="top-product-stats">
                          <div className="top-product-sold">{p.stock.toLocaleString()} pcs</div>
                          <div className="top-product-growth">{p.code}</div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="top-product-row">
                      <div className="top-product-name" style={{ color: '#94a3b8' }}>
                        No products in Supabase table yet.
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h2 className="card-title">Stock by Color</h2>
                </div>
                <StockByColorChart items={stockByColor} />
              </div>
            </section>

            {/* Products Management Table */}
            <section id="products" className="table-card">
              <div className="table-card-head">
                <div className="table-title-group">
                  <div className="table-title-icon"><Box /></div>
                  <h2 className="table-title">Products Management</h2>
                </div>

                <div className="table-controls">
                  <div className="table-search-wrap">
                    <Search className="table-search-icon" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Search products..."
                      className="table-search-input"
                    />
                  </div>

                  <div className="dropdown-anchor">
                    <button type="button" className="btn-filter" onClick={() => setFilterOpen((o) => !o)}>
                      <span>Filter</span>
                      <ChevronDown />
                    </button>
                    {filterOpen && (
                      <div className="dropdown-menu filter-menu">
                        <div>
                          <label className="filter-label">Fit Type</label>
                          <select className="form-input form-select" value={filterFit} onChange={(e) => setFilterFit(e.target.value)}>
                            <option value="All">All Fits</option>
                            <option value="WIDE LEG">Wide Leg</option>
                            <option value="Straight Fit">Straight Fit</option>
                            <option value="Regular">Regular</option>
                            <option value="Boot Cut">Boot Cut</option>
                          </select>
                        </div>
                        <div>
                          <label className="filter-label">Status</label>
                          <select className="form-input form-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
                            <option value="All">All Status</option>
                            <option value="Active">Active</option>
                            <option value="Low Stock">Low Stock</option>
                            <option value="Out of Stock">Out of Stock</option>
                          </select>
                        </div>
                        <div className="filter-actions">
                          <button type="button" className="link-btn-muted" onClick={() => { setFilterFit('All'); setFilterStatus('All'); setFilterOpen(false); }}>Reset</button>
                          <button type="button" className="link-btn-primary" onClick={() => { setCurrentPage(1); setFilterOpen(false); }}>Apply</button>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="btn-navy"
                    onClick={() => {
                      setEditingProduct(null);
                      setDrawerOpen(true);
                    }}
                  >
                    <Plus />
                    <span>Add Product</span>
                  </button>
                </div>
              </div>

              <div className="table-scroll custom-scroll">
                <table className="products-table">
                  <thead>
                    <tr>
                      <th><input type="checkbox" className="custom-checkbox" aria-label="Select all" /></th>
                      <th>Product</th>
                      <th>Brand</th>
                      <th>Fit</th>
                      <th>Fabric</th>
                      <th>Size Ratio</th>
                      <th>MOQ</th>
                      <th>Code</th>
                      <th>Colors</th>
                      <th>Stock</th>
                      <th>Rating</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pageRows.map((p) => (
                      <tr key={p.id}>
                        <td><input type="checkbox" className="custom-checkbox" aria-label={`Select ${p.code}`} /></td>
                        <td>
                          <div className="prod-cell">
                            <div className="thumb-box thumb-box-sm">
                              <img src={p.image} alt={p.name} className="product-thumb-img" />
                            </div>
                            <div className="prod-cell-name">{p.name}</div>
                          </div>
                        </td>
                        <td className="brand-cell">{p.brand}</td>
                        <td>{p.fit}</td>
                        <td>{p.fabric}</td>
                        <td>{p.sizeRatio}</td>
                        <td>{p.moq}</td>
                        <td className="code-cell">{p.code}</td>
                        <td title={p.colorsText}>
                          <div className="dots-group">
                            {p.colors.slice(0, 5).map((hex, i) => (
                              <span key={`${p.id}-${i}`} className="color-dot" style={{ backgroundColor: hex }} />
                            ))}
                          </div>
                        </td>
                        <td className="stock-cell">{p.stock.toLocaleString()}</td>
                        <td className="rating-cell">—</td>
                        <td>
                          <span
                            className={`status-badge ${
                              p.status === 'Active'
                                ? 'status-active'
                                : p.status === 'Low Stock'
                                  ? 'status-low'
                                  : 'status-draft'
                            }`}
                          >
                            {p.status}
                          </span>
                        </td>
                        <td>
                          <div className="actions-group">
                            <button type="button" className="action-btn action-edit" title="Edit" onClick={() => { setEditingProduct(p); setDrawerOpen(true); }}>
                              <Pencil />
                            </button>
                            <button type="button" className="action-btn action-view" title="View" onClick={() => setViewingProduct(p)}>
                              <Eye />
                            </button>
                            <button type="button" className="action-btn action-delete" title="Delete" onClick={() => setDeletingProduct(p)}>
                              <Trash2 />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {filtered.length === 0 && (
                <div className="empty-state">
                  <PackageSearch />
                  <p className="empty-title">No products found</p>
                  <p className="empty-sub">Add a product or adjust your search criteria.</p>
                </div>
              )}

              <div className="table-footer">
                <div>
                  {filtered.length
                    ? `Showing ${(safePage - 1) * PAGE_SIZE + 1}–${Math.min(safePage * PAGE_SIZE, filtered.length)} of ${filtered.length} products`
                    : 'Showing 0 products'}
                </div>
                <div className="pagination-controls">
                  <button type="button" className="page-btn" disabled={safePage === 1} onClick={() => setCurrentPage(safePage - 1)}>←</button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                    <button key={page} type="button" className={`page-btn ${page === safePage ? 'active' : ''}`} onClick={() => setCurrentPage(page)}>
                      {page}
                    </button>
                  ))}
                  <button type="button" className="page-btn" disabled={safePage === totalPages} onClick={() => setCurrentPage(safePage + 1)}>→</button>
                </div>
              </div>
            </section>

            {/* Enquiry Management Table (Live from public.enquiries) */}
            <section id="enquiries" className="table-card">
              <div className="table-card-head">
                <div className="table-title-group">
                  <div className="table-title-icon"><MessageSquare /></div>
                  <h2 className="table-title">Enquiry Management</h2>
                </div>

                <div className="table-controls">
                  <div className="table-search-wrap">
                    <Search className="table-search-icon" />
                    <input
                      type="text"
                      value={enquirySearch}
                      onChange={(e) => {
                        setEnquirySearch(e.target.value);
                        setEnquiryPage(1);
                      }}
                      placeholder="Search shop or phone..."
                      className="table-search-input"
                    />
                  </div>

                  <button
                    type="button"
                    className="btn-filter"
                    disabled={refreshingEnquiries}
                    onClick={refreshEnquiryStats}
                  >
                    <RefreshCw />
                    <span>{refreshingEnquiries ? 'Syncing...' : 'Refresh'}</span>
                  </button>
                </div>
              </div>

              <div className="table-scroll custom-scroll">
                <table className="products-table">
                  <thead>
                    <tr>
                      <th>Shop Name</th>
                      <th>Mobile Number</th>
                      <th>City / State</th>
                      <th>Wholesale Category</th>
                      <th>Requirement / Set Quantity</th>
                      <th>Submitted Date</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enquiryPageRows.map((enq) => {
                      const digits = enq.mobile.replace(/\D/g, '');
                      const waNum = digits.length === 10 ? `91${digits}` : digits;
                      const reqText = enq.requirement || '—';

                      return (
                        <tr key={enq.id}>
                          <td className="brand-cell">{enq.shopName || '—'}</td>
                          <td>
                            {enq.mobile ? (
                              <a
                                href={`https://wa.me/${waNum}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ color: '#1e3a5f', fontWeight: 600, whiteSpace: 'nowrap' }}
                              >
                                {enq.mobile}
                              </a>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td>{enq.location || '—'}</td>
                          <td>{enq.category || '—'}</td>
                          <td>{reqText}</td>
                          <td style={{ whiteSpace: 'nowrap' }}>{formatEnquiryDateTime(enq.createdAt)}</td>
                          <td>
                            <select
                              className="form-input form-select"
                              value={enq.status}
                              disabled={updatingEnquiryId === enq.id}
                              onChange={(e) => handleEnquiryStatusChange(enq.id, e.target.value as EnquiryStatus)}
                              aria-label={`Update status for ${enq.shopName || 'enquiry'}`}
                              style={{ minWidth: 118, padding: '4px 26px 4px 8px', height: 30, fontSize: 12 }}
                            >
                              {ENQUIRY_STATUSES.map((st) => (
                                <option key={st} value={st}>{st}</option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {filteredEnquiries.length === 0 && (
                <div className="empty-state">
                  <MessageSquare />
                  <p className="empty-title">
                    {enquiriesError
                      ? 'Unable to load enquiries from Supabase'
                      : enquirySearch.trim()
                        ? 'No matching enquiries'
                        : '0 enquiries returned from public.enquiries'}
                  </p>
                  <p className="empty-sub">
                    {enquiriesError
                      ? enquiriesError
                      : enquirySearch.trim()
                        ? 'Try searching another shop name or phone number.'
                        : 'If records exist in Supabase Table Editor, run supabase/enquiries-rls.sql so Admin can SELECT them.'}
                  </p>
                </div>
              )}

              <div className="table-footer">
                <div>
                  {filteredEnquiries.length
                    ? `Showing ${(safeEnquiryPage - 1) * PAGE_SIZE + 1}–${Math.min(safeEnquiryPage * PAGE_SIZE, filteredEnquiries.length)} of ${filteredEnquiries.length} enquiries`
                    : 'Showing 0 enquiries'}
                </div>
                <div className="pagination-controls">
                  <button type="button" className="page-btn" disabled={safeEnquiryPage === 1} onClick={() => setEnquiryPage(safeEnquiryPage - 1)}>←</button>
                  {Array.from({ length: totalEnquiryPages }, (_, i) => i + 1).map((page) => (
                    <button key={page} type="button" className={`page-btn ${page === safeEnquiryPage ? 'active' : ''}`} onClick={() => setEnquiryPage(page)}>
                      {page}
                    </button>
                  ))}
                  <button type="button" className="page-btn" disabled={safeEnquiryPage === totalEnquiryPages} onClick={() => setEnquiryPage(safeEnquiryPage + 1)}>→</button>
                </div>
              </div>
            </section>
          </div>
        </main>

        <AddProductDrawer
          isOpen={drawerOpen}
          editingProduct={editingProduct}
          saving={saving}
          uploadProgress={uploadProgress}
          adminUser={adminUser}
          onClose={() => {
            setDrawerOpen(false);
            setEditingProduct(null);
            setUploadProgress(null);
          }}
          onSave={handleSaveProduct}
        />
      </div>

      <ViewProductModal
        product={viewingProduct}
        onClose={() => setViewingProduct(null)}
        onEdit={(p) => {
          setEditingProduct(p);
          setDrawerOpen(true);
        }}
        onUpdateStock={handleUpdateStock}
      />

      {deletingProduct && (
        <div
          className="modal-overlay"
          role="dialog"
          aria-modal="true"
          onClick={(e) => e.target === e.currentTarget && !deleting && setDeletingProduct(null)}
        >
          <div className="modal-card delete-modal-card">
            <div className="delete-modal-body">
              <div className="delete-icon-circle" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                  <path d="M12 9v4" />
                  <path d="M12 17h.01" />
                </svg>
              </div>
              <h3 className="delete-modal-title">Delete Product?</h3>
              <p className="delete-modal-text">
                Are you sure you want to delete{' '}
                <strong>{deletingProduct.brand} {deletingProduct.fit} ({deletingProduct.code})</strong>?
                <br />
                <span>This action cannot be undone.</span>
              </p>
              <div className="delete-modal-actions">
                <button type="button" className="btn-danger" disabled={deleting} onClick={confirmDelete}>
                  {deleting ? 'Deleting...' : 'Yes, Delete'}
                </button>
                <button type="button" className="btn-cancel" disabled={deleting} onClick={() => setDeletingProduct(null)}>
                  No, Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast-container">
          <div className={`toast-item toast-${toast.type}`}>{toast.message}</div>
        </div>
      )}
    </>
  );
}
