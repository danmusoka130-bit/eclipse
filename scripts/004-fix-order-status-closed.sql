-- Migration: Fix order statuses and missing columns
-- This fixes constraints that were missing 'closed' and 'credit' statuses

-- ============================================
-- FIX ORDER STATUS CONSTRAINT
-- ============================================
-- Drop the existing constraint and recreate with 'closed' and 'credit' included
ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;

ALTER TABLE orders ADD CONSTRAINT orders_status_check 
  CHECK (status IN ('received', 'preparing', 'ready', 'delivered', 'cancelled', 'closed', 'credit'));

-- ============================================
-- ADD MISSING COLUMNS TO ORDERS
-- ============================================
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount DECIMAL(12, 2) DEFAULT 0;

-- ============================================
-- ADD CREDIT_REFERENCE TO CREDITS TABLE
-- ============================================
ALTER TABLE credits ADD COLUMN IF NOT EXISTS credit_reference VARCHAR(50);

-- ============================================
-- FIX CREDIT_PAYMENTS TABLE (add missing columns)
-- ============================================
ALTER TABLE credit_payments ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(50);
ALTER TABLE credit_payments ADD COLUMN IF NOT EXISTS received_by UUID REFERENCES users(id);

-- ============================================
-- FIX POS_STOCK COLUMN NAME (quantity_units vs quantity)
-- ============================================
-- Some code uses 'quantity' and some uses 'quantity_units', ensure both work
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'pos_stock' AND column_name = 'quantity') THEN
    ALTER TABLE pos_stock ADD COLUMN quantity INTEGER DEFAULT 0;
  END IF;
END $$;

-- Sync values if both columns exist
UPDATE pos_stock SET quantity = quantity_units WHERE quantity IS NULL OR quantity = 0;
UPDATE pos_stock SET quantity_units = quantity WHERE quantity_units IS NULL OR quantity_units = 0;
