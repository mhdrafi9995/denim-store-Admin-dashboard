'use client';

import {
  Home,
  Package,
  PlusCircle,
  Box,
  ShoppingCart,
  BarChart3,
  Users,
  Megaphone,
  Settings,
  ChevronRight,
  ChevronDown,
  LogOut,
  X,
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onAddProduct: () => void;
  onLogout: () => void;
  adminUser: { name: string; role: string; initials: string };
}

export default function Sidebar({
  isOpen,
  onClose,
  onAddProduct,
  onLogout,
  adminUser,
}: SidebarProps) {
  return (
    <aside className={`sidebar ${isOpen ? 'is-open' : ''}`}>
      <button type="button" className="sidebar-close-btn" onClick={onClose} aria-label="Close sidebar">
        <X />
      </button>

      <div className="sidebar-brand">
        <img
          src="/assets/images/logo-denim-store-white.png"
          alt="Denim Store Kochi — Wholesale Division"
          className="sidebar-logo-img"
        />
      </div>

      <nav className="sidebar-nav sidebar-scroll">
        <a href="#dashboard" className="nav-item active" onClick={onClose}>
          <Home />
          <span>Dashboard</span>
        </a>
        <a href="#products" className="nav-item" onClick={onClose}>
          <Package />
          <span className="nav-label-grow">Products</span>
          <ChevronRight className="nav-chevron" />
        </a>
        <button
          type="button"
          className="nav-item"
          onClick={() => {
            onClose();
            onAddProduct();
          }}
        >
          <PlusCircle />
          <span>Add Product</span>
        </button>
        <a href="#inventory" className="nav-item" onClick={onClose}>
          <Box />
          <span>Inventory</span>
        </a>
        <a href="#orders" className="nav-item" onClick={onClose}>
          <ShoppingCart />
          <span>Orders</span>
        </a>
        <a href="#analytics" className="nav-item" onClick={onClose}>
          <BarChart3 />
          <span>Analytics</span>
        </a>
        <a href="#customers" className="nav-item" onClick={onClose}>
          <Users />
          <span>Customers</span>
        </a>
        <a href="#marketing" className="nav-item" onClick={onClose}>
          <Megaphone />
          <span>Marketing</span>
        </a>
        <a href="#settings" className="nav-item" onClick={onClose}>
          <Settings />
          <span>Settings</span>
        </a>
      </nav>

      <div className="sidebar-promo-wrap">
        <div className="promo-card">
          <img src="/assets/images/denim-promo.png" alt="Premium Denim Wholesale" />
          <div className="promo-overlay" />
          <div className="promo-content">
            <div className="promo-title">
              Premium Denim
              <br />
              Wholesale
            </div>
            <div className="promo-sub">Denim Store Kochi</div>
          </div>
        </div>
      </div>

      <div className="sidebar-footer">
        <button type="button" className="user-chip">
          <div className="user-avatar">{adminUser.initials}</div>
          <div className="user-meta">
            <div className="user-name">{adminUser.name}</div>
            <div className="user-role">{adminUser.role}</div>
          </div>
          <ChevronDown className="user-chevron" />
        </button>

        <button type="button" className="logout-btn" onClick={onLogout}>
          <LogOut />
          <span>Logout</span>
        </button>
      </div>
    </aside>
  );
}
