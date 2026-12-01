import React, { useState } from 'react';
import { X, Minus, Plus, Trash2, MapPin, CreditCard, Truck, Ticket, CheckCircle2, ShoppingBag } from 'lucide-react';
import { apiRequest, formatRupiah, getDiscountedPrice } from '../api';
import type { CartItem, Customer, CustomerAddress, Promo } from '../types';

interface CartCheckoutDrawerProps {
  isOpen: boolean;
  customer: Customer | null;
  cartItems: CartItem[];
  addresses: CustomerAddress[];
  promos: Promo[];
  onClose: () => void;
  onUpdateQty: (productId: number, qty: number) => void;
  onRemoveItem: (productId: number) => void;
  onRequireLogin: () => void;
  onAddressCreated: (addresses: CustomerAddress[]) => void;
  onCheckoutSuccess: (orderNumber: string) => void;
}

const PAYMENT_METHODS = [
  'QRIS / E-Wallet (GoPay, OVO, Dana)',
  'Transfer Bank BCA',
  'Transfer Bank Mandiri',
  'COD (Bayar di Tempat)',
];

const COURIERS = [
  'GlowExpress Reguler (Estimasi 2-3 hari)',
  'J&T Express (Estimasi 2-3 hari)',
  'SiCepat Reguler (Estimasi 2-4 hari)',
  'GlowExpress Instan (Same Day)',
];

