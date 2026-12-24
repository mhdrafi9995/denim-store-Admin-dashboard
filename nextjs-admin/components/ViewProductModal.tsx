'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { INT2_MAX, type Product } from '@/types/product';

interface ViewProductModalProps {
  product: Product | null;
  onClose: () => void;
  onEdit: (product: Product) => void;
  onUpdateStock: (id: number, newStock: number) => Promise<void>;
}

export default function ViewProductModal({
  product,
  onClose,
  onEdit,
  onUpdateStock,
}: ViewProductModalProps) {
  const [stockVal, setStockVal] = useState('');
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    if (product) setStockVal(String(product.stock));
  }, [product]);

  if (!product) return null;

  async function handleStockSave() {
    if (!product) return;
    setUpdating(true);
    try {
      await onUpdateStock(product.id, Number(stockVal));
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-card">
        <div className="modal-head">
          <div>
            <h3 className="modal-head-title">{product.name}</h3>
            <p className="modal-head-sub">Code: {product.code} &middot; ID: {product.id}</p>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose} aria-label="Close modal">
            <X />
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-product-top">
            <img src={product.image} alt={product.name} className="modal-product-img" />
            <div className="modal-meta">
              <div className="modal-brand">{product.brand}</div>
              <div>
                <span
                  className={`status-badge ${
                    product.status === 'Active'
                      ? 'status-active'
                      : product.status === 'Low Stock'
                        ? 'status-low'
                        : 'status-draft'
                  }`}
                >
                  {product.status}
                </span>
              </div>
              <div>
                Stock: <strong>{product.stock.toLocaleString('en-US')} Pcs</strong>
              </div>
            </div>
          </div>

          <div className="modal-spec-grid">
            <div><span className="modal-spec-label">Fit</span><strong>{product.fit}</strong></div>
            <div><span className="modal-spec-label">Fabric</span><strong>{product.fabric}</strong></div>
            <div><span className="modal-spec-label">Size Ratio</span><strong>{product.sizeRatio}</strong></div>
            <div><span className="modal-spec-label">MOQ</span><strong>{product.moq}</strong></div>
            <div><span className="modal-spec-label">Colors</span><strong>{product.colorsText || '—'}</strong></div>
            <div>
              <span className="modal-spec-label">Swatches</span>
              <div className="modal-colors">
                {product.colors.map((c, idx) => (
                  <span key={`${c}-${idx}`} className="color-dot" style={{ width: 14, height: 14, backgroundColor: c }} />
                ))}
              </div>
            </div>
          </div>

          <div className="modal-stock-update">
            <label htmlFor="modalStockQty" className="modal-spec-label">Quick Stock Update</label>
            <div className="modal-stock-row">
              <input
                id="modalStockQty"
                type="number"
                min={0}
                max={INT2_MAX}
                value={stockVal}
                onChange={(e) => setStockVal(e.target.value)}
                className="form-input"
              />
              <button type="button" className="btn-navy" disabled={updating} onClick={handleStockSave}>
                {updating ? 'Saving...' : 'Update Stock'}
              </button>
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn-navy" onClick={() => { onClose(); onEdit(product); }}>
              Edit Product
            </button>
            <button type="button" className="btn-cancel" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
