import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  ShoppingBag,
  User,
  Heart,
  Star,
  Sparkles,
  Check,
  Tag,
  ShieldCheck,
  Calendar,
  BookOpen,
  FlaskConical,
} from 'lucide-react';
import { apiRequest, formatDateId, formatRupiah, getDiscountedPrice, setAuthToken } from './api';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { ProductDetailModal } from './components/ProductDetailModal';
import { CartCheckoutDrawer } from './components/CartCheckoutDrawer';
import { CustomerAccountView } from './components/CustomerAccountView';
import { CrmDashboardView } from './components/CrmDashboardView';
import { RoutineBuilderModal } from './components/RoutineBuilderModal';
import { SkincareBackground3D } from './components/SkincareBackground3D';
import type {
  CartItem,
  Category,
  ClinicTreatment,
  Customer,
  CustomerAddress,
  CustomerTicket,
  Employee,
  LoyaltyProgram,
  Order,
  Product,
  Promo,
  Review,
  SavedRoutine,
} from './types';

type AppView = 'store' | 'account' | 'crm';

const SKIN_TYPE_FILTERS = ['Semua', 'Normal', 'Berminyak', 'Kering', 'Kombinasi', 'Sensitif', 'Berjerawat'];

const ACTIVE_INGREDIENTS_GUIDE = [
  {
    name: 'Niacinamide',
    benefit: 'Mencerahkan noda hitam, mengontrol sebum, dan menyamarkan tampilan pori.',
    skinMatch: 'Kusam · Berminyak · Kombinasi',
    searchTerm: 'Niacinamide',
  },
  {
    name: '5X Ceramide',
    benefit: 'Memperkuat struktur skin barrier yang melemah dan mencegah hilangnya hidrasi.',
    skinMatch: 'Sensitif · Kering · Skin Barrier',
    searchTerm: 'Ceramide',
  },
  {
    name: 'Salicylic Acid (BHA)',
    benefit: 'Membersihkan komedo dan sebum hingga ke dalam pori untuk mencegah jerawat.',
    skinMatch: 'Berjerawat · Berminyak',
    searchTerm: 'Salicylic',
  },
  {
    name: 'Hyaluronic Acid',
    benefit: 'Mengikat molekul air hingga 1000x beratnya agar kulit terasa kenyal dan lembap.',
    skinMatch: 'Dehidrasi · Kering · Normal',
    searchTerm: 'Hyaluronic',
  },
  {
    name: 'Bakuchiol',
    benefit: 'Alternatif retinol berbasis nabati yang lembut untuk menjaga elastisitas malam hari.',
    skinMatch: 'Penuaan Dini · Sensitif',
    searchTerm: 'Bakuchiol',
  },
  {
    name: 'PHA & Centella',
    benefit: 'Eksfoliasi lembut tanpa perih sekaligus menenangkan kulit kemerahan.',
    skinMatch: 'Sensitif · Berjerawat',
    searchTerm: 'Centella',
  },
];

const JOURNAL_ARTICLES = [
  {
    title: 'Urutan Layering Skincare Pagi & Malam yang Tepat',
    readTime: '3 menit baca',
    summary:
      'Mulai dari tekstur paling cair ke paling kental: Facial Wash -> Toner -> Serum -> Moisturizer -> Sunscreen (Pagi) atau Night Cream (Malam).',
    filterTerm: '',
  },
  {
    title: 'Cara Memulihkan Skin Barrier dalam 14 Hari',
    readTime: '4 menit baca',
    summary:
      'Hentikan eksfoliasi berlebih sementara, gunakan pembersih pH seimbang, dan kunci kelembapan dengan Ceramide serta Panthenol.',
    filterTerm: 'Ceramide',
  },
  {
    title: 'Panduan Memilih Sunscreen Tanpa Whitecast untuk Kulit Tropis',
    readTime: '3 menit baca',
    summary:
      'Pilih SPF 50+ PA++++ bertekstur gel ringan agar nyaman dipakai ulang setiap 3 jam tanpa menyumbat pori-pori.',
    filterTerm: 'Sunscreen',
  },
];

