import * as fs from 'node:fs';
import * as path from 'node:path';
import pg from 'pg';
import type { PosDatabaseSchema } from './database.types.ts';

const { Pool } = pg;
export type PgPool = InstanceType<typeof Pool>;

export function getPostgresConnectionString(): string | null {
  const raw =
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.SUPABASE_DB_URL ||
    '';
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

export function createPostgresPool(connectionString: string): PgPool {
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1') ||
    connectionString.includes('sslmode=disable');

  let normalizedUrl = connectionString;
  try {
    const parsed = new URL(connectionString);
    if (!isLocal) {
      parsed.searchParams.delete('sslmode');
    }
    parsed.searchParams.delete('pgbouncer');
    normalizedUrl = parsed.toString();
  } catch {
    // keep raw connectionString if URL parsing fails
  }

  return new Pool({
    connectionString: normalizedUrl,
    max: process.env.VERCEL ? 3 : 10,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
    ssl: isLocal ? false : { rejectUnauthorized: false },
  });
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(String(val));
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

function toNullableIso(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) return val.toISOString();
  const parsed = new Date(String(val));
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function toDateOnly(val: unknown): string {
  if (!val) return new Date().toISOString().slice(0, 10);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  return String(val).slice(0, 10);
}

const FALLBACK_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(64) NOT NULL UNIQUE,
  description TEXT,
  permissions TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  pin VARCHAR(255) NOT NULL,
  role_id INTEGER NOT NULL REFERENCES roles(id) ON DELETE RESTRICT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  slug VARCHAR(120) NOT NULL UNIQUE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  sku VARCHAR(64) NOT NULL UNIQUE,
  barcode VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(180) NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  cost_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sell_price NUMERIC(14, 2) NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  min_stock INTEGER NOT NULL DEFAULT 5,
  unit VARCHAR(32) NOT NULL DEFAULT 'pcs',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON products(barcode);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
CREATE TABLE IF NOT EXISTS cashier_shifts (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  opening_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
  closing_cash NUMERIC(14, 2),
  expected_cash NUMERIC(14, 2),
  status VARCHAR(16) NOT NULL CHECK (status IN ('OPEN', 'CLOSED')) DEFAULT 'OPEN',
  notes TEXT
);
CREATE TABLE IF NOT EXISTS sales (
  id SERIAL PRIMARY KEY,
  invoice_number VARCHAR(64) NOT NULL UNIQUE,
  shift_id INTEGER REFERENCES cashier_shifts(id) ON DELETE SET NULL,
  cashier_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
  discount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  tax NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  total_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
  gross_profit NUMERIC(14, 2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(24) NOT NULL CHECK (payment_method IN ('CASH', 'QRIS', 'TRANSFER', 'DEBIT')),
  amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0,
  change_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL CHECK (status IN ('COMPLETED', 'VOID')) DEFAULT 'COMPLETED',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_invoice ON sales(invoice_number);
CREATE TABLE IF NOT EXISTS sale_items (
  id SERIAL PRIMARY KEY,
  sale_id INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  product_name VARCHAR(180) NOT NULL,
  barcode VARCHAR(64) NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(14, 2) NOT NULL,
  unit_cost NUMERIC(14, 2) NOT NULL,
  subtotal NUMERIC(14, 2) NOT NULL,
  profit NUMERIC(14, 2) NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_ins (
  id SERIAL PRIMARY KEY,
  reference_no VARCHAR(64) NOT NULL UNIQUE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  cost_price NUMERIC(14, 2) NOT NULL,
  supplier_name VARCHAR(160) NOT NULL,
  notes TEXT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS product_returns (
  id SERIAL PRIMARY KEY,
  return_no VARCHAR(64) NOT NULL UNIQUE,
  sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  refund_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  return_type VARCHAR(24) NOT NULL CHECK (return_type IN ('CUSTOMER_RETURN', 'SUPPLIER_RETURN')),
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY,
  title VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  notes TEXT,
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1,
  store_name VARCHAR(160) NOT NULL DEFAULT 'IR Beauty Store',
  store_address TEXT NOT NULL DEFAULT '',
  store_phone VARCHAR(40) NOT NULL DEFAULT '',
  tax_rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
  receipt_footer TEXT NOT NULL DEFAULT 'Terima kasih telah berbelanja!',
  currency VARCHAR(10) NOT NULL DEFAULT 'IDR',
  invoice_prefix VARCHAR(16) NOT NULL DEFAULT 'INV',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function ensurePostgresSchema(pool: PgPool): Promise<void> {
  const schemaPath = path.resolve(process.cwd(), 'database', 'postgres-schema.sql');
  const ddl = fs.existsSync(schemaPath)
    ? fs.readFileSync(schemaPath, 'utf-8')
    : FALLBACK_SCHEMA_SQL;
  await pool.query(ddl);
  // Ensure users.pin can store scrypt hashes even if table was created earlier with VARCHAR(16)
  await pool.query(`ALTER TABLE users ALTER COLUMN pin TYPE VARCHAR(255);`).catch(() => undefined);
}

export async function loadAllFromPostgres(pool: PgPool): Promise<PosDatabaseSchema | null> {
  const [
    rolesRes,
    usersRes,
    categoriesRes,
    productsRes,
    shiftsRes,
    salesRes,
    saleItemsRes,
    stockInsRes,
    returnsRes,
    expensesRes,
    settingsRes,
  ] = await Promise.all([
    pool.query('SELECT * FROM roles ORDER BY id ASC'),
    pool.query('SELECT * FROM users ORDER BY id ASC'),
    pool.query('SELECT * FROM categories ORDER BY id ASC'),
    pool.query('SELECT * FROM products ORDER BY id ASC'),
    pool.query('SELECT * FROM cashier_shifts ORDER BY id ASC'),
    pool.query('SELECT * FROM sales ORDER BY id ASC'),
    pool.query('SELECT * FROM sale_items ORDER BY id ASC'),
    pool.query('SELECT * FROM stock_ins ORDER BY id ASC'),
    pool.query('SELECT * FROM product_returns ORDER BY id ASC'),
    pool.query('SELECT * FROM expenses ORDER BY id ASC'),
    pool.query('SELECT * FROM store_settings WHERE id = 1'),
  ]);

  if (rolesRes.rows.length === 0 && usersRes.rows.length === 0) {
    return null;
  }

  const maxId = (rows: Array<{ id: unknown }>) =>
    rows.reduce((max, r) => Math.max(max, Number(r.id) || 0), 0);

  const sRow = settingsRes.rows[0];

  return {
    sequences: {
      roles: maxId(rolesRes.rows),
      users: maxId(usersRes.rows),
      categories: maxId(categoriesRes.rows),
      products: maxId(productsRes.rows),
      shifts: maxId(shiftsRes.rows),
      sales: maxId(salesRes.rows),
      saleItems: maxId(saleItemsRes.rows),
      stockIns: maxId(stockInsRes.rows),
      returns: maxId(returnsRes.rows),
      expenses: maxId(expensesRes.rows),
    },
    roles: rolesRes.rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      description: String(r.description || ''),
      permissions: Array.isArray(r.permissions) ? r.permissions.map(String) : [],
      createdAt: toIso(r.created_at),
    })),
    users: usersRes.rows.map((u) => ({
      id: Number(u.id),
      name: String(u.name),
      email: String(u.email),
      pin: String(u.pin),
      roleId: Number(u.role_id),
      isActive: Boolean(u.is_active),
      createdAt: toIso(u.created_at),
    })),
    categories: categoriesRes.rows.map((c) => ({
      id: Number(c.id),
      name: String(c.name),
      slug: String(c.slug),
      description: String(c.description || ''),
      createdAt: toIso(c.created_at),
    })),
    products: productsRes.rows.map((p) => ({
      id: Number(p.id),
      sku: String(p.sku),
      barcode: String(p.barcode),
      name: String(p.name),
      categoryId: Number(p.category_id),
      costPrice: Number(p.cost_price),
      sellPrice: Number(p.sell_price),
      stock: Number(p.stock),
      minStock: Number(p.min_stock),
      unit: String(p.unit),
      isActive: Boolean(p.is_active),
      createdAt: toIso(p.created_at),
      updatedAt: toIso(p.updated_at),
    })),
    shifts: shiftsRes.rows.map((s) => ({
      id: Number(s.id),
      userId: Number(s.user_id),
      openedAt: toIso(s.opened_at),
      closedAt: toNullableIso(s.closed_at),
      openingCash: Number(s.opening_cash),
      closingCash: s.closing_cash === null ? null : Number(s.closing_cash),
      expectedCash: s.expected_cash === null ? null : Number(s.expected_cash),
      status: s.status === 'CLOSED' ? 'CLOSED' : 'OPEN',
      notes: String(s.notes || ''),
    })),
    sales: salesRes.rows.map((s) => ({
      id: Number(s.id),
      invoiceNumber: String(s.invoice_number),
      shiftId: s.shift_id === null ? null : Number(s.shift_id),
      cashierId: Number(s.cashier_id),
      subtotal: Number(s.subtotal),
      discount: Number(s.discount),
      tax: Number(s.tax),
      totalAmount: Number(s.total_amount),
      totalCost: Number(s.total_cost),
      grossProfit: Number(s.gross_profit),
      paymentMethod: s.payment_method,
      amountPaid: Number(s.amount_paid),
      changeAmount: Number(s.change_amount),
      status: s.status === 'VOID' ? 'VOID' : 'COMPLETED',
      notes: String(s.notes || ''),
      createdAt: toIso(s.created_at),
    })),
    saleItems: saleItemsRes.rows.map((i) => ({
      id: Number(i.id),
      saleId: Number(i.sale_id),
      productId: Number(i.product_id),
      productName: String(i.product_name),
      barcode: String(i.barcode),
      quantity: Number(i.quantity),
      unitPrice: Number(i.unit_price),
      unitCost: Number(i.unit_cost),
      subtotal: Number(i.subtotal),
      profit: Number(i.profit),
    })),
    stockIns: stockInsRes.rows.map((si) => ({
      id: Number(si.id),
      referenceNo: String(si.reference_no),
      productId: Number(si.product_id),
      quantity: Number(si.quantity),
      costPrice: Number(si.cost_price),
      supplierName: String(si.supplier_name),
      notes: String(si.notes || ''),
      userId: Number(si.user_id),
      createdAt: toIso(si.created_at),
    })),
    returns: returnsRes.rows.map((r) => ({
      id: Number(r.id),
      returnNo: String(r.return_no),
      saleId: r.sale_id === null ? null : Number(r.sale_id),
      productId: Number(r.product_id),
      quantity: Number(r.quantity),
      refundAmount: Number(r.refund_amount),
      reason: String(r.reason),
      returnType: r.return_type === 'SUPPLIER_RETURN' ? 'SUPPLIER_RETURN' : 'CUSTOMER_RETURN',
      userId: Number(r.user_id),
      createdAt: toIso(r.created_at),
    })),
    expenses: expensesRes.rows.map((e) => ({
      id: Number(e.id),
      title: String(e.title),
      category: String(e.category),
      amount: Number(e.amount),
      notes: String(e.notes || ''),
      expenseDate: toDateOnly(e.expense_date),
      userId: Number(e.user_id),
      createdAt: toIso(e.created_at),
    })),
    settings: sRow
      ? {
          storeName: String(sRow.store_name),
          storeAddress: String(sRow.store_address || ''),
          storePhone: String(sRow.store_phone || ''),
          taxRatePercent: Number(sRow.tax_rate_percent),
          receiptFooter: String(sRow.receipt_footer || ''),
          currency: String(sRow.currency || 'IDR'),
          invoicePrefix: String(sRow.invoice_prefix || 'INV'),
          updatedAt: toIso(sRow.updated_at),
        }
      : {
          storeName: 'IR Beauty Store',
          storeAddress: ' Hertasning Baru, Jl. Tun Abdul Razak, Paccinongang, Kec. Somba Opu, Kabupaten Gowa, Sulawesi Selatan',
          storePhone: '087765417691',
          taxRatePercent: 0,
          receiptFooter: 'Terima kasih telah berbelanja!',
          currency: 'IDR',
          invoicePrefix: 'INV',
          updatedAt: new Date().toISOString(),
        },
  };
}

export async function saveAllToPostgres(pool: PgPool, state: PosDatabaseSchema): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Delete child rows first if removed from state
    const idsOf = <T extends { id: number }>(arr: T[]) => arr.map((x) => x.id);

    await client.query(`DELETE FROM sale_items WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.saleItems)]);
    await client.query(`DELETE FROM product_returns WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.returns)]);
    await client.query(`DELETE FROM stock_ins WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.stockIns)]);
    await client.query(`DELETE FROM expenses WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.expenses)]);
    await client.query(`DELETE FROM sales WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.sales)]);
    await client.query(`DELETE FROM cashier_shifts WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.shifts)]);
    await client.query(`DELETE FROM products WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.products)]);
    await client.query(`DELETE FROM categories WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.categories)]);
    await client.query(`DELETE FROM users WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.users)]);
    await client.query(`DELETE FROM roles WHERE NOT (id = ANY($1::int[]))`, [idsOf(state.roles)]);

    // Upsert parent-to-child order
    for (const r of state.roles) {
      await client.query(
        `INSERT INTO roles (id, name, description, permissions, created_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, permissions = EXCLUDED.permissions`,
        [r.id, r.name, r.description, r.permissions, r.createdAt],
      );
    }

    for (const u of state.users) {
      await client.query(
        `INSERT INTO users (id, name, email, pin, role_id, is_active, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email, pin = EXCLUDED.pin, role_id = EXCLUDED.role_id, is_active = EXCLUDED.is_active`,
        [u.id, u.name, u.email, u.pin, u.roleId, u.isActive, u.createdAt],
      );
    }

    for (const c of state.categories) {
      await client.query(
        `INSERT INTO categories (id, name, slug, description, created_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, slug = EXCLUDED.slug, description = EXCLUDED.description`,
        [c.id, c.name, c.slug, c.description, c.createdAt],
      );
    }

    for (const p of state.products) {
      await client.query(
        `INSERT INTO products (id, sku, barcode, name, category_id, cost_price, sell_price, stock, min_stock, unit, is_active, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO UPDATE SET sku = EXCLUDED.sku, barcode = EXCLUDED.barcode, name = EXCLUDED.name, category_id = EXCLUDED.category_id, cost_price = EXCLUDED.cost_price, sell_price = EXCLUDED.sell_price, stock = EXCLUDED.stock, min_stock = EXCLUDED.min_stock, unit = EXCLUDED.unit, is_active = EXCLUDED.is_active, updated_at = EXCLUDED.updated_at`,
        [
          p.id,
          p.sku,
          p.barcode,
          p.name,
          p.categoryId,
          p.costPrice,
          p.sellPrice,
          p.stock,
          p.minStock,
          p.unit,
          p.isActive,
          p.createdAt,
          p.updatedAt,
        ],
      );
    }

    for (const s of state.shifts) {
      await client.query(
        `INSERT INTO cashier_shifts (id, user_id, opened_at, closed_at, opening_cash, closing_cash, expected_cash, status, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, closed_at = EXCLUDED.closed_at, opening_cash = EXCLUDED.opening_cash, closing_cash = EXCLUDED.closing_cash, expected_cash = EXCLUDED.expected_cash, status = EXCLUDED.status, notes = EXCLUDED.notes`,
        [s.id, s.userId, s.openedAt, s.closedAt, s.openingCash, s.closingCash, s.expectedCash, s.status, s.notes],
      );
    }

    for (const s of state.sales) {
      await client.query(
        `INSERT INTO sales (id, invoice_number, shift_id, cashier_id, subtotal, discount, tax, total_amount, total_cost, gross_profit, payment_method, amount_paid, change_amount, status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
         ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, notes = EXCLUDED.notes`,
        [
          s.id,
          s.invoiceNumber,
          s.shiftId,
          s.cashierId,
          s.subtotal,
          s.discount,
          s.tax,
          s.totalAmount,
          s.totalCost,
          s.grossProfit,
          s.paymentMethod,
          s.amountPaid,
          s.changeAmount,
          s.status,
          s.notes,
          s.createdAt,
        ],
      );
    }

    for (const i of state.saleItems) {
      await client.query(
        `INSERT INTO sale_items (id, sale_id, product_id, product_name, barcode, quantity, unit_price, unit_cost, subtotal, profit)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [i.id, i.saleId, i.productId, i.productName, i.barcode, i.quantity, i.unitPrice, i.unitCost, i.subtotal, i.profit],
      );
    }

    for (const si of state.stockIns) {
      await client.query(
        `INSERT INTO stock_ins (id, reference_no, product_id, quantity, cost_price, supplier_name, notes, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (id) DO NOTHING`,
        [si.id, si.referenceNo, si.productId, si.quantity, si.costPrice, si.supplierName, si.notes, si.userId, si.createdAt],
      );
    }

    for (const r of state.returns) {
      await client.query(
        `INSERT INTO product_returns (id, return_no, sale_id, product_id, quantity, refund_amount, reason, return_type, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         ON CONFLICT (id) DO NOTHING`,
        [r.id, r.returnNo, r.saleId, r.productId, r.quantity, r.refundAmount, r.reason, r.returnType, r.userId, r.createdAt],
      );
    }

    for (const e of state.expenses) {
      await client.query(
        `INSERT INTO expenses (id, title, category, amount, notes, expense_date, user_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, category = EXCLUDED.category, amount = EXCLUDED.amount, notes = EXCLUDED.notes, expense_date = EXCLUDED.expense_date`,
        [e.id, e.title, e.category, e.amount, e.notes, e.expenseDate, e.userId, e.createdAt],
      );
    }

    const st = state.settings;
    await client.query(
      `INSERT INTO store_settings (id, store_name, store_address, store_phone, tax_rate_percent, receipt_footer, currency, invoice_prefix, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET store_name = EXCLUDED.store_name, store_address = EXCLUDED.store_address, store_phone = EXCLUDED.store_phone, tax_rate_percent = EXCLUDED.tax_rate_percent, receipt_footer = EXCLUDED.receipt_footer, currency = EXCLUDED.currency, invoice_prefix = EXCLUDED.invoice_prefix, updated_at = EXCLUDED.updated_at`,
      [st.storeName, st.storeAddress, st.storePhone, st.taxRatePercent, st.receiptFooter, st.currency, st.invoicePrefix, st.updatedAt],
    );

    // Sync SERIAL sequences
    const seqTables = [
      ['roles', state.sequences.roles],
      ['users', state.sequences.users],
      ['categories', state.sequences.categories],
      ['products', state.sequences.products],
      ['cashier_shifts', state.sequences.shifts],
      ['sales', state.sequences.sales],
      ['sale_items', state.sequences.saleItems],
      ['stock_ins', state.sequences.stockIns],
      ['product_returns', state.sequences.returns],
      ['expenses', state.sequences.expenses],
    ] as const;

    for (const [table, val] of seqTables) {
      const nextVal = Math.max(1, val);
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), $2, $3)`,
        [table, nextVal, val > 0],
      );
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
