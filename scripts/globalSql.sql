-- WARNING: This schema is for context only and is not meant to be run.
-- Table order and constraints may not be valid for execution.

CREATE TABLE public.accounting_entries (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  entry_date date NOT NULL DEFAULT CURRENT_DATE,
  reference character varying,
  description text NOT NULL,
  entry_type character varying NOT NULL CHECK (entry_type::text = ANY (ARRAY['revenue'::character varying, 'expense'::character varying, 'supply'::character varying, 'withdrawal'::character varying, 'adjustment'::character varying]::text[])),
  debit numeric DEFAULT 0,
  credit numeric DEFAULT 0,
  point_of_sale_id uuid,
  related_id uuid,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT accounting_entries_pkey PRIMARY KEY (id),
  CONSTRAINT accounting_entries_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT accounting_entries_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.cash_sessions (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  point_of_sale_id uuid,
  opened_by uuid,
  closed_by uuid,
  opening_amount numeric DEFAULT 0,
  closing_amount numeric,
  total_sales numeric DEFAULT 0,
  total_cash numeric DEFAULT 0,
  total_mobile numeric DEFAULT 0,
  total_card numeric DEFAULT 0,
  status character varying DEFAULT 'open'::character varying CHECK (status::text = ANY (ARRAY['open'::character varying, 'closed'::character varying]::text[])),
  opened_at timestamp with time zone DEFAULT now(),
  closed_at timestamp with time zone,
  CONSTRAINT cash_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT cash_sessions_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT cash_sessions_opened_by_fkey FOREIGN KEY (opened_by) REFERENCES public.users(id),
  CONSTRAINT cash_sessions_closed_by_fkey FOREIGN KEY (closed_by) REFERENCES public.users(id)
);
CREATE TABLE public.cash_withdrawals (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  reference character varying NOT NULL UNIQUE,
  cash_session_id uuid,
  point_of_sale_id uuid,
  amount numeric NOT NULL,
  reason text NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT cash_withdrawals_pkey PRIMARY KEY (id),
  CONSTRAINT cash_withdrawals_cash_session_id_fkey FOREIGN KEY (cash_session_id) REFERENCES public.cash_sessions(id),
  CONSTRAINT cash_withdrawals_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT cash_withdrawals_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.commissions (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_item_id uuid,
  category_id uuid,
  amount numeric NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT commissions_pkey PRIMARY KEY (id),
  CONSTRAINT commissions_order_item_id_fkey FOREIGN KEY (order_item_id) REFERENCES public.order_items(id),
  CONSTRAINT commissions_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.menu_categories(id)
);
CREATE TABLE public.credit_payments (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  credit_id uuid,
  amount numeric NOT NULL,
  payment_method character varying NOT NULL CHECK (payment_method::text = ANY (ARRAY['cash'::character varying, 'mobile_money'::character varying, 'card'::character varying]::text[])),
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  payment_reference character varying,
  received_by uuid,
  CONSTRAINT credit_payments_pkey PRIMARY KEY (id),
  CONSTRAINT credit_payments_credit_id_fkey FOREIGN KEY (credit_id) REFERENCES public.credits(id),
  CONSTRAINT credit_payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id),
  CONSTRAINT credit_payments_received_by_fkey FOREIGN KEY (received_by) REFERENCES public.users(id)
);
CREATE TABLE public.credits (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid,
  credit_reference character varying,
  client_name character varying NOT NULL,
  client_phone character varying,
  total_amount numeric NOT NULL,
  paid_amount numeric DEFAULT 0,
  remaining_amount numeric NOT NULL,
  status character varying DEFAULT 'pending'::character varying CHECK (status::text = ANY (ARRAY['pending'::character varying, 'partial'::character varying, 'paid'::character varying]::text[])),
  due_date date,
  notes text,
  point_of_sale_id uuid,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT credits_pkey PRIMARY KEY (id),
  CONSTRAINT credits_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT credits_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT credits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.expenses (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  point_of_sale_id uuid,
  category character varying NOT NULL,
  description text,
  amount numeric NOT NULL,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT expenses_pkey PRIMARY KEY (id),
  CONSTRAINT expenses_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT expenses_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.menu_categories (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  name character varying NOT NULL,
  description text,
  sort_order integer DEFAULT 0,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  commission_amount numeric DEFAULT 0,
  CONSTRAINT menu_categories_pkey PRIMARY KEY (id)
);
CREATE TABLE public.menu_item_options (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  menu_item_id uuid,
  name character varying NOT NULL,
  price_extra numeric DEFAULT 0,
  is_active boolean DEFAULT true,
  CONSTRAINT menu_item_options_pkey PRIMARY KEY (id),
  CONSTRAINT menu_item_options_menu_item_id_fkey FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id)
);
CREATE TABLE public.menu_items (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  category_id uuid,
  product_id uuid,
  name character varying NOT NULL,
  description text,
  price numeric NOT NULL,
  image_url text,
  is_available boolean DEFAULT true,
  point_of_sale_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  requires_kitchen_order boolean DEFAULT false,
  CONSTRAINT menu_items_pkey PRIMARY KEY (id),
  CONSTRAINT menu_items_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.menu_categories(id),
  CONSTRAINT menu_items_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT menu_items_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id)
);
CREATE TABLE public.notifications (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  point_of_sale_id uuid,
  type character varying NOT NULL,
  title character varying NOT NULL,
  message text,
  is_read boolean DEFAULT false,
  related_order_id uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT notifications_related_order_id_fkey FOREIGN KEY (related_order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.order_items (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid,
  menu_item_id uuid,
  item_name character varying NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  unit_price numeric NOT NULL,
  options_json jsonb DEFAULT '[]'::jsonb,
  options_total numeric DEFAULT 0,
  total numeric NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT order_items_pkey PRIMARY KEY (id),
  CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT order_items_menu_item_id_fkey FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id)
);
CREATE TABLE public.orders (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_number character varying NOT NULL UNIQUE,
  point_of_sale_id uuid,
  table_id uuid,
  status character varying DEFAULT 'received'::character varying CHECK (status::text = ANY (ARRAY['received'::character varying, 'preparing'::character varying, 'ready'::character varying, 'delivered'::character varying, 'cancelled'::character varying, 'closed'::character varying, 'credit'::character varying]::text[])),
  order_type character varying DEFAULT 'dine_in'::character varying CHECK (order_type::text = ANY (ARRAY['dine_in'::character varying, 'takeaway'::character varying, 'qr_order'::character varying]::text[])),
  subtotal numeric DEFAULT 0,
  tax_amount numeric DEFAULT 0,
  total numeric DEFAULT 0,
  notes text,
  client_name character varying,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  waiter_id uuid,
  discount_amount numeric DEFAULT 0,
  discount_percentage numeric DEFAULT 0,
  is_credit_sale boolean DEFAULT false,
  cancel_reason text,
  discount numeric DEFAULT 0,
  cash_session_id uuid,
  privileged_client_id uuid,
  CONSTRAINT orders_pkey PRIMARY KEY (id),
  CONSTRAINT orders_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT orders_table_id_fkey FOREIGN KEY (table_id) REFERENCES public.restaurant_tables(id),
  CONSTRAINT orders_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id),
  CONSTRAINT orders_waiter_id_fkey FOREIGN KEY (waiter_id) REFERENCES public.users(id),
  CONSTRAINT orders_cash_session_id_fkey FOREIGN KEY (cash_session_id) REFERENCES public.cash_sessions(id),
  CONSTRAINT orders_privileged_client_id_fkey FOREIGN KEY (privileged_client_id) REFERENCES public.privileged_clients(id)
);
CREATE TABLE public.payments (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  order_id uuid,
  invoice_number character varying NOT NULL UNIQUE,
  payment_method character varying NOT NULL CHECK (payment_method::text = ANY (ARRAY['cash'::character varying, 'mobile_money'::character varying, 'mixed'::character varying, 'card'::character varying]::text[])),
  amount_cash numeric DEFAULT 0,
  amount_mobile numeric DEFAULT 0,
  amount_card numeric DEFAULT 0,
  total_paid numeric NOT NULL,
  change_amount numeric DEFAULT 0,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  waiter_id uuid,
  CONSTRAINT payments_pkey PRIMARY KEY (id),
  CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id),
  CONSTRAINT payments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id),
  CONSTRAINT payments_waiter_id_fkey FOREIGN KEY (waiter_id) REFERENCES public.users(id)
);
CREATE TABLE public.points_of_sale (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  name character varying NOT NULL,
  address text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT points_of_sale_pkey PRIMARY KEY (id)
);
CREATE TABLE public.pos_stock (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  point_of_sale_id uuid,
  product_id uuid,
  quantity_units integer DEFAULT 0,
  updated_at timestamp with time zone DEFAULT now(),
  quantity integer DEFAULT 0,
  CONSTRAINT pos_stock_pkey PRIMARY KEY (id),
  CONSTRAINT pos_stock_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT pos_stock_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id)
);
CREATE TABLE public.print_queue (
  id integer NOT NULL DEFAULT nextval('print_queue_id_seq'::regclass),
  job_type character varying NOT NULL,
  content text NOT NULL,
  printer_name character varying,
  status character varying DEFAULT 'pending'::character varying,
  created_at timestamp with time zone DEFAULT CURRENT_TIMESTAMP,
  processed_at timestamp with time zone,
  error_message text,
  order_id uuid,
  CONSTRAINT print_queue_pkey PRIMARY KEY (id),
  CONSTRAINT print_queue_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id)
);
CREATE TABLE public.privileged_client_prices (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  client_id uuid,
  menu_item_id uuid,
  custom_price numeric NOT NULL,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT privileged_client_prices_pkey PRIMARY KEY (id),
  CONSTRAINT privileged_client_prices_client_id_fkey FOREIGN KEY (client_id) REFERENCES public.privileged_clients(id),
  CONSTRAINT privileged_client_prices_menu_item_id_fkey FOREIGN KEY (menu_item_id) REFERENCES public.menu_items(id)
);
CREATE TABLE public.privileged_clients (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  name character varying NOT NULL,
  phone character varying,
  email character varying,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT privileged_clients_pkey PRIMARY KEY (id)
);
CREATE TABLE public.product_categories (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  name character varying NOT NULL,
  description text,
  created_at timestamp with time zone DEFAULT now(),
  commission_amount numeric DEFAULT 0,
  CONSTRAINT product_categories_pkey PRIMARY KEY (id)
);
CREATE TABLE public.products (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  category_id uuid,
  name character varying NOT NULL,
  storage_unit character varying NOT NULL DEFAULT 'carton'::character varying,
  sale_unit character varying NOT NULL DEFAULT 'plat'::character varying,
  conversion_rate integer NOT NULL DEFAULT 1,
  purchase_price numeric DEFAULT 0,
  sale_price numeric DEFAULT 0,
  low_stock_threshold integer DEFAULT 5,
  image_url text,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT products_pkey PRIMARY KEY (id),
  CONSTRAINT products_category_id_fkey FOREIGN KEY (category_id) REFERENCES public.product_categories(id)
);
CREATE TABLE public.restaurant_tables (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  point_of_sale_id uuid,
  table_number character varying NOT NULL,
  capacity integer DEFAULT 4,
  status character varying DEFAULT 'available'::character varying CHECK (status::text = ANY (ARRAY['available'::character varying, 'occupied'::character varying, 'reserved'::character varying]::text[])),
  qr_code text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT restaurant_tables_pkey PRIMARY KEY (id),
  CONSTRAINT restaurant_tables_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id)
);
CREATE TABLE public.settings (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  key character varying NOT NULL UNIQUE,
  value text NOT NULL,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT settings_pkey PRIMARY KEY (id)
);
CREATE TABLE public.stock_adjustments (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  product_id uuid,
  location_type character varying NOT NULL CHECK (location_type::text = ANY (ARRAY['warehouse'::character varying, 'pos'::character varying]::text[])),
  location_id uuid,
  old_qty integer NOT NULL,
  new_qty integer NOT NULL,
  reason text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT stock_adjustments_pkey PRIMARY KEY (id),
  CONSTRAINT stock_adjustments_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT stock_adjustments_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.stock_exits (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  reference character varying NOT NULL UNIQUE,
  product_id uuid,
  point_of_sale_id uuid,
  quantity_cartons integer NOT NULL,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT stock_exits_pkey PRIMARY KEY (id),
  CONSTRAINT stock_exits_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT stock_exits_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT stock_exits_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.stock_movements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  point_of_sale_id uuid NOT NULL,
  movement_type character varying NOT NULL,
  quantity numeric NOT NULL,
  reference character varying,
  notes text,
  created_by uuid,
  created_at timestamp without time zone DEFAULT now(),
  CONSTRAINT stock_movements_pkey PRIMARY KEY (id),
  CONSTRAINT stock_movements_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT stock_movements_point_of_sale_id_fkey FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id),
  CONSTRAINT stock_movements_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.suppliers (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  name character varying NOT NULL,
  contact character varying,
  phone character varying,
  email character varying,
  address text,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT suppliers_pkey PRIMARY KEY (id)
);
CREATE TABLE public.supply_entries (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  reference character varying NOT NULL UNIQUE,
  supplier_id uuid,
  product_id uuid,
  quantity_cartons integer NOT NULL,
  unit_cost numeric NOT NULL,
  total_cost numeric NOT NULL,
  notes text,
  created_by uuid,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT supply_entries_pkey PRIMARY KEY (id),
  CONSTRAINT supply_entries_supplier_id_fkey FOREIGN KEY (supplier_id) REFERENCES public.suppliers(id),
  CONSTRAINT supply_entries_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id),
  CONSTRAINT supply_entries_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.users(id)
);
CREATE TABLE public.users (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  email character varying NOT NULL UNIQUE,
  password_hash character varying NOT NULL,
  full_name character varying NOT NULL,
  role character varying NOT NULL CHECK (role::text = ANY (ARRAY['super_admin'::character varying, 'manager'::character varying, 'cashier'::character varying, 'waiter'::character varying, 'warehouse'::character varying]::text[])),
  point_of_sale_id uuid,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  pin_code character varying,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT fk_users_pos FOREIGN KEY (point_of_sale_id) REFERENCES public.points_of_sale(id)
);
CREATE TABLE public.warehouse_stock (
  id uuid NOT NULL DEFAULT uuid_generate_v4(),
  product_id uuid UNIQUE,
  theoretical_qty integer DEFAULT 0,
  real_qty integer DEFAULT 0,
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT warehouse_stock_pkey PRIMARY KEY (id),
  CONSTRAINT warehouse_stock_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id)
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS cash_session_id UUID REFERENCES cash_sessions(id);
ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS requires_kitchen_order BOOLEAN DEFAULT false;