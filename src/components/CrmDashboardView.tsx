import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  PieChart,
  ReceiptText,
  Package,
  ClipboardList,
  Megaphone,
  Headphones,
  BarChart3,
  Settings,
  LogOut,
  Search,
  RefreshCw,
  Plus,
  Pencil,
  Trash2,
  Download,
  Lock,
  ArrowLeft,
  Star,
  X,
  UserPlus,
  Sparkles,
  Calendar,
} from 'lucide-react';
import { apiRequest, formatDateId, formatRupiah } from '../api';
import { CrmClinicModule } from './CrmClinicModule';
import type {
  Campaign,
  Category,
  ClinicStats,
  Customer,
  CustomerTicket,
  Employee,
  LoyaltyProgram,
  Order,
  Product,
  Promo,
  Review,
} from '../types';

type CrmSection =
  | 'dashboard'
  | 'customers'
  | 'segmentation'
  | 'transactions'
  | 'products'
  | 'orders'
  | 'marketing'
  | 'cs'
  | 'reports'
  | 'leads'
  | 'treatments'
  | 'appointments'
  | 'settings';

interface CrmDashboardViewProps {
  employee: Employee | null;
  isCustomerLoggedIn: boolean;
  onEmployeeLogin: (token: string, employee: Employee) => void;
  onEmployeeUpdated: (employee: Employee) => void;
  onEmployeeLogout: () => void;
  onBackToStore: () => void;
  onStoreDataChanged: () => void;
}

const STUDIO_IMAGES = [
  { label: 'Serum Dropper', url: '/src/assets/images/skincare_serum_bottle_1796113693355.jpg' },
  { label: 'Moisturizer & Night Cream', url: '/src/assets/images/skincare_moisturizer_jar_1796113694532.jpg' },
  { label: 'Facial Wash & Toner', url: '/src/assets/images/skincare_cleanser_toner_1796113694196.jpg' },
  { label: 'Sunscreen SPF 50+', url: '/src/assets/images/skincare_sunscreen_tube_1796113694593.jpg' },
  { label: 'Body Care Set', url: '/src/assets/images/skincare_body_care_1796113696168.jpg' },
];

const SEGMENTS = [
  'New Customer',
  'Regular Customer',
  'Loyal Customer',
  'Potential Customer',
  'Inactive Customer',
];

const ORDER_STATUSES = [
  'Menunggu pembayaran',
  'Pembayaran berhasil',
  'Pesanan diproses',
  'Pesanan dikirim',
  'Pesanan selesai',
  'Pesanan dibatalkan',
];

