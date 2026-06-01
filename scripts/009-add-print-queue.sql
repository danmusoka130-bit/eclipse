-- Migration: Add print_queue for centralized printing
CREATE TABLE IF NOT EXISTS print_queue (
    id SERIAL PRIMARY KEY,
    job_type VARCHAR(50) NOT NULL, -- 'kitchen', 'order', 'receipt'
    content TEXT NOT NULL,         -- HTML or raw text content
    printer_name VARCHAR(100),    -- Optional: specific printer target
    status VARCHAR(20) DEFAULT 'pending', -- 'pending', 'processing', 'completed', 'failed'
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP WITH TIME ZONE,
    error_message TEXT,
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE
);

CREATE INDEX idx_print_queue_status ON print_queue(status);
