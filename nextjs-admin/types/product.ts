/* ==========================================================================
   Exact Supabase public."Table" Row & UI Product Types + Safe Mappers
   EXACT columns: id (bigint), Brand, Fit, Fabric, Size Ratio, MOQ, Code,
                  Colors (text), Stock (smallint / int2)
   No Status column exists — derived purely from Stock <= 0 -> Out of Stock.
   ========================================================================== */

export const PRODUCTS_TABLE = process.env.NEXT_PUBLIC_PRODUCTS_TABLE || 'Table';
export const STORAGE_BUCKET = process.env.NEXT_PUBLIC_STORAGE_BUCKET || 'PRODUCT PHOTOS';
export const INT2_MAX = 32767;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const DEFAULT_LOW_STOCK_THRESHOLD = Number(
  process.env.NEXT_PUBLIC_LOW_STOCK_THRESHOLD || 300
);

export const PRODUCT_SELECT_COLUMNS =
  'id, "Brand", "Fit", "Fabric", "Size Ratio", "MOQ", "Code", "Colors", "Stock", "image_url", "image_path"';

export interface DbProductRow {
  id: number;
  Brand: string | null;
  Fit: string | null;
  Fabric: string | null;
  'Size Ratio': string | null;
  MOQ: string | null;
  Code: string | null;
  Colors: string | null;
  Stock: number | null;
  image_url: string | null;
  image_path: string | null;
}

export type DerivedStatus = 'Active' | 'Low Stock' | 'Out of Stock';

export interface Product {
  id: number;
  name: string;
  brand: string;
  fit: string;
  fabric: string;
  sizeRatio: string;
  moq: string;
  code: string;
  colors: string[];
  colorsText: string;
  stock: number;
  inStock: boolean;
  lowStockThreshold: number;
  status: DerivedStatus;
  imageUrl: string | null;
  imagePath: string | null;
  image: string;
}

export interface ProductPayload {
  brand: string;
  fit: string;
  fabric: string;
  sizeRatio: string;
  moq: string;
  code: string;
  colors: string[];
  colorsText?: string;
  stock: number | string;
  imageUrl?: string | null;
  imagePath?: string | null;
  removeImage?: boolean;
}

export const SWATCH_OPTIONS = [
  { hex: '#1E3A5F', label: 'Dark Blue' },
  { hex: '#4A6B91', label: 'Blue' },
  { hex: '#9CA3AF', label: 'Grey' },
  { hex: '#CBB692', label: 'Beige' },
  { hex: '#0F172A', label: 'Black' },
];

const COLOR_NAME_TO_HEX: Record<string, string> = {
  'dark blue': '#1E3A5F',
  navy: '#1B3A66',
  blue: '#4A6B91',
  'slate blue': '#4A6B91',
  grey: '#9CA3AF',
  gray: '#9CA3AF',
  beige: '#CBB692',
  khaki: '#CBB692',
  black: '#0F172A',
  olive: '#6B7254',
  white: '#E5E7EB',
};

const HEX_TO_COLOR_NAME: Record<string, string> = {
  '#1E3A5F': 'Dark Blue',
  '#1B3A66': 'Dark Blue',
  '#4A6B91': 'Blue',
  '#2563EB': 'Blue',
  '#9CA3AF': 'Grey',
  '#94A3B8': 'Grey',
  '#CBB692': 'Beige',
  '#D3BE9B': 'Beige',
  '#0F172A': 'Black',
  '#000000': 'Black',
};

const DEFAULT_PALETTE = SWATCH_OPTIONS.map((s) => s.hex);

export function pickThumbnail(brand: string, fit: string): string {
  const f = fit.toLowerCase();
  const b = brand.toLowerCase();
  if (b.includes('kids') || b.includes('junior')) return '/assets/images/product-kids-set.png';
  if (f.includes('wide')) return '/assets/images/product-wide-leg.png';
  if (f.includes('cargo')) return '/assets/images/product-cargo.png';
  if (f.includes('boot')) return '/assets/images/product-boot-cut.png';
  if (b.includes('morgan')) return '/assets/images/product-cargo.png';
  return '/assets/images/product-straight-fit.png';
}

function tokenToHex(token: string): string | null {
  const t = token.trim();
  if (!t) return null;
  if (/^#[0-9a-f]{3,8}$/i.test(t)) return t.toUpperCase();
  return COLOR_NAME_TO_HEX[t.toLowerCase()] ?? null;
}

export function parseColorsToHex(raw: string | null | undefined): string[] {
  const text = String(raw ?? '').trim();
  if (!text) return [];

  const countMatch = text.match(/^(\d+)\s*colou?rs?$/i);
  if (countMatch) {
    const count = Math.max(0, Math.min(5, Number(countMatch[1]) || 0));
    return DEFAULT_PALETTE.slice(0, count);
  }

  if (text.startsWith('[')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => tokenToHex(String(v))).filter((v): v is string => Boolean(v));
      }
    } catch {
      // fall through
    }
  }

  return text
    .split(/[,/|;]+/)
    .map(tokenToHex)
    .filter((v): v is string => Boolean(v));
}

