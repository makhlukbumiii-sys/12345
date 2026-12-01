import React, { useEffect, useState } from 'react';
import { X, Star, Heart, ShoppingBag, Minus, Plus, Check, ShieldCheck } from 'lucide-react';
import { apiRequest, formatDateId, formatRupiah, getDiscountedPrice } from '../api';
import type { Product, Review } from '../types';

interface ProductDetailModalProps {
  product: Product | null;
  isWishlisted: boolean;
  onClose: () => void;
  onAddToCart: (product: Product, quantity: number, buyNow?: boolean) => void;
  onToggleWishlist: (productId: number) => void;
}

export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  isWishlisted,
  onClose,
  onAddToCart,
  onToggleWishlist,
}) => {
  const [qty, setQty] = useState(1);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  useEffect(() => {
    if (!product) return;
    setQty(1);
    setLoadingReviews(true);
    apiRequest<{ product: Product; reviews: Review[] }>(`/api/products/${product.id}`)
      .then((res) => setReviews(res.reviews || []))
      .catch(() => setReviews([]))
      .finally(() => setLoadingReviews(false));
  }, [product]);

  if (!product) return null;

  const finalPrice = getDiscountedPrice(product.price, product.discount_percent);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/55 p-3 sm:p-6 backdrop-blur-xs">
      <div className="relative max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-2xl border border-[#EFE7EE] bg-white shadow-2xl">
        <button
          onClick={onClose}
          aria-label="Tutup detail produk"
          className="sticky float-right right-4 top-4 z-10 m-4 rounded-lg border border-[#EFE7EE] bg-white/95 p-2 text-[#6B5E76] transition-colors hover:bg-[#FDF2F6] hover:text-[#1F1926]"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="grid grid-cols-1 gap-8 p-6 lg:grid-cols-12 lg:p-8">
          {/* Left Sticky Gallery */}
          <div className="lg:col-span-5">
            <div className="sticky top-6 overflow-hidden rounded-xl border border-[#EFE7EE] bg-[#FDF7FA]">
              <img
                src={product.image_url}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="aspect-4/3 w-full object-cover"
              />
              <div className="border-t border-[#EFE7EE] bg-white px-4 py-3 text-xs text-[#6B5E76]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#9333EA]" />
                  <span>100% Original GlowCare · Terdaftar BPOM · Dermatologically Tested</span>
                </div>
              </div>
            </div>
          </div>

          {/* Right Contiguous Purchase & Specification Module */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#6B5E76]">
                <span className="font-semibold uppercase tracking-wide text-[#9333EA]">{product.category_name}</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-[#1F1926] tabular-nums">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {Number(product.avg_rating || 4.9).toFixed(1)} ({product.review_count || 0} ulasan)
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Terjual {product.sold_count}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Stok {product.stock}</span>
              </div>

              <h2 className="mt-2 font-display text-2xl font-semibold text-[#1F1926] sm:text-3xl">
                {product.name}
              </h2>

              <div className="mt-4 flex flex-wrap items-baseline gap-3 border-y border-[#EFE7EE] py-4">
                <span className="font-mono text-2xl font-semibold text-[#DB2777] tabular-nums">
                  {formatRupiah(finalPrice)}
                </span>
                {product.discount_percent > 0 && (
                  <>
                    <span className="font-mono text-sm text-[#8F809B] line-through tabular-nums">
                      {formatRupiah(product.price)}
                    </span>
                    <span className="text-xs font-semibold text-[#9333EA] tabular-nums">
                      Hemat {product.discount_percent}%
                    </span>
                  </>
                )}
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#4A3F55]">{product.description}</p>

            {/* Skincare Details */}
            <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B5E76]">Kandungan Utama</p>
                <p className="mt-1 text-sm text-[#1F1926]">{product.key_ingredients}</p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B5E76]">Jenis Kulit yang Cocok</p>
                <p className="mt-1 text-sm text-[#1F1926]">{product.suitable_skin_types}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B5E76]">Manfaat Produk</p>
                <p className="mt-1 text-sm text-[#1F1926]">{product.benefits}</p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-[#6B5E76]">Cara Penggunaan</p>
                <p className="mt-1 text-sm text-[#1F1926]">{product.how_to_use}</p>
              </div>
            </div>

            {/* Quantity & Purchase Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center rounded-lg border border-[#E6DCE6] bg-white">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="p-2.5 text-[#4A3F55] hover:bg-[#FDF2F6]"
                  aria-label="Kurangi jumlah"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="p-2.5 text-[#4A3F55] hover:bg-[#FDF2F6]"
                  aria-label="Tambah jumlah"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  onAddToCart(product, qty, false);
                  onClose();
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#DB2777] bg-[#FDF2F6] px-5 py-2.5 text-sm font-semibold text-[#DB2777] transition-colors hover:bg-[#FCE7F3] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                Masukkan Keranjang
              </button>

              <button
                type="button"
                disabled={product.stock <= 0}
                onClick={() => {
                  onAddToCart(product, qty, true);
                  onClose();
                }}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-[#DB2777] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#BE185D] disabled:opacity-50"
              >
                <Check className="h-4 w-4" />
                {product.stock > 0 ? 'Beli Sekarang' : 'Stok Habis'}
              </button>

              <button
                type="button"
                onClick={() => onToggleWishlist(product.id)}
                aria-label="Simpan ke wishlist"
                className={`rounded-lg border p-2.5 transition-colors ${
                  isWishlisted
                    ? 'border-[#DB2777] bg-[#FDF2F6] text-[#DB2777]'
                    : 'border-[#E6DCE6] text-[#6B5E76] hover:border-[#DB2777] hover:text-[#DB2777]'
                }`}
              >
                <Heart className={`h-5 w-5 ${isWishlisted ? 'fill-[#DB2777]' : ''}`} />
              </button>
            </div>

            {/* Customer Reviews */}
            <div className="border-t border-[#EFE7EE] pt-6">
              <h3 className="text-base font-semibold text-[#1F1926]">
                Ulasan Pelanggan ({reviews.length})
              </h3>

              {loadingReviews ? (
                <p className="mt-3 text-sm text-[#6B5E76]">Memuat ulasan...</p>
              ) : reviews.length === 0 ? (
                <p className="mt-3 text-sm text-[#6B5E76]">
                  Belum ada ulasan untuk produk ini. Jadilah yang pertama mengulas setelah pesanan selesai.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-[#EFE7EE]">
                  {reviews.map((rev) => (
                    <div key={rev.id} className="py-4 first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-[#6B5E76]">
                          <span className="font-semibold text-[#1F1926]">{rev.customer_name}</span>
                          <span aria-hidden="true">·</span>
                          <span>Kulit {rev.customer_skin_type}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDateId(rev.created_at)}</span>
                        </div>
                        <div className="flex items-center gap-0.5 text-amber-400">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`h-3.5 w-3.5 ${idx < rev.rating ? 'fill-amber-400' : 'text-gray-200'}`}
                            />
                          ))}
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-[#352C3F]">{rev.comment}</p>
                      {rev.employee_reply && (
                        <div className="mt-2 rounded-lg bg-[#F5F3FF] px-3 py-2 text-xs text-[#4C1D95]">
                          <span className="font-semibold">Balasan Tim GlowCare:</span> {rev.employee_reply}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
