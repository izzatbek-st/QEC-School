import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL, apiFetch } from '../api';

const formatPrice = (amount) => `${Number(amount || 0).toLocaleString('ru-RU')} so'm`;

const Premium = () => {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [balanceUzs, setBalanceUzs] = useState(0);
  const [studentUsername, setStudentUsername] = useState('');
  const [walletMeta, setWalletMeta] = useState({
    admin_contact: '',
    default_card_number: '',
    default_card_holder: '',
  });
  const [transactions, setTransactions] = useState([]);
  const [activeTab, setActiveTab] = useState('courses');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');

  // Buy confirmation modal (from balance)
  const [buyCourse, setBuyCourse] = useState(null);
  const [isBuying, setIsBuying] = useState(false);
  const [buyError, setBuyError] = useState('');

  // Top-up info modal (contact Admin)
  const [isTopupModalOpen, setIsTopupModalOpen] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);

  // Success confirmation modal
  const [successInfo, setSuccessInfo] = useState(null);

  const applyPayload = (data) => {
    setCourses(Array.isArray(data.courses) ? data.courses : []);
    setBalanceUzs(data.student_balance_uzs ?? 0);
    setStudentUsername(data.student_username || '');
    setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
    setWalletMeta({
      admin_contact: data.admin_contact || '',
      default_card_number: data.default_card_number || '',
      default_card_holder: data.default_card_holder || '',
    });
  };

  const reloadCourses = async () => {
    try {
      const res = await apiFetch(`${API_URL}/student/premium/courses`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Kurslarni yuklab bo'lmadi");
      applyPayload(data);
      setError('');
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${API_URL}/student/premium/courses`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Kurslarni yuklab bo'lmadi");
        if (!cancelled) {
          applyPayload(data);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message || 'Xatolik yuz berdi');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCopyCard = async (cardNumber) => {
    if (!cardNumber) return;
    try {
      await navigator.clipboard.writeText(cardNumber.replace(/\s+/g, ''));
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleBuyFromBalance = async () => {
    if (!buyCourse || isBuying) return;
    setBuyError('');
    setIsBuying(true);
    try {
      const res = await apiFetch(`${API_URL}/student/premium/purchase/${buyCourse.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: 'Hisob balansidan sotib olindi' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Kursni sotib olib bo'lmadi");

      const boughtCourse = buyCourse;
      setBuyCourse(null);
      setSuccessInfo({
        course: boughtCourse,
        message: data.message,
      });
      await reloadCourses();
    } catch (err) {
      setBuyError(err.message || 'Sotib olishda xatolik yuz berdi');
    } finally {
      setIsBuying(false);
    }
  };

  const categories = [...new Set(courses.map((c) => c.category))].filter(Boolean);
  const filteredCourses = courses.filter((course) => {
    const matchesCat = filterCat === 'all' || course.category === filterCat;
    const term = search.trim().toLowerCase();
    const matchesSearch =
      !term ||
      (course.title || '').toLowerCase().includes(term) ||
      (course.desc || '').toLowerCase().includes(term);
    return matchesCat && matchesSearch;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <i className="fa-solid fa-spinner fa-spin text-3xl text-amber-500"></i>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Banner + Live Student Balance */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-amber-950 text-white p-6 sm:p-7 shadow-xl border border-amber-500/20">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <i className="fa-solid fa-crown"></i>
              <span>Premium Kurslar</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Balans orqali premium kurslar
            </h1>
            <p className="text-sm text-indigo-100/80">
              Hisobingizni to&apos;ldirish uchun Admin bilan bog&apos;lanib to&apos;lov qiling. Balansingiz to&apos;ldirilishi bilan istalgan kursni sotib oling va u darhol{' '}
              <b>Mavzular bazangizga</b> qo&apos;shiladi.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center gap-4 shrink-0">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-indigo-200 font-semibold">
                Sizning hisobingiz (Balans)
              </p>
              <p className="text-2xl font-black text-emerald-300 mt-0.5">
                {formatPrice(balanceUzs)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsTopupModalOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow transition flex items-center justify-center gap-2"
            >
              <i className="fa-solid fa-plus-circle"></i>
              <span>Balansni to&apos;ldirish</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-4 rounded-2xl border border-red-200 dark:border-red-900 text-sm">
          {error}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 border-b border-gray-200 dark:border-gray-700 pb-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('courses')}
            className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
              activeTab === 'courses'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-gray-500 dark:text-gray-400'
            }`}
          >
            Premium kurslar ({courses.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 text-sm font-semibold border-b-2 transition ${
              activeTab === 'history'
                ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                : 'border-transparent text-gray-500 dark:text-gray-400'
            }`}
          >
            Balans tarixi ({transactions.length})
          </button>
        </div>

        <Link
          to="/database"
          className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1.5 pb-1.5"
        >
          <i className="fa-solid fa-layer-group"></i>
          <span>Mavzular bazasiga o&apos;tish &rarr;</span>
        </Link>
      </div>

      {activeTab === 'courses' ? (
        <>
          {/* Search & Filter */}
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-wrap gap-3 items-center justify-between">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Premium kurs qidirish..."
              className="w-full sm:w-80 px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
            <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => setFilterCat('all')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                  filterCat === 'all'
                    ? 'bg-amber-500 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                }`}
              >
                Barchasi ({courses.length})
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFilterCat(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                    filterCat === cat
                      ? 'bg-amber-500 text-white'
                      : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Course Cards */}
          {filteredCourses.length === 0 ? (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-dashed border-gray-300 dark:border-gray-700 space-y-2">
              <i className="fa-solid fa-crown text-4xl text-amber-400"></i>
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                Hozircha premium kurslar topilmadi
              </h3>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                O&apos;qituvchi yangi pulli kurs qo&apos;shganda bu yerda ko&apos;rinadi.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredCourses.map((course) => {
                const canAfford = balanceUzs >= (course.price_uzs || 0);
                const missing = Math.max(0, (course.price_uzs || 0) - balanceUzs);
                return (
                  <div
                    key={course.id}
                    className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-6 flex flex-col justify-between gap-4 hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className={`px-2.5 py-1 text-xs font-semibold rounded-lg uppercase ${course.badge_class || 'bg-indigo-100 text-indigo-700'}`}>
                          {course.badge || course.category}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                          <i className="fa-solid fa-crown text-[10px]"></i>
                          <span>{formatPrice(course.price_uzs)}</span>
                        </span>
                      </div>

                      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">{course.title}</h3>
                      <p className="text-sm text-gray-500 dark:text-gray-400 line-clamp-3">
                        {course.desc || "Ushbu premium kurs orqali mavzular va testlarga to'liq ega bo'lasiz."}
                      </p>
                    </div>

                    <div className="pt-4 border-t border-gray-100 dark:border-gray-700 space-y-3">
                      <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                        <span>
                          <i className="fa-solid fa-file-lines mr-1.5 text-indigo-500"></i>
                          {course.topics} ta mavzu / test
                        </span>
                        {!course.is_unlocked && (
                          <span className={`font-semibold ${canAfford ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                            {canAfford ? 'Balans yetarli ✓' : `${formatPrice(missing)} yetmaydi`}
                          </span>
                        )}
                      </div>

                      {course.is_unlocked ? (
                        <Link
                          to={`/blocks/${course.id}`}
                          className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition"
                        >
                          <i className="fa-solid fa-circle-check"></i>
                          <span>Ochilgan &bull; Darsga kirish &rarr;</span>
                        </Link>
                      ) : canAfford ? (
                        <button
                          type="button"
                          onClick={() => {
                            setBuyCourse(course);
                            setBuyError('');
                          }}
                          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition cursor-pointer active:scale-[0.98]"
                        >
                          <i className="fa-solid fa-wallet"></i>
                          <span>Balansdan sotib olish ({formatPrice(course.price_uzs)})</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsTopupModalOpen(true)}
                          className="w-full py-2.5 px-4 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-sm font-bold flex items-center justify-center gap-2 transition"
                        >
                          <i className="fa-solid fa-headset"></i>
                          <span>Balansni to&apos;ldirish ({formatPrice(missing)} kerak)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : transactions.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-gray-100 dark:border-gray-700">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Hali balans to&apos;ldirish yoki xarid amallari mavjud emas.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase bg-gray-50/70 dark:bg-gray-900/40">
                <th className="py-3 px-4">Amal</th>
                <th className="py-3 px-4">Summa</th>
                <th className="py-3 px-4">Balans qoldig&apos;i</th>
                <th className="py-3 px-4">Izoh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        tx.amount_uzs > 0
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
                      }`}
                    >
                      {tx.amount_uzs > 0 ? "Hisob to'ldirildi" : 'Kurs sotib olindi'}
                    </span>
                  </td>
                  <td
                    className={`py-3 px-4 font-bold whitespace-nowrap ${
                      tx.amount_uzs > 0
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {tx.amount_uzs > 0 ? `+${formatPrice(tx.amount_uzs)}` : `-${formatPrice(Math.abs(tx.amount_uzs))}`}
                  </td>
                  <td className="py-3 px-4 font-semibold text-gray-800 dark:text-gray-200 whitespace-nowrap">
                    {formatPrice(tx.balance_after)}
                  </td>
                  <td className="py-3 px-4 text-xs text-gray-500 dark:text-gray-400">
                    {tx.note || tx.block_title || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Balance Purchase Confirmation Modal */}
      {buyCourse && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 border border-gray-100 dark:border-gray-700">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Xaridni tasdiqlash
                </span>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">{buyCourse.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setBuyCourse(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            {buyError && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-3 rounded-xl text-xs border border-red-200 dark:border-red-900">
                {buyError}
              </div>
            )}

            <div className="p-4 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700 space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-gray-500 dark:text-gray-400">Joriy balansingiz:</span>
                <span className="font-bold text-gray-900 dark:text-white">{formatPrice(balanceUzs)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-gray-500 dark:text-gray-400">Kurs narxi:</span>
                <span className="font-bold text-rose-600 dark:text-rose-400">-{formatPrice(buyCourse.price_uzs)}</span>
              </div>
              <div className="pt-2 border-t border-gray-200 dark:border-gray-700 flex items-center justify-between">
                <span className="font-semibold text-gray-700 dark:text-gray-200">Qoladigan balans:</span>
                <span className="font-extrabold text-emerald-600 dark:text-emerald-400">
                  {formatPrice(Math.max(0, balanceUzs - (buyCourse.price_uzs || 0)))}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setBuyCourse(null)}
                disabled={isBuying}
                className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-medium"
              >
                Bekor qilish
              </button>
              <button
                type="button"
                onClick={handleBuyFromBalance}
                disabled={isBuying}
                className="flex-1 py-2.5 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-sm font-bold shadow-md transition disabled:opacity-60"
              >
                {isBuying ? 'Sotib olinmoqda...' : 'Tasdiqlash va ochish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top-up Instructions Modal (Contact Admin) */}
      {isTopupModalOpen && (
        <div
          className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setIsTopupModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md p-6 space-y-4 border border-gray-100 dark:border-gray-700"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i className="fa-solid fa-wallet text-amber-500"></i>
                <span>Hisobni to&apos;ldirish</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsTopupModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <div className="space-y-3 text-sm text-gray-700 dark:text-gray-300">
              <p className="leading-relaxed">
                Platformadagi hisobingizni to&apos;ldirish uchun <b>Super Admin</b> bilan bog&apos;lanib to&apos;lovni amalga oshiring. Admin o&apos;sha summani hisobingizga kiritgach, balans orqali kurslarni sotib olasiz.
              </p>

              <div className="p-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs space-y-1.5">
                <p>
                  <b>Sizning loginingiz:</b>{' '}
                  <code className="bg-white dark:bg-gray-800 px-2 py-0.5 rounded font-bold text-indigo-700 dark:text-indigo-300">
                    @{studentUsername}
                  </code>
                </p>
                {walletMeta.admin_contact && (
                  <p>
                    <b>Admin aloqa:</b>{' '}
                    <span className="font-bold text-indigo-800 dark:text-indigo-200">
                      {walletMeta.admin_contact}
                    </span>
                  </p>
                )}
              </div>

              {walletMeta.default_card_number && (
                <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2">
                  <p className="text-[11px] text-slate-300">Admin to&apos;lov kartasi:</p>
                  <div className="flex items-center justify-between gap-2 bg-white/10 px-3 py-2 rounded-xl">
                    <span className="font-mono text-sm font-bold">{walletMeta.default_card_number}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCard(walletMeta.default_card_number)}
                      className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold"
                    >
                      {copiedCard ? 'Nusxalandi ✓' : 'Nusxalash'}
                    </button>
                  </div>
                  {walletMeta.default_card_holder && (
                    <p className="text-xs text-slate-300">Karta egasi: <b>{walletMeta.default_card_holder}</b></p>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsTopupModalOpen(false)}
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold transition"
              >
                Tushunarli
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase Success Modal */}
      {successInfo && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4 border border-gray-100 dark:border-gray-700">
            <div className="w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400">
              <i className="fa-solid fa-circle-check"></i>
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Kurs ochildi!</h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">{successInfo.message}</p>
            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => navigate(`/blocks/${successInfo.course.id}`)}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold transition"
              >
                Kursni boshlash &rarr;
              </button>
              <button
                type="button"
                onClick={() => {
                  setSuccessInfo(null);
                  navigate('/database');
                }}
                className="w-full py-2.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 rounded-xl text-sm font-semibold transition"
              >
                Mavzular bazasiga o&apos;tish
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Premium;
