import React, { useState, useEffect, useCallback } from 'react';
import { API_URL, apiFetch } from '../api';
import LoadingScreen from '../components/LoadingScreen';

const BASE_API = API_URL.replace(/\/teacher$/, '');

const CATEGORIES = [
  { id: 'kantselyariya', label: 'Kantselyariya' },
  { id: 'aksessuar', label: 'Aksessuar' },
  { id: "sovg'a", label: "Sovg'a" },
  { id: 'kiyim', label: 'Kiyim' },
  { id: 'texnika', label: 'Texnika' },
  { id: 'bonus', label: 'Bonus' },
];

const ICON_OPTIONS = [
  'fa-gift',
  'fa-pen-nib',
  'fa-book',
  'fa-icons',
  'fa-mug-hot',
  'fa-shirt',
  'fa-computer-mouse',
  'fa-headphones',
  'fa-award',
  'fa-trophy',
  'fa-laptop',
  'fa-gem',
];

const ORDER_STATUS_META = {
  pending: {
    label: 'Kutilmoqda',
    cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
  delivered: {
    label: 'Topshirildi',
    cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  cancelled: {
    label: 'Bekor qilindi',
    cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border-rose-200 dark:border-rose-800',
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

const EMPTY_FORM = {
  title: '',
  description: '',
  price_coins: 50,
  category: "sovg'a",
  icon: 'fa-gift',
  image_url: '',
  stock: '',
  is_active: true,
};

const Market = () => {
  const [items, setItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('orders'); // orders, items
  const [orderFilter, setOrderFilter] = useState('all'); // all, pending, delivered, cancelled

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const fetchMarketData = useCallback(() => {
    return Promise.all([
      apiFetch(`${API_URL}/market/items`).then((res) => res.json()),
      apiFetch(`${API_URL}/market/orders`).then((res) => res.json()),
    ])
      .then(([itemsData, ordersData]) => {
        setItems(Array.isArray(itemsData) ? itemsData : []);
        setOrders(Array.isArray(ordersData) ? ordersData : []);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  useEffect(() => {
    fetchMarketData();
  }, [fetchMarketData]);

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      title: item.title || '',
      description: item.description || '',
      price_coins: item.price_coins || 50,
      category: item.category || "sovg'a",
      icon: item.icon || 'fa-gift',
      image_url: item.image_url || '',
      stock: item.stock === null || item.stock === undefined ? '' : String(item.stock),
      is_active: item.is_active !== false,
    });
    setIsModalOpen(true);
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch(`${BASE_API}/upload`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Rasm yuklashda xatolik');
      setForm((prev) => ({ ...prev, image_url: data.url }));
    } catch (err) {
      alert(err.message || 'Rasm yuklashda xatolik');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSaveItem = async (event) => {
    event.preventDefault();
    if (!form.title.trim() || isSaving) return;

    const trimmedStock = String(form.stock).trim();
    const parsedStock = trimmedStock === '' ? null : Math.max(0, parseInt(trimmedStock, 10) || 0);
    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      price_coins: Math.max(1, parseInt(form.price_coins, 10) || 1),
      category: form.category,
      icon: form.icon,
      image_url: form.image_url.trim() || null,
      stock: parsedStock,
      clear_stock: editingItem ? parsedStock === null : undefined,
      is_active: Boolean(form.is_active),
    };

    setIsSaving(true);
    try {
      const url = editingItem
        ? `${API_URL}/market/items/${editingItem.id}`
        : `${API_URL}/market/items`;
      const res = await apiFetch(url, {
        method: editingItem ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || 'Saqlashda xatolik');

      setIsModalOpen(false);
      await fetchMarketData();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteItem = async (item) => {
    if (!window.confirm(`«${item.title}» mahsulotini marketdan o'chirishni tasdiqlaysizmi?`)) {
      return;
    }
    try {
      const res = await apiFetch(`${API_URL}/market/items/${item.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.detail || "O'chirishda xatolik");
      }
      setItems((prev) => prev.filter((i) => i.id !== item.id));
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    }
  };

  const handleUpdateOrderStatus = async (order, nextStatus) => {
    const confirmMsg =
      nextStatus === 'delivered'
        ? `«${order.item_title}» buyurtmasini ${order.student_name} ga topshirildi deb belgilaysizmi?`
        : `Buyurtmani bekor qilib, ${order.price_coins} Coin ni ${order.student_name} ga qaytarasizmi?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await apiFetch(`${API_URL}/market/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.detail || "Holatni yangilab bo'lmadi");
      await fetchMarketData();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    }
  };

  if (loading) {
    return <LoadingScreen message="Market boshqaruvi yuklanmoqda..." />;
  }

  const pendingCount = orders.filter((o) => o.status === 'pending').length;
  const deliveredCount = orders.filter((o) => o.status === 'delivered').length;
  const filteredOrders = orders.filter((o) => orderFilter === 'all' || o.status === orderFilter);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <i className="fa-solid fa-store text-indigo-600 dark:text-indigo-400"></i>
            <span>QEC Market Boshqaruvi</span>
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            O&apos;quvchilar coin evaziga xarid qiladigan sovg&apos;a va buyumlarni boshqaring hamda buyurtmalarni topshiring.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm transition flex items-center justify-center gap-2 shrink-0"
        >
          <i className="fa-solid fa-plus"></i>
          <span>Yangi mahsulot qo&apos;shish</span>
        </button>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Kutilayotgan buyurtmalar</p>
            <h3 className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{pendingCount} ta</h3>
          </div>
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-clock"></i>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Topshirilgan sovg&apos;alar</p>
            <h3 className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{deliveredCount} ta</h3>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-circle-check"></i>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 border border-gray-100 dark:border-gray-700 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Marketdagi mahsulotlar</p>
            <h3 className="text-2xl font-black text-indigo-600 dark:text-indigo-400 mt-1">{items.length} ta</h3>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-gifts"></i>
          </div>
        </div>
      </div>

      {/* TABS */}
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'orders'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
          }`}
        >
          <i className="fa-solid fa-clipboard-list"></i>
          <span>Buyurtmalar ({orders.length})</span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] bg-amber-400 text-amber-950 font-black">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('items')}
          className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition flex items-center gap-2 ${
            activeTab === 'items'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 border border-gray-200 dark:border-gray-700'
          }`}
        >
          <i className="fa-solid fa-boxes-stacked"></i>
          <span>Mahsulotlar ({items.length})</span>
        </button>
      </div>

      {/* TAB: ORDERS */}
      {activeTab === 'orders' && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex items-center gap-2 flex-wrap">
            {[
              { id: 'all', label: 'Barchasi' },
              { id: 'pending', label: 'Kutilmoqda' },
              { id: 'delivered', label: 'Topshirildi' },
              { id: 'cancelled', label: 'Bekor qilindi' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setOrderFilter(f.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
                  orderFilter === f.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredOrders.length === 0 ? (
            <div className="p-10 text-center text-gray-500 dark:text-gray-400">
              <i className="fa-solid fa-box-open text-4xl text-gray-300 dark:text-gray-600 mb-3"></i>
              <p className="text-sm font-medium">Ushbu bo&apos;limda hozircha buyurtmalar yo&apos;q.</p>
            </div>
          ) : (
            <div className="divide-y divide-gray-100 dark:divide-gray-700">
              {filteredOrders.map((order) => {
                const meta = ORDER_STATUS_META[order.status] || ORDER_STATUS_META.pending;
                return (
                  <div
                    key={order.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className={`w-10 h-10 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${order.student_color || 'bg-indigo-100 text-indigo-600'}`}>
                        {order.student_initials || 'ST'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-gray-900 dark:text-white text-sm">
                            {order.student_name}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-md bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 font-medium">
                            {order.group_name}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${meta.cls}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 mt-1 flex items-center gap-1.5">
                          <i className={`fa-solid ${order.item_icon || 'fa-gift'}`}></i>
                          <span>{order.item_title}</span>
                          <span className="text-amber-600 dark:text-amber-400 font-bold">
                            ({order.price_coins} Coin)
                          </span>
                        </p>
                        {order.note && (
                          <p className="text-xs text-gray-600 dark:text-gray-300 mt-1">
                            Izoh: {order.note}
                          </p>
                        )}
                        <p className="text-[11px] text-gray-400 mt-0.5">{formatDateUz(order.created_at)}</p>
                      </div>
                    </div>

                    {order.status === 'pending' && (
                      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => handleUpdateOrderStatus(order, 'delivered')}
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5"
                        >
                          <i className="fa-solid fa-check"></i>
                          <span>Topshirildi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateOrderStatus(order, 'cancelled')}
                          className="px-3.5 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold transition flex items-center gap-1.5"
                        >
                          <i className="fa-solid fa-rotate-left"></i>
                          <span>Bekor qilish</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: ITEMS */}
      {activeTab === 'items' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {items.map((item) => (
            <div
              key={item.id}
              className={`bg-white dark:bg-gray-800 rounded-2xl border shadow-sm flex flex-col overflow-hidden ${
                item.is_active
                  ? 'border-gray-100 dark:border-gray-700'
                  : 'border-dashed border-gray-300 dark:border-gray-600 opacity-75'
              }`}
            >
              <div className="h-32 bg-gray-50 dark:bg-gray-900 flex items-center justify-center relative p-4">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.title} className="h-full w-full object-contain rounded-lg" />
                ) : (
                  <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl">
                    <i className={`fa-solid ${item.icon || 'fa-gift'}`}></i>
                  </div>
                )}
                <span
                  className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    item.is_active
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                      : 'bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                  }`}
                >
                  {item.is_active ? 'Faol' : 'Yashirilgan'}
                </span>
                <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                  {item.price_coins} Coin
                </span>
              </div>

              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <h4 className="font-bold text-gray-900 dark:text-white text-sm">{item.title}</h4>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                    {item.description || 'Tavsif kiritilmagan'}
                  </p>
                </div>

                <div className="pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-between text-xs">
                  <span className="text-gray-500 dark:text-gray-400">
                    Zaxira: <strong>{item.stock === null ? 'Cheksiz' : `${item.stock} ta`}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:text-indigo-600 flex items-center justify-center transition"
                      title="Tahrirlash"
                    >
                      <i className="fa-solid fa-pen text-xs"></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      className="w-8 h-8 rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:text-rose-600 flex items-center justify-center transition"
                      title="O'chirish"
                    >
                      <i className="fa-solid fa-trash-can text-xs"></i>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSaving) setIsModalOpen(false);
          }}
          role="presentation"
        >
          <form
            onSubmit={handleSaveItem}
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4 border border-gray-100 dark:border-gray-700 my-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                {editingItem ? 'Mahsulotni tahrirlash' : "Yangi mahsulot qo'shish"}
              </h3>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Mahsulot nomi *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Masalan: QEC-School Termos"
                className="w-full px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Tavsif
              </label>
              <textarea
                rows={2}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Mahsulot haqida qisqacha ma'lumot..."
                className="w-full px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Narxi (Coin) *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.price_coins}
                  onChange={(e) => setForm((p) => ({ ...p, price_coins: e.target.value }))}
                  className="w-full px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Toifa
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Soni (bo&apos;sh = cheksiz)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.stock}
                  onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                  placeholder="Cheksiz"
                  className="w-full px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                Ikonka tanlash
              </label>
              <div className="flex flex-wrap gap-2">
                {ICON_OPTIONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, icon: ic }))}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center text-sm transition border ${
                      form.icon === ic
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-gray-50 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600'
                    }`}
                  >
                    <i className={`fa-solid ${ic}`}></i>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                Rasm (ixtiyoriy — yuklash yoki URL)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={form.image_url}
                  onChange={(e) => setForm((p) => ({ ...p, image_url: e.target.value }))}
                  placeholder="https://... yoki fayl yuklang"
                  className="flex-1 px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <label className="px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer shrink-0">
                  {isUploading ? 'Yuklanmoqda...' : 'Yuklash'}
                  <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                className="rounded text-indigo-600"
              />
              <span>O&apos;quvchilar marketida ko&apos;rsatish (Faol)</span>
            </label>

            <div className="pt-2 flex justify-end gap-3 border-t border-gray-100 dark:border-gray-700">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 text-sm font-medium"
              >
                Bekor qilish
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm transition"
              >
                {isSaving ? 'Saqlanmoqda...' : 'Saqlash'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Market;
