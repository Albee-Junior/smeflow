CREATE TABLE IF NOT EXISTS product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  category_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  sku TEXT NOT NULL,
  barcode TEXT,
  description TEXT NOT NULL DEFAULT '',
  cost_price NUMERIC(16,4) NOT NULL CHECK (cost_price >= 0),
  selling_price NUMERIC(16,4) NOT NULL CHECK (selling_price >= 0),
  available_stock NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (available_stock >= 0),
  low_stock_threshold NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
  unit_of_measure TEXT NOT NULL DEFAULT 'unit',
  image_url TEXT,
  tracks_stock BOOLEAN NOT NULL DEFAULT true,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, sku)
);
CREATE INDEX IF NOT EXISTS products_business_name_idx ON products(business_id, name);
CREATE INDEX IF NOT EXISTS products_business_stock_idx ON products(business_id, available_stock);

CREATE TABLE IF NOT EXISTS stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  type TEXT NOT NULL CHECK (type IN ('initial','purchase','sale','sale_reversal','customer_return','manual_increase','manual_decrease','damaged','stock_correction')),
  quantity_change NUMERIC(16,4) NOT NULL,
  previous_quantity NUMERIC(16,4) NOT NULL,
  new_quantity NUMERIC(16,4) NOT NULL,
  reference TEXT,
  reason TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS stock_movements_business_product_idx ON stock_movements(business_id, product_id, created_at DESC);

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  customer_type TEXT NOT NULL DEFAULT 'Individual',
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customers_business_name_idx ON customers(business_id, name);

CREATE TABLE IF NOT EXISTS suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT,
  email TEXT,
  address TEXT,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS suppliers_business_name_idx ON suppliers(business_id, name);

CREATE TABLE IF NOT EXISTS sales (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id UUID REFERENCES customers(id),
  cashier_id UUID REFERENCES users(id),
  sale_number TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'GHS',
  transaction_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  subtotal NUMERIC(16,4) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total NUMERIC(16,4) NOT NULL CHECK (total >= 0),
  amount_paid NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  outstanding_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (outstanding_amount >= 0),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('Paid','Partially Paid','Unpaid')),
  sale_status TEXT NOT NULL DEFAULT 'Completed' CHECK (sale_status IN ('Draft','Completed','Cancelled','Refunded','Partially Refunded')),
  notes TEXT,
  idempotency_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, sale_number),
  UNIQUE (business_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS sales_business_date_idx ON sales(business_id, transaction_date DESC);
CREATE INDEX IF NOT EXISTS sales_business_status_idx ON sales(business_id, sale_status);

CREATE TABLE IF NOT EXISTS sale_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id),
  historical_name TEXT NOT NULL,
  historical_sku TEXT,
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  unit_selling_price NUMERIC(16,4) NOT NULL CHECK (unit_selling_price >= 0),
  unit_cost_snapshot NUMERIC(16,4) NOT NULL CHECK (unit_cost_snapshot >= 0),
  discount_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total NUMERIC(16,4) NOT NULL CHECK (line_total >= 0),
  UNIQUE (sale_id, product_id)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sale_id UUID REFERENCES sales(id) ON DELETE CASCADE,
  invoice_id UUID,
  payment_type TEXT NOT NULL CHECK (payment_type IN ('Sale','Invoice','Expense','Refund')),
  amount NUMERIC(16,4) NOT NULL CHECK (amount > 0),
  method TEXT NOT NULL CHECK (method IN ('Cash','Mobile Money','Bank Transfer','Other')),
  reference TEXT,
  payment_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS payments_business_date_idx ON payments(business_id, payment_date DESC);

CREATE TABLE IF NOT EXISTS refund_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  sale_item_id UUID NOT NULL REFERENCES sale_items(id) ON DELETE RESTRICT,
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  amount NUMERIC(16,4) NOT NULL CHECK (amount >= 0),
  restock BOOLEAN NOT NULL DEFAULT true,
  reason TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS expense_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, name)
);

CREATE TABLE IF NOT EXISTS expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  supplier_id UUID REFERENCES suppliers(id),
  category_id UUID REFERENCES expense_categories(id),
  title TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(16,4) NOT NULL CHECK (amount >= 0),
  amount_paid NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  currency TEXT NOT NULL DEFAULT 'GHS',
  payment_method TEXT CHECK (payment_method IN ('Cash','Mobile Money','Bank Transfer','Other')),
  payment_status TEXT NOT NULL DEFAULT 'Unpaid' CHECK (payment_status IN ('Paid','Partially Paid','Unpaid')),
  expense_date DATE NOT NULL,
  reference_number TEXT,
  notes TEXT,
  attachment_url TEXT,
  archived BOOLEAN NOT NULL DEFAULT false,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES customers(id),
  invoice_number TEXT NOT NULL,
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  currency TEXT NOT NULL DEFAULT 'GHS',
  subtotal NUMERIC(16,4) NOT NULL CHECK (subtotal >= 0),
  discount_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total NUMERIC(16,4) NOT NULL CHECK (total >= 0),
  amount_paid NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  outstanding_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (outstanding_amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('Draft','Sent','Partially Paid','Paid','Overdue','Cancelled')),
  notes TEXT,
  payment_terms TEXT,
  reference_number TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (business_id, invoice_number)
);

CREATE TABLE IF NOT EXISTS invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id),
  description TEXT NOT NULL,
  quantity NUMERIC(16,4) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(16,4) NOT NULL CHECK (unit_price >= 0),
  discount_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_amount NUMERIC(16,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  line_total NUMERIC(16,4) NOT NULL CHECK (line_total >= 0)
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_invoice_fk') THEN
    ALTER TABLE payments ADD CONSTRAINT payments_invoice_fk FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE;
  END IF;
END;
$$;