export function colorHexToLabel(hex: string): string {
  return HEX_TO_COLOR_NAME[hex.toUpperCase()] ?? 'Other';
}

export function hexListToDbText(colors: string[]): string {
  return colors
    .map((c) => HEX_TO_COLOR_NAME[c.trim().toUpperCase()] ?? c.trim())
    .filter(Boolean)
    .join(', ');
}

export function parseStockInt2(val: unknown): number | null {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded < 0 || rounded > INT2_MAX) return null;
  return rounded;
}

export function deriveStatusFromStock(stock: number, threshold = DEFAULT_LOW_STOCK_THRESHOLD): DerivedStatus {
  if (stock <= 0) return 'Out of Stock';
  if (stock <= threshold) return 'Low Stock';
  return 'Active';
}

export function fromDbProduct(row: DbProductRow): Product {
  const brand = String(row.Brand ?? '').trim();
  const fit = String(row.Fit ?? '').trim();
  const fabric = String(row.Fabric ?? '').trim();
  const sizeRatio = String(row['Size Ratio'] ?? '').trim();
  const moq = String(row.MOQ ?? '').trim();
  const code = String(row.Code ?? '').trim();
  const colorsRaw = String(row.Colors ?? '').trim();
  const stock = parseStockInt2(row.Stock) ?? 0;
  const imageUrl = String(row.image_url ?? '').trim() || null;
  const imagePath = String(row.image_path ?? '').trim() || null;

  return {
    id: row.id,
    name: `${brand} ${fit}`.trim() || code || 'Unnamed Product',
    brand,
    fit,
    fabric,
    sizeRatio,
    moq,
    code,
    colors: parseColorsToHex(colorsRaw),
    colorsText: colorsRaw,
    stock,
    inStock: stock > 0,
    lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
    status: deriveStatusFromStock(stock, DEFAULT_LOW_STOCK_THRESHOLD),
    imageUrl,
    imagePath,
    image: imageUrl || pickThumbnail(brand, fit),
  };
}

export function validateImageFile(file: File): { ok: true; ext: string } | { ok: false; message: string } {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const allowedExt = new Set(['jpg', 'jpeg', 'png', 'webp']);
  const allowedMime = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
  if (!allowedExt.has(ext) || (file.type && !allowedMime.has(file.type.toLowerCase()))) {
    return { ok: false, message: 'Invalid image format. Please upload JPG, JPEG, PNG, or WEBP only.' };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, message: 'Image is too large. Maximum allowed size is 5 MB.' };
  }
  return { ok: true, ext: ext === 'jpeg' ? 'jpg' : ext };
}

export function generateUniqueImagePath(code: string, ext: string): string {
  const safeCode = code.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'product';
  const rand = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID().slice(0, 8)
    : Math.random().toString(36).slice(2, 10);
  return `products/${safeCode}-${Date.now()}-${rand}.${ext}`;
}

export function toDbProduct(payload: ProductPayload) {
  const brand = payload.brand.trim();
  const fit = payload.fit.trim();
  const fabric = payload.fabric.trim();
  const sizeRatio = payload.sizeRatio.trim();
  const moq = payload.moq.trim();
  const code = (payload.code ?? '').trim().toUpperCase();
  const colorsText = (payload.colorsText ?? '').trim() || hexListToDbText(payload.colors);
  const hasStockInput =
    payload.stock !== '' && payload.stock !== null && payload.stock !== undefined;
  const stock = hasStockInput ? parseStockInt2(payload.stock) : 0;

  if (!brand) throw new Error('Brand is required.');
  if (!fit) throw new Error('Fit is required.');
  if (!fabric) throw new Error('Fabric is required.');
  if (!sizeRatio) throw new Error('Size Ratio is required.');
  if (!moq) throw new Error('MOQ is required.');
  if (!colorsText) throw new Error('Select at least one Color.');
  if (stock === null) throw new Error(`Stock must be an integer between 0 and ${INT2_MAX}.`);

  const row: Record<string, string | number | null> = {
    Brand: brand,
    Fit: fit,
    Fabric: fabric,
    'Size Ratio': sizeRatio,
    MOQ: moq,
    Code: code,
    Colors: colorsText,
    Stock: stock,
  };
  if (payload.imageUrl !== undefined) row.image_url = payload.imageUrl || null;
  if (payload.imagePath !== undefined) row.image_path = payload.imagePath || null;
  return row;
}