export const CrmDashboardView: React.FC<CrmDashboardViewProps> = ({
  employee,
  isCustomerLoggedIn,
  onEmployeeLogin,
  onEmployeeUpdated,
  onEmployeeLogout,
  onBackToStore,
  onStoreDataChanged,
}) => {
  // Employee Login state
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  // CRM Navigation & Shared Feedback
  const [section, setSection] = useState<CrmSection>('dashboard');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Dashboard data
  const [chartPeriod, setChartPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [clinicStats, setClinicStats] = useState<ClinicStats | null>(null);
  const [dashboardData, setDashboardData] = useState<{
    metrics: {
      totalCustomers: number;
      totalTransactions: number;
      totalSales: number;
      totalProductsSold: number;
      processingOrders: number;
      newCustomers: number;
    };
    charts: {
      daily: { label: string; revenue: number; orders: number }[];
      weekly: { label: string; revenue: number; orders: number }[];
      monthly: { label: string; revenue: number; orders: number }[];
    };
    segmentCounts: { segment: string; count: number }[];
    recentOrders: {
      id: number;
      order_number: string;
      total_amount: number;
      order_status: string;
      payment_method: string;
      created_at: string;
      customer_name: string;
    }[];
    topProducts: {
      id: number;
      name: string;
      price: number;
      stock: number;
      sold_count: number;
      category_name: string;
    }[];
  } | null>(null);

  // Customers & Segmentation
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [custSearch, setCustSearch] = useState('');
  const [custStatusFilter, setCustStatusFilter] = useState('Semua');
  const [segmentTab, setSegmentTab] = useState('Semua');
  const [selectedCustomerDetail, setSelectedCustomerDetail] = useState<{
    customer: Customer;
    orders: Order[];
  } | null>(null);

  // Orders & Transactions
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('Semua');
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [orderNextStatus, setOrderNextStatus] = useState('');
  const [orderCourier, setOrderCourier] = useState('');
  const [orderTracking, setOrderTracking] = useState('');

  // Products & Categories
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [prodSubTab, setProdSubTab] = useState<'products' | 'categories'>('products');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<number | null>(null);
  const [prodForm, setProdForm] = useState({
    category_id: 1,
    name: '',
    description: '',
    price: 120000,
    discount_percent: 0,
    stock: 50,
    key_ingredients: '',
    benefits: '',
    suitable_skin_types: 'Semua Jenis Kulit',
    how_to_use: '',
    image_url: STUDIO_IMAGES[0].url,
    is_featured: false,
    is_new: true,
  });
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // Marketing
  const [marketingData, setMarketingData] = useState<{
    promos: Promo[];
    campaigns: Campaign[];
    loyaltyPrograms: LoyaltyProgram[];
    customerRecommendations: {
      id: number;
      name: string;
      segment: string;
      skin_type: string;
      order_count: number;
      bought_products: string | null;
    }[];
  } | null>(null);
  const [promoForm, setPromoForm] = useState({
    code: '',
    title: '',
    description: '',
    discount_type: 'percent' as 'percent' | 'fixed',
    discount_value: 15,
    min_purchase: 150000,
    target_segment: 'Semua',
    valid_until: '2026-12-31',
  });
  const [campaignForm, setCampaignForm] = useState({
    title: '',
    target_segment: 'Loyal Customer',
    channel: 'Email & WhatsApp',
    message: '',
    promo_code: '',
  });

  // CS & Reviews
  const [csData, setCsData] = useState<{ tickets: CustomerTicket[]; reviews: Review[] } | null>(null);
  const [replyTicketId, setReplyTicketId] = useState<number | null>(null);
  const [ticketReplyText, setTicketReplyText] = useState('');
  const [ticketNextStatus, setTicketNextStatus] = useState<'Terbuka' | 'Diproses' | 'Selesai'>('Diproses');
  const [reviewReplies, setReviewReplies] = useState<Record<number, string>>({});

  // Reports
  const [reportsData, setReportsData] = useState<{
    bestSellers: { id: number; name: string; category_name: string; price: number; stock: number; sold_count: number; revenue: number }[];
    paymentBreakdown: { payment_method: string; count: number; total: number }[];
    segmentAnalysis: { segment: string; customer_count: number; order_count: number; total_revenue: number }[];
    skinTypeAnalysis: { skin_type: string; customer_count: number; total_revenue: number }[];
    newAndLoyalCustomers: { id: number; name: string; email: string; segment: string; loyalty_points: number; created_at: string; total_spent: number }[];
  } | null>(null);

  // Employee Settings
  const [empName, setEmpName] = useState(employee?.name || '');
  const [empEmail, setEmpEmail] = useState(employee?.email || '');
  const [empUsername, setEmpUsername] = useState(employee?.username || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    if (employee) {
      setEmpName(employee.name);
      setEmpEmail(employee.email);
      setEmpUsername(employee.username);
    }
  }, [employee]);

  const loadSectionData = useCallback(async () => {
    if (!employee) return;
    setLoading(true);
    setError('');
    try {
      if (section === 'dashboard') {
        const [res, cStats] = await Promise.all([
          apiRequest<typeof dashboardData>('/api/crm/dashboard'),
          apiRequest<ClinicStats>('/api/crm/clinic/stats'),
        ]);
        setDashboardData(res);
        setClinicStats(cStats);
      } else if (section === 'customers' || section === 'segmentation') {
        const res = await apiRequest<{ customers: Customer[] }>('/api/crm/customers');
        setCustomers(res.customers);
      } else if (section === 'orders' || section === 'transactions') {
        const res = await apiRequest<{ orders: Order[] }>('/api/crm/orders');
        setOrders(res.orders);
      } else if (section === 'products') {
        const res = await apiRequest<{ categories: Category[]; products: Product[] }>('/api/store/bootstrap');
        setCategories(res.categories);
        setProducts(res.products);
        if (res.categories.length > 0 && !editingProductId) {
          setProdForm((f) => ({ ...f, category_id: res.categories[0].id }));
        }
      } else if (section === 'marketing') {
        const res = await apiRequest<typeof marketingData>('/api/crm/marketing');
        setMarketingData(res);
      } else if (section === 'cs') {
        const res = await apiRequest<typeof csData>('/api/crm/cs');
        setCsData(res);
      } else if (section === 'reports') {
        const [rep, dash] = await Promise.all([
          apiRequest<typeof reportsData>('/api/crm/reports'),
          apiRequest<typeof dashboardData>('/api/crm/dashboard'),
        ]);
        setReportsData(rep);
        setDashboardData(dash);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data CRM.');
    } finally {
      setLoading(false);
    }
  }, [employee, section, editingProductId]);

  useEffect(() => {
    loadSectionData();
  }, [loadSectionData]);

  const handleEmployeeAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await apiRequest<{ token: string; employee: Employee }>('/api/auth/employee/login', {
        method: 'POST',
        body: JSON.stringify({ username: loginUsername, password: loginPassword }),
      });
      onEmployeeLogin(res.token, res.employee);
      setLoginPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login karyawan gagal.');
    } finally {
      setLoginLoading(false);
    }
  };

  // ==================== EMPLOYEE LOGIN PORTAL (STRICT SEPARATION) ====================
  if (!employee) {
    return (
      <div className="flex min-h-[82vh] items-center justify-center px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-[#EFE7EE] bg-white p-8 shadow-sm">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B5E76] hover:text-[#1F1926]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Kembali ke Toko Pelanggan
          </button>

          <div className="mt-5">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#7C3AED]">
              <Lock className="h-5 w-5" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-semibold text-[#1F1926]">
              Portal Login Karyawan
            </h1>
            <p className="mt-1 text-sm text-[#6B5E76]">
              Akses Dashboard CRM GlowCare Skincare khusus untuk tim internal & administrator.
            </p>
          </div>

          {isCustomerLoggedIn && (
            <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              Anda sedang masuk sebagai akun pelanggan. Pelanggan tidak memiliki hak akses ke halaman CRM. Silakan masuk dengan akun karyawan di bawah.
            </div>
          )}

          {loginError && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {loginError}
            </div>
          )}

          <form onSubmit={handleEmployeeAuth} className="mt-5 space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Username Karyawan</label>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                placeholder="Masukkan username karyawan"
                className="w-full rounded-lg border border-[#E6DCE6] px-3.5 py-2.5 text-sm focus:border-[#9333EA] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Password</label>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Masukkan password"
                className="w-full rounded-lg border border-[#E6DCE6] px-3.5 py-2.5 text-sm focus:border-[#9333EA] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loginLoading}
              className="w-full rounded-lg bg-[#9333EA] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7E22CE] disabled:opacity-60"
            >
              {loginLoading ? 'Memverifikasi...' : 'Masuk ke Dashboard CRM'}
            </button>
          </form>

          <div className="mt-5 rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-3.5 text-xs text-[#6B5E76]">
            <p className="font-semibold text-[#1F1926]">Akun Demo Karyawan Awal:</p>
            <p className="mt-1 font-mono">
              Username: <span className="font-semibold text-[#1F1926]">Walawe</span> · Password:{' '}
              <span className="font-semibold text-[#1F1926]">Walawe</span>
            </p>
            <button
              type="button"
              onClick={() => {
                setLoginUsername('Walawe');
                setLoginPassword('Walawe');
              }}
              className="mt-2 font-medium text-[#9333EA] hover:underline"
            >
              Isi kredensial demo karyawan
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ==================== CRM ACTION HANDLERS ====================

  const openCustomerDetail = async (id: number) => {
    const res = await apiRequest<{ customer: Customer; orders: Order[] }>(`/api/crm/customers/${id}`);
    setSelectedCustomerDetail(res);
  };

  const handleToggleCustomerStatus = async (c: Customer) => {
    const next = c.status === 'Aktif' ? 'Nonaktif' : 'Aktif';
    await apiRequest(`/api/crm/customers/${c.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: next }),
    });
    setNotice(`Status pelanggan ${c.name} diubah menjadi ${next}.`);
    loadSectionData();
  };

  const handleChangeCustomerSegment = async (custId: number, segment: string) => {
    await apiRequest(`/api/crm/customers/${custId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ segment }),
    });
    setNotice(`Segmen pelanggan berhasil diperbarui ke ${segment}.`);
    loadSectionData();
  };

  const handleRecalculateSegments = async () => {
    const res = await apiRequest<{ updatedCount: number }>('/api/crm/segments/recalculate', { method: 'POST' });
    setNotice(`Segmentasi otomatis berhasil diperbarui untuk ${res.updatedCount} pelanggan.`);
    loadSectionData();
  };

  const handleUpdateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    await apiRequest(`/api/crm/orders/${editingOrder.id}/status`, {
      method: 'PUT',
      body: JSON.stringify({
        orderStatus: orderNextStatus,
        shippingCourier: orderCourier,
        trackingNumber: orderTracking,
      }),
    });
    setEditingOrder(null);
    setNotice(`Pesanan ${editingOrder.order_number} diperbarui menjadi "${orderNextStatus}".`);
    loadSectionData();
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingProductId) {
      await apiRequest(`/api/crm/products/${editingProductId}`, {
        method: 'PUT',
        body: JSON.stringify(prodForm),
      });
      setNotice('Produk berhasil diperbarui.');
    } else {
      await apiRequest('/api/crm/products', {
        method: 'POST',
        body: JSON.stringify(prodForm),
      });
      setNotice('Produk baru berhasil ditambahkan.');
    }
    setShowProductForm(false);
    setEditingProductId(null);
    onStoreDataChanged();
    loadSectionData();
  };

  const handleDeleteProduct = async (id: number) => {
    await apiRequest(`/api/crm/products/${id}`, { method: 'DELETE' });
    setNotice('Produk dihapus atau diarsipkan dari katalog.');
    onStoreDataChanged();
    loadSectionData();
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/crm/categories', {
      method: 'POST',
      body: JSON.stringify({ name: newCatName, description: newCatDesc }),
    });
    setNewCatName('');
    setNewCatDesc('');
    setNotice('Kategori baru ditambahkan.');
    onStoreDataChanged();
    loadSectionData();
  };

  const handleDeleteCategory = async (id: number) => {
    try {
      await apiRequest(`/api/crm/categories/${id}`, { method: 'DELETE' });
      setNotice('Kategori dihapus.');
      onStoreDataChanged();
      loadSectionData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kategori.');
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/crm/promos', {
      method: 'POST',
      body: JSON.stringify(promoForm),
    });
    setPromoForm({
      code: '',
      title: '',
      description: '',
      discount_type: 'percent',
      discount_value: 15,
      min_purchase: 150000,
      target_segment: 'Semua',
      valid_until: '2026-12-31',
    });
    setNotice('Promo & voucher baru aktif di toko.');
    onStoreDataChanged();
    loadSectionData();
  };

  const handleTogglePromo = async (p: Promo) => {
    await apiRequest(`/api/crm/promos/${p.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_active: p.is_active !== 1 }),
    });
    onStoreDataChanged();
    loadSectionData();
  };

  const handleSendCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ sent_count: number }>('/api/crm/campaigns', {
      method: 'POST',
      body: JSON.stringify(campaignForm),
    });
    setCampaignForm({
      title: '',
      target_segment: 'Loyal Customer',
      channel: 'Email & WhatsApp',
      message: '',
      promo_code: '',
    });
    setNotice(`Kampanye pemasaran dikirim ke ${res.sent_count} pelanggan pada segmen target.`);
    loadSectionData();
  };

  const handleReplyTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTicketId) return;
    await apiRequest(`/api/crm/tickets/${replyTicketId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: ticketNextStatus, employee_response: ticketReplyText }),
    });
    setReplyTicketId(null);
    setTicketReplyText('');
    setNotice('Tanggapan Customer Service berhasil disimpan.');
    loadSectionData();
  };

  const handleReplyReview = async (reviewId: number) => {
    const reply = reviewReplies[reviewId] || '';
    await apiRequest(`/api/crm/reviews/${reviewId}/reply`, {
      method: 'PUT',
      body: JSON.stringify({ reply }),
    });
    setNotice('Balasan ulasan produk dipublikasikan.');
    loadSectionData();
  };

  const handleExportCsv = () => {
    if (!reportsData) return;
    const rows = [
      ['Produk', 'Kategori', 'Harga', 'Terjual', 'Stok', 'Total Pendapatan'],
      ...reportsData.bestSellers.map((r) => [
        `"${r.name}"`,
        `"${r.category_name}"`,
        String(r.price),
        String(r.sold_count),
        String(r.stock),
        String(r.revenue),
      ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'laporan-penjualan-glowcare.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateEmployeeAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const res = await apiRequest<{ employee: Employee }>('/api/crm/account', {
        method: 'PUT',
        body: JSON.stringify({
          name: empName,
          email: empEmail,
          username: empUsername,
          currentPassword,
          newPassword,
        }),
      });
      onEmployeeUpdated(res.employee);
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Pengaturan akun karyawan berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui akun karyawan.');
    }
  };

  const sidebarItems: { id: CrmSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'A. Dashboard', icon: LayoutDashboard },
    { id: 'customers', label: 'B. Data Pelanggan', icon: Users },
    { id: 'segmentation', label: 'C. Segmentasi', icon: PieChart },
    { id: 'transactions', label: 'D. Riwayat Transaksi', icon: ReceiptText },
    { id: 'products', label: 'E. Manajemen Produk', icon: Package },
    { id: 'orders', label: 'F. Manajemen Pesanan', icon: ClipboardList },
    { id: 'marketing', label: 'G. Marketing CRM', icon: Megaphone },
    { id: 'cs', label: 'H. Customer Service', icon: Headphones },
    { id: 'reports', label: 'I. Laporan & Analisis', icon: BarChart3 },
    { id: 'leads', label: 'K. Prospek (Leads)', icon: UserPlus },
    { id: 'treatments', label: 'L. Layanan Treatment', icon: Sparkles },
    { id: 'appointments', label: 'M. Janji Temu Klinik', icon: Calendar },
    { id: 'settings', label: 'J. Pengaturan Akun', icon: Settings },
  ];

  const chartSeries = dashboardData?.charts[chartPeriod] || [];
  const maxChartRevenue = Math.max(1, ...chartSeries.map((c) => c.revenue));

  const filteredCustomers = customers.filter((c) => {
    const q = custSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.username.toLowerCase().includes(q);
    const matchesStatus = custStatusFilter === 'Semua' || c.status === custStatusFilter;
    const matchesSeg = section === 'segmentation' ? segmentTab === 'Semua' || c.segment === segmentTab : true;
    return matchesSearch && matchesStatus && matchesSeg;
  });

  const filteredOrders = orders.filter((o) => {
    const q = orderSearch.trim().toLowerCase();
    const matchesSearch =
      !q ||
      o.order_number.toLowerCase().includes(q) ||
      (o.customer_name || '').toLowerCase().includes(q) ||
      o.payment_method.toLowerCase().includes(q);
    const matchesStatus = orderStatusFilter === 'Semua' || o.order_status === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="flex min-h-[calc(100vh-65px)] flex-col bg-[#FDFBFC] lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full shrink-0 border-b border-[#EFE7EE] bg-white lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-[#EFE7EE] px-5 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#9333EA]">GlowCare CRM</p>
            <p className="mt-0.5 text-sm font-semibold text-[#1F1926]">{employee.name}</p>
            <p className="text-xs text-[#6B5E76]">@{employee.username} · {employee.role}</p>
          </div>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 lg:flex-col">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSection(item.id);
                  setNotice('');
                  setError('');
                }}
                className={`flex items-center gap-2.5 rounded-lg px-3.5 py-2.5 text-left text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#F5F3FF] text-[#7C3AED] font-semibold'
                    : 'text-[#4A3F55] hover:bg-[#FDF2F6] hover:text-[#1F1926]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-[#EFE7EE] p-4 lg:block space-y-2">
          <button
            type="button"
            onClick={onBackToStore}
            className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-xs font-medium text-[#1F1926] hover:bg-[#FDF2F6]"
          >
            Lihat Toko Pelanggan
          </button>
          <button
            type="button"
            onClick={onEmployeeLogout}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
          >
            <LogOut className="h-3.5 w-3.5" /> Keluar CRM
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8">
        <div className="mx-auto max-w-6xl space-y-6">
          {/* Top Contextual Bar */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE7EE] pb-4">
            <div>
              <p className="text-xs text-[#6B5E76]">Sistem Manajemen Bisnis & CRM</p>
              <h1 className="font-display text-2xl font-semibold text-[#1F1926]">
                {sidebarItems.find((s) => s.id === section)?.label}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadSectionData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DCE6] bg-white px-3.5 py-2 text-xs font-medium text-[#4A3F55] hover:bg-[#FDF2F6]"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            </div>
          </div>

          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {notice}
            </div>
          )}
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* A. DASHBOARD */}
          {section === 'dashboard' && dashboardData && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Total Pelanggan', value: String(dashboardData.metrics.totalCustomers) },
                  { label: 'Total Transaksi', value: String(dashboardData.metrics.totalTransactions) },
                  { label: 'Total Penjualan', value: formatRupiah(dashboardData.metrics.totalSales) },
                  { label: 'Produk Terjual', value: `${dashboardData.metrics.totalProductsSold} unit` },
                  { label: 'Pesanan Diproses', value: String(dashboardData.metrics.processingOrders) },
                  { label: 'Pelanggan Baru', value: String(dashboardData.metrics.newCustomers) },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-[#EFE7EE] bg-white p-4">
                    <p className="text-xs text-[#6B5E76]">{kpi.label}</p>
                    <p className="mt-2 font-mono text-lg font-semibold text-[#1F1926] tabular-nums">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Sales Chart */}
              <div className="rounded-xl border border-[#EFE7EE] bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-[#1F1926]">Grafik Perkembangan Penjualan</h2>
                    <p className="text-xs text-[#6B5E76]">Ringkasan omzet transaksi aktif berdasarkan periode</p>
                  </div>
                  <div className="flex gap-1 rounded-lg bg-[#F5F3FF] p-1">
                    {[
                      { id: 'daily', label: 'Harian' },
                      { id: 'weekly', label: 'Mingguan' },
                      { id: 'monthly', label: 'Bulanan' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setChartPeriod(tab.id as typeof chartPeriod)}
                        className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                          chartPeriod === tab.id
                            ? 'bg-white text-[#7C3AED] shadow-xs'
                            : 'text-[#6B5E76] hover:text-[#1F1926]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {chartSeries.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#6B5E76]">Belum ada data transaksi pada periode ini.</p>
                ) : (
                  <div className="mt-6 overflow-x-auto">
                    <div className="flex h-56 min-w-[480px] items-end gap-3 border-b border-[#EFE7EE] pb-3 pt-6">
                      {chartSeries.map((pt) => {
                        const pct = Math.max(8, Math.round((pt.revenue / maxChartRevenue) * 100));
                        return (
                          <div key={pt.label} className="group flex flex-1 flex-col items-center justify-end gap-2 h-full">
                            <span className="font-mono text-[11px] font-medium text-[#6B5E76] opacity-90 tabular-nums">
                              {formatRupiah(pt.revenue)}
                            </span>
                            <div
                              style={{ height: `${pct}%` }}
                              className="w-full max-w-[44px] rounded-t-md bg-gradient-to-t from-[#DB2777] to-[#A855F7] transition-opacity group-hover:opacity-85"
                              title={`${pt.label}: ${formatRupiah(pt.revenue)} (${pt.orders} pesanan)`}
                            />
                            <span className="font-mono text-[11px] text-[#6B5E76]">{pt.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Segment & Top Products */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Ringkasan Segmentasi Pelanggan</h3>
                  <div className="mt-4 divide-y divide-[#EFE7EE]">
                    {SEGMENTS.map((seg) => {
                      const found = dashboardData.segmentCounts.find((s) => s.segment === seg);
                      return (
                        <div key={seg} className="flex items-center justify-between py-2.5 text-sm">
                          <span className="text-[#4A3F55]">{seg}</span>
                          <span className="font-mono font-semibold text-[#1F1926] tabular-nums">
                            {found?.count ?? 0} pelanggan
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Produk Terlaris</h3>
                  <div className="mt-4 divide-y divide-[#EFE7EE]">
                    {dashboardData.topProducts.map((tp) => (
                      <div key={tp.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#1F1926]">{tp.name}</p>
                          <p className="text-xs text-[#6B5E76]">
                            {tp.category_name} · Stok {tp.stock}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#DB2777] tabular-nums">
                          {tp.sold_count} terjual
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
              {/* Clinic Conversion Funnel & Upcoming Appointments */}
              {clinicStats && (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-semibold text-[#1F1926]">Funnel Konversi Klinik Kecantikan</h3>
                        <p className="text-xs text-[#6B5E76]">
                          Treatment terpopuler: <span className="font-semibold text-[#9333EA]">{clinicStats.mostPopularTreatment}</span>
                        </p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                        Konversi {clinicStats.conversionRate}%
                      </span>
                    </div>
                    <div className="mt-4 divide-y divide-[#EFE7EE] text-xs">
                      {Object.entries(clinicStats.funnel).map(([stage, count]) => (
                        <div key={stage} className="flex items-center justify-between py-2">
                          <span className="font-mono text-[#4A3F55]">{stage}</span>
                          <span className="font-mono font-semibold text-[#1F1926] tabular-nums">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#1F1926]">Jadwal Janji Temu Terdekat</h3>
                      <button
                        type="button"
                        onClick={() => setSection('appointments')}
                        className="text-xs font-semibold text-[#9333EA] hover:underline"
                      >
                        Kelola Semua →
                      </button>
                    </div>
                    {clinicStats.upcomingAppointments.length === 0 ? (
                      <p className="mt-4 text-xs text-[#6B5E76]">Belum ada janji temu mendatang.</p>
                    ) : (
                      <div className="mt-4 divide-y divide-[#EFE7EE] text-xs">
                        {clinicStats.upcomingAppointments.map((ap) => (
                          <div key={ap.id} className="flex items-center justify-between gap-2 py-2.5">
                            <div>
                              <p className="font-semibold text-[#1F1926]">{ap.lead_name} · {ap.treatment_name}</p>
                              <p className="text-[#6B5E76]">
                                {ap.appointment_date} · {ap.appointment_time} · {ap.assigned_staff || 'Belum ditugaskan'}
                              </p>
                            </div>
                            <span className="font-mono font-semibold text-[#DB2777]">{ap.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {(section === 'leads' || section === 'treatments' || section === 'appointments') && (
            <CrmClinicModule mode={section} onNotify={(msg) => setNotice(msg)} />
          )}

          {/* B. DATA PELANGGAN & C. SEGMENTASI PELANGGAN */}
          {(section === 'customers' || section === 'segmentation') && (
            <div className="space-y-5">
              {section === 'segmentation' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-[#6B5E76]">
                      Segmentasi dihitung otomatis berdasarkan frekuensi order, nilai belanja, dan aktivitas terakhir.
                    </p>
                    <button
                      type="button"
                      onClick={handleRecalculateSegments}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      Perbarui Segmentasi Otomatis
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                    {SEGMENTS.map((seg) => {
                      const count = customers.filter((c) => c.segment === seg).length;
                      const active = segmentTab === seg;
                      return (
                        <button
                          key={seg}
                          type="button"
                          onClick={() => setSegmentTab(active ? 'Semua' : seg)}
                          className={`rounded-xl border p-4 text-left transition-colors ${
                            active
                              ? 'border-[#DB2777] bg-[#FDF2F6]'
                              : 'border-[#EFE7EE] bg-white hover:border-[#9333EA]'
                          }`}
                        >
                          <p className="text-xs font-medium text-[#6B5E76]">{seg}</p>
                          <p className="mt-1 font-mono text-xl font-semibold text-[#1F1926] tabular-nums">{count}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8CA6]" />
                  <input
                    type="text"
                    value={custSearch}
                    onChange={(e) => setCustSearch(e.target.value)}
                    placeholder="Cari nama, email, username, atau telepon pelanggan..."
                    className="w-full rounded-lg border border-[#E6DCE6] bg-white py-2 pl-9 pr-3 text-sm focus:border-[#9333EA] focus:outline-none"
                  />
                </div>
                <select
                  value={custStatusFilter}
                  onChange={(e) => setCustStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                >
                  <option value="Semua">Semua Status</option>
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#EFE7EE] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs text-[#6B5E76]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Pelanggan</th>
                      <th className="px-4 py-3 font-medium">Telepon</th>
                      <th className="px-4 py-3 font-medium">Registrasi</th>
                      <th className="px-4 py-3 font-medium">Segmen</th>
                      <th className="px-4 py-3 font-medium text-right">Transaksi</th>
                      <th className="px-4 py-3 font-medium text-right">Total Belanja</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE7EE]">
                    {filteredCustomers.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FDFBFC]">
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#1F1926]">{c.name}</p>
                          <p className="text-xs text-[#6B5E76]">{c.email}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#4A3F55]">{c.phone || '-'}</td>
                        <td className="px-4 py-3 text-xs text-[#6B5E76]">{formatDateId(c.created_at)}</td>
                        <td className="px-4 py-3">
                          {section === 'segmentation' ? (
                            <select
                              value={c.segment}
                              onChange={(e) => handleChangeCustomerSegment(c.id, e.target.value)}
                              className="rounded-md border border-[#E6DCE6] bg-white px-2 py-1 text-xs font-medium text-[#7C3AED]"
                            >
                              {SEGMENTS.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-xs font-medium text-[#7C3AED]">{c.segment}</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {c.order_count || 0}x
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#1F1926]">
                          {formatRupiah(c.total_spent || 0)}
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className={c.status === 'Aktif' ? 'text-emerald-700 font-medium' : 'text-red-600 font-medium'}>
                            {c.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openCustomerDetail(c.id)}
                            className="text-xs font-semibold text-[#9333EA] hover:underline"
                          >
                            Riwayat
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleCustomerStatus(c)}
                            className="text-xs font-medium text-[#6B5E76] hover:text-[#1F1926]"
                          >
                            {c.status === 'Aktif' ? 'Nonaktifkan' : 'Aktifkan'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* D. RIWAYAT TRANSAKSI & F. MANAJEMEN PESANAN */}
          {(section === 'transactions' || section === 'orders') && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B8CA6]" />
                  <input
                    type="text"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari nomor pesanan, nama pelanggan, atau metode bayar..."
                    className="w-full rounded-lg border border-[#E6DCE6] bg-white py-2 pl-9 pr-3 text-sm"
                  />
                </div>
                <select
                  value={orderStatusFilter}
                  onChange={(e) => setOrderStatusFilter(e.target.value)}
                  className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                >
                  <option value="Semua">Semua Status Pesanan</option>
                  {ORDER_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#EFE7EE] bg-white">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs text-[#6B5E76]">
                    <tr>
                      <th className="px-4 py-3 font-medium">No. Pesanan</th>
                      <th className="px-4 py-3 font-medium">Pelanggan</th>
                      <th className="px-4 py-3 font-medium">Produk Dibeli</th>
                      <th className="px-4 py-3 font-medium">Metode Bayar</th>
                      <th className="px-4 py-3 font-medium">Tanggal</th>
                      <th className="px-4 py-3 font-medium text-right">Total</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      {section === 'orders' && <th className="px-4 py-3 font-medium text-right">Kelola</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE7EE]">
                    {filteredOrders.map((o) => (
                      <tr key={o.id} className="hover:bg-[#FDFBFC]">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#1F1926]">
                          {o.order_number}
                          {o.tracking_number && (
                            <p className="mt-0.5 font-normal text-[#7C3AED]">Resi: {o.tracking_number}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p className="text-xs font-medium text-[#1F1926]">{o.customer_name}</p>
                          <p className="text-[11px] text-[#6B5E76]">{o.customer_segment}</p>
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A3F55]">
                          {o.items.map((it) => `${it.product_name} (${it.quantity}x)`).join(', ')}
                        </td>
                        <td className="px-4 py-3 text-xs text-[#4A3F55]">{o.payment_method}</td>
                        <td className="px-4 py-3 text-xs text-[#6B5E76]">{formatDateId(o.created_at)}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#DB2777] tabular-nums">
                          {formatRupiah(o.total_amount)}
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-[#9333EA]">{o.order_status}</td>
                        {section === 'orders' && (
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOrder(o);
                                setOrderNextStatus(o.order_status);
                                setOrderCourier(o.shipping_courier);
                                setOrderTracking(o.tracking_number);
                              }}
                              className="rounded-md bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#7C3AED] hover:bg-[#EDE9FE]"
                            >
                              Proses
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* E. MANAJEMEN PRODUK */}
          {section === 'products' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex gap-1 rounded-lg bg-[#F5F3FF] p-1">
                  <button
                    type="button"
                    onClick={() => setProdSubTab('products')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
                      prodSubTab === 'products' ? 'bg-white text-[#7C3AED] shadow-xs' : 'text-[#6B5E76]'
                    }`}
                  >
                    Daftar Produk ({products.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setProdSubTab('categories')}
                    className={`rounded-md px-3.5 py-1.5 text-xs font-medium ${
                      prodSubTab === 'categories' ? 'bg-white text-[#7C3AED] shadow-xs' : 'text-[#6B5E76]'
                    }`}
                  >
                    Kategori ({categories.length})
                  </button>
                </div>

                {prodSubTab === 'products' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null);
                      setProdForm({
                        category_id: categories[0]?.id || 1,
                        name: '',
                        description: '',
                        price: 120000,
                        discount_percent: 0,
                        stock: 50,
                        key_ingredients: '',
                        benefits: '',
                        suitable_skin_types: 'Semua Jenis Kulit',
                        how_to_use: '',
                        image_url: STUDIO_IMAGES[0].url,
                        is_featured: false,
                        is_new: true,
                      });
                      setShowProductForm(true);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                  >
                    <Plus className="h-4 w-4" /> Tambah Produk
                  </button>
                )}
              </div>

              {prodSubTab === 'products' ? (
                <div className="overflow-x-auto rounded-xl border border-[#EFE7EE] bg-white">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs text-[#6B5E76]">
                      <tr>
                        <th className="px-4 py-3 font-medium">Produk</th>
                        <th className="px-4 py-3 font-medium">Kategori</th>
                        <th className="px-4 py-3 font-medium text-right">Harga</th>
                        <th className="px-4 py-3 font-medium text-right">Diskon</th>
                        <th className="px-4 py-3 font-medium text-right">Stok</th>
                        <th className="px-4 py-3 font-medium text-right">Terjual</th>
                        <th className="px-4 py-3 font-medium text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE7EE]">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FDFBFC]">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-3">
                              <img
                                src={p.image_url}
                                alt={p.name}
                                referrerPolicy="no-referrer"
                                className="h-10 w-10 rounded-md object-cover border border-[#EFE7EE]"
                              />
                              <span className="font-medium text-[#1F1926]">{p.name}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#6B5E76]">{p.category_name}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                            {formatRupiah(p.price)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#DB2777]">
                            {p.discount_percent}%
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{p.stock}</td>
                          <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{p.sold_count}</td>
                          <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProductId(p.id);
                                setProdForm({
                                  category_id: p.category_id,
                                  name: p.name,
                                  description: p.description,
                                  price: p.price,
                                  discount_percent: p.discount_percent,
                                  stock: p.stock,
                                  key_ingredients: p.key_ingredients,
                                  benefits: p.benefits,
                                  suitable_skin_types: p.suitable_skin_types,
                                  how_to_use: p.how_to_use,
                                  image_url: p.image_url,
                                  is_featured: p.is_featured === 1,
                                  is_new: p.is_new === 1,
                                });
                                setShowProductForm(true);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[#7C3AED] hover:underline"
                            >
                              <Pencil className="h-3.5 w-3.5" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteProduct(p.id)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Hapus
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <form
                    onSubmit={handleCreateCategory}
                    className="lg:col-span-4 rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-3 h-fit"
                  >
                    <h3 className="text-sm font-semibold text-[#1F1926]">Tambah Kategori Skincare</h3>
                    <input
                      type="text"
                      required
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Nama kategori baru"
                      className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                    <textarea
                      rows={2}
                      value={newCatDesc}
                      onChange={(e) => setNewCatDesc(e.target.value)}
                      placeholder="Deskripsi singkat"
                      className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="w-full rounded-lg bg-[#9333EA] py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                    >
                      Simpan Kategori
                    </button>
                  </form>
                  <div className="lg:col-span-8 rounded-xl border border-[#EFE7EE] bg-white divide-y divide-[#EFE7EE]">
                    {categories.map((cat) => (
                      <div key={cat.id} className="flex items-center justify-between p-4">
                        <div>
                          <p className="text-sm font-semibold text-[#1F1926]">{cat.name}</p>
                          <p className="text-xs text-[#6B5E76]">{cat.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.id)}
                          className="rounded-md p-2 text-[#8F809B] hover:bg-red-50 hover:text-red-600"
                          aria-label="Hapus kategori"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* G. MARKETING CRM */}
          {section === 'marketing' && marketingData && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {/* Create Voucher / Promo */}
                <form onSubmit={handleCreatePromo} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Buat Promo & Voucher Diskon</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={promoForm.code}
                      onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value.toUpperCase() })}
                      placeholder="KODE (mis. GLOW25)"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm uppercase"
                    />
                    <select
                      value={promoForm.target_segment}
                      onChange={(e) => setPromoForm({ ...promoForm, target_segment: e.target.value })}
                      className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Semua">Semua Pelanggan</option>
                      {SEGMENTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    required
                    value={promoForm.title}
                    onChange={(e) => setPromoForm({ ...promoForm, title: e.target.value })}
                    placeholder="Judul promo"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    <select
                      value={promoForm.discount_type}
                      onChange={(e) =>
                        setPromoForm({ ...promoForm, discount_type: e.target.value as 'percent' | 'fixed' })
                      }
                      className="rounded-lg border border-[#E6DCE6] bg-white px-2 py-2 text-xs"
                    >
                      <option value="percent">Persen (%)</option>
                      <option value="fixed">Nominal (Rp)</option>
                    </select>
                    <input
                      type="number"
                      required
                      value={promoForm.discount_value}
                      onChange={(e) => setPromoForm({ ...promoForm, discount_value: Number(e.target.value) })}
                      placeholder="Nilai"
                      className="rounded-lg border border-[#E6DCE6] px-2.5 py-2 font-mono text-xs"
                    />
                    <input
                      type="number"
                      value={promoForm.min_purchase}
                      onChange={(e) => setPromoForm({ ...promoForm, min_purchase: Number(e.target.value) })}
                      placeholder="Min. Belanja"
                      className="rounded-lg border border-[#E6DCE6] px-2.5 py-2 font-mono text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#DB2777] py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                  >
                    Aktifkan Voucher Promo
                  </button>
                </form>

                {/* Launch Marketing Campaign */}
                <form onSubmit={handleSendCampaign} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Buat Kampanye Pemasaran Segmen</h3>
                  <input
                    type="text"
                    required
                    value={campaignForm.title}
                    onChange={(e) => setCampaignForm({ ...campaignForm, title: e.target.value })}
                    placeholder="Nama kampanye pemasaran"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={campaignForm.target_segment}
                      onChange={(e) => setCampaignForm({ ...campaignForm, target_segment: e.target.value })}
                      className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Semua">Semua Pelanggan</option>
                      {SEGMENTS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                    <select
                      value={campaignForm.channel}
                      onChange={(e) => setCampaignForm({ ...campaignForm, channel: e.target.value })}
                      className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Email & WhatsApp">Email & WhatsApp</option>
                      <option value="Email">Email Newsletter</option>
                      <option value="Notifikasi Aplikasi">Notifikasi Aplikasi</option>
                    </select>
                  </div>
                  <textarea
                    required
                    rows={2}
                    value={campaignForm.message}
                    onChange={(e) => setCampaignForm({ ...campaignForm, message: e.target.value })}
                    placeholder="Pesan kampanye untuk pelanggan..."
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-[#9333EA] py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                  >
                    Kirim Kampanye Sekarang
                  </button>
                </form>
              </div>

              {/* Active Vouchers List */}
              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">Daftar Voucher & Promo Aktif</h3>
                <div className="mt-3 divide-y divide-[#EFE7EE]">
                  {marketingData.promos.map((p) => (
                    <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-[#DB2777]">{p.code}</span> ·{' '}
                        <span className="font-semibold text-[#1F1926]">{p.title}</span>
                        <p className="mt-0.5 text-[#6B5E76]">
                          Target: {p.target_segment} · Min. belanja {formatRupiah(p.min_purchase)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTogglePromo(p)}
                        className={`rounded-md px-3 py-1 font-semibold ${
                          p.is_active === 1
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {p.is_active === 1 ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Loyalty Program & Purchase History Recommendations */}
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Program Loyalitas</h3>
                  <div className="mt-3 space-y-2.5">
                    {marketingData.loyaltyPrograms.map((lp) => (
                      <div key={lp.id} className="rounded-lg border border-[#EFE7EE] p-3 text-xs">
                        <div className="flex justify-between font-semibold text-[#1F1926]">
                          <span>{lp.name}</span>
                          <span className="font-mono text-[#7C3AED]">{lp.min_points} Poin</span>
                        </div>
                        <p className="mt-1 text-[#DB2777]">{lp.discount_perk}</p>
                        <p className="mt-0.5 text-[#6B5E76]">{lp.description}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Riwayat Kampanye Terkirim</h3>
                  <div className="mt-3 divide-y divide-[#EFE7EE]">
                    {marketingData.campaigns.map((camp) => (
                      <div key={camp.id} className="py-2.5 text-xs">
                        <div className="flex justify-between font-semibold text-[#1F1926]">
                          <span>{camp.title}</span>
                          <span className="font-mono text-[#7C3AED]">{camp.sent_count} penerima</span>
                        </div>
                        <p className="mt-0.5 text-[#6B5E76]">
                          {camp.target_segment} · {camp.channel}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">
                  Rekomendasi Produk Berbasis Riwayat Pembelian Pelanggan
                </h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EFE7EE] text-[#6B5E76]">
                      <tr>
                        <th className="py-2 pr-3">Pelanggan</th>
                        <th className="py-2 pr-3">Segmen & Jenis Kulit</th>
                        <th className="py-2 pr-3">Produk Pernah Dibeli</th>
                        <th className="py-2">Saran Penawaran CRM</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE7EE]">
                      {marketingData.customerRecommendations.map((cr) => (
                        <tr key={cr.id}>
                          <td className="py-2.5 pr-3 font-medium text-[#1F1926]">{cr.name}</td>
                          <td className="py-2.5 pr-3 text-[#6B5E76]">
                            {cr.segment} · Kulit {cr.skin_type}
                          </td>
                          <td className="py-2.5 pr-3 text-[#4A3F55]">
                            {cr.bought_products || 'Belum ada transaksi'}
                          </td>
                          <td className="py-2.5 font-medium text-[#9333EA]">
                            {cr.skin_type === 'Berminyak' || cr.skin_type === 'Berjerawat'
                              ? 'Rekomendasikan Cica Oil-Free Gel & Tea Tree Cleanser'
                              : 'Rekomendasikan Ceramide Barrier Serum & Cloud Moisturizer'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* H. CUSTOMER SERVICE */}
          {section === 'cs' && csData && (
            <div className="space-y-6">
              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">
                  Keluhan, Pertanyaan & Pengembalian Barang ({csData.tickets.length})
                </h3>
                <div className="mt-4 space-y-3">
                  {csData.tickets.map((t) => (
                    <div key={t.id} className="rounded-xl border border-[#EFE7EE] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="font-semibold text-[#1F1926]">
                          [{t.type}] {t.subject} — {t.customer_name}
                          {t.order_number && <span className="ml-2 font-mono text-[#7C3AED]">({t.order_number})</span>}
                        </div>
                        <span className="font-semibold text-[#DB2777]">{t.status}</span>
                      </div>
                      <p className="mt-2 text-sm text-[#4A3F55]">{t.message}</p>
                      {t.employee_response && (
                        <p className="mt-2 rounded-lg bg-[#F5F3FF] p-2.5 text-xs text-[#4C1D95]">
                          <span className="font-semibold">Balasan CS:</span> {t.employee_response}
                        </p>
                      )}
                      {replyTicketId === t.id ? (
                        <form onSubmit={handleReplyTicket} className="mt-3 space-y-2 border-t border-[#EFE7EE] pt-3">
                          <div className="flex gap-2">
                            <select
                              value={ticketNextStatus}
                              onChange={(e) => setTicketNextStatus(e.target.value as typeof ticketNextStatus)}
                              className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-1.5 text-xs"
                            >
                              <option value="Terbuka">Terbuka</option>
                              <option value="Diproses">Diproses</option>
                              <option value="Selesai">Selesai</option>
                            </select>
                            <input
                              type="text"
                              required
                              value={ticketReplyText}
                              onChange={(e) => setTicketReplyText(e.target.value)}
                              placeholder="Tulis balasan solusi untuk pelanggan..."
                              className="flex-1 rounded-lg border border-[#E6DCE6] px-3 py-1.5 text-xs"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-[#9333EA] px-4 py-1.5 text-xs font-semibold text-white"
                            >
                              Kirim
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setReplyTicketId(t.id);
                            setTicketNextStatus(t.status);
                            setTicketReplyText(t.employee_response || '');
                          }}
                          className="mt-3 text-xs font-semibold text-[#9333EA] hover:underline"
                        >
                          Tanggapi / Ubah Status
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Product Reviews Moderation */}
              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">
                  Ulasan Produk Pelanggan ({csData.reviews.length})
                </h3>
                <div className="mt-4 divide-y divide-[#EFE7EE]">
                  {csData.reviews.map((rev) => (
                    <div key={rev.id} className="py-4 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#1F1926]">
                          {rev.product_name} · oleh {rev.customer_name}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono text-amber-500">
                          <Star className="h-3.5 w-3.5 fill-amber-400" /> {rev.rating}/5
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-[#4A3F55]">{rev.comment}</p>
                      <div className="mt-2.5 flex gap-2">
                        <input
                          type="text"
                          value={reviewReplies[rev.id] ?? rev.employee_reply ?? ''}
                          onChange={(e) => setReviewReplies({ ...reviewReplies, [rev.id]: e.target.value })}
                          placeholder="Tulis balasan resmi tim GlowCare..."
                          className="flex-1 rounded-lg border border-[#E6DCE6] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleReplyReview(rev.id)}
                          className="rounded-lg bg-[#DB2777] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#BE185D]"
                        >
                          Balas Ulasan
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* I. LAPORAN & ANALISIS */}
          {section === 'reports' && reportsData && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-[#6B5E76]">
                  Ringkasan performa penjualan, perilaku pelanggan, dan efektivitas metode pembayaran.
                </p>
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                >
                  <Download className="h-4 w-4" /> Unduh Laporan CSV
                </button>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Analisis Perilaku per Segmen</h3>
                  <div className="mt-3 divide-y divide-[#EFE7EE] text-xs">
                    {reportsData.segmentAnalysis.map((s) => (
                      <div key={s.segment} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-[#1F1926]">{s.segment}</p>
                          <p className="text-[#6B5E76]">
                            {s.customer_count} pelanggan · {s.order_count} transaksi
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#DB2777] tabular-nums">
                          {formatRupiah(s.total_revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                  <h3 className="text-sm font-semibold text-[#1F1926]">Laporan Metode Pembayaran & Jenis Kulit</h3>
                  <div className="mt-3 divide-y divide-[#EFE7EE] text-xs">
                    {reportsData.paymentBreakdown.map((pm) => (
                      <div key={pm.payment_method} className="flex items-center justify-between py-2.5">
                        <span className="text-[#4A3F55]">
                          {pm.payment_method} ({pm.count}x)
                        </span>
                        <span className="font-mono font-semibold text-[#1F1926] tabular-nums">
                          {formatRupiah(pm.total)}
                        </span>
                      </div>
                    ))}
                  </div>
                  <h4 className="mt-5 text-xs font-semibold uppercase tracking-wide text-[#6B5E76]">
                    Distribusi Jenis Kulit Pelanggan
                  </h4>
                  <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                    {reportsData.skinTypeAnalysis.map((sk) => (
                      <div key={sk.skin_type} className="rounded-lg bg-[#FDFBFC] px-3 py-2 border border-[#EFE7EE]">
                        <span className="font-medium text-[#1F1926]">{sk.skin_type}</span>:{' '}
                        <span className="font-mono text-[#7C3AED]">{sk.customer_count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">Laporan Penjualan Produk Terlaris</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EFE7EE] text-[#6B5E76]">
                      <tr>
                        <th className="py-2 pr-3">Produk</th>
                        <th className="py-2 pr-3">Kategori</th>
                        <th className="py-2 pr-3 text-right">Terjual</th>
                        <th className="py-2 pr-3 text-right">Sisa Stok</th>
                        <th className="py-2 text-right">Pendapatan Tercatat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE7EE]">
                      {reportsData.bestSellers.map((b) => (
                        <tr key={b.id}>
                          <td className="py-2.5 pr-3 font-medium text-[#1F1926]">{b.name}</td>
                          <td className="py-2.5 pr-3 text-[#6B5E76]">{b.category_name}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{b.sold_count}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{b.stock}</td>
                          <td className="py-2.5 text-right font-mono font-semibold text-[#DB2777] tabular-nums">
                            {formatRupiah(b.revenue)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#1F1926]">Laporan Pelanggan Baru & Pelanggan Loyal</h3>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EFE7EE] text-[#6B5E76]">
                      <tr>
                        <th className="py-2 pr-3">Nama</th>
                        <th className="py-2 pr-3">Segmen</th>
                        <th className="py-2 pr-3 text-right">Poin</th>
                        <th className="py-2 text-right">Total Belanja</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFE7EE]">
                      {reportsData.newAndLoyalCustomers.map((nc) => (
                        <tr key={nc.id}>
                          <td className="py-2.5 pr-3 font-medium text-[#1F1926]">{nc.name}</td>
                          <td className="py-2.5 pr-3 font-medium text-[#7C3AED]">{nc.segment}</td>
                          <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{nc.loyalty_points}</td>
                          <td className="py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatRupiah(nc.total_spent)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* J. PENGATURAN AKUN KARYAWAN */}
          {section === 'settings' && (
            <div className="max-w-xl rounded-xl border border-[#EFE7EE] bg-white p-6">
              <h2 className="font-display text-xl font-semibold text-[#1F1926]">
                Pengaturan Akun & Keamanan Karyawan
              </h2>
              <p className="mt-1 text-xs text-[#6B5E76]">
                Perbarui profil, ganti username demo ("Walawe"), atau ubah password akses CRM. Password disimpan terenkripsi dengan hash di database.
              </p>

              <form onSubmit={handleUpdateEmployeeAccount} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nama Karyawan</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Email Internal</label>
                  <input
                    type="email"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Username Login CRM</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={empUsername}
                    onChange={(e) => setEmpUsername(e.target.value)}
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div className="border-t border-[#EFE7EE] pt-4 space-y-3">
                  <p className="text-xs font-semibold text-[#1F1926]">Ubah Password (Opsional)</p>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Password saat ini (wajib jika ganti password)"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Password baru (min. 6 karakter)"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="submit"
                    className="rounded-lg bg-[#9333EA] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7E22CE]"
                  >
                    Simpan Pengaturan
                  </button>
                  <button
                    type="button"
                    onClick={onEmployeeLogout}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>

      {/* Customer Detail Drawer */}
      {selectedCustomerDetail && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1F1926]/40">
          <div className="h-full w-full max-w-lg overflow-y-auto bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EFE7EE] pb-4">
              <div>
                <h3 className="font-display text-xl font-semibold text-[#1F1926]">
                  {selectedCustomerDetail.customer.name}
                </h3>
                <p className="text-xs text-[#6B5E76]">
                  {selectedCustomerDetail.customer.email} · {selectedCustomerDetail.customer.segment}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedCustomerDetail(null)}
                className="rounded-lg p-2 text-[#6B5E76] hover:bg-[#FDF2F6]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <h4 className="text-sm font-semibold text-[#1F1926]">
                Riwayat Transaksi ({selectedCustomerDetail.orders.length})
              </h4>
              {selectedCustomerDetail.orders.length === 0 ? (
                <p className="text-sm text-[#6B5E76]">Belum pernah bertransaksi.</p>
              ) : (
                selectedCustomerDetail.orders.map((ord) => (
                  <div key={ord.id} className="rounded-xl border border-[#EFE7EE] p-4 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span className="font-mono text-[#1F1926]">{ord.order_number}</span>
                      <span className="text-[#9333EA]">{ord.order_status}</span>
                    </div>
                    <p className="mt-1 text-[#6B5E76]">
                      {formatDateId(ord.created_at)} · {ord.payment_method}
                    </p>
                    <p className="mt-2 font-mono text-sm font-semibold text-[#DB2777]">
                      {formatRupiah(ord.total_amount)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Order Status Modal */}
      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/50 p-4">
          <form
            onSubmit={handleUpdateOrder}
            className="w-full max-w-md rounded-xl border border-[#EFE7EE] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-[#1F1926]">
                Kelola Pesanan {editingOrder.order_number}
              </h3>
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="rounded-lg p-1.5 text-[#6B5E76]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-lg bg-[#FDFBFC] p-3 text-xs text-[#4A3F55] space-y-1">
              <p>
                <strong>Pelanggan:</strong> {editingOrder.customer_name} ({editingOrder.customer_phone})
              </p>
              <p>
                <strong>Alamat:</strong> {editingOrder.address?.address_line}, {editingOrder.address?.city}
              </p>
              <p>
                <strong>Total:</strong> {formatRupiah(editingOrder.total_amount)} ({editingOrder.payment_method})
              </p>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Status Pesanan</label>
              <select
                value={orderNextStatus}
                onChange={(e) => setOrderNextStatus(e.target.value)}
                className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                {ORDER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Kurir Pengiriman</label>
              <input
                type="text"
                value={orderCourier}
                onChange={(e) => setOrderCourier(e.target.value)}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nomor Resi Pengiriman</label>
              <input
                type="text"
                value={orderTracking}
                onChange={(e) => setOrderTracking(e.target.value)}
                placeholder="Isi nomor resi saat pesanan dikirim"
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="rounded-lg border border-[#E6DCE6] px-4 py-2 text-sm text-[#6B5E76]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#9333EA] px-4 py-2 text-sm font-semibold text-white hover:bg-[#7E22CE]"
              >
                Simpan Status
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add/Edit Product Modal */}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/50 p-4">
          <form
            onSubmit={handleSaveProduct}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#EFE7EE] bg-white p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold text-[#1F1926]">
                {editingProductId ? 'Edit Produk Skincare' : 'Tambah Produk Baru'}
              </h3>
              <button type="button" onClick={() => setShowProductForm(false)} className="p-1.5 text-[#6B5E76]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Nama Produk</label>
                <input
                  type="text"
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Kategori</label>
                <select
                  value={prodForm.category_id}
                  onChange={(e) => setProdForm({ ...prodForm, category_id: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Harga (Rp)</label>
                <input
                  type="number"
                  required
                  min={1000}
                  value={prodForm.price}
                  onChange={(e) => setProdForm({ ...prodForm, price: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Diskon (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={90}
                    value={prodForm.discount_percent}
                    onChange={(e) => setProdForm({ ...prodForm, discount_percent: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Stok</label>
                  <input
                    type="number"
                    min={0}
                    value={prodForm.stock}
                    onChange={(e) => setProdForm({ ...prodForm, stock: Number(e.target.value) })}
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Foto Studio Produk</label>
              <select
                value={prodForm.image_url}
                onChange={(e) => setProdForm({ ...prodForm, image_url: e.target.value })}
                className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
              >
                {STUDIO_IMAGES.map((img) => (
                  <option key={img.url} value={img.url}>
                    {img.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Deskripsi Produk</label>
              <textarea
                rows={2}
                required
                value={prodForm.description}
                onChange={(e) => setProdForm({ ...prodForm, description: e.target.value })}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">Kandungan Utama</label>
                <input
                  type="text"
                  required
                  value={prodForm.key_ingredients}
                  onChange={(e) => setProdForm({ ...prodForm, key_ingredients: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Jenis Kulit Cocok</label>
                <input
                  type="text"
                  required
                  value={prodForm.suitable_skin_types}
                  onChange={(e) => setProdForm({ ...prodForm, suitable_skin_types: e.target.value })}
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Manfaat Produk</label>
              <input
                type="text"
                required
                value={prodForm.benefits}
                onChange={(e) => setProdForm({ ...prodForm, benefits: e.target.value })}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Cara Penggunaan</label>
              <input
                type="text"
                required
                value={prodForm.how_to_use}
                onChange={(e) => setProdForm({ ...prodForm, how_to_use: e.target.value })}
                className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex gap-5 text-xs">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodForm.is_featured}
                  onChange={(e) => setProdForm({ ...prodForm, is_featured: e.target.checked })}
                  className="accent-[#DB2777]"
                />
                Tampilkan sebagai Produk Unggulan
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={prodForm.is_new}
                  onChange={(e) => setProdForm({ ...prodForm, is_new: e.target.checked })}
                  className="accent-[#9333EA]"
                />
                Tandai Produk Terbaru
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProductForm(false)}
                className="rounded-lg border border-[#E6DCE6] px-4 py-2 text-sm text-[#6B5E76]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#DB2777] px-5 py-2 text-sm font-semibold text-white hover:bg-[#BE185D]"
              >
                Simpan Produk
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
