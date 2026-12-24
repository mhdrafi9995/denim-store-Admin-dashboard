'use client';

import { useEffect, useRef, useState, FormEvent } from 'react';
import { ChevronDown, Save } from 'lucide-react';
import {
  SWATCH_OPTIONS,
  validateImageFile,
  type Product,
  type ProductPayload,
} from '@/types/product';

interface AddProductDrawerProps {
  isOpen: boolean;
  editingProduct: Product | null;
  saving: boolean;
  uploadProgress: { percent: number; label: string; error?: boolean } | null;
  adminUser: { name: string; role: string; initials: string };
  onClose: () => void;
  onSave: (
    payload: ProductPayload,
    editingId: number | null,
    imageFile: File | null,
    previousProduct: Product | null
  ) => Promise<void>;
}

const DEFAULT_BRANDS = ['CROSS COUNTRY', 'Cross Country', 'Cross Morgan', 'Armani', 'Kids Line'];
const DEFAULT_FITS = ['WIDE LEG', 'Straight Fit', 'Wide Leg', 'Regular', 'Boot Cut', 'Slim Fit'];
const DEFAULT_FABRICS = ['NON LYCRA', 'Non Lycra', 'Lycra', 'Cotton Twill', 'Stretch Denim'];

export default function AddProductDrawer({
  isOpen,
  editingProduct,
  saving,
  uploadProgress,
  adminUser,
  onClose,
  onSave,
}: AddProductDrawerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [brand, setBrand] = useState('CROSS COUNTRY');
  const [fit, setFit] = useState('WIDE LEG');
  const [fabric, setFabric] = useState('NON LYCRA');
  const [sizeRatio, setSizeRatio] = useState('28 - 36');
  const [moq, setMoq] = useState('1 SET');
  const [selectedColors, setSelectedColors] = useState<string[]>(SWATCH_OPTIONS.map((s) => s.hex));
  const [rating, setRating] = useState('5.0');
  const [statusLabel, setStatusLabel] = useState<'Active' | 'Low Stock' | 'Draft'>('Active');
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileLabel, setFileLabel] = useState('');
  const [removeExisting, setRemoveExisting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setImageFile(null);
    setRemoveExisting(false);
    setLocalError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (editingProduct) {
      setBrand(editingProduct.brand);
      setFit(editingProduct.fit);
      setFabric(editingProduct.fabric);
      setSizeRatio(editingProduct.sizeRatio);
      setMoq(editingProduct.moq);
      setSelectedColors(editingProduct.colors.length ? editingProduct.colors : SWATCH_OPTIONS.map((s) => s.hex));
      setRating('5.0');
      setStatusLabel(
        editingProduct.stock <= 0
          ? 'Draft'
          : editingProduct.status === 'Low Stock'
            ? 'Low Stock'
            : 'Active'
      );
      setPreviewUrl(editingProduct.imageUrl);
      setFileLabel(editingProduct.imagePath ? editingProduct.imagePath.split('/').pop() || 'product.jpg' : '');
    } else {
      setBrand('CROSS COUNTRY');
      setFit('WIDE LEG');
      setFabric('NON LYCRA');
      setSizeRatio('28 - 36');
      setMoq('1 SET');
      setSelectedColors(SWATCH_OPTIONS.map((s) => s.hex));
      setRating('5.0');
      setStatusLabel('Active');
      setPreviewUrl(null);
      setFileLabel('');
    }
  }, [isOpen, editingProduct]);

  function handleSelectFile(file: File | undefined) {
    if (!file) return;
    const check = validateImageFile(file);
    if (!check.ok) {
      setLocalError(check.message);
      return;
    }
    setLocalError(null);
    setImageFile(file);
    setRemoveExisting(false);
    setFileLabel(`${file.name} (${Math.round(file.size / 1024)} KB)`);
    const reader = new FileReader();
    reader.onload = () => setPreviewUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  }

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  function toggleColor(hex: string) {
    setSelectedColors((prev) =>
      prev.includes(hex) ? prev.filter((c) => c !== hex) : [...prev, hex]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    // Preserve original Colors text (e.g. "5 COLOURS") if swatches were unchanged during edit
    let colorsText: string | undefined;
    if (editingProduct && editingProduct.colorsText) {
      const prevSet = [...editingProduct.colors].map((c) => c.toUpperCase()).sort().join(',');
      const nextSet = [...selectedColors].map((c) => c.toUpperCase()).sort().join(',');
      if (prevSet === nextSet) {
        colorsText = editingProduct.colorsText;
      }
    }

    await onSave(
      {
        brand,
        fit,
        fabric,
        sizeRatio,
        moq,
        // Preserve existing Code & Stock on Edit; on Add default Code='' and Stock=0
        code: editingProduct ? editingProduct.code : '',
        colors: selectedColors,
        colorsText,
        stock: editingProduct ? editingProduct.stock : 0,
        removeImage: removeExisting,
      },
      editingProduct ? editingProduct.id : null,
      imageFile,
      editingProduct
    );
  }

  const brandOptions = DEFAULT_BRANDS.includes(brand) ? DEFAULT_BRANDS : [brand, ...DEFAULT_BRANDS];
  const fitOptions = DEFAULT_FITS.includes(fit) ? DEFAULT_FITS : [fit, ...DEFAULT_FITS];
  const fabricOptions = DEFAULT_FABRICS.includes(fabric) ? DEFAULT_FABRICS : [fabric, ...DEFAULT_FABRICS];

  return (
    <aside className={`right-drawer ${isOpen ? 'is-open' : ''}`} aria-hidden={!isOpen}>
      <div className="panel-header-denim">
        <div className="panel-header-user">
          <div className="user-avatar user-avatar-lg">{adminUser.initials}</div>
          <div className="user-meta">
            <div className="user-name">{adminUser.name}</div>
            <div className="user-role">{adminUser.role}</div>
          </div>
        </div>
        <button type="button" className="drawer-top-close" onClick={onClose} aria-label="Close panel">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      <form className="product-form" onSubmit={handleSubmit}>
        <div className="form-scroll-body custom-scroll">
          <div className="panel-title-row">
            <div>
              <h2 className="panel-title">{editingProduct ? 'Edit Product' : 'Add New Product'}</h2>
              <p className="panel-subtitle">
                {editingProduct
                  ? `Updating ${editingProduct.code} (ID: ${editingProduct.id})`
                  : 'Fill in the details to add a new product'}
              </p>
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => handleSelectFile(e.target.files?.[0])}
            />
            <div
              className="upload-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleSelectFile(e.dataTransfer.files?.[0]);
              }}
            >
              {previewUrl ? (
                <div className="upload-preview-wrap">
                  <img src={previewUrl} alt="Product preview" className="upload-preview-img" />
                  <div className="user-meta">
                    <div className="upload-file-name">{fileLabel}</div>
                    <div className="upload-ready">{imageFile ? 'Ready to upload' : 'Uploaded in Supabase Storage'}</div>
                    <button
                      type="button"
                      className="upload-remove-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setImageFile(null);
                        setPreviewUrl(null);
                        setFileLabel('');
                        setRemoveExisting(Boolean(editingProduct?.imagePath));
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      Remove image
                    </button>
                  </div>
                </div>
              ) : (
                <div className="upload-placeholder">
                  <div className="upload-icon-circle">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                      <path d="M12 13v8" />
                      <path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242" />
                      <path d="m8 17 4-4 4 4" />
                    </svg>
                  </div>
                  <div className="upload-title">Upload Product Images</div>
                  <div className="upload-hint">Drag &amp; drop or click to upload</div>
                  <div className="upload-formats">( JPG, JPEG, PNG, WebP · Max 5 MB )</div>
                </div>
              )}

              {(localError || uploadProgress) && (
                <div className="upload-progress-wrap">
                  <div className="upload-progress-track">
                    <div
                      className="upload-progress-bar"
                      style={{
                        width: `${localError ? 100 : uploadProgress?.percent ?? 0}%`,
                        background: localError || uploadProgress?.error ? '#e11d48' : undefined,
                      }}
                    />
                  </div>
                  <div className={`upload-progress-label ${localError || uploadProgress?.error ? 'upload-error-text' : ''}`}>
                    {localError || uploadProgress?.label}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="form-section-title">Product Details</h3>
            <div className="form-fields">
              <div>
                <label htmlFor="brand" className="form-label">Brand Name <span className="req-star">*</span></label>
                <div className="field-rel">
                  <select id="brand" className="form-input form-select" value={brand} onChange={(e) => setBrand(e.target.value)}>
                    {brandOptions.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <ChevronDown className="select-chevron" />
                </div>
              </div>

              <div>
                <label htmlFor="fit" className="form-label">Fit <span className="req-star">*</span></label>
                <div className="field-rel">
                  <select id="fit" className="form-input form-select" value={fit} onChange={(e) => setFit(e.target.value)}>
                    {fitOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <ChevronDown className="select-chevron" />
                </div>
              </div>

              <div>
                <label htmlFor="fabric" className="form-label">Fabric <span className="req-star">*</span></label>
                <div className="field-rel">
                  <select id="fabric" className="form-input form-select" value={fabric} onChange={(e) => setFabric(e.target.value)}>
                    {fabricOptions.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                  <ChevronDown className="select-chevron" />
                </div>
              </div>

              <div className="form-row-2">
                <div>
                  <label htmlFor="sizeRatio" className="form-label">Size Ratio <span className="req-star">*</span></label>
                  <input id="sizeRatio" type="text" required value={sizeRatio} onChange={(e) => setSizeRatio(e.target.value)} className="form-input" placeholder="28 - 36" />
                </div>
                <div>
                  <label htmlFor="moq" className="form-label">MOQ <span className="req-star">*</span></label>
                  <input id="moq" type="text" required value={moq} onChange={(e) => setMoq(e.target.value)} className="form-input" placeholder="1 SET" />
                </div>
              </div>

              <div>
                <label className="form-label">Colours</label>
                <div className="swatches-row">
                  {SWATCH_OPTIONS.map((sw) => {
                    const isSelected = selectedColors.some((c) => c.toUpperCase() === sw.hex.toUpperCase());
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        title={sw.label}
                        onClick={() => toggleColor(sw.hex)}
                        className={`color-swatch ${isSelected ? 'selected' : ''}`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="form-row-2">
                <div>
                  <label htmlFor="rating" className="form-label">Rating</label>
                  <div className="field-rel">
                    <span className="field-star-icon">★</span>
                    <select
                      id="rating"
                      className="form-input form-select form-input-icon-left"
                      value={rating}
                      onChange={(e) => setRating(e.target.value)}
                    >
                      <option value="5.0">5.0</option>
                      <option value="4.9">4.9</option>
                      <option value="4.8">4.8</option>
                      <option value="4.5">4.5</option>
                      <option value="4.0">4.0</option>
                    </select>
                    <ChevronDown className="select-chevron" />
                  </div>
                </div>
                <div>
                  <label htmlFor="status" className="form-label">Status</label>
                  <div className="field-rel">
                    <span
                      className={`status-dot-indicator ${
                        statusLabel === 'Low Stock'
                          ? 'status-dot-low'
                          : statusLabel === 'Draft'
                            ? 'status-dot-draft'
                            : ''
                      }`}
                    />
                    <select
                      id="status"
                      className="form-input form-select form-input-icon-left"
                      value={statusLabel}
                      onChange={(e) => setStatusLabel(e.target.value as 'Active' | 'Low Stock' | 'Draft')}
                    >
                      <option value="Active">Active</option>
                      <option value="Low Stock">Low Stock</option>
                      <option value="Draft">Draft</option>
                    </select>
                    <ChevronDown className="select-chevron" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="form-footer">
          <button type="submit" disabled={saving} className="btn-save">
            <Save />
            <span>{saving ? 'Saving...' : editingProduct ? 'Update Product' : 'Save Product'}</span>
          </button>
          <button type="button" className="btn-cancel" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </aside>
  );
}
