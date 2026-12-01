import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { API_URL, apiFetch } from '../api';

const formatPrice = (amount) => `${Number(amount || 0).toLocaleString('ru-RU')} so'm`;

function formatCardInput(value) {
  const digits = value.replace(/\D/g, '').slice(0, 16);
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

function formatExpiryInput(value) {
  const digits = value.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

const Premium = () => {
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filterCat, setFilterCat] = useState('all');

  // Checkout Modal State
  const [checkoutCourse, setCheckoutCourse] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState('card_form');
  const [cardNumberInput, setCardNumberInput] = useState('');
  const [cardExpiryInput, setCardExpiryInput] = useState('');
  const [payerNameInput, setPayerNameInput] = useState('');
  const [transferLast4Input, setTransferLast4Input] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');

  // Post-purchase success confirmation
  const [successInfo, setSuccessInfo] = useState(null);

  const reloadCourses = async () => {
    try {
      const res = await apiFetch(`${API_URL}/student/premium/courses`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Kurslarni yuklab bo'lmadi");
      setCourses(Array.isArray(data.courses) ? data.courses : []);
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
          setCourses(Array.isArray(data.courses) ? data.courses : []);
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

  const openCheckout = (course) => {
    setCheckoutCourse(course);
    setPaymentMethod('card_form');
    setCardNumberInput('');
    setCardExpiryInput('');
    setPayerNameInput('');
    setTransferLast4Input('');
    setNoteInput('');
    setReceiptUrl('');
    setCopiedCard(false);
    setCheckoutError('');
  };

  const handleCopyCard = async (cardNumber) => {
    if (!cardNumber) return;
    try {
      await navigator.clipboard.writeText(cardNumber.replace(/\s+/g, ''));
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleReceiptUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    setCheckoutError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch(`${API_URL}/student/premium/receipt`, {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Chekni yuklab bo'lmadi");
      setReceiptUrl(data.url);
    } catch (err) {
      setCheckoutError(err.message || 'Fayl yuklashda xatolik');
    } finally {
      setUploadingReceipt(false);
    }
  };

  const handleConfirmPayment = async (e) => {
    e.preventDefault();
    if (!checkoutCourse || isPaying) return;
    setCheckoutError('');

    let last4 = '';
    if (paymentMethod === 'card_form') {
      const digits = cardNumberInput.replace(/\D/g, '');
      if (digits.length < 16) {
        setCheckoutError("16 xonali karta raqamini to'liq kiriting!");
        return;
      }
      if (cardExpiryInput.replace(/\D/g, '').length < 4) {
        setCheckoutError("Karta amal qilish muddatini (OO/YY) kiriting!");
        return;
      }
      last4 = digits.slice(-4);
    } else {
      last4 = transferLast4Input.replace(/\D/g, '').slice(-4);
      if (!last4 && !receiptUrl) {
        setCheckoutError("Karta oxirgi 4 raqamini kiriting yoki to'lov chekini yuklang!");
        return;
      }
    }

    setIsPaying(true);
    try {
      const res = await apiFetch(`${API_URL}/student/premium/purchase/${checkoutCourse.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_method: paymentMethod,
          payer_card_last4: last4 || null,
          payer_name: payerNameInput.trim() || null,
          receipt_url: receiptUrl || null,
          note: noteInput.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "To'lovni amalga oshirib bo'lmadi");

      const boughtCourse = checkoutCourse;
      setCheckoutCourse(null);
      setSuccessInfo({
        course: boughtCourse,
        unlocked: Boolean(data.unlocked),
        message: data.message,
      });
      await reloadCourses();
    } catch (err) {
      setCheckoutError(err.message || "To'lov jarayonida xatolik yuz berdi");
    } finally {
      setIsPaying(false);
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
      {/* Hero Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-amber-950 text-white p-6 sm:p-7 shadow-xl border border-amber-500/20 relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/30 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <i className="fa-solid fa-crown"></i>
              <span>Premium Kurslar</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Chuqurlashtirilgan pulli kurslar
            </h1>
            <p className="text-sm text-indigo-100/80">
              Kerakli premium kursni tanlang va bog&apos;langan karta orqali to&apos;lov qiling — sotib olingan kurs darhol{' '}
              <b>Mavzular bazangizga</b> avtomatik qo&apos;shiladi.
            </p>
          </div>
          <Link
            to="/database"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold border border-white/20 transition shrink-0 self-start md:self-center"
          >
            <i className="fa-solid fa-layer-group"></i>
            <span>Mavzular bazasi</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-4 rounded-2xl border border-red-200 dark:border-red-900 text-sm">
          {error}
        </div>
      )}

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
          {filteredCourses.map((course) => (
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
                  {course.has_payment_card && (
                    <span className="font-mono text-[11px]">
                      <i className="fa-regular fa-credit-card mr-1 text-amber-500"></i>
                      Karta ulangan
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
                ) : course.enrollment_status === 'pending' ? (
                  <div className="w-full py-2.5 px-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-bold text-center">
                    <i className="fa-solid fa-hourglass-half mr-1.5"></i>
                    To&apos;lovingiz admin tasdig&apos;ini kutmoqda
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openCheckout(course)}
                    disabled={!course.has_payment_card}
                    className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold flex items-center justify-center gap-2 shadow-sm transition ${
                      course.has_payment_card
                        ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white cursor-pointer active:scale-[0.98]'
                        : 'bg-gray-200 dark:bg-gray-700 text-gray-500 cursor-not-allowed'
                    }`}
                  >
                    <i className="fa-solid fa-credit-card"></i>
                    <span>
                      {course.has_payment_card
                        ? `Sotib olish (${formatPrice(course.price_uzs)})`
                        : "To'lov kartasi hali biriktirilmagan"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Auto-open Payment Checkout Modal */}
      {checkoutCourse && (
        <div className="fixed inset-0 bg-black/65 backdrop-blur-sm flex items-center justify-center z-50 p-3 sm:p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-md p-5 sm:p-6 space-y-4 border border-gray-100 dark:border-gray-700 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <div className="min-w-0 pr-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-amber-600 dark:text-amber-400">
                  Kurs uchun to&apos;lov
                </span>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">
                  {checkoutCourse.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutCourse(null)}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 shrink-0"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            {/* Admin-linked Card Box */}
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 text-white p-4 space-y-2.5 shadow-lg">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>To&apos;lov qabul qiluvchi karta</span>
                <span className="font-bold text-amber-300 text-sm">
                  {formatPrice(checkoutCourse.price_uzs)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 bg-white/10 px-3 py-2.5 rounded-xl border border-white/10">
                <span className="font-mono text-base sm:text-lg font-bold tracking-wider">
                  {checkoutCourse.payment_card_number}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyCard(checkoutCourse.payment_card_number)}
                  className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold transition shrink-0"
                >
                  {copiedCard ? 'Nusxalandi ✓' : 'Nusxalash'}
                </button>
              </div>

              {checkoutCourse.payment_card_holder && (
                <p className="text-xs text-slate-300 flex items-center gap-1.5">
                  <i className="fa-regular fa-user text-amber-300"></i>
                  <span>Karta egasi: <strong className="text-white">{checkoutCourse.payment_card_holder}</strong></span>
                </p>
              )}
            </div>

            {/* Payment Method Tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-gray-100 dark:bg-gray-700">
              <button
                type="button"
                onClick={() => { setPaymentMethod('card_form'); setCheckoutError(''); }}
                className={`py-2 rounded-lg text-xs font-bold transition ${
                  paymentMethod === 'card_form'
                    ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <i className="fa-solid fa-credit-card mr-1.5"></i>
                Karta bilan to&apos;lash
              </button>
              <button
                type="button"
                onClick={() => { setPaymentMethod('card_transfer'); setCheckoutError(''); }}
                className={`py-2 rounded-lg text-xs font-bold transition ${
                  paymentMethod === 'card_transfer'
                    ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-300'
                }`}
              >
                <i className="fa-solid fa-receipt mr-1.5"></i>
                Chek / o&apos;tkazma
              </button>
            </div>

            {checkoutError && (
              <div className="bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 p-3 rounded-xl text-xs border border-red-200 dark:border-red-900">
                {checkoutError}
              </div>
            )}

            <form onSubmit={handleConfirmPayment} className="space-y-3.5">
              {paymentMethod === 'card_form' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Sizning karta raqamingiz *
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={cardNumberInput}
                      onChange={(e) => setCardNumberInput(formatCardInput(e.target.value))}
                      placeholder="8600 0000 0000 0000"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                        Amal muddati *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={cardExpiryInput}
                        onChange={(e) => setCardExpiryInput(formatExpiryInput(e.target.value))}
                        placeholder="12/28"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                        Karta egasi
                      </label>
                      <input
                        type="text"
                        value={payerNameInput}
                        onChange={(e) => setPayerNameInput(e.target.value)}
                        placeholder="Ismingiz"
                        className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      O&apos;tkazma qilingan kartangiz oxirgi 4 raqami
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={transferLast4Input}
                      onChange={(e) => setTransferLast4Input(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="1234"
                      className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      To&apos;lov cheki (skrinshot, ixtiyoriy)
                    </label>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleReceiptUpload}
                      className="w-full text-xs text-gray-600 dark:text-gray-300 file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-indigo-50 dark:file:bg-indigo-950/50 file:text-indigo-700 dark:file:text-indigo-300 file:font-semibold"
                    />
                    {uploadingReceipt && (
                      <p className="text-[11px] text-indigo-500 mt-1">Chek yuklanmoqda...</p>
                    )}
                    {receiptUrl && (
                      <p className="text-[11px] text-emerald-600 mt-1">
                        <i className="fa-solid fa-check mr-1"></i>Chek yuklandi!
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Izoh (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Masalan: Karta orqali to'lov"
                  className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setCheckoutCourse(null)}
                  className="px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-medium"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={isPaying || uploadingReceipt}
                  className="flex-1 py-2.5 px-4 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white rounded-xl text-sm font-bold shadow-md transition disabled:opacity-60"
                >
                  {isPaying ? 'Bajarilmoqda...' : `${formatPrice(checkoutCourse.price_uzs)} to'lash`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Purchase Success Modal */}
      {successInfo && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-sm p-6 text-center space-y-4 border border-gray-100 dark:border-gray-700">
            <div className={`w-14 h-14 mx-auto rounded-2xl flex items-center justify-center text-2xl ${
              successInfo.unlocked
                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400'
            }`}>
              <i className={`fa-solid ${successInfo.unlocked ? 'fa-circle-check' : 'fa-hourglass-half'}`}></i>
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">
              {successInfo.unlocked ? 'Kurs ochildi!' : "So'rov yuborildi!"}
            </h3>
            <p className="text-sm text-gray-600 dark:text-gray-300">{successInfo.message}</p>
            <div className="flex flex-col gap-2 pt-2">
              {successInfo.unlocked && (
                <button
                  type="button"
                  onClick={() => navigate(`/blocks/${successInfo.course.id}`)}
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-bold transition"
                >
                  Kursni boshlash &rarr;
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  const unlocked = successInfo.unlocked;
                  setSuccessInfo(null);
                  if (unlocked) navigate('/database');
                }}
                className="w-full py-2.5 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-800 dark:text-gray-100 rounded-xl text-sm font-semibold transition"
              >
                {successInfo.unlocked ? "Mavzular bazasiga o'tish" : 'Yopish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Premium;
