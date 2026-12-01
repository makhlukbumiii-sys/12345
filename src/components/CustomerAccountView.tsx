import React, { useState } from 'react';
import {
  User,
  Package,
  MapPin,
  Heart,
  MessageSquare,
  Star,
  CheckCircle2,
  Trash2,
  Plus,
  LogOut,
  ShoppingBag,
  ShieldAlert,
  Sparkles,
  Sun,
  Moon,
} from 'lucide-react';
import { apiRequest, formatDateId, formatRupiah, getDiscountedPrice } from '../api';
import type {
  Customer,
  CustomerAddress,
  CustomerTicket,
  LoyaltyProgram,
  Order,
  Product,
  SavedRoutine,
} from '../types';

interface CustomerAccountViewProps {
  customer: Customer;
  addresses: CustomerAddress[];
  orders: Order[];
  wishlistIds: number[];
  products: Product[];
  recommendations: Product[];
  tickets: CustomerTicket[];
  loyaltyPrograms: LoyaltyProgram[];
  savedRoutines: SavedRoutine[];
  onRefresh: () => Promise<void>;
  onAddToCart: (product: Product, quantity: number) => void;
  onAddBundleToCart: (bundleProducts: Product[]) => Promise<void> | void;
  onOpenRoutineBuilder: () => void;
  onRoutinesChanged: (routines: SavedRoutine[]) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenProduct: (product: Product) => void;
  onLogout: () => void;
  onBackToShop: () => void;
}

const ORDER_STATUS_TABS = [
  'Semua',
  'Menunggu pembayaran',
  'Pembayaran berhasil',
  'Pesanan diproses',
  'Pesanan dikirim',
  'Pesanan selesai',
  'Pesanan dibatalkan',
];

const SKIN_TYPES = ['Normal', 'Berminyak', 'Kering', 'Kombinasi', 'Sensitif', 'Berjerawat'];

