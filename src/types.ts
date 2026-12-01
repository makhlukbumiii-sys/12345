export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  display_order: number;
}

export interface Product {
  id: number;
  category_id: number;
  category_name: string;
  category_slug?: string;
  name: string;
  slug: string;
  description: string;
  price: number;
  discount_percent: number;
  stock: number;
  sold_count: number;
  key_ingredients: string;
  benefits: string;
  suitable_skin_types: string;
  how_to_use: string;
  image_url: string;
  is_featured: number;
  is_new: number;
  avg_rating: number;
  review_count: number;
  created_at: string;
}

export interface Review {
  id: number;
  product_id: number;
  customer_id: number;
  order_id: number;
  rating: number;
  comment: string;
  employee_reply: string;
  customer_name?: string;
  customer_skin_type?: string;
  product_name?: string;
  created_at: string;
}

export interface Customer {
  id: number;
  name: string;
  username: string;
  email: string;
  phone: string;
  skin_type: string;
  is_verified: number;
  segment: string;
  status: string;
  loyalty_points: number;
  created_at: string;
  last_order_at: string | null;
  order_count?: number;
  total_spent?: number;
}

export interface CustomerAddress {
  id: number;
  customer_id: number;
  label: string;
  recipient_name: string;
  phone: string;
  address_line: string;
  city: string;
  postal_code: string;
  is_default: number;
}

export interface CartItem {
  product_id: number;
  quantity: number;
  name: string;
  price: number;
  discount_percent: number;
  stock: number;
  image_url: string;
  category_name: string;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number;
  product_name: string;
  product_image: string;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface Order {
  id: number;
  order_number: string;
  customer_id: number;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_segment?: string;
  address?: Partial<CustomerAddress>;
  subtotal: number;
  discount_amount: number;
  shipping_cost: number;
  total_amount: number;
  voucher_code: string;
  payment_method: string;
  payment_status: string;
  shipping_courier: string;
  tracking_number: string;
  order_status: string;
  notes: string;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  reviewedProductIds?: number[];
}

export interface Promo {
  id: number;
  code: string;
  title: string;
  description: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  min_purchase: number;
  target_segment: string;
  is_active: number;
  valid_until: string;
}

export interface LoyaltyProgram {
  id: number;
  name: string;
  min_points: number;
  discount_perk: string;
  description: string;
  is_active: number;
}

export interface Campaign {
  id: number;
  title: string;
  target_segment: string;
  channel: string;
  message: string;
  promo_code: string;
  sent_count: number;
  status: string;
  created_at: string;
}

export interface CustomerTicket {
  id: number;
  customer_id: number;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  order_number: string;
  type: 'Keluhan' | 'Pertanyaan' | 'Pengembalian Barang';
  subject: string;
  message: string;
  status: 'Terbuka' | 'Diproses' | 'Selesai';
  employee_response: string;
  created_at: string;
  updated_at: string;
}

export interface Employee {
  id: number;
  username: string;
  name: string;
  email: string;
  role: string;
  created_at: string;
}

export type LeadSource = 'INSTAGRAM' | 'WHATSAPP' | 'WEBSITE' | 'PHONE' | 'REFERRAL' | 'OTHER';

export type LeadStatus =
  | 'NEW_MESSAGE'
  | 'INFO_SENT'
  | 'WAITING_APPOINTMENT'
  | 'APPOINTMENT_BOOKED'
  | 'NO_SHOW'
  | 'COMPLETED';

export type AppointmentStatus = 'SCHEDULED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface ClinicTreatment {
  id: number;
  name: string;
  category: string;
  description: string;
  duration_minutes: number;
  base_price: number;
  active: number;
  created_at: string;
}

export interface ClinicLead {
  id: number;
  full_name: string;
  phone: string;
  instagram_username: string;
  interested_treatment: string;
  source: LeadSource;
  status: LeadStatus;
  notes: string;
  created_at: string;
}

export interface ClinicAppointment {
  id: number;
  lead_id: number;
  treatment_id: number;
  lead_name?: string;
  lead_phone?: string;
  treatment_name?: string;
  appointment_date: string;
  appointment_time: string;
  assigned_staff: string;
  status: AppointmentStatus;
  note: string;
  created_at: string;
}

export interface ClinicStats {
  totalLeads: number;
  pendingLeads: number;
  todayAppointments: number;
  conversionRate: number;
  funnel: Record<string, number>;
  mostPopularTreatment: string;
  latestLeads: ClinicLead[];
  upcomingAppointments: ClinicAppointment[];
}

export interface SavedRoutine {
  id: number;
  customer_id: number;
  title: string;
  skin_type: string;
  concerns: string[];
  am_product_ids: number[];
  pm_product_ids: number[];
  created_at: string;
}
