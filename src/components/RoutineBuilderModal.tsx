import React, { useMemo, useState } from 'react';
import { X, Sun, Moon, ShoppingBag, BookmarkCheck, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { apiRequest, formatRupiah, getDiscountedPrice } from '../api';
import type { Customer, Product, SavedRoutine } from '../types';

interface RoutineBuilderModalProps {
  isOpen: boolean;
  products: Product[];
  customer: Customer | null;
  onClose: () => void;
  onAddBundleToCart: (bundleProducts: Product[]) => Promise<void> | void;
  onOpenProduct: (product: Product) => void;
  onRequireLogin: () => void;
  onRoutineSaved: (routines: SavedRoutine[], message: string) => void;
}

const SKIN_TYPE_OPTIONS = [
  {
    id: 'Normal',
    label: 'Kulit Normal',
    desc: 'Seimbang, tekstur halus, minim kilap maupun rasa tertarik.',
  },
  {
    id: 'Berminyak',
    label: 'Kulit Berminyak',
    desc: 'Produksi sebum berlebih pada T-zone dan pori cenderung tampak besar.',
  },
  {
    id: 'Kering',
    label: 'Kulit Kering',
    desc: 'Terasa kaku setelah cuci muka, butuh hidrasi & pengunci kelembapan.',
  },
  {
    id: 'Kombinasi',
    label: 'Kulit Kombinasi',
    desc: 'Berminyak di area T-zone namun kering atau normal di bagian pipi.',
  },
  {
    id: 'Sensitif',
    label: 'Kulit Sensitif',
    desc: 'Mudah kemerahan, perih, atau reaktif terhadap bahan aktif keras.',
  },
  {
    id: 'Berjerawat',
    label: 'Kulit Berjerawat',
    desc: 'Rentan komedo, bruntusan, dan jerawat meradang akibat pori tersumbat.',
  },
];

const CONCERN_OPTIONS = [
  {
    id: 'Jerawat & Pori',
    keywords: ['salicylic', 'bha', 'centella', 'tea tree', 'acne', 'jerawat', 'pori', 'sebum'],
    desc: 'Redakan jerawat aktif, komedo, dan kontrol sebum harian.',
  },
  {
    id: 'Kusam & Noda Hitam',
    keywords: ['niacinamide', 'vitamin c', 'alpha arbutin', 'tranexamic', 'cerah', 'dark spot', 'glowing'],
    desc: 'Ratakan warna kulit dan samarkan bekas jerawat membandel.',
  },
  {
    id: 'Skin Barrier Rusak',
    keywords: ['ceramide', 'panthenol', 'madecassoside', 'barrier', 'soothing', 'lembut'],
    desc: 'Pulihkan lapisan pelindung kulit dan kurangi kemerahan.',
  },
  {
    id: 'Penuaan Dini',
    keywords: ['bakuchiol', 'peptide', 'collagen', 'retinol', 'elastisitas', 'halus'],
    desc: 'Bantu samarkan garis halus dan jaga kekenyalan kulit.',
  },
  {
    id: 'Dehidrasi & Kering',
    keywords: ['hyaluronic', 'squalane', 'glycerin', 'hydrating', 'lembap', 'hidrasi'],
    desc: 'Isi ulang kadar air kulit agar terasa kenyal sepanjang hari.',
  },
];

const AM_STEP_CATEGORIES = ['Facial Wash', 'Toner', 'Serum', 'Moisturizer', 'Sunscreen'];
const PM_STEP_CATEGORIES = ['Facial Wash', 'Toner', 'Serum', 'Night Cream', 'Moisturizer'];

function pickBestProductForCategory(
  products: Product[],
  categoryName: string,
  skinType: string,
  concerns: string[]
): Product | null {
  const candidates = products.filter(
    (p) => p.category_name.toLowerCase() === categoryName.toLowerCase() && p.stock > 0
  );
  if (candidates.length === 0) return null;

  const concernKeywords = CONCERN_OPTIONS.filter((c) => concerns.includes(c.id)).flatMap(
    (c) => c.keywords
  );

  const scored = candidates.map((p) => {
    let score = 0;
    const text = `${p.name} ${p.description} ${p.key_ingredients} ${p.benefits}`.toLowerCase();
    const skinText = p.suitable_skin_types.toLowerCase();

    if (skinText.includes(skinType.toLowerCase())) score += 12;
    if (skinText.includes('semua jenis kulit')) score += 6;

    for (const kw of concernKeywords) {
      if (text.includes(kw)) score += 5;
    }

    score += Math.min(4, p.avg_rating || 4);
    if (p.is_featured === 1) score += 2;
    return { product: p, score };
  });

  scored.sort((a, b) => b.score - a.score || b.product.sold_count - a.product.sold_count);
  return scored[0]?.product ?? null;
}

export const RoutineBuilderModal: React.FC<RoutineBuilderModalProps> = ({
  isOpen,
  products,
  customer,
  onClose,
  onAddBundleToCart,
  onOpenProduct,
  onRequireLogin,
  onRoutineSaved,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [skinType, setSkinType] = useState<string>(customer?.skin_type || 'Kombinasi');
  const [concerns, setConcerns] = useState<string[]>(['Skin Barrier Rusak', 'Kusam & Noda Hitam']);
  const [routineTitle, setRoutineTitle] = useState<string>('');
  const [activeSchedule, setActiveSchedule] = useState<'am' | 'pm'>('am');
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');

  const { amSteps, pmSteps, uniqueBundleProducts, bundleTotal } = useMemo(() => {
    const amList: { stepOrder: number; category: string; product: Product }[] = [];
    AM_STEP_CATEGORIES.forEach((cat) => {
      const match = pickBestProductForCategory(products, cat, skinType, concerns);
      if (match) {
        amList.push({ stepOrder: amList.length + 1, category: cat, product: match });
      }
    });

    const pmList: { stepOrder: number; category: string; product: Product }[] = [];
    // For PM: Facial Wash, Toner, Serum, and prefer Night Cream (fallback Moisturizer only if Night Cream absent)
    const pmCats = ['Facial Wash', 'Toner', 'Serum', 'Night Cream'];
    pmCats.forEach((cat) => {
      let match = pickBestProductForCategory(products, cat, skinType, concerns);
      if (!match && cat === 'Night Cream') {
        match = pickBestProductForCategory(products, 'Moisturizer', skinType, concerns);
      }
      if (match) {
        pmList.push({ stepOrder: pmList.length + 1, category: cat, product: match });
      }
    });

    const seen = new Map<number, Product>();
    [...amList, ...pmList].forEach((entry) => {
      if (!seen.has(entry.product.id)) {
        seen.set(entry.product.id, entry.product);
      }
    });

    const unique = Array.from(seen.values());
    const total = unique.reduce(
      (sum, p) => sum + getDiscountedPrice(p.price, p.discount_percent),
      0
    );

    return {
      amSteps: amList,
      pmSteps: pmList,
      uniqueBundleProducts: unique,
      bundleTotal: total,
    };
  }, [products, skinType, concerns]);

  if (!isOpen) return null;

  const toggleConcern = (id: string) => {
    setError('');
    setConcerns((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((c) => c !== id) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), id];
      }
      return [...prev, id];
    });
  };

  const effectiveTitle = routineTitle.trim() || `Rutinitas ${skinType} (${concerns[0] || 'Harian'})`;

  const handleAddAllToCart = async () => {
    if (uniqueBundleProducts.length === 0) return;
    setAdding(true);
    setError('');
    try {
      await onAddBundleToCart(uniqueBundleProducts);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menambahkan paket rutinitas.');
    } finally {
      setAdding(false);
    }
  };

  const handleSaveRoutine = async () => {
    if (!customer) {
      onClose();
      onRequireLogin();
      return;
    }
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ routines: SavedRoutine[] }>('/api/customer/routines', {
        method: 'POST',
        body: JSON.stringify({
          title: effectiveTitle,
          skinType,
          concerns,
          amProductIds: amSteps.map((s) => s.product.id),
          pmProductIds: pmSteps.map((s) => s.product.id),
        }),
      });
      onRoutineSaved(res.routines, `Rutinitas "${effectiveTitle}" berhasil disimpan ke akun Anda.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan rutinitas.');
    } finally {
      setSaving(false);
    }
  };

  const displayedSteps = activeSchedule === 'am' ? amSteps : pmSteps;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1926]/55 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#EFE7EE] bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EFE7EE] bg-gradient-to-r from-[#FDF2F6] via-[#F5F3FF] to-white px-6 py-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#9333EA]">
              Skincare Routine Builder · Langkah {step} dari 3
            </p>
            <h2 className="mt-0.5 font-display text-xl font-semibold text-[#1F1926]">
              Rancang Rutinitas Skincare Pagi &amp; Malam
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg p-1.5 text-[#6B5E76] hover:bg-white hover:text-[#1F1926]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Indicator Bar */}
        <div className="grid grid-cols-3 border-b border-[#EFE7EE] bg-[#FDFBFC] text-xs font-medium">
          {[
            { num: 1, label: '1. Jenis Kulit' },
            { num: 2, label: '2. Fokus Masalah' },
            { num: 3, label: '3. Rutinitas AM / PM' },
          ].map((item) => (
            <button
              key={item.num}
              type="button"
              onClick={() => setStep(item.num as 1 | 2 | 3)}
              className={`border-b-2 py-2.5 text-center transition-colors ${
                step === item.num
                  ? 'border-[#DB2777] bg-white font-semibold text-[#DB2777]'
                  : step > item.num
                  ? 'border-[#9333EA] text-[#7C3AED]'
                  : 'border-transparent text-[#8F809B]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {step === 1 && (
            <div>
              <h3 className="text-base font-semibold text-[#1F1926]">
                Pilih kondisi jenis kulit utama Anda
              </h3>
              <p className="mt-1 text-xs text-[#6B5E76]">
                Sistem akan memilih tekstur pembersih, serum, dan pelembap paling aman untuk karakter kulit Anda.
              </p>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {SKIN_TYPE_OPTIONS.map((opt) => {
                  const selected = skinType === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSkinType(opt.id)}
                      className={`flex flex-col rounded-xl border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[#DB2777] bg-[#FDF2F6]'
                          : 'border-[#EFE7EE] bg-white hover:border-[#9333EA]'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-[#1F1926]">{opt.label}</span>
                        {selected && <Check className="h-4 w-4 text-[#DB2777]" />}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-[#6B5E76]">{opt.desc}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <h3 className="text-base font-semibold text-[#1F1926]">
                Pilih fokus permasalahan kulit (maksimal 3 fokus)
              </h3>
              <p className="mt-1 text-xs text-[#6B5E76]">
                Dipilih: {concerns.join(' · ')}
              </p>

              <div className="mt-4 space-y-2.5">
                {CONCERN_OPTIONS.map((opt) => {
                  const selected = concerns.includes(opt.id);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleConcern(opt.id)}
                      className={`flex w-full items-center justify-between gap-4 rounded-xl border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[#9333EA] bg-[#F5F3FF]'
                          : 'border-[#EFE7EE] bg-white hover:border-[#DB2777]'
                      }`}
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#1F1926]">{opt.id}</p>
                        <p className="mt-0.5 text-xs text-[#6B5E76]">{opt.desc}</p>
                      </div>
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs ${
                          selected
                            ? 'border-[#9333EA] bg-[#9333EA] text-white'
                            : 'border-[#E6DCE6] bg-white text-transparent'
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              {/* Summary & Routine Title */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-4">
                <div>
                  <p className="text-xs font-medium text-[#9333EA]">
                    Profil Kulit {skinType} · {concerns.join(' · ')}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#1F1926] tabular-nums">
                    {uniqueBundleProducts.length} produk lengkap AM &amp; PM · Total{' '}
                    <span className="font-mono text-[#DB2777]">{formatRupiah(bundleTotal)}</span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 rounded-lg border border-[#EFE7EE] bg-white p-1">
                  <button
                    type="button"
                    onClick={() => setActiveSchedule('am')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeSchedule === 'am'
                        ? 'bg-[#FDF2F6] text-[#DB2777]'
                        : 'text-[#6B5E76] hover:text-[#1F1926]'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" /> Pagi (AM · {amSteps.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSchedule('pm')}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activeSchedule === 'pm'
                        ? 'bg-[#F5F3FF] text-[#7C3AED]'
                        : 'text-[#6B5E76] hover:text-[#1F1926]'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" /> Malam (PM · {pmSteps.length})
                  </button>
                </div>
              </div>

              {/* Routine Steps List */}
              <div className="space-y-3">
                {displayedSteps.map((entry) => {
                  const finalPrice = getDiscountedPrice(
                    entry.product.price,
                    entry.product.discount_percent
                  );
                  return (
                    <div
                      key={`${activeSchedule}-${entry.category}-${entry.product.id}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EFE7EE] bg-white p-3.5"
                    >
                      <div className="flex items-center gap-3.5">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FDF2F6] font-mono text-xs font-bold text-[#DB2777] tabular-nums">
                          {entry.stepOrder}
                        </span>
                        <img
                          src={entry.product.image_url}
                          alt={entry.product.name}
                          referrerPolicy="no-referrer"
                          onClick={() => onOpenProduct(entry.product)}
                          className="h-14 w-14 cursor-pointer rounded-lg border border-[#EFE7EE] object-cover"
                        />
                        <div>
                          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#9333EA]">
                            Langkah {entry.stepOrder} · {entry.category}
                          </p>
                          <button
                            type="button"
                            onClick={() => onOpenProduct(entry.product)}
                            className="text-left text-sm font-semibold text-[#1F1926] hover:text-[#DB2777]"
                          >
                            {entry.product.name}
                          </button>
                          <p className="mt-0.5 text-xs text-[#6B5E76]">
                            {entry.product.key_ingredients}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm font-semibold text-[#DB2777] tabular-nums">
                          {formatRupiah(finalPrice)}
                        </p>
                        <p className="text-[11px] text-[#6B5E76]">{entry.product.how_to_use.slice(0, 42)}...</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Save Routine Title Input */}
              <div className="rounded-xl border border-[#EFE7EE] bg-[#FDFBFC] p-4">
                <label className="mb-1.5 block text-xs font-semibold text-[#4A3F55]">
                  Nama Rutinitas Tersimpan (untuk Akun Anda)
                </label>
                <input
                  type="text"
                  value={routineTitle}
                  onChange={(e) => setRoutineTitle(e.target.value)}
                  placeholder={`Contoh: Rutinitas ${skinType} Pagi & Malam`}
                  className="w-full rounded-lg border border-[#E6DCE6] bg-white px-3 py-2 text-sm text-[#1F1926] focus:border-[#DB2777] focus:outline-none"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFE7EE] bg-[#FDFBFC] px-6 py-4">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6DCE6] bg-white px-4 py-2 text-xs font-semibold text-[#4A3F55] hover:bg-[#FDF2F6]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Kembali
            </button>
          ) : (
            <span className="text-xs text-[#6B5E76]">
              Disesuaikan otomatis dengan stok aktif GlowCare
            </span>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#BE185D]"
            >
              Lanjutkan <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={saving || uniqueBundleProducts.length === 0}
                onClick={handleSaveRoutine}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9D5FF] bg-[#F5F3FF] px-4 py-2.5 text-xs font-semibold text-[#7C3AED] hover:bg-[#EDE9FE] disabled:opacity-50"
              >
                <BookmarkCheck className="h-4 w-4" />
                {saving
                  ? 'Menyimpan...'
                  : customer
                  ? 'Simpan ke Akun'
                  : 'Masuk untuk Simpan'}
              </button>
              <button
                type="button"
                disabled={adding || uniqueBundleProducts.length === 0}
                onClick={handleAddAllToCart}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#DB2777] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#BE185D] disabled:opacity-50"
              >
                <ShoppingBag className="h-4 w-4" />
                {adding ? 'Menambahkan...' : `Tambah ${uniqueBundleProducts.length} Produk ke Keranjang`}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