export const CartCheckoutDrawer: React.FC<CartCheckoutDrawerProps> = ({
  isOpen,
  customer,
  cartItems,
  addresses,
  promos,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onRequireLogin,
  onAddressCreated,
  onCheckoutSuccess,
}) => {
  const [step, setStep] = useState<'cart' | 'checkout' | 'success'>('cart');
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [showAddAddress, setShowAddAddress] = useState(false);

  // New address state
  const [addrLabel, setAddrLabel] = useState('Rumah');
  const [recipientName, setRecipientName] = useState('');
  const [addrPhone, setAddrPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [postalCode, setPostalCode] = useState('');

  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
  const [shippingCourier, setShippingCourier] = useState(COURIERS[0]);
  const [voucherInput, setVoucherInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<Promo | null>(null);
  const [notes, setNotes] = useState('');
  const [payImmediately, setPayImmediately] = useState(true);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [createdOrderNumber, setCreatedOrderNumber] = useState('');

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((sum, item) => {
    const unit = getDiscountedPrice(item.price, item.discount_percent);
    return sum + unit * item.quantity;
  }, 0);

  let discountAmount = 0;
  if (appliedPromo) {
    discountAmount =
      appliedPromo.discount_type === 'percent'
        ? Math.round((subtotal * appliedPromo.discount_value) / 100)
        : Math.min(subtotal, appliedPromo.discount_value);
  }

  const freeShippingEligible = subtotal - discountAmount >= 250000;
  const shippingCost = cartItems.length === 0 ? 0 : freeShippingEligible ? 0 : shippingCourier.includes('Instan') ? 25000 : 15000;
  const grandTotal = Math.max(0, subtotal - discountAmount + shippingCost);

  const effectiveAddressId =
    selectedAddressId ?? addresses.find((a) => a.is_default === 1)?.id ?? addresses[0]?.id ?? null;

  const eligiblePromos = promos.filter(
    (p) => p.is_active === 1 && (p.target_segment === 'Semua' || (customer && p.target_segment === customer.segment))
  );

  const handleApplyVoucher = (codeText?: string) => {
    setError('');
    const code = (codeText ?? voucherInput).trim().toUpperCase();
    if (!code) {
      setAppliedPromo(null);
      return;
    }
    const found = promos.find((p) => p.code.toUpperCase() === code && p.is_active === 1);
    if (!found) {
      setError(`Kode voucher "${code}" tidak ditemukan atau sudah tidak berlaku.`);
      return;
    }
    if (found.target_segment !== 'Semua' && (!customer || found.target_segment !== customer.segment)) {
      setError(`Voucher ${found.code} khusus untuk segmen ${found.target_segment}.`);
      return;
    }
    if (subtotal < found.min_purchase) {
      setError(`Minimal belanja untuk voucher ${found.code} adalah ${formatRupiah(found.min_purchase)}.`);
      return;
    }
    setVoucherInput(found.code);
    setAppliedPromo(found);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ id: number; addresses: CustomerAddress[] }>('/api/customer/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipient_name: recipientName,
          phone: addrPhone,
          address_line: addressLine,
          city,
          postal_code: postalCode,
          is_default: true,
        }),
      });
      onAddressCreated(res.addresses);
      setSelectedAddressId(res.id);
      setShowAddAddress(false);
      setRecipientName('');
      setAddrPhone('');
      setAddressLine('');
      setCity('');
      setPostalCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan alamat.');
    } finally {
      setLoading(false);
    }
  };

  const handlePlaceOrder = async () => {
    setError('');
    if (!customer) {
      onRequireLogin();
      return;
    }
    if (!effectiveAddressId) {
      setError('Tambahkan atau pilih alamat pengiriman terlebih dahulu.');
      setShowAddAddress(true);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ orderNumber: string }>('/api/customer/orders/checkout', {
        method: 'POST',
        body: JSON.stringify({
          addressId: effectiveAddressId,
          paymentMethod,
          shippingCourier,
          voucherCode: appliedPromo?.code || '',
          notes,
          payImmediately,
        }),
      });
      setCreatedOrderNumber(res.orderNumber);
      setStep('success');
      onCheckoutSuccess(res.orderNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Checkout gagal diproses.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#1F1926]/45 backdrop-blur-xs">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-[#EFE7EE] bg-white shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between border-b border-[#EFE7EE] px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1F1926]">
              {step === 'cart' && `Keranjang Belanja (${cartItems.reduce((a, b) => a + b.quantity, 0)})`}
              {step === 'checkout' && 'Checkout Pesanan'}
              {step === 'success' && 'Pesanan Berhasil Dibuat'}
            </h2>
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  setError('');
                }}
                className="text-xs font-medium text-[#9333EA] hover:underline"
              >
                Kembali ke keranjang
              </button>
            )}
          </div>
          <button
            onClick={() => {
              setStep('cart');
              onClose();
            }}
            aria-label="Tutup keranjang"
            className="rounded-lg p-2 text-[#6B5E76] hover:bg-[#FDF2F6] hover:text-[#1F1926]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {step === 'success' ? (
            <div className="py-8 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F5F3FF] text-[#7C3AED]">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h3 className="mt-4 font-display text-2xl font-semibold text-[#1F1926]">
                Terima Kasih Telah Berbelanja
              </h3>
              <p className="mt-2 text-sm text-[#6B5E76]">
                Pesanan Anda telah tercatat di sistem GlowCare Skincare dan dapat dipantau secara langsung.
              </p>
              <div className="mt-6 rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-4 text-left text-sm">
                <div className="flex justify-between py-1">
                  <span className="text-[#6B5E76]">Nomor Pesanan</span>
                  <span className="font-mono font-semibold text-[#1F1926]">{createdOrderNumber}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#6B5E76]">Metode Pembayaran</span>
                  <span className="font-medium text-[#1F1926]">{paymentMethod}</span>
                </div>
                <div className="flex justify-between py-1">
                  <span className="text-[#6B5E76]">Status Awal</span>
                  <span className="font-semibold text-[#9333EA]">
                    {paymentMethod.includes('COD')
                      ? 'Pesanan diproses'
                      : payImmediately
                      ? 'Pembayaran berhasil'
                      : 'Menunggu pembayaran'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setStep('cart');
                  onClose();
                }}
                className="mt-6 w-full rounded-lg bg-[#DB2777] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#BE185D]"
              >
                Lanjut Jelajahi Produk
              </button>
            </div>
          ) : cartItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <ShoppingBag className="h-12 w-12 text-[#D8B4FE]" />
              <p className="mt-4 text-base font-medium text-[#1F1926]">Keranjang belanja Anda masih kosong</p>
              <p className="mt-1 text-sm text-[#6B5E76]">
                Temukan rangkaian facial wash, serum, dan pelembap terbaik untuk kulit Anda.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="mt-5 rounded-lg bg-[#DB2777] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#BE185D]"
              >
                Mulai Belanja
              </button>
            </div>
          ) : step === 'cart' ? (
            <div className="divide-y divide-[#EFE7EE]">
              {cartItems.map((item) => {
                const unitPrice = getDiscountedPrice(item.price, item.discount_percent);
                return (
                  <div key={item.product_id} className="flex gap-4 py-4 first:pt-0">
                    <img
                      src={item.image_url}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="h-20 w-20 shrink-0 rounded-lg border border-[#EFE7EE] object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#9333EA]">{item.category_name}</p>
                      <h4 className="truncate text-sm font-semibold text-[#1F1926]">{item.name}</h4>
                      <div className="mt-1 flex items-baseline gap-2">
                        <span className="font-mono text-sm font-semibold text-[#DB2777] tabular-nums">
                          {formatRupiah(unitPrice)}
                        </span>
                        {item.discount_percent > 0 && (
                          <span className="font-mono text-xs text-[#8F809B] line-through tabular-nums">
                            {formatRupiah(item.price)}
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex items-center rounded-md border border-[#E6DCE6]">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product_id, item.quantity - 1)}
                            className="p-1.5 text-[#4A3F55] hover:bg-[#FDF2F6]"
                            aria-label="Kurangi"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-8 text-center font-mono text-xs font-semibold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.product_id, Math.min(item.stock, item.quantity + 1))}
                            className="p-1.5 text-[#4A3F55] hover:bg-[#FDF2F6]"
                            aria-label="Tambah"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.product_id)}
                          className="rounded-md p-1.5 text-[#8F809B] hover:bg-red-50 hover:text-red-600"
                          aria-label="Hapus produk"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-6">
              {/* 1. Alamat Pengiriman */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
                    <MapPin className="h-4 w-4 text-[#DB2777]" />
                    Alamat Pengiriman
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowAddAddress((v) => !v)}
                    className="text-xs font-semibold text-[#9333EA] hover:underline"
                  >
                    {showAddAddress ? 'Batal' : '+ Tambah Alamat'}
                  </button>
                </div>

                {showAddAddress ? (
                  <form onSubmit={handleSaveAddress} className="space-y-2.5 rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Label (Rumah/Kantor)"
                        className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={recipientName}
                        onChange={(e) => setRecipientName(e.target.value)}
                        placeholder="Nama Penerima"
                        className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                      />
                    </div>
                    <input
                      type="tel"
                      required
                      value={addrPhone}
                      onChange={(e) => setAddrPhone(e.target.value)}
                      placeholder="Nomor Telepon Penerima"
                      className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                    />
                    <input
                      type="text"
                      required
                      value={addressLine}
                      onChange={(e) => setAddressLine(e.target.value)}
                      placeholder="Jalan, Nomor Rumah, RT/RW"
                      className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Kota / Kabupaten"
                        className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                      />
                      <input
                        type="text"
                        required
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder="Kode Pos"
                        className="rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-xs focus:border-[#DB2777] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full rounded-lg bg-[#9333EA] py-2 text-xs font-semibold text-white hover:bg-[#7E22CE]"
                    >
                      Simpan Alamat
                    </button>
                  </form>
                ) : addresses.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[#E6DCE6] p-3 text-xs text-[#6B5E76]">
                    Belum ada alamat tersimpan. Klik "+ Tambah Alamat" di atas untuk menambahkan alamat tujuan.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {addresses.map((addr) => (
                      <label
                        key={addr.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-xs transition-colors ${
                          effectiveAddressId === addr.id
                            ? 'border-[#DB2777] bg-[#FDF2F6]'
                            : 'border-[#EFE7EE] hover:bg-[#FDFBFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="shippingAddress"
                          checked={effectiveAddressId === addr.id}
                          onChange={() => setSelectedAddressId(addr.id)}
                          className="mt-0.5 accent-[#DB2777]"
                        />
                        <div>
                          <p className="font-semibold text-[#1F1926]">
                            {addr.label} · {addr.recipient_name} ({addr.phone})
                          </p>
                          <p className="mt-0.5 text-[#4A3F55]">
                            {addr.address_line}, {addr.city} {addr.postal_code}
                          </p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              {/* 2. Kurir & Voucher */}
              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
                  <Truck className="h-4 w-4 text-[#9333EA]" />
                  Jasa Pengiriman
                </h3>
                <select
                  value={shippingCourier}
                  onChange={(e) => setShippingCourier(e.target.value)}
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2.5 text-sm focus:border-[#DB2777] focus:outline-none"
                >
                  {COURIERS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {freeShippingEligible && (
                  <p className="mt-1.5 text-xs font-medium text-[#7C3AED]">
                    Selamat! Anda mendapatkan Gratis Ongkir (belanja min. Rp 250.000).
                  </p>
                )}
              </div>

              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
                  <Ticket className="h-4 w-4 text-[#DB2777]" />
                  Kode Promo / Voucher
                </h3>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value)}
                    placeholder="Contoh: PASTEL15"
                    className="flex-1 rounded-lg border border-[#E6DCE6] px-3 py-2 font-mono text-sm uppercase focus:border-[#DB2777] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyVoucher()}
                    className="rounded-lg border border-[#9333EA] bg-[#F5F3FF] px-4 py-2 text-xs font-semibold text-[#7C3AED] hover:bg-[#EDE9FE]"
                  >
                    Pakai
                  </button>
                </div>
                {eligiblePromos.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {eligiblePromos.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleApplyVoucher(p.code)}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                          appliedPromo?.code === p.code
                            ? 'border-[#DB2777] bg-[#FDF2F6] text-[#DB2777]'
                            : 'border-[#EFE7EE] bg-[#FDFBFC] text-[#4A3F55] hover:border-[#9333EA]'
                        }`}
                      >
                        {p.code} ({p.discount_type === 'percent' ? `${p.discount_value}%` : formatRupiah(p.discount_value)})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Metode Pembayaran */}
              <div>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-[#1F1926]">
                  <CreditCard className="h-4 w-4 text-[#DB2777]" />
                  Metode Pembayaran
                </h3>
                <div className="space-y-2">
                  {PAYMENT_METHODS.map((m) => (
                    <label
                      key={m}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-sm ${
                        paymentMethod === m ? 'border-[#DB2777] bg-[#FDF2F6]' : 'border-[#EFE7EE]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="payMethod"
                        checked={paymentMethod === m}
                        onChange={() => setPaymentMethod(m)}
                        className="accent-[#DB2777]"
                      />
                      <span>{m}</span>
                    </label>
                  ))}
                </div>

                {!paymentMethod.includes('COD') && (
                  <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-[#4A3F55]">
                    <input
                      type="checkbox"
                      checked={payImmediately}
                      onChange={(e) => setPayImmediately(e.target.checked)}
                      className="accent-[#9333EA]"
                    />
                    <span>Bayar langsung sekarang (jika tidak dicentang, status menjadi Menunggu pembayaran)</span>
                  </label>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium text-[#4A3F55]">Catatan untuk Penjual (Opsional)</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Contoh: Packing bubble wrap ekstra"
                  className="w-full rounded-lg border border-[#E6DCE6] px-3 py-2 text-sm focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Summary */}
        {cartItems.length > 0 && step !== 'success' && (
          <div className="border-t border-[#EFE7EE] bg-[#FDFBFC] px-6 py-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-[#6B5E76]">
                <span>Subtotal Produk</span>
                <span className="font-mono tabular-nums text-[#1F1926]">{formatRupiah(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#7C3AED]">
                  <span>Diskon Voucher ({appliedPromo?.code})</span>
                  <span className="font-mono tabular-nums">-{formatRupiah(discountAmount)}</span>
                </div>
              )}
              {step === 'checkout' && (
                <div className="flex justify-between text-[#6B5E76]">
                  <span>Ongkos Kirim</span>
                  <span className="font-mono tabular-nums text-[#1F1926]">
                    {shippingCost === 0 ? 'Gratis' : formatRupiah(shippingCost)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#EFE7EE] pt-2 text-base font-semibold text-[#1F1926]">
                <span>Total Pembayaran</span>
                <span className="font-mono text-[#DB2777] tabular-nums">
                  {formatRupiah(step === 'cart' ? subtotal : grandTotal)}
                </span>
              </div>
            </div>

            {step === 'cart' ? (
              <button
                type="button"
                onClick={() => {
                  if (!customer) {
                    onRequireLogin();
                    return;
                  }
                  setStep('checkout');
                  setError('');
                }}
                className="mt-4 w-full rounded-lg bg-[#DB2777] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D]"
              >
                {customer ? 'Lanjut ke Checkout' : 'Masuk untuk Checkout'}
              </button>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={handlePlaceOrder}
                className="mt-4 w-full rounded-lg bg-[#DB2777] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-60"
              >
                {loading ? 'Memproses Pesanan...' : `Buat Pesanan · ${formatRupiah(grandTotal)}`}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
