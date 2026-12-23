-- ==========================================================================
-- Denim Store Kochi — Non-Destructive Seed Data (preserves existing rows)
-- Safe to run multiple times: uses ON CONFLICT DO NOTHING everywhere.
-- Copies the existing js/data.js demo catalog into Supabase tables.
-- ==========================================================================

-- Default Sizes
insert into public.sizes (label, sort_order) values
  ('24', 1), ('26', 2), ('28', 3), ('30', 4),
  ('32', 5), ('34', 6), ('36', 7), ('38', 8)
on conflict (label) do nothing;

-- Default Colors
insert into public.colors (name, hex_code) values
  ('Blue', '#4A6B91'),
  ('Dark Blue', '#1B3A66'),
  ('Grey', '#94A3B8'),
  ('Beige', '#D3BE9B'),
  ('Black', '#0F172A')
on conflict (name) do nothing;

-- Existing 10 Demo Products from js/data.js
insert into public.products
  (name, brand, fit, fabric, size_ratio, moq, code, colors, stock, low_stock_threshold, rating, status, image_url)
values
  ('Cross Country Straight Fit', 'Cross Country', 'Straight Fit', 'Non Lycra', '28-36', '5 Pcs', 'KLC13',
   '["#1B3A66","#4A6B91","#94A3B8","#D3BE9B"]'::jsonb, 1245, 300, 5.0, 'Active', 'assets/images/product-straight-fit.png'),

  ('Cross Country Wide Leg', 'Cross Country', 'Wide Leg', 'Non Lycra', '28-36', '5 Pcs', 'KLC14',
   '["#1B3A66","#4A6B91","#D3BE9B","#0F172A"]'::jsonb, 980, 300, 5.0, 'Active', 'assets/images/product-wide-leg.png'),

  ('Cross Morgan Cargo Pants', 'Cross Country', 'Regular', 'Non Lycra', '30-36', '5 Pcs', 'CM01',
   '["#4A6B91","#94A3B8","#D3BE9B","#0F172A"]'::jsonb, 760, 300, 5.0, 'Active', 'assets/images/product-cargo.png'),

  ('Armani Boot Cut', 'Cross Country', 'Boot Cut', 'Non Lycra', '30-36', '5 Pcs', 'AB01',
   '["#1B3A66","#4A6B91","#D3BE9B","#0F172A"]'::jsonb, 640, 300, 5.0, 'Active', 'assets/images/product-boot-cut.png'),

  ('Kids Wear Set', 'Cross Country', 'Regular', 'Non Lycra', '24-32', '5 Pcs', 'KID01',
   '["#1B3A66","#94A3B8","#D3BE9B","#0F172A"]'::jsonb, 520, 300, 5.0, 'Active', 'assets/images/product-kids-set.png'),

  ('Cross Country Slim Indigo', 'Cross Country', 'Slim Fit', 'Lycra', '28-36', '5 Pcs', 'KLC18',
   '["#1B3A66","#0F172A","#4A6B91"]'::jsonb, 490, 300, 4.9, 'Active', 'assets/images/product-straight-fit.png'),

  ('Cross Morgan Relaxed Cargo', 'Cross Morgan', 'Wide Leg', 'Cotton Twill', '30-38', '6 Pcs', 'CM05',
   '["#94A3B8","#D3BE9B","#0F172A"]'::jsonb, 310, 350, 4.8, 'Low Stock', 'assets/images/product-cargo.png'),

  ('Armani Dark Wash Boot', 'Armani', 'Boot Cut', 'Stretch Denim', '30-36', '5 Pcs', 'AB09',
   '["#1B3A66","#0F172A","#94A3B8"]'::jsonb, 425, 300, 5.0, 'Active', 'assets/images/product-boot-cut.png'),

  ('Cross Country Classic Black', 'Cross Country', 'Straight Fit', 'Non Lycra', '28-36', '5 Pcs', 'KLC21',
   '["#0F172A","#4A6B91","#94A3B8"]'::jsonb, 190, 300, 4.9, 'Low Stock', 'assets/images/product-wide-leg.png'),

  ('Junior Stretch Denim Set', 'Kids Line', 'Regular', 'Lycra', '22-30', '5 Pcs', 'KID04',
   '["#4A6B91","#1B3A66","#D3BE9B"]'::jsonb, 280, 300, 5.0, 'Draft', 'assets/images/product-kids-set.png')
on conflict (code) do nothing;