export default function App() {
  const [view, setView] = useState<AppView>(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/crm') ? 'crm' : 'store'
  );

  // Storefront data
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [promos, setPromos] = useState<Promo[]>([]);
  const [recentReviews, setRecentReviews] = useState<Review[]>([]);
  const [clinicTreatments, setClinicTreatments] = useState<ClinicTreatment[]>([]);
  const [storeLoading, setStoreLoading] = useState(true);

  // Clinic booking inquiry state
  const [bookingForm, setBookingForm] = useState({
    fullName: '',
    phone: '',
    instagramUsername: '',
    treatmentId: '',
    appointmentDate: '',
    appointmentTime: '10:00',
    notes: '',
  });
  const [bookingBusy, setBookingBusy] = useState(false);

  // Filters & search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | 'all'>('all');
  const [selectedSkinType, setSelectedSkinType] = useState('Semua');
  const [collectionTab, setCollectionTab] = useState<'all' | 'bestseller' | 'newest' | 'recommended'>('all');
  const [sortBy, setSortBy] = useState<'popular' | 'newest' | 'price_asc' | 'price_desc'>('popular');

  // Auth & Actors (strictly in React memory)
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);

  // Customer data
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [guestCart, setGuestCart] = useState<CartItem[]>([]);
  const [dbCart, setDbCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [tickets, setTickets] = useState<CustomerTicket[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<LoyaltyProgram[]>([]);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [savedRoutines, setSavedRoutines] = useState<SavedRoutine[]>([]);

  // Overlays & Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [routineBuilderOpen, setRoutineBuilderOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? '' : curr));
    }, 3200);
  };

  const navigateView = (next: AppView) => {
    setView(next);
    if (typeof window !== 'undefined') {
      const targetPath = next === 'crm' ? '/crm' : '/';
      if (window.location.pathname !== targetPath) {
        window.history.pushState({}, '', targetPath);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const onPop = () => {
      setView(window.location.pathname.startsWith('/crm') ? 'crm' : 'store');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const loadStoreBootstrap = useCallback(async () => {
    try {
      const [res, clinicRes] = await Promise.all([
        apiRequest<{
          categories: Category[];
          products: Product[];
          promos: Promo[];
          recentReviews: Review[];
        }>('/api/store/bootstrap'),
        apiRequest<{ treatments: ClinicTreatment[] }>('/api/clinic/treatments'),
      ]);
      setCategories(res.categories);
      setProducts(res.products);
      setPromos(res.promos);
      setRecentReviews(res.recentReviews);
      setClinicTreatments(clinicRes.treatments);
    } finally {
      setStoreLoading(false);
    }
  }, []);

  const loadCustomerOverview = useCallback(async () => {
    try {
      const [res, routineRes] = await Promise.all([
        apiRequest<{
          customer: Customer;
          addresses: CustomerAddress[];
          wishlistIds: number[];
          cartItems: CartItem[];
          orders: Order[];
          tickets: CustomerTicket[];
          loyaltyPrograms: LoyaltyProgram[];
          recommendations: Product[];
        }>('/api/customer/overview'),
        apiRequest<{ routines: SavedRoutine[] }>('/api/customer/routines').catch(() => ({
          routines: [] as SavedRoutine[],
        })),
      ]);
      setCustomer(res.customer);
      setAddresses(res.addresses);
      setWishlistIds(res.wishlistIds);
      setDbCart(res.cartItems);
      setOrders(res.orders);
      setTickets(res.tickets);
      setLoyaltyPrograms(res.loyaltyPrograms);
      setRecommendations(res.recommendations);
      setSavedRoutines(routineRes.routines);
    } catch {
      // Ignore if session cleared
    }
  }, []);

  useEffect(() => {
    loadStoreBootstrap();
  }, [loadStoreBootstrap]);

  const activeCart = customer ? dbCart : guestCart;
  const totalCartCount = activeCart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCustomerLoginSuccess = async (token: string, loggedCustomer: Customer) => {
    setAuthToken(token);
    setEmployee(null);
    setCustomer(loggedCustomer);

    if (guestCart.length > 0) {
      await apiRequest('/api/customer/cart/sync', {
        method: 'POST',
        body: JSON.stringify({
          items: guestCart.map((g) => ({ productId: g.product_id, quantity: g.quantity })),
        }),
      });
      setGuestCart([]);
    }
    await loadCustomerOverview();
    showToast(`Selamat datang kembali, ${loggedCustomer.name}!`);
  };

  const handleEmployeeLoginSuccess = (token: string, loggedEmp: Employee) => {
    setAuthToken(token);
    setCustomer(null);
    setEmployee(loggedEmp);
    showToast(`Berhasil masuk ke CRM sebagai ${loggedEmp.name}.`);
  };

  const handleLogout = async () => {
    await apiRequest('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setAuthToken(null);
    setCustomer(null);
    setEmployee(null);
    setDbCart([]);
    setAddresses([]);
    setOrders([]);
    setWishlistIds([]);
    setSavedRoutines([]);
    if (view === 'account') navigateView('store');
    showToast('Anda telah keluar dari akun.');
  };

  const handleAddBundleToCart = async (bundleProducts: Product[]) => {
    const valid = bundleProducts.filter((p) => p.stock > 0);
    if (valid.length === 0) {
      showToast('Maaf, stok produk dalam paket sedang habis.');
      return;
    }
    if (customer) {
      const res = await apiRequest<{ cartItems: CartItem[] }>('/api/customer/cart/sync', {
        method: 'POST',
        body: JSON.stringify({
          items: valid.map((p) => ({ productId: p.id, quantity: 1 })),
        }),
      });
      setDbCart(res.cartItems);
    } else {
      setGuestCart((prev) => {
        const next = [...prev];
        for (const product of valid) {
          const idx = next.findIndex((i) => i.product_id === product.id);
          if (idx >= 0) {
            next[idx] = {
              ...next[idx],
              quantity: Math.min(product.stock, next[idx].quantity + 1),
            };
          } else {
            next.push({
              product_id: product.id,
              quantity: 1,
              name: product.name,
              price: product.price,
              discount_percent: product.discount_percent,
              stock: product.stock,
              image_url: product.image_url,
              category_name: product.category_name,
            });
          }
        }
        return next;
      });
    }
    setCartOpen(true);
    showToast(`${valid.length} produk rutinitas ditambahkan ke keranjang.`);
  };

  const handleAddToCart = async (product: Product, quantity = 1, buyNow = false) => {
    if (product.stock <= 0) {
      showToast('Maaf, stok produk ini sedang habis.');
      return;
    }
    if (customer) {
      const res = await apiRequest<{ cartItems: CartItem[] }>('/api/customer/cart/add', {
        method: 'POST',
        body: JSON.stringify({ productId: product.id, quantity }),
      });
      setDbCart(res.cartItems);
    } else {
      setGuestCart((prev) => {
        const existing = prev.find((i) => i.product_id === product.id);
        if (existing) {
          return prev.map((i) =>
            i.product_id === product.id
              ? { ...i, quantity: Math.min(product.stock, i.quantity + quantity) }
              : i
          );
        }
        return [
          ...prev,
          {
            product_id: product.id,
            quantity,
            name: product.name,
            price: product.price,
            discount_percent: product.discount_percent,
            stock: product.stock,
            image_url: product.image_url,
            category_name: product.category_name,
          },
        ];
      });
    }
    if (buyNow) {
      setCartOpen(true);
    } else {
      showToast(`${product.name} ditambahkan ke keranjang.`);
    }
  };

  const handleUpdateCartQty = async (productId: number, qty: number) => {
    if (qty < 1) {
      await handleRemoveCartItem(productId);
      return;
    }
    if (customer) {
      const res = await apiRequest<{ cartItems: CartItem[] }>(`/api/customer/cart/${productId}`, {
        method: 'PUT',
        body: JSON.stringify({ quantity: qty }),
      });
      setDbCart(res.cartItems);
    } else {
      setGuestCart((prev) => prev.map((i) => (i.product_id === productId ? { ...i, quantity: qty } : i)));
    }
  };

  const handleRemoveCartItem = async (productId: number) => {
    if (customer) {
      const res = await apiRequest<{ cartItems: CartItem[] }>(`/api/customer/cart/${productId}`, {
        method: 'DELETE',
      });
      setDbCart(res.cartItems);
    } else {
      setGuestCart((prev) => prev.filter((i) => i.product_id !== productId));
    }
  };

  const handleToggleWishlist = async (productId: number) => {
    if (!customer) {
      setAuthModalOpen(true);
      showToast('Masuk sebagai pelanggan untuk menyimpan produk favorit.');
      return;
    }
    const res = await apiRequest<{ wishlistIds: number[] }>('/api/customer/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
    setWishlistIds(res.wishlistIds);
  };

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      const matchCat = selectedCategory === 'all' || p.category_id === selectedCategory;
      const matchSkin =
        selectedSkinType === 'Semua' ||
        p.suitable_skin_types.toLowerCase().includes(selectedSkinType.toLowerCase()) ||
        p.suitable_skin_types.toLowerCase().includes('semua jenis kulit');
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.category_name.toLowerCase().includes(q) ||
        p.key_ingredients.toLowerCase().includes(q) ||
        p.benefits.toLowerCase().includes(q);
      const matchCollection =
        collectionTab === 'all'
          ? true
          : collectionTab === 'bestseller'
          ? p.sold_count >= 200
          : collectionTab === 'newest'
          ? p.is_new === 1
          : customer
          ? p.suitable_skin_types.toLowerCase().includes(customer.skin_type.toLowerCase()) || p.is_featured === 1
          : p.is_featured === 1;
      return matchCat && matchSkin && matchSearch && matchCollection;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'popular') return b.sold_count - a.sold_count;
      if (sortBy === 'newest') return b.id - a.id;
      const pa = getDiscountedPrice(a.price, a.discount_percent);
      const pb = getDiscountedPrice(b.price, b.discount_percent);
      return sortBy === 'price_asc' ? pa - pb : pb - pa;
    });

    return list;
  }, [products, searchQuery, selectedCategory, selectedSkinType, collectionTab, sortBy, customer]);

  const activeCategoryName =
    selectedCategory === 'all'
      ? 'Semua'
      : categories.find((c) => c.id === selectedCategory)?.name || 'Semua';

  return (
    <div className="relative min-h-screen bg-[#FDFBFC] text-[#1F1926]">
      {view !== 'crm' && (
        <SkincareBackground3D
          skinType={selectedSkinType}
          categoryName={activeCategoryName}
          routineActive={routineBuilderOpen}
        />
      )}

      {/* Slim Top Promotional Strip */}
      {view !== 'crm' && (
        <div className="relative z-10 bg-gradient-to-r from-[#FDF2F6]/90 via-[#F5F3FF]/90 to-[#FDF2F6]/90 border-b border-[#EFE7EE] px-4 py-2 text-center text-xs text-[#4A3F55]">
          Gratis Ongkir seluruh Indonesia min. belanja Rp 250.000 · Gunakan kode{' '}
          <span className="font-mono font-semibold text-[#DB2777]">PASTEL15</span> untuk diskon 15%
        </div>
      )}

      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#EFE7EE] bg-white/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigateView('store')}
            className="font-display text-xl font-bold tracking-tight text-[#1F1926] whitespace-nowrap shrink-0"
          >
            GlowCare <span className="text-[#DB2777]">Skincare</span>
          </button>

          {/* Zone 2: 5 Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A3F55]">
            <button
              type="button"
              onClick={() => {
                navigateView('store');
                setTimeout(() => document.getElementById('katalog-produk')?.scrollIntoView({ behavior: 'smooth' }), 50);
              }}
              className="hover:text-[#DB2777] transition-colors whitespace-nowrap shrink-0"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => {
                navigateView('store');
                setTimeout(() => document.getElementById('klinik-section')?.scrollIntoView({ behavior: 'smooth' }), 50);
              }}
              className="hover:text-[#DB2777] transition-colors whitespace-nowrap shrink-0"
            >
              Klinik
            </button>
            <button
              type="button"
              onClick={() => {
                navigateView('store');
                setTimeout(() => document.getElementById('promo-section')?.scrollIntoView({ behavior: 'smooth' }), 50);
              }}
              className="hover:text-[#DB2777] transition-colors whitespace-nowrap shrink-0"
            >
              Promo
            </button>
            <button
              type="button"
              onClick={() => {
                if (!customer) {
                  setAuthModalOpen(true);
                } else {
                  navigateView('account');
                }
              }}
              className="hover:text-[#DB2777] transition-colors whitespace-nowrap shrink-0"
            >
              Pesanan Saya
            </button>
            <button
              type="button"
              onClick={() => navigateView('crm')}
              className={`transition-colors whitespace-nowrap shrink-0 ${
                view === 'crm' ? 'font-semibold text-[#9333EA]' : 'hover:text-[#9333EA]'
              }`}
            >
              Portal Karyawan
            </button>
          </nav>

          {/* Zone 3: Primary Action Cluster */}
          <div className="flex items-center gap-2.5 shrink-0">
            {view !== 'crm' && (
              <button
                type="button"
                onClick={() => setCartOpen(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#EFE7EE] bg-[#FDF2F6] px-3.5 py-2 text-xs font-semibold text-[#DB2777] transition-colors hover:bg-[#FCE7F3] whitespace-nowrap shrink-0"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>Keranjang</span>
                <span className="font-mono tabular-nums">({totalCartCount})</span>
              </button>
            )}

            {customer ? (
              <button
                type="button"
                onClick={() => navigateView('account')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#DB2777] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE185D] whitespace-nowrap shrink-0"
              >
                <User className="h-4 w-4" />
                <span className="max-w-[110px] truncate">{customer.name.split(' ')[0]}</span>
              </button>
            ) : employee ? (
              <button
                type="button"
                onClick={() => navigateView('crm')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#9333EA] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7E22CE] whitespace-nowrap shrink-0"
              >
                <span>CRM: {employee.username}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE185D] whitespace-nowrap shrink-0"
              >
                Masuk / Daftar
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl border border-[#EFE7EE] bg-[#1F1926] px-4 py-3 text-xs font-medium text-white shadow-lg">
          <Check className="h-4 w-4 text-[#F472B6]" />
          <span>{toast}</span>
        </div>
      )}

      {/* MAIN VIEW SWITCHER */}
      {view === 'crm' ? (
        <CrmDashboardView
          employee={employee}
          isCustomerLoggedIn={Boolean(customer)}
          onEmployeeLogin={handleEmployeeLoginSuccess}
          onEmployeeUpdated={(emp) => setEmployee(emp)}
          onEmployeeLogout={handleLogout}
          onBackToStore={() => navigateView('store')}
          onStoreDataChanged={loadStoreBootstrap}
        />
      ) : view === 'account' && customer ? (
        <div className="relative z-10">
          <CustomerAccountView
            customer={customer}
            addresses={addresses}
            orders={orders}
            wishlistIds={wishlistIds}
            products={products}
            recommendations={recommendations}
            tickets={tickets}
            loyaltyPrograms={loyaltyPrograms}
            savedRoutines={savedRoutines}
            onRefresh={async () => {
              await Promise.all([loadCustomerOverview(), loadStoreBootstrap()]);
            }}
            onAddToCart={(p, q) => handleAddToCart(p, q, false)}
            onAddBundleToCart={handleAddBundleToCart}
            onOpenRoutineBuilder={() => setRoutineBuilderOpen(true)}
            onRoutinesChanged={(next) => setSavedRoutines(next)}
            onToggleWishlist={handleToggleWishlist}
            onOpenProduct={(p) => setSelectedProduct(p)}
            onLogout={handleLogout}
            onBackToShop={() => navigateView('store')}
          />
        </div>
      ) : (
        <main className="relative z-10">
          {/* 1. HERO BANNER & SEARCH */}
          <section className="border-b border-[#EFE7EE] bg-gradient-to-b from-[#FDF2F6]/55 via-[#F5F3FF]/30 to-transparent">
            <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
              <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
                <div className="flex flex-col justify-center lg:col-span-6">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#9333EA]">
                    Formula Lembut · Teruji Klinis · BPOM Certified
                  </p>
                  <h1 className="mt-3 font-display text-3xl font-semibold leading-tight text-[#1F1926] text-balance sm:text-5xl">
                    Ritual Kulit Sehat &amp; Bercahaya Setiap Hari
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#4A3F55]">
                    Temukan rangkaian skincare pilihan dengan bahan aktif terukur untuk merawat skin barrier, mencerahkan, dan menjaga hidrasi sesuai kebutuhan jenis kulit Anda.
                  </p>

                  {/* Shopee-style Search Bar */}
                  <div className="mt-6 flex items-center gap-2 rounded-xl border border-[#E6DCE6] bg-white p-1.5 shadow-xs">
                    <Search className="ml-2.5 h-5 w-5 shrink-0 text-[#9B8CA6]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari facial wash, niacinamide serum, sunscreen..."
                      className="w-full bg-transparent px-2 py-2 text-sm text-[#1F1926] focus:outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        className="px-2 text-xs text-[#6B5E76] hover:text-[#1F1926]"
                      >
                        Reset
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => document.getElementById('katalog-produk')?.scrollIntoView({ behavior: 'smooth' })}
                      className="rounded-lg bg-[#DB2777] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#BE185D] whitespace-nowrap shrink-0"
                    >
                      Cari Produk
                    </button>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setRoutineBuilderOpen(true)}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#E9D5FF] bg-[#F5F3FF] px-4 py-2.5 text-xs font-semibold text-[#7C3AED] transition-colors hover:bg-[#EDE9FE]"
                    >
                      <Sparkles className="h-4 w-4 text-[#DB2777]" />
                      Buat Rutinitas Skincare (3 Langkah)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        document.getElementById('jurnal-kulit')?.scrollIntoView({ behavior: 'smooth' })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#EFE7EE] bg-white px-4 py-2.5 text-xs font-medium text-[#4A3F55] transition-colors hover:border-[#DB2777] hover:text-[#DB2777]"
                    >
                      <BookOpen className="h-4 w-4 text-[#9333EA]" />
                      Panduan Kandungan Aktif
                    </button>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-[#6B5E76]">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-4 w-4 text-[#9333EA]" /> 100% Produk Original
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>COD &amp; Transfer Instan</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => navigateView('crm')}
                      className="font-medium text-[#9333EA] hover:underline"
                    >
                      Akses CRM Karyawan →
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-[#EFE7EE] bg-white">
                    <img
                      src="/src/assets/images/hero_glowcare_banner_1796113693398.jpg"
                      alt="Koleksi GlowCare Skincare Pastel Series"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1F1926]/80 via-[#1F1926]/35 to-transparent p-6 text-white">
                      <p className="text-xs font-medium text-[#F9A8D4]">Pastel Glow Collection</p>
                      <p className="mt-0.5 text-lg font-semibold">
                        Diskon hingga 15% untuk Serum &amp; Barrier Moisturizer
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* 2. KATEGORI PRODUK & FILTER JENIS KULIT */}
          <section id="jenis-kulit-section" className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F1926]">
                  Kategori Produk Skincare
                </h2>
                <p className="mt-1 text-sm text-[#6B5E76]">
                  Pilih kategori atau sesuaikan langsung dengan jenis kulit Anda
                </p>
              </div>
            </div>

            {/* 7 Categories Grid */}
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
              <button
                type="button"
                onClick={() => setSelectedCategory('all')}
                className={`rounded-xl border px-3 py-3 text-left text-xs font-semibold transition-colors ${
                  selectedCategory === 'all'
                    ? 'border-[#DB2777] bg-[#FDF2F6] text-[#DB2777]'
                    : 'border-[#EFE7EE] bg-white text-[#4A3F55] hover:border-[#9333EA]'
                }`}
              >
                Semua Kategori
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`rounded-xl border px-3 py-3 text-left text-xs font-semibold transition-colors ${
                    selectedCategory === cat.id
                      ? 'border-[#DB2777] bg-[#FDF2F6] text-[#DB2777]'
                      : 'border-[#EFE7EE] bg-white text-[#4A3F55] hover:border-[#9333EA]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            {/* Skin Type Interactive Bar */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#EFE7EE] bg-white p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-semibold text-[#6B5E76]">Jenis Kulit:</span>
                {SKIN_TYPE_FILTERS.map((skin) => (
                  <button
                    key={skin}
                    type="button"
                    onClick={() => setSelectedSkinType(skin)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                      selectedSkinType === skin
                        ? 'bg-[#9333EA] text-white'
                        : 'bg-[#F5F3FF] text-[#4A3F55] hover:bg-[#EDE9FE]'
                    }`}
                  >
                    {skin}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <label className="text-xs text-[#6B5E76]" htmlFor="sort-select">
                  Urutkan:
                </label>
                <select
                  id="sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-1.5 text-xs font-medium text-[#1F1926]"
                >
                  <option value="popular">Terlaris</option>
                  <option value="newest">Terbaru</option>
                  <option value="price_asc">Harga Terendah</option>
                  <option value="price_desc">Harga Tertinggi</option>
                </select>
              </div>
            </div>
          </section>

          {/* 3. KATALOG PRODUK (TERLARIS, TERBARU, REKOMENDASI) */}
          <section id="katalog-produk" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE7EE] pb-4">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'Semua Produk' },
                  { id: 'bestseller', label: 'Produk Terlaris' },
                  { id: 'newest', label: 'Produk Terbaru' },
                  { id: 'recommended', label: customer ? `Rekomendasi (${customer.skin_type})` : 'Rekomendasi Pilihan' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCollectionTab(tab.id as typeof collectionTab)}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                      collectionTab === tab.id
                        ? 'bg-[#DB2777] text-white'
                        : 'bg-white text-[#4A3F55] border border-[#EFE7EE] hover:bg-[#FDF2F6]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-[#6B5E76] tabular-nums">
                Menampilkan {filteredProducts.length} produk
              </p>
            </div>

            {storeLoading ? (
              <div className="mt-6 grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="h-80 animate-pulse rounded-xl border border-[#EFE7EE] bg-white" />
                ))}
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-[#EFE7EE] bg-white p-12 text-center">
                <Sparkles className="mx-auto h-10 w-10 text-[#D8B4FE]" />
                <p className="mt-3 text-base font-medium text-[#1F1926]">
                  Tidak ada produk yang cocok dengan filter pencarian Anda.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('all');
                    setSelectedSkinType('Semua');
                    setCollectionTab('all');
                  }}
                  className="mt-4 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white"
                >
                  Tampilkan Semua Produk
                </button>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {filteredProducts.map((product) => {
                  const finalPrice = getDiscountedPrice(product.price, product.discount_percent);
                  const isWished = wishlistIds.includes(product.id);
                  return (
                    <article
                      key={product.id}
                      className="group flex flex-col overflow-hidden rounded-xl border border-[#EFE7EE] bg-white transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
                    >
                      <div className="relative aspect-4/3 overflow-hidden bg-[#FDF7FA]">
                        <img
                          src={product.image_url}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          onClick={() => setSelectedProduct(product)}
                          className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-103"
                        />
                        <button
                          type="button"
                          onClick={() => handleToggleWishlist(product.id)}
                          aria-label={`Simpan ${product.name} ke favorit`}
                          className="absolute right-2.5 top-2.5 rounded-lg bg-white/90 p-2 text-[#6B5E76] shadow-xs transition-colors hover:text-[#DB2777]"
                        >
                          <Heart className={`h-4 w-4 ${isWished ? 'fill-[#DB2777] text-[#DB2777]' : ''}`} />
                        </button>
                      </div>

                      <div className="flex flex-1 flex-col p-4">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#6B5E76]">
                          <span className="font-semibold uppercase tracking-wide text-[#9333EA]">
                            {product.category_name}
                          </span>
                          {product.discount_percent > 0 && (
                            <span className="font-mono font-semibold text-[#DB2777] tabular-nums">
                              -{product.discount_percent}%
                            </span>
                          )}
                        </div>

                        <h3
                          onClick={() => setSelectedProduct(product)}
                          className="mt-1.5 line-clamp-2 cursor-pointer text-sm font-semibold text-[#1F1926] group-hover:text-[#DB2777]"
                        >
                          {product.name}
                        </h3>

                        <p className="mt-1 truncate text-xs text-[#6B5E76]">
                          Cocok: {product.suitable_skin_types}
                        </p>

                        <div className="mt-3 flex items-baseline gap-2">
                          <span className="font-mono text-base font-semibold text-[#DB2777] tabular-nums">
                            {formatRupiah(finalPrice)}
                          </span>
                          {product.discount_percent > 0 && (
                            <span className="font-mono text-xs text-[#8F809B] line-through tabular-nums">
                              {formatRupiah(product.price)}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex items-center gap-2 text-xs text-[#6B5E76] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-medium text-[#1F1926]">
                            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                            {Number(product.avg_rating || 4.9).toFixed(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Terjual {product.sold_count}</span>
                          <span aria-hidden="true">·</span>
                          <span>Stok {product.stock}</span>
                        </div>

                        <div className="mt-auto pt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedProduct(product)}
                            className="flex-1 rounded-lg border border-[#E6DCE6] py-2 text-xs font-medium text-[#4A3F55] hover:bg-[#F5F3FF]"
                          >
                            Detail
                          </button>
                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() => handleAddToCart(product, 1, false)}
                            className="flex-1 rounded-lg bg-[#DB2777] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-50"
                          >
                            {product.stock > 0 ? '+ Keranjang' : 'Habis'}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 4. PROMO VOUCHER & ULASAN PELANGGAN */}
          <section id="promo-section" className="border-t border-[#EFE7EE] bg-white/88">
            <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-12">
              {/* Vouchers */}
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F1926]">
                  Promo &amp; Voucher Belanja Aktif
                </h2>
                <p className="mt-1 text-sm text-[#6B5E76]">
                  Salin atau gunakan kode voucher saat melakukan checkout pesanan
                </p>
                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {promos.map((promo) => (
                    <div
                      key={promo.id}
                      className="flex flex-col justify-between rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-4"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[#DB2777]">
                            <Tag className="h-3.5 w-3.5" /> {promo.code}
                          </span>
                          <span className="text-[#9333EA] font-medium">{promo.target_segment}</span>
                        </div>
                        <h3 className="mt-2 text-sm font-semibold text-[#1F1926]">{promo.title}</h3>
                        <p className="mt-1 text-xs text-[#6B5E76]">{promo.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(promo.code).catch(() => {});
                          showToast(`Kode voucher ${promo.code} disalin.`);
                        }}
                        className="mt-4 w-full rounded-lg border border-[#E6DCE6] bg-white py-2 text-xs font-semibold text-[#1F1926] hover:border-[#DB2777] hover:text-[#DB2777]"
                      >
                        Salin Kode {promo.code}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Verified Reviews */}
              {recentReviews.length > 0 && (
                <div>
                  <h2 className="font-display text-2xl font-semibold text-[#1F1926]">
                    Ulasan Pelanggan Terverifikasi
                  </h2>
                  <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                    {recentReviews.slice(0, 6).map((rev) => (
                      <div key={rev.id} className="rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-5">
                        <div className="flex items-center justify-between text-xs text-[#6B5E76]">
                          <span className="font-semibold text-[#1F1926]">{rev.customer_name}</span>
                          <span className="inline-flex items-center gap-0.5 text-amber-400">
                            {Array.from({ length: rev.rating }).map((_, i) => (
                              <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                            ))}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-[#9333EA]">{rev.product_name}</p>
                        <p className="mt-2 text-sm text-[#352C3F]">"{rev.comment}"</p>
                        <p className="mt-3 text-[11px] text-[#8F809B]">
                          Kulit {rev.customer_skin_type} · {formatDateId(rev.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Ingredients Guide & Skincare Journal (LuminaSkin Inspiration) */}
              <div id="jurnal-kulit" className="border-t border-[#EFE7EE] pt-12 space-y-8">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#9333EA]">
                      Edukasi Bahan Aktif &amp; Rutinitas
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F1926]">
                      Panduan Kandungan Aktif &amp; Jurnal Kulit
                    </h2>
                    <p className="mt-1 text-sm text-[#6B5E76]">
                      Kenali fungsi bahan aktif skincare sebelum memilih atau menyusun jadwal perawatan harian Anda
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRoutineBuilderOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                  >
                    <Sparkles className="h-4 w-4" /> Racik Rutinitas Sekarang
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {ACTIVE_INGREDIENTS_GUIDE.map((ing) => (
                    <div
                      key={ing.name}
                      className="flex flex-col justify-between rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1F1926]">
                            <FlaskConical className="h-4 w-4 text-[#9333EA]" />
                            {ing.name}
                          </span>
                          <span className="text-[11px] font-medium text-[#DB2777]">{ing.skinMatch}</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[#4A3F55]">{ing.benefit}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setSelectedSkinType('Semua');
                          setCollectionTab('all');
                          setSearchQuery(ing.searchTerm);
                          document.getElementById('katalog-produk')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="mt-4 text-left text-xs font-semibold text-[#9333EA] hover:text-[#DB2777]"
                      >
                        Lihat Produk dengan {ing.name} →
                      </button>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {JOURNAL_ARTICLES.map((art) => (
                    <div key={art.title} className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                      <p className="text-[11px] font-medium text-[#9333EA]">
                        Jurnal Perawatan · {art.readTime}
                      </p>
                      <h3 className="mt-1.5 text-sm font-semibold text-[#1F1926]">{art.title}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-[#6B5E76]">{art.summary}</p>
                      <button
                        type="button"
                        onClick={() => {
                          if (art.filterTerm) {
                            setSearchQuery(art.filterTerm);
                            setSelectedCategory('all');
                            setCollectionTab('all');
                            document.getElementById('katalog-produk')?.scrollIntoView({ behavior: 'smooth' });
                          } else {
                            setRoutineBuilderOpen(true);
                          }
                        }}
                        className="mt-3 text-xs font-semibold text-[#DB2777] hover:underline"
                      >
                        {art.filterTerm ? `Cari Produk ${art.filterTerm} →` : 'Coba Routine Builder →'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Beauty Clinic Treatments & Consultation Lead Booking */}
              <div id="klinik-section" className="border-t border-[#EFE7EE] pt-12">
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
                  <div className="lg:col-span-7">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#9333EA]">
                      GlowCare Aesthetic Clinic
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-[#1F1926]">
                      Layanan Treatment &amp; Konsultasi Klinik
                    </h2>
                    <p className="mt-1 text-sm text-[#6B5E76]">
                      Padukan skincare harian dengan perawatan klinik terstandar bersama beautician dan dokter kami.
                    </p>

                    <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {clinicTreatments.map((tr) => (
                        <div
                          key={tr.id}
                          className={`rounded-xl border p-4 transition-colors ${
                            bookingForm.treatmentId === String(tr.id)
                              ? 'border-[#DB2777] bg-[#FDF2F6]'
                              : 'border-[#EFE7EE] bg-[#FDFBFC]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-[#9333EA]">{tr.category}</span>
                            <span className="font-mono text-[#6B5E76]">{tr.duration_minutes} menit</span>
                          </div>
                          <h3 className="mt-1 text-sm font-semibold text-[#1F1926]">{tr.name}</h3>
                          <p className="mt-1 text-xs text-[#6B5E76]">{tr.description}</p>
                          <div className="mt-3 flex items-center justify-between">
                            <span className="font-mono text-sm font-semibold text-[#DB2777] tabular-nums">
                              {formatRupiah(tr.base_price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => setBookingForm((f) => ({ ...f, treatmentId: String(tr.id) }))}
                              className="text-xs font-semibold text-[#9333EA] hover:underline"
                            >
                              Pilih Treatment
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="lg:col-span-5">
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setBookingBusy(true);
                        try {
                          const res = await apiRequest<{ booked: boolean }>('/api/clinic/inquiry', {
                            method: 'POST',
                            body: JSON.stringify(bookingForm),
                          });
                          setBookingForm({
                            fullName: '',
                            phone: '',
                            instagramUsername: '',
                            treatmentId: '',
                            appointmentDate: '',
                            appointmentTime: '10:00',
                            notes: '',
                          });
                          showToast(
                            res.booked
                              ? 'Reservasi janji temu klinik berhasil dibuat dan tercatat di CRM!'
                              : 'Permintaan konsultasi Anda terkirim. Tim GlowCare akan segera menghubungi Anda.'
                          );
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Gagal mengirim permintaan.');
                        } finally {
                          setBookingBusy(false);
                        }
                      }}
                      className="rounded-2xl border border-[#EFE7EE] bg-[#FDFBFC] p-6 space-y-3.5"
                    >
                      <div className="flex items-center gap-2">
                        <Calendar className="h-5 w-5 text-[#DB2777]" />
                        <h3 className="font-display text-xl font-semibold text-[#1F1926]">
                          Booking Treatment / Konsultasi
                        </h3>
                      </div>
                      <p className="text-xs text-[#6B5E76]">
                        Isi formulir ini untuk berkonsultasi atau memesan jadwal perawatan langsung bersama tim klinik kami.
                      </p>

                      <input
                        type="text"
                        required
                        value={bookingForm.fullName}
                        onChange={(e) => setBookingForm({ ...bookingForm, fullName: e.target.value })}
                        placeholder="Nama lengkap Anda"
                        className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="tel"
                          required
                          value={bookingForm.phone}
                          onChange={(e) => setBookingForm({ ...bookingForm, phone: e.target.value })}
                          placeholder="No. WhatsApp"
                          className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={bookingForm.instagramUsername}
                          onChange={(e) => setBookingForm({ ...bookingForm, instagramUsername: e.target.value })}
                          placeholder="Instagram (opsional)"
                          className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                        />
                      </div>
                      <select
                        value={bookingForm.treatmentId}
                        onChange={(e) => setBookingForm({ ...bookingForm, treatmentId: e.target.value })}
                        className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Konsultasi Umum / Pilih Treatment</option>
                        {clinicTreatments.map((tr) => (
                          <option key={tr.id} value={tr.id}>
                            {tr.name} — {formatRupiah(tr.base_price)}
                          </option>
                        ))}
                      </select>
                      <div className="grid grid-cols-2 gap-2.5">
                        <input
                          type="date"
                          value={bookingForm.appointmentDate}
                          onChange={(e) => setBookingForm({ ...bookingForm, appointmentDate: e.target.value })}
                          className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 font-mono text-xs"
                        />
                        <input
                          type="time"
                          value={bookingForm.appointmentTime}
                          onChange={(e) => setBookingForm({ ...bookingForm, appointmentTime: e.target.value })}
                          className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 font-mono text-xs"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={bookingForm.notes}
                        onChange={(e) => setBookingForm({ ...bookingForm, notes: e.target.value })}
                        placeholder="Keluhan kulit atau catatan jadwal..."
                        className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                      />
                      <button
                        type="submit"
                        disabled={bookingBusy}
                        className="w-full rounded-lg bg-[#9333EA] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7E22CE] disabled:opacity-60"
                      >
                        {bookingBusy ? 'Mengirim...' : 'Kirim Permintaan / Booking'}
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Footer */}
          <footer className="border-t border-[#EFE7EE] bg-[#FDFBFC]/90 px-4 py-8 sm:px-6 lg:px-8">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 text-xs text-[#6B5E76]">
              <div>
                <p className="font-display text-base font-semibold text-[#1F1926]">GlowCare Skincare</p>
                <p className="mt-1">Marketplace Skincare &amp; Sistem Manajemen Hubungan Pelanggan Terpadu.</p>
              </div>
              <div className="flex flex-wrap items-center gap-6">
                <button type="button" onClick={() => navigateView('store')} className="hover:text-[#DB2777]">
                  Belanja Skincare
                </button>
                <button
                  type="button"
                  onClick={() => (customer ? navigateView('account') : setAuthModalOpen(true))}
                  className="hover:text-[#DB2777]"
                >
                  Akun Pelanggan
                </button>
                <button type="button" onClick={() => navigateView('crm')} className="font-medium text-[#9333EA] hover:underline">
                  Portal Karyawan (CRM)
                </button>
              </div>
            </div>
          </footer>
        </main>
      )}

      {/* Modals & Drawers */}
      <CustomerAuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={handleCustomerLoginSuccess}
      />

      <ProductDetailModal
        product={selectedProduct}
        isWishlisted={selectedProduct ? wishlistIds.includes(selectedProduct.id) : false}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
        onToggleWishlist={handleToggleWishlist}
      />

      <CartCheckoutDrawer
        isOpen={cartOpen}
        customer={customer}
        cartItems={activeCart}
        addresses={addresses}
        promos={promos}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onRequireLogin={() => {
          setCartOpen(false);
          setAuthModalOpen(true);
        }}
        onAddressCreated={(nextAddresses) => setAddresses(nextAddresses)}
        onCheckoutSuccess={async (orderNum) => {
          await Promise.all([loadCustomerOverview(), loadStoreBootstrap()]);
          showToast(`Pesanan ${orderNum} berhasil dibuat!`);
        }}
      />

      <RoutineBuilderModal
        isOpen={routineBuilderOpen}
        products={products}
        customer={customer}
        onClose={() => setRoutineBuilderOpen(false)}
        onAddBundleToCart={handleAddBundleToCart}
        onOpenProduct={(p) => {
          setRoutineBuilderOpen(false);
          setSelectedProduct(p);
        }}
        onRequireLogin={() => {
          setAuthModalOpen(true);
          showToast('Masuk sebagai pelanggan untuk menyimpan rutinitas ke akun Anda.');
        }}
        onRoutineSaved={(nextRoutines, message) => {
          setSavedRoutines(nextRoutines);
          showToast(message);
        }}
      />
    </div>
  );
}
