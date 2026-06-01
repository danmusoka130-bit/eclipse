-- Migration: Add pin_code to users for waiter login
ALTER TABLE users ADD COLUMN IF NOT EXISTS pin_code VARCHAR(10);
