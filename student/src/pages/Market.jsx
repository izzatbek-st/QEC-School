import React, { useState, useEffect, useCallback } from 'react';
import { API_URL, apiFetch } from '../api';
import LoadingScreen from '../components/LoadingScreen';

const CATEGORY_LABELS = {
  all: 'Barchasi',
  kantselyariya: 'Kantselyariya',
  aksessuar: 'Aksessuar',
  "sovg'a": "Sovg'a",
  kiyim: 'Kiyim',
  texnika: 'Texnika',
  bonus: 'Bonus',
};

const STATUS_META = {
  pending: {
    label: 'Kutilmoqda',
    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    icon: 'fa-clock',
  },
  delivered: {
    label: 'Topshirildi',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    icon: 'fa-circle-check',
  },
  cancelled: {
    label: 'Bekor qilindi',
    cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800',
    icon: 'fa-circle-xmark',
  },
};

function formatDateUz(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('uz-UZ', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const Market = () => {
  const [data, setData] = useState({
    coins: 0,
    total_earned: 0,
    total_spent: 0,
    items: [],
    purchases: [],
    transactions: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState('shop'); // shop, orders, history
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedItem, setSelectedItem] = useState(null);
  const [buyNote, setBuyNote] = useState('');
  const [isBuying, setIsBuying] = useState(false);
  const [toast, setToast] = useState(null);

  const fetchMarket = useCallback(() => {
    apiFetch(`${API_URL}/student/market`)
      .then(async (res) => {
        const body = await res.json();
        if (!res.ok) throw new Error(body.detail || "Market ma'lumotlari yuklanmadi");
        return body;
      })
      .then((body) => {
        setData(body);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchMarket();
  }, [fetchMarket]);

  const showToast = (type, message) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  };

  const handleConfirmBuy = async (event) => {
    event.preventDefault();
    if (!selectedItem || isBuying) return;

    setIsBuying(true);
    try {
      const res = await apiFetch(`${API_URL}/student/market/buy/${selectedItem.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: buyNote.trim() || null }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || "Xaridni amalga oshirib bo'lmadi");

      setSelectedItem(null);
      setBuyNote('');
      showToast('success', body.message || 'Xarid muvaffaqiyatli yakunlandi!');
      window.dispatchEvent(new Event('qec-coins-updated'));
      fetchMarket();
    } catch (err) {
      showToast('error', err.message || 'Xatolik yuz berdi');
    } finally {
      setIsBuying(false);
    }
  };

  if (loading) {
    return <LoadingScreen message="QEC Market yuklanmoqda..." />;
  }

  if (error) {
    return (
      <div className="p-8 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-3xl text-center border border-red-100 dark:border-red-800 max-w-4xl mx-auto">
        <i className="fa-solid fa-triangle-exclamation text-3xl mb-3"></i>
        <h3 className="text-lg font-bold">Xatolik yuz berdi</h3>
        <p className="text-sm mt-1">{error}</p>
      </div>
    );
  }

  const availableCategories = ['all', ...new Set(data.items.map((i) => i.category).filter(Boolean))];
  const filteredItems = data.items.filter((item) => {
    const matchesCat = categoryFilter === 'all' || item.category === categoryFilter;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Toast Notification */}
      {toast && (
        <div
          role="alert"
          className={`fixed top-20 right-4 z-50 px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-3 text-sm font-semibold animate-in fade-in ${
            toast.type === 'success'
              ? 'bg-emerald-600 text-white border-emerald-500'
              : 'bg-rose-600 text-white border-rose-500'
          }`}
        >
          <i className={`fa-solid ${toast.type === 'success' ? 'fa-circle-check' : 'fa-circle-exclamation'}`}></i>
          <span>{toast.message}</span>
        </div>
      )}

      {/* WALLET HERO BANNER */}
      <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-52 h-52 bg-white/10 rounded-full blur-2xl pointer-events-none"></div>
        <div className="absolute right-8 top-4 text-white/15 text-8xl pointer-events-none">
          <i className="fa-solid fa-store"></i>
        </div>

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <span className="px-3 py-1 rounded-full text-xs font-bold bg-white/20 backdrop-blur-md border border-white/25 inline-flex items-center gap-1.5 mb-2">
              <i className="fa-solid fa-coins"></i> QEC-School Market
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Coin yig&apos;ing va sovg&apos;alarni qo&apos;lga kiriting!
            </h1>
            <p className="text-sm text-amber-50/90 mt-1 max-w-2xl">
              Har bir o&apos;qilgan dars (<strong>+10 Coin</strong>), testdagi har bir to&apos;g&apos;ri javob (<strong>+5 Coin</strong>), testdan o&apos;tish (<strong>+15 Coin</strong>) va 100% natija (<strong>+25 Coin</strong>) uchun coin beriladi.
            </p>
          </div>

          <div className="flex items-center gap-3 flex-wrap shrink-0">
            <div className="bg-white/15 backdrop-blur-md border border-white/25 rounded-2xl px-5 py-3 min-w-[160px]">
              <span className="text-[11px] uppercase tracking-wider font-bold text-amber-100 block">Sizning balansingiz</span>
              <div className="flex items-center gap-2 mt-0.5">
                <i className="fa-solid fa-coins text-yellow-200 text-2xl"></i>
                <span className="text-3xl font-black">{data.coins}</span>
                <span className="text-xs font-bold uppercase text-amber-100">Coin</span>
              </div>
            </div>
            <div className="bg-black/15 backdrop-blur-md border border-white/15 rounded-2xl px-4 py-3 text-xs space-y-1">
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-100">Jami yig&apos;ilgan:</span>
                <span className="font-bold">+{data.total_earned} Coin</span>
              </div>
              <div className="flex items-center justify-between gap-4">
                <span className="text-amber-100">Sarflangan:</span>
                <span className="font-bold">{data.total_spent} Coin</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* TABS */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('shop')}
          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'shop'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <i className="fa-solid fa-bag-shopping"></i>
          <span>Do&apos;kon ({data.items.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'orders'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <i className="fa-solid fa-box-open"></i>
          <span>Buyurtmalarim ({data.purchases.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'history'
              ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700'
          }`}
        >
          <i className="fa-solid fa-clock-rotate-left"></i>
          <span>Coin tarixi</span>
        </button>
      </div>

      {/* TAB 1: SHOP */}
      {activeTab === 'shop' && (
        <div className="space-y-5">
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="relative w-full md:w-80">
              <span className="absolute inset-y-0 left-0 flex items-center pl-3.5">
                <i className="fa-solid fa-magnifying-glass text-gray-400"></i>
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buyum nomini qidiring..."
                className="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
              {availableCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                    categoryFilter === cat
                      ? 'bg-indigo-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                  }`}
                >
                  {CATEGORY_LABELS[cat] || cat}
                </button>
              ))}
            </div>
          </div>

          {filteredItems.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-10 text-center border border-gray-100 dark:border-gray-700">
              <i className="fa-solid fa-store-slash text-4xl text-gray-300 dark:text-gray-600 mb-3"></i>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Buyumlar topilmadi</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Qidiruv so&apos;zini o&apos;zgartirib ko&apos;ring.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {filteredItems.map((item) => {
                const outOfStock = item.stock !== null && item.stock <= 0;
                const canAfford = data.coins >= item.price_coins;
                return (
                  <div
                    key={item.id}
                    className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700/80 shadow-sm hover:shadow-md transition flex flex-col overflow-hidden"
                  >
                    <div className="h-36 bg-gradient-to-br from-indigo-50 via-amber-50/50 to-purple-50 dark:from-gray-900 dark:via-gray-800 dark:to-indigo-950/40 flex items-center justify-center relative p-4">
                      {item.image_url ? (
                        <img
                          src={item.image_url}
                          alt={item.title}
                          className="h-full w-full object-contain rounded-xl"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-2xl bg-white dark:bg-gray-800 shadow-md border border-indigo-100 dark:border-gray-700 flex items-center justify-center text-3xl text-indigo-600 dark:text-indigo-400">
                          <i className={`fa-solid ${item.icon || 'fa-gift'}`}></i>
                        </div>
                      )}
                      <span className="absolute top-3 left-3 px-2.5 py-0.5 rounded-lg text-[10px] font-bold uppercase bg-white/90 dark:bg-gray-900/90 text-gray-700 dark:text-gray-300 border border-gray-200/70 dark:border-gray-700">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </span>
                      <span
                        className={`absolute top-3 right-3 px-2.5 py-0.5 rounded-lg text-[10px] font-bold ${
                          outOfStock
                            ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}
                      >
                        {item.stock === null ? 'Cheksiz' : outOfStock ? 'Tugagan' : `${item.stock} ta`}
                      </span>
                    </div>

                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-white leading-snug">
                          {item.title}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1.5 line-clamp-3">
                          {item.description || "QEC-School o'quvchilari uchun maxsus sovg'a."}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-gray-100 dark:border-gray-700/70 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 font-black text-sm">
                          <i className="fa-solid fa-coins text-amber-500"></i>
                          <span>{item.price_coins}</span>
                        </div>

                        <button
                          type="button"
                          disabled={outOfStock || !canAfford}
                          onClick={() => {
                            setSelectedItem(item);
                            setBuyNote('');
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                            outOfStock
                              ? 'bg-gray-100 dark:bg-gray-700 text-gray-400 cursor-not-allowed'
                              : !canAfford
                                ? 'bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 cursor-not-allowed'
                                : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm active:scale-95 cursor-pointer'
                          }`}
                        >
                          <i className="fa-solid fa-cart-shopping"></i>
                          <span>
                            {outOfStock
                              ? 'Tugagan'
                              : !canAfford
                                ? `${item.price_coins - data.coins} yetmaydi`
                                : 'Sotib olish'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ORDERS */}
      {activeTab === 'orders' && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700/80 shadow-sm overflow-hidden">
          {data.purchases.length === 0 ? (
            <div className="p-10 text-center">
              <i className="fa-solid fa-box-open text-4xl text-gray-300 dark:text-gray-600 mb-3"></i>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Hali buyurtmalar yo&apos;q</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Do&apos;kondan o&apos;zingizga yoqqan buyumni coin evaziga xarid qilishingiz mumkin.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {data.purchases.map((order) => {
                const st = STATUS_META[order.status] || STATUS_META.pending;
                return (
                  <div key={order.id} className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xl shrink-0">
                        <i className={`fa-solid ${order.item_icon || 'fa-gift'}`}></i>
                      </div>
                      <div>
                        <h4 className="font-bold text-gray-900 dark:text-white text-sm sm:text-base">
                          {order.item_title}
                        </h4>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                          {formatDateUz(order.created_at)}
                        </p>
                        {order.note && (
                          <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1">
                            Izoh: {order.note}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <span className="px-3 py-1 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-xs font-bold border border-amber-200 dark:border-amber-800/50">
                        {order.price_coins} Coin
                      </span>
                      <span className={`px-3 py-1 rounded-xl text-xs font-bold border inline-flex items-center gap-1.5 ${st.cls}`}>
                        <i className={`fa-solid ${st.icon}`}></i>
                        <span>{st.label}</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: COIN HISTORY */}
      {activeTab === 'history' && (
        <div className="bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700/80 shadow-sm overflow-hidden">
          {data.transactions.length === 0 ? (
            <div className="p-10 text-center">
              <i className="fa-solid fa-coins text-4xl text-gray-300 dark:text-gray-600 mb-3"></i>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Coin tarixi bo&apos;sh</h3>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                Darslarni yakunlang yoki testlarda qatnashing — darhol coin yig&apos;asiz!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {data.transactions.map((tx) => {
                const positive = tx.amount >= 0;
                return (
                  <div key={tx.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          positive
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400'
                            : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        <i className={`fa-solid ${positive ? 'fa-arrow-trend-up' : 'fa-cart-shopping'}`}></i>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {tx.reason}
                        </p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          {formatDateUz(tx.created_at)}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-sm font-black shrink-0 ${
                        positive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {positive ? `+${tx.amount}` : tx.amount} Coin
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BUY CONFIRMATION MODAL */}
      {selectedItem && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isBuying) setSelectedItem(null);
          }}
          role="presentation"
        >
          <form
            onSubmit={handleConfirmBuy}
            className="bg-white dark:bg-gray-900 rounded-3xl p-6 max-w-md w-full shadow-2xl border border-gray-100 dark:border-gray-800 space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Xaridni tasdiqlash</h3>
              <button
                type="button"
                disabled={isBuying}
                onClick={() => setSelectedItem(null)}
                className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                aria-label="Yopish"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-gray-50 dark:bg-gray-800 border border-gray-100 dark:border-gray-700 flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl shrink-0">
                <i className={`fa-solid ${selectedItem.icon || 'fa-gift'}`}></i>
              </div>
              <div className="min-w-0">
                <h4 className="font-bold text-gray-900 dark:text-white truncate">{selectedItem.title}</h4>
                <p className="text-sm font-black text-amber-600 dark:text-amber-400 mt-0.5">
                  Narxi: {selectedItem.price_coins} Coin
                </p>
              </div>
            </div>

            <div className="text-xs text-gray-600 dark:text-gray-400 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/50 rounded-xl p-3 flex items-center justify-between">
              <span>Xariddan keyingi balansingiz:</span>
              <strong className="text-amber-700 dark:text-amber-300 text-sm">
                {data.coins - selectedItem.price_coins} Coin
              </strong>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                Qo&apos;shimcha izoh (ixtiyoriy, masalan o&apos;lcham yoki rang)
              </label>
              <input
                type="text"
                value={buyNote}
                onChange={(e) => setBuyNote(e.target.value)}
                maxLength={250}
                placeholder="Masalan: M o'lcham"
                className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                disabled={isBuying}
                onClick={() => setSelectedItem(null)}
                className="flex-1 py-2.5 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 font-semibold text-sm hover:bg-gray-200 dark:hover:bg-gray-700 transition"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={isBuying}
                className="flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-600/25 transition flex items-center justify-center gap-2"
              >
                {isBuying ? (
                  <>
                    <i className="fa-solid fa-spinner fa-spin"></i>
                    <span>Bajarilmoqda...</span>
                  </>
                ) : (
                  <>
                    <i className="fa-solid fa-check"></i>
                    <span>Sotib olish</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Market;
