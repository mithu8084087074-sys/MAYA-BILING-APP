export interface User {
  id: string;
  name: string;
  email: string;
  mobile: string;
  auth_provider: string;
  role: 'user' | 'owner';
  status: 'active' | 'inactive';
  plan_id: string;
  plan_name?: string;
  plan_expiry: string | null;
  business_name?: string;
  created_at: string;
  last_login: string | null;
}

export interface Business {
  id: string;
  user_id: string;
  business_name: string;
  business_mobile: string;
  business_email: string;
  gst_number: string;
  gst_status: 'GST Registered' | 'Non-GST';
  address: string;
  village_city: string;
  district: string;
  state: string;
  pin_code: string;
  logo_data: string | null;
  status: 'active' | 'inactive';
  owner_name?: string;
  invoice_count?: number;
  total_sales?: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  business_id: string;
  business_name?: string;
  name: string;
  purchase_price: number;
  selling_price: number;
  category: string;
  gst_rate: number;
  unit: string;
  stock_qty: number;
  created_at: string;
  updated_at: string;
}

export interface Customer {
  id: string;
  business_id: string;
  business_name?: string;
  name: string;
  mobile: string;
  address: string;
  email: string;
  invoice_count?: number;
  total_billed?: number;
  total_paid?: number;
  pending_balance?: number;
  created_at: string;
  updated_at: string;
}

export interface InvoiceItem {
  id?: string;
  invoice_id?: string;
  product_id?: string | null;
  product_name: string;
  quantity: number;
  price: number;
  discount: number;
  gst_rate: number;
  total: number;
}

export interface Invoice {
  id: string;
  business_id: string;
  business_name?: string;
  customer_id: string | null;
  invoice_number: string;
  invoice_date: string;
  customer_name: string;
  customer_mobile: string;
  customer_address: string;
  subtotal: number;
  discount: number;
  gst_rate: number;
  gst_amount: number;
  grand_total: number;
  paid_amount: number;
  balance_amount: number;
  payment_method: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  payment_status: 'Paid' | 'Unpaid' | 'Partially Paid';
  notes: string;
  pdf_saved: number;
  created_at: string;
}

export interface Payment {
  id: string;
  business_id: string;
  invoice_id: string;
  invoice_number?: string;
  customer_name?: string;
  grand_total?: number;
  payment_status?: string;
  amount: number;
  payment_method: 'Cash' | 'UPI' | 'Bank Transfer' | 'Other';
  reference_no: string;
  notes: string;
  paid_at: string;
}

export interface Plan {
  id: string;
  name: string;
  price: number;
  duration_days: number;
  duration_label: string;
  max_products: number;
  features: string[];
  is_popular: boolean;
  is_active: boolean;
  sort_order: number;
}

export interface Subscription {
  id: string;
  user_id: string;
  business_id: string | null;
  user_name?: string;
  business_name?: string;
  email?: string;
  plan_id: string;
  plan_name: string;
  price: number;
  status: string;
  starts_at: string;
  expires_at: string | null;
  updated_at: string;
}

export interface UpgradeRequest {
  id: string;
  user_id: string;
  business_id: string | null;
  user_name: string;
  business_name: string;
  plan_id: string;
  plan_name: string;
  amount: number;
  transaction_ref: string;
  screenshot_data: string | null;
  status: 'pending' | 'approved' | 'rejected';
  admin_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface QrSettings {
  id: string;
  qr_image_data: string | null;
  upi_id: string;
  payment_instructions: string;
  plan_price_label: string;
  is_active: number | boolean;
  updated_at: string;
}

export interface OwnerSettings {
  id: string;
  app_name: string;
  app_tagline: string;
  app_logo_data: string | null;
  primary_color: string;
  theme_mode: 'light' | 'dark';
  pdf_footer: string;
  pdf_template: 'classic-blue' | 'minimal-slate' | 'emerald-pro';
  invoice_prefix: string;
  show_gst_label: number | boolean;
  show_watermark: number | boolean;
  terms_text: string;
  updated_at: string;
}

export interface SignatureRecord {
  id?: string;
  business_id?: string | null;
  owner_global?: number;
  signature_data: string | null;
  label: string;
  is_enabled: number | boolean;
  updated_at?: string;
}

export interface ActivityLog {
  id: string;
  actor_type: string;
  actor_id: string;
  actor_name: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export type AppView =
  | 'dashboard'
  | 'new-bill'
  | 'products'
  | 'customers'
  | 'invoices'
  | 'payments'
  | 'reports'
  | 'settings'
  | 'upgrade';

export type OwnerSection =
  | 'dashboard'
  | 'users'
  | 'businesses'
  | 'products'
  | 'customers'
  | 'invoices'
  | 'pdf-settings'
  | 'signature'
  | 'upgrades'
  | 'qr'
  | 'subscriptions'
  | 'app-settings'
  | 'reports'
  | 'backup'
  | 'logs';