export const CustomerAccountView: React.FC<CustomerAccountViewProps> = ({
  customer,
  addresses,
  orders,
  wishlistIds,
  products,
  recommendations,
  tickets,
  loyaltyPrograms,
  savedRoutines,
  onRefresh,
  onAddToCart,
  onAddBundleToCart,
  onOpenRoutineBuilder,
  onRoutinesChanged,
  onToggleWishlist,
  onOpenProduct,
  onLogout,
  onBackToShop,
}) => {
  const [activeTab, setActiveTab] = useState<'orders' | 'routines' | 'profile' | 'addresses' | 'wishlist' | 'cs'>('orders');
  const [orderFilter, setOrderFilter] = useState('Semua');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Profile form
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [skinType, setSkinType] = useState(customer.skin_type);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyCodePreview, setVerifyCodePreview] = useState('');

  // Address form
  const [showAddrForm, setShowAddrForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Rumah');
  const [recipientName, setRecipientName] = useState(customer.name);
  const [addrPhone, setAddrPhone] = useState(customer.phone);
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');

  // Review form state
  const [reviewTarget, setReviewTarget] = useState<{
    orderId: number;
    productId: number;
    productName: string;
  } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // CS ticket form
  const [ticketType, setTicketType] = useState<'Keluhan' | 'Pertanyaan' | 'Pengembalian Barang'>('Pertanyaan');
  const [ticketOrderNum, setTicketOrderNum] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');

  const wishlistedProducts = products.filter((p) => wishlistIds.includes(p.id));
  const filteredOrders =
    orderFilter === 'Semua' ? orders : orders.filter((o) => o.order_status === orderFilter);

  const currentLoyalty =
    [...loyaltyPrograms].reverse().find((lp) => customer.loyalty_points >= lp.min_points) ??
    loyaltyPrograms[0];

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await apiRequest('/api/customer/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, phone, skin_type: skinType }),
      });
      await onRefresh();
      setNotice('Profil berhasil diperbarui.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestVerifyCode = async () => {
    setError('');
    try {
      const res = await apiRequest<{ verificationCodePreview: string }>('/api/auth/customer/resend-verification', {
        method: 'POST',
      });
      setVerifyCodePreview(res.verificationCodePreview);
      setVerifyCode(res.verificationCodePreview);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim kode.');
    }
  };

  const handleVerifyAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/api/auth/customer/verify', {
        method: 'POST',
        body: JSON.stringify({ code: verifyCode }),
      });
      await onRefresh();
      setNotice('Akun Anda berhasil diverifikasi.');
      setVerifyCodePreview('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kode verifikasi salah.');
    }
  };

  const handleAddAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipient_name: recipientName,
          phone: addrPhone,
          address_line: addressLine,
          city,
          postal_code: postalCode,
          is_default: addresses.length === 0,
        }),
      });
      setShowAddrForm(false);
      setAddressLine('');
      setCity('');
      setPostalCode('');
      await onRefresh();
      setNotice('Alamat pengiriman baru berhasil ditambahkan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan alamat.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    await apiRequest(`/api/customer/addresses/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const handleDeleteRoutine = async (id: number) => {
    setError('');
    try {
      const res = await apiRequest<{ routines: SavedRoutine[] }>(`/api/customer/routines/${id}`, {
        method: 'DELETE',
      });
      onRoutinesChanged(res.routines);
      setNotice('Rutinitas tersimpan berhasil dihapus.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus rutinitas.');
    }
  };

  const handleOrderAction = async (orderId: number, action: 'pay' | 'confirm-received' | 'cancel') => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await apiRequest(`/api/customer/orders/${orderId}/${action}`, { method: 'PUT' });
      await onRefresh();
      setNotice(
        action === 'pay'
          ? 'Pembayaran berhasil dikonfirmasi.'
          : action === 'confirm-received'
          ? 'Pesanan selesai. Sekarang Anda dapat memberikan ulasan produk.'
          : 'Pesanan berhasil dibatalkan.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui status pesanan.');
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/customer/reviews', {
        method: 'POST',
        body: JSON.stringify({
          orderId: reviewTarget.orderId,
          productId: reviewTarget.productId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      setReviewTarget(null);
      setReviewComment('');
      setReviewRating(5);
      await onRefresh();
      setNotice('Terima kasih! Ulasan dan rating Anda telah dipublikasikan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim ulasan.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await apiRequest('/api/customer/tickets', {
        method: 'POST',
        body: JSON.stringify({
          type: ticketType,
          orderNumber: ticketOrderNum,
          subject: ticketSubject,
          message: ticketMessage,
        }),
      });
      setTicketSubject('');
      setTicketMessage('');
      setTicketOrderNum('');
      await onRefresh();
      setNotice('Tiket layanan pelanggan berhasil dikirim. Tim kami akan segera merespons.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EFE7EE] pb-6">
        <div>
          <p className="text-xs font-medium text-[#9333EA]">
            Akun Pelanggan · {customer.segment} · {currentLoyalty?.name || 'Member'} ({customer.loyalty_points} Poin)
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#1F1926]">
            Halo, {customer.name}
          </h1>
          <p className="mt-1 text-sm text-[#6B5E76]">
            {customer.email} · Jenis kulit: {customer.skin_type} ·{' '}
            {customer.is_verified === 1 ? (
              <span className="font-medium text-emerald-700">Akun Terverifikasi</span>
            ) : (
              <span className="font-medium text-amber-700">Belum Terverifikasi</span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBackToShop}
            className="rounded-lg border border-[#E6DCE6] bg-white px-4 py-2 text-sm font-medium text-[#1F1926] hover:bg-[#FDF2F6]"
          >
            Kembali Belanja
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-100"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </div>

      {notice && (
        <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Navigation */}
        <aside className="lg:col-span-3 space-y-1">
          {[
            { id: 'orders', label: 'Riwayat Pesanan', icon: Package, count: orders.length },
            { id: 'routines', label: 'Rutinitas Saya', icon: Sparkles, count: savedRoutines.length },
            { id: 'profile', label: 'Profil & Verifikasi', icon: User },
            { id: 'addresses', label: 'Alamat Pengiriman', icon: MapPin, count: addresses.length },
            { id: 'wishlist', label: 'Produk Favorit', icon: Heart, count: wishlistedProducts.length },
            { id: 'cs', label: 'Bantuan & Komplain', icon: MessageSquare, count: tickets.length },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id as typeof activeTab)}
                className={`flex w-full items-center justify-between rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#FDF2F6] text-[#DB2777]'
                    : 'text-[#4A3F55] hover:bg-[#F5F3FF] hover:text-[#1F1926]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4" />
                  {item.label}
                </span>
                {typeof item.count === 'number' && (
                  <span className="font-mono text-xs tabular-nums text-[#6B5E76]">{item.count}</span>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content */}
        <div className="lg:col-span-9 space-y-8">
          {activeTab === 'orders' && (
            <section>
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[#EFE7EE] bg-white p-1.5">
                {ORDER_STATUS_TABS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderFilter(st)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                      orderFilter === st
                        ? 'bg-[#DB2777] text-white'
                        : 'text-[#6B5E76] hover:bg-[#FDF2F6] hover:text-[#1F1926]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>

              {filteredOrders.length === 0 ? (
                <div className="mt-6 rounded-xl border border-[#EFE7EE] bg-white p-10 text-center">
                  <Package className="mx-auto h-10 w-10 text-[#D8B4FE]" />
                  <p className="mt-3 text-sm font-medium text-[#1F1926]">
                    Belum ada pesanan pada status "{orderFilter}".
                  </p>
                  <button
                    type="button"
                    onClick={onBackToShop}
                    className="mt-4 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                  >
                    Belanja Sekarang
                  </button>
                </div>
              ) : (
                <div className="mt-5 space-y-4">
                  {filteredOrders.map((order) => (
                    <div key={order.id} className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE7EE] pb-3 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-[#6B5E76]">
                          <span className="font-mono font-semibold text-[#1F1926]">{order.order_number}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateId(order.created_at)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{order.payment_method}</span>
                          {order.tracking_number && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#7C3AED]">
                                Resi {order.shipping_courier}: {order.tracking_number}
                              </span>
                            </>
                          )}
                        </div>
                        <span className="font-semibold text-[#9333EA]">{order.order_status}</span>
                      </div>

                      <div className="divide-y divide-[#EFE7EE] py-2">
                        {order.items.map((it) => {
                          const alreadyReviewed = order.reviewedProductIds?.includes(it.product_id);
                          return (
                            <div key={it.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={it.product_image}
                                  alt={it.product_name}
                                  referrerPolicy="no-referrer"
                                  className="h-14 w-14 rounded-lg border border-[#EFE7EE] object-cover"
                                />
                                <div>
                                  <p className="text-sm font-medium text-[#1F1926]">{it.product_name}</p>
                                  <p className="text-xs text-[#6B5E76] tabular-nums">
                                    {it.quantity} x {formatRupiah(it.unit_price)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-3">
                                <span className="font-mono text-sm font-semibold text-[#1F1926] tabular-nums">
                                  {formatRupiah(it.subtotal)}
                                </span>
                                {order.order_status === 'Pesanan selesai' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReviewTarget({
                                        orderId: order.id,
                                        productId: it.product_id,
                                        productName: it.product_name,
                                      })
                                    }
                                    className="rounded-lg border border-[#E9D5FF] bg-[#F5F3FF] px-3 py-1.5 text-xs font-semibold text-[#7C3AED] hover:bg-[#EDE9FE]"
                                  >
                                    {alreadyReviewed ? 'Edit Ulasan' : 'Beri Ulasan'}
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE7EE] pt-3">
                        <div className="text-xs text-[#6B5E76]">
                          Total Pembayaran:{' '}
                          <span className="font-mono text-base font-semibold text-[#DB2777] tabular-nums">
                            {formatRupiah(order.total_amount)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {order.order_status === 'Menunggu pembayaran' && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleOrderAction(order.id, 'pay')}
                                className="rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                              >
                                Bayar Sekarang
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleOrderAction(order.id, 'cancel')}
                                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                Batalkan
                              </button>
                            </>
                          )}
                          {order.order_status === 'Pesanan dikirim' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleOrderAction(order.id, 'confirm-received')}
                              className="rounded-lg bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                            >
                              Pesanan Diterima
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Personalized Product Recommendations */}
              {recommendations.length > 0 && (
                <div className="mt-10 border-t border-[#EFE7EE] pt-8">
                  <h2 className="font-display text-xl font-semibold text-[#1F1926]">
                    Rekomendasi Khusus Kulit {customer.skin_type} Anda
                  </h2>
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {recommendations.map((p) => (
                      <div key={p.id} className="rounded-xl border border-[#EFE7EE] bg-white p-3">
                        <img
                          src={p.image_url}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          onClick={() => onOpenProduct(p)}
                          className="aspect-4/3 w-full cursor-pointer rounded-lg object-cover"
                        />
                        <p className="mt-2.5 text-xs text-[#9333EA]">{p.category_name}</p>
                        <h4
                          onClick={() => onOpenProduct(p)}
                          className="mt-0.5 cursor-pointer truncate text-sm font-semibold text-[#1F1926] hover:text-[#DB2777]"
                        >
                          {p.name}
                        </h4>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="font-mono text-sm font-semibold text-[#DB2777] tabular-nums">
                            {formatRupiah(getDiscountedPrice(p.price, p.discount_percent))}
                          </span>
                          <button
                            type="button"
                            onClick={() => onAddToCart(p, 1)}
                            className="rounded-md bg-[#FDF2F6] px-2.5 py-1 text-xs font-semibold text-[#DB2777] hover:bg-[#FCE7F3]"
                          >
                            + Keranjang
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {activeTab === 'routines' && (
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-semibold text-[#1F1926]">
                    Rutinitas Skincare Tersimpan ({savedRoutines.length})
                  </h2>
                  <p className="mt-1 text-xs text-[#6B5E76]">
                    Jadwal produk pagi &amp; malam yang diracik khusus sesuai jenis kulit Anda
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenRoutineBuilder}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                >
                  <Sparkles className="h-4 w-4" /> Buat Rutinitas Baru
                </button>
              </div>

              {savedRoutines.length === 0 ? (
                <div className="rounded-xl border border-[#EFE7EE] bg-white p-10 text-center">
                  <Sparkles className="mx-auto h-10 w-10 text-[#D8B4FE]" />
                  <p className="mt-3 text-sm font-medium text-[#1F1926]">
                    Belum ada rutinitas skincare tersimpan.
                  </p>
                  <p className="mt-1 text-xs text-[#6B5E76]">
                    Gunakan Skincare Routine Builder 3 langkah untuk mendapatkan susunan AM &amp; PM paling cocok.
                  </p>
                  <button
                    type="button"
                    onClick={onOpenRoutineBuilder}
                    className="mt-4 rounded-lg bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                  >
                    Mulai Rancang Rutinitas
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {savedRoutines.map((routine) => {
                    const amItems = routine.am_product_ids
                      .map((id) => products.find((p) => p.id === id))
                      .filter((p): p is Product => Boolean(p));
                    const pmItems = routine.pm_product_ids
                      .map((id) => products.find((p) => p.id === id))
                      .filter((p): p is Product => Boolean(p));
                    const uniqueBundle = Array.from(
                      new Map([...amItems, ...pmItems].map((p) => [p.id, p])).values()
                    );
                    const totalPrice = uniqueBundle.reduce(
                      (sum, p) => sum + getDiscountedPrice(p.price, p.discount_percent),
                      0
                    );

                    return (
                      <div key={routine.id} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-4">
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFE7EE] pb-3">
                          <div>
                            <h3 className="text-base font-semibold text-[#1F1926]">{routine.title}</h3>
                            <p className="mt-1 text-xs text-[#6B5E76]">
                              Kulit {routine.skin_type}
                              {routine.concerns.length > 0 ? ` · ${routine.concerns.join(' · ')}` : ''}
                              {` · ${formatDateId(routine.created_at)}`}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={uniqueBundle.length === 0}
                              onClick={() => onAddBundleToCart(uniqueBundle)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#BE185D] disabled:opacity-50"
                            >
                              <ShoppingBag className="h-3.5 w-3.5" /> Tambah Paket ({formatRupiah(totalPrice)})
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteRoutine(routine.id)}
                              aria-label="Hapus rutinitas"
                              className="rounded-lg border border-[#E6DCE6] p-2 text-[#8F809B] hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                          <div className="rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-3.5">
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#DB2777]">
                              <Sun className="h-3.5 w-3.5" /> Rutinitas Pagi (AM)
                            </p>
                            <div className="mt-2.5 space-y-2">
                              {amItems.map((p, idx) => (
                                <div key={`am-${routine.id}-${p.id}`} className="flex items-center gap-2.5 text-xs">
                                  <span className="font-mono text-[#8F809B] tabular-nums">{idx + 1}.</span>
                                  <img
                                    src={p.image_url}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    className="h-8 w-8 rounded-md object-cover border border-[#EFE7EE]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(p)}
                                    className="truncate font-medium text-[#1F1926] hover:text-[#DB2777]"
                                  >
                                    {p.name}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-3.5">
                            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#7C3AED]">
                              <Moon className="h-3.5 w-3.5" /> Rutinitas Malam (PM)
                            </p>
                            <div className="mt-2.5 space-y-2">
                              {pmItems.map((p, idx) => (
                                <div key={`pm-${routine.id}-${p.id}`} className="flex items-center gap-2.5 text-xs">
                                  <span className="font-mono text-[#8F809B] tabular-nums">{idx + 1}.</span>
                                  <img
                                    src={p.image_url}
                                    alt={p.name}
                                    referrerPolicy="no-referrer"
                                    className="h-8 w-8 rounded-md object-cover border border-[#EFE7EE]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => onOpenProduct(p)}
                                    className="truncate font-medium text-[#1F1926] hover:text-[#7C3AED]"
                                  >
                                    {p.name}
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {activeTab === 'profile' && (
            <section className="space-y-6">
              {customer.is_verified === 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-5">
                  <div className="flex items-start gap-3">
                    <ShieldAlert className="mt-0.5 h-5 w-5 text-amber-700" />
                    <div className="flex-1">
                      <h3 className="text-sm font-semibold text-amber-900">Verifikasi Akun Diperlukan</h3>
                      <p className="mt-1 text-xs text-amber-800">
                        Verifikasi akun untuk mendapatkan perlindungan keamanan penuh dan klaim voucher pelanggan baru.
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleRequestVerifyCode}
                          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          Buat Kode Verifikasi
                        </button>
                        {verifyCodePreview && (
                          <span className="font-mono text-xs font-semibold text-[#7C3AED]">
                            Kode: {verifyCodePreview}
                          </span>
                        )}
                      </div>
                      <form onSubmit={handleVerifyAccount} className="mt-3 flex max-w-xs gap-2">
                        <input
                          type="text"
                          required
                          value={verifyCode}
                          onChange={(e) => setVerifyCode(e.target.value)}
                          placeholder="Kode 6 digit"
                          className="flex-1 rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-mono text-sm"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-[#DB2777] px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          Verifikasi
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              )}

              <form onSubmit={handleSaveProfile} className="rounded-xl border border-[#EFE7EE] bg-white p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#1F1926]">Informasi Profil Pelanggan</h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nama Lengkap</label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nomor Telepon</label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Email</label>
                    <input
                      type="text"
                      disabled
                      value={customer.email}
                      className="w-full rounded-lg border border-[#EFE7EE] bg-[#FDFBFC] px-3 py-2 text-sm text-[#6B5E76]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Jenis Kulit</label>
                    <select
                      value={skinType}
                      onChange={(e) => setSkinType(e.target.value)}
                      className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                    >
                      {SKIN_TYPES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#DB2777] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#BE185D]"
                >
                  {busy ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </form>

              <div className="rounded-xl border border-[#EFE7EE] bg-white p-6">
                <h3 className="font-display text-lg font-semibold text-[#1F1926]">Program Loyalitas GlowCare</h3>
                <p className="mt-1 text-sm text-[#6B5E76]">
                  Poin Anda saat ini:{' '}
                  <span className="font-mono font-semibold text-[#9333EA] tabular-nums">
                    {customer.loyalty_points} Poin
                  </span>
                </p>
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {loyaltyPrograms.map((lp) => {
                    const unlocked = customer.loyalty_points >= lp.min_points;
                    return (
                      <div
                        key={lp.id}
                        className={`rounded-xl border p-4 ${
                          unlocked ? 'border-[#9333EA] bg-[#F5F3FF]' : 'border-[#EFE7EE] bg-[#FDFBFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-[#1F1926]">{lp.name}</span>
                          {unlocked && <CheckCircle2 className="h-4 w-4 text-[#7C3AED]" />}
                        </div>
                        <p className="mt-1 font-mono text-xs text-[#6B5E76] tabular-nums">
                          Min. {lp.min_points} Poin
                        </p>
                        <p className="mt-2 text-xs font-medium text-[#DB2777]">{lp.discount_perk}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {activeTab === 'addresses' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-xl font-semibold text-[#1F1926]">Daftar Alamat Pengiriman</h2>
                <button
                  type="button"
                  onClick={() => setShowAddrForm((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-4 py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                >
                  <Plus className="h-4 w-4" />
                  Tambah Alamat
                </button>
              </div>

              {showAddrForm && (
                <form onSubmit={handleAddAddress} className="rounded-xl border border-[#EFE7EE] bg-white p-5 space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <input
                      type="text"
                      required
                      value={addrLabel}
                      onChange={(e) => setAddrLabel(e.target.value)}
                      placeholder="Label (Rumah / Kantor)"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Nama Penerima"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                    <input
                      type="tel"
                      required
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="No. Telepon"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                  </div>
                  <input
                    type="text"
                    required
                    value={addressLine}
                    onChange={(e) => setAddressLine(e.target.value)}
                    placeholder="Alamat lengkap jalan, nomor rumah, kecamatan"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Kota / Kabupaten"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                    <input
                      type="text"
                      required
                      value={postalCode}
                      onChange={(e) => setPostalCode(e.target.value)}
                      placeholder="Kode Pos"
                      className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="rounded-lg bg-[#9333EA] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                  >
                    Simpan Alamat
                  </button>
                </form>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {addresses.map((addr) => (
                  <div key={addr.id} className="rounded-xl border border-[#EFE7EE] bg-white p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-sm font-semibold text-[#1F1926]">
                          {addr.label}{' '}
                          {addr.is_default === 1 && (
                            <span className="ml-1 text-xs font-medium text-[#DB2777]">· Alamat Utama</span>
                          )}
                        </p>
                        <p className="mt-1 text-xs font-medium text-[#4A3F55]">
                          {addr.recipient_name} · {addr.phone}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteAddress(addr.id)}
                        className="rounded-md p-1.5 text-[#8F809B] hover:bg-red-50 hover:text-red-600"
                        aria-label="Hapus alamat"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="mt-2 text-sm text-[#6B5E76]">
                      {addr.address_line}, {addr.city} {addr.postal_code}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {activeTab === 'wishlist' && (
            <section>
              <h2 className="font-display text-xl font-semibold text-[#1F1926]">
                Wishlist & Produk Favorit ({wishlistedProducts.length})
              </h2>
              {wishlistedProducts.length === 0 ? (
                <p className="mt-4 rounded-xl border border-[#EFE7EE] bg-white p-8 text-center text-sm text-[#6B5E76]">
                  Belum ada produk favorit. Tekan ikon hati pada produk skincare untuk menyimpannya di sini.
                </p>
              ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {wishlistedProducts.map((p) => (
                    <div key={p.id} className="rounded-xl border border-[#EFE7EE] bg-white p-4">
                      <img
                        src={p.image_url}
                        alt={p.name}
                        referrerPolicy="no-referrer"
                        onClick={() => onOpenProduct(p)}
                        className="aspect-4/3 w-full cursor-pointer rounded-lg object-cover"
                      />
                      <p className="mt-3 text-xs text-[#9333EA]">{p.category_name}</p>
                      <h4
                        onClick={() => onOpenProduct(p)}
                        className="mt-0.5 cursor-pointer truncate text-sm font-semibold text-[#1F1926]"
                      >
                        {p.name}
                      </h4>
                      <p className="mt-1 font-mono text-sm font-semibold text-[#DB2777] tabular-nums">
                        {formatRupiah(getDiscountedPrice(p.price, p.discount_percent))}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          onClick={() => onAddToCart(p, 1)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#DB2777] py-2 text-xs font-semibold text-white hover:bg-[#BE185D]"
                        >
                          <ShoppingBag className="h-3.5 w-3.5" /> Keranjang
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleWishlist(p.id)}
                          className="rounded-lg border border-[#E6DCE6] px-3 py-2 text-xs text-[#6B5E76] hover:bg-red-50 hover:text-red-600"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {activeTab === 'cs' && (
            <section className="space-y-6">
              <form onSubmit={handleCreateTicket} className="rounded-xl border border-[#EFE7EE] bg-white p-6 space-y-4">
                <h2 className="font-display text-xl font-semibold text-[#1F1926]">
                  Hubungi Layanan Pelanggan & Pengembalian
                </h2>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Kategori</label>
                    <select
                      value={ticketType}
                      onChange={(e) => setTicketType(e.target.value as typeof ticketType)}
                      className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm"
                    >
                      <option value="Pertanyaan">Pertanyaan Produk / Pesanan</option>
                      <option value="Keluhan">Keluhan Layanan</option>
                      <option value="Pengembalian Barang">Pengajuan Pengembalian Barang</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Nomor Pesanan (Opsional)</label>
                    <input
                      type="text"
                      value={ticketOrderNum}
                      onChange={(e) => setTicketOrderNum(e.target.value)}
                      placeholder="Contoh: GC-20261130-1008"
                      className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Subjek</label>
                  <input
                    type="text"
                    required
                    value={ticketSubject}
                    onChange={(e) => setTicketSubject(e.target.value)}
                    placeholder="Ringkasan kendala atau pertanyaan Anda"
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[#4A3F55]">Detail Pesan</label>
                  <textarea
                    required
                    rows={3}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder="Tuliskan penjelasan detail..."
                    className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-lg bg-[#9333EA] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#7E22CE]"
                >
                  Kirim ke Customer Service
                </button>
              </form>

              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-[#1F1926]">Riwayat Tiket Layanan Anda</h3>
                {tickets.map((t) => (
                  <div key={t.id} className="rounded-xl border border-[#EFE7EE] bg-white p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#1F1926]">
                        {t.type} · {t.subject}
                      </span>
                      <span className="font-semibold text-[#9333EA]">{t.status}</span>
                    </div>
                    <p className="mt-2 text-sm text-[#4A3F55]">{t.message}</p>
                    {t.employee_response && (
                      <div className="mt-3 rounded-lg bg-[#F5F3FF] p-3 text-xs text-[#4C1D95]">
                        <span className="font-semibold">Tanggapan Tim GlowCare:</span> {t.employee_response}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Review Modal */}
      {reviewTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/50 p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-xl border border-[#EFE7EE] bg-white p-6 shadow-xl space-y-4"
          >
            <h3 className="font-display text-xl font-semibold text-[#1F1926]">Beri Rating & Ulasan</h3>
            <p className="text-sm text-[#6B5E76]">{reviewTarget.productName}</p>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Penilaian Bintang</label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setReviewRating(star)}
                    className="rounded-lg border border-[#EFE7EE] p-2 hover:bg-[#FDF2F6]"
                  >
                    <Star
                      className={`h-6 w-6 ${
                        star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-gray-300'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Ulasan Anda</label>
              <textarea
                required
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Ceritakan pengalaman Anda menggunakan produk ini..."
                className="w-full rounded-lg border border-[#E6DCE6] p-3 text-sm focus:border-[#DB2777] focus:outline-none"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="rounded-lg border border-[#E6DCE6] px-4 py-2 text-sm text-[#6B5E76]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-lg bg-[#DB2777] px-4 py-2 text-sm font-semibold text-white hover:bg-[#BE185D]"
              >
                Kirim Ulasan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
