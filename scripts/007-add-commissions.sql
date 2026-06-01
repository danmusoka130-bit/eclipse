-- Migration: Add commissions management
-- Run this script to enable sales commissions by category

-- ============================================
-- ADD COMMISSION TO MENU CATEGORIES & WAREHOUSE CATEGORIES
-- ============================================
ALTER TABLE menu_categories ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12, 2) DEFAULT 0;
ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12, 2) DEFAULT 0;

-- ============================================
-- COMMISSIONS TABLE (Track earned commissions)
-- ============================================
CREATE TABLE IF NOT EXISTS commissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_item_id UUID REFERENCES order_items(id) ON DELETE CASCADE,
  category_id UUID REFERENCES menu_categories(id) ON DELETE SET NULL,
  amount DECIMAL(12, 2) NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX IF NOT EXISTS idx_commissions_order_item ON commissions(order_item_id);
CREATE INDEX IF NOT EXISTS idx_commissions_category ON commissions(category_id);
CREATE INDEX IF NOT EXISTS idx_commissions_created ON commissions(created_at);


 ALTER TABLE product_categories ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12, 2) DEFAULT 0