import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, ADMIN_API_URL, apiFetch } from '../api';
import { IS_ADMIN_PANEL } from '../config/panelMode';

const formatPrice = (amount) => `${Number(amount || 0).toLocaleString('ru-RU')} so'm`;

const STATUS_BADGES = {
  active: {
    label: 'Faol (Ochilgan)',
    cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  pending: {
    label: 'Kutilmoqda',
    cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  },
  rejected: {
    label: 'Bekor qilingan',
    cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300',
  },
};

const Premium = () => {
  const [activeTab, setActiveTab] = useState('courses');
  const [courses, setCourses] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [students, setStudents] = useState([]);
  const [cardConfig, setCardConfig] = useState({ default_card_number: '', default_card_holder: '' });
  const [loading, setLoading] = useState(true);
  const [savingCard, setSavingCard] = useState(false);
  const [cardFeedback, setCardFeedback] = useState('');

  // Per-course price modal
  const [editingCourse, setEditingCourse] = useState(null);
  const [courseForm, setCourseForm] = useState({
    price_uzs: '',
  });
  const [savingCourse, setSavingCourse] = useState(false);

  // Manual enrollment modal
  const [isGrantModalOpen, setIsGrantModalOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({ student_id: '', block_id: '', note: '' });
  const [savingGrant, setSavingGrant] = useState(false);

  const reloadOverview = async () => {
    try {
      const res = await apiFetch(`${API_URL}/premium/overview`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Ma'lumotlarni yuklab bo'lmadi");
      setCourses(Array.isArray(data.courses) ? data.courses : []);
      setEnrollments(Array.isArray(data.enrollments) ? data.enrollments : []);
      setStudents(Array.isArray(data.students) ? data.students : []);
      setCardConfig({
        default_card_number: data.default_card_number || '',
        default_card_holder: data.default_card_holder || '',
      });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    apiFetch(`${API_URL}/premium/overview`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.detail || "Ma'lumot olishda xatolik");
        if (cancelled) return;
        setCourses(Array.isArray(data.courses) ? data.courses : []);
        setEnrollments(Array.isArray(data.enrollments) ? data.enrollments : []);
        setStudents(Array.isArray(data.students) ? data.students : []);
        setCardConfig({
          default_card_number: data.default_card_number || '',
          default_card_holder: data.default_card_holder || '',
        });
      })
      .catch(console.error)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSaveDefaultCard = async (e) => {
    e.preventDefault();
    if (!IS_ADMIN_PANEL || savingCard) return;
    setSavingCard(true);
    setCardFeedback('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/premium/card-config`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cardConfig),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Saqlashda xatolik');
      setCardFeedback(data.message || 'Yagona to\'lov kartasi saqlandi');
      await reloadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    } finally {
      setSavingCard(false);
    }
  };

  const openCourseModal = (course) => {
    setEditingCourse(course);
    setCourseForm({
      price_uzs: String(course.price_uzs || ''),
    });
  };

  const handleSaveCourseCard = async (e) => {
    e.preventDefault();
    if (!editingCourse || savingCourse) return;
    const price = parseInt(courseForm.price_uzs, 10);
    if (!price || price <= 0) {
      alert("Narx 0 so'mdan katta bo'lishi kerak!");
      return;
    }

    setSavingCourse(true);
    try {
      const res = await apiFetch(`${API_URL}/premium/courses/${editingCourse.id}/card`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_mode: 'premium',
          price_uzs: price,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Saqlashda xatolik');
      setEditingCourse(null);
      await reloadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    } finally {
      setSavingCourse(false);
    }
  };

  const handleUpdateEnrollmentStatus = async (id, nextStatus) => {
    if (!IS_ADMIN_PANEL) return;
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/premium/enrollments/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Holatni o'zgartirishda xatolik");
      setEnrollments((prev) => prev.map((e) => (e.id === id ? data : e)));
      await reloadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    }
  };

  const handleDeleteEnrollment = async (id) => {
    if (!IS_ADMIN_PANEL) return;
    if (!window.confirm("Ushbu o'quvchidan kurs ruxsatini butunlay olib tashlamoqchimisiz?")) return;
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/premium/enrollments/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "O'chirishda xatolik");
      setEnrollments((prev) => prev.filter((e) => e.id !== id));
      await reloadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    }
  };

  const handleManualGrant = async (e) => {
    e.preventDefault();
    if (!IS_ADMIN_PANEL || savingGrant || !grantForm.student_id || !grantForm.block_id) return;
    setSavingGrant(true);
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/premium/enrollments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          student_id: Number(grantForm.student_id),
          block_id: Number(grantForm.block_id),
          note: grantForm.note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Kursni ochib bo'lmadi");
      setIsGrantModalOpen(false);
      setGrantForm({ student_id: '', block_id: '', note: '' });
      await reloadOverview();
    } catch (err) {
      alert(err.message || 'Xatolik yuz berdi');
    } finally {
      setSavingGrant(false);
    }
  };

  const pendingCount = enrollments.filter((e) => e.status === 'pending').length;
  const activeCount = enrollments.filter((e) => e.status === 'active').length;
  const totalRevenue = courses.reduce((sum, c) => sum + (c.revenue_uzs || 0), 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <i className="fa-solid fa-spinner fa-spin text-3xl text-amber-500"></i>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <i className="fa-solid fa-crown text-base"></i>
            </span>
            <span>Premium kurslar boshqaruvi</span>
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Pulli kurslar narxi, to&apos;lov qabul qiluvchi karta ma&apos;lumotlari va sotib olgan o&apos;quvchilar boshqaruvi.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            to="/database"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition flex items-center gap-2"
          >
            <i className="fa-solid fa-plus"></i>
            <span>Bazadan blok qo&apos;shish</span>
          </Link>
          {IS_ADMIN_PANEL && courses.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setGrantForm({
                  student_id: students[0] ? String(students[0].id) : '',
                  block_id: String(courses[0].id),
                  note: '',
                });
                setIsGrantModalOpen(true);
              }}
              className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-semibold shadow-sm transition flex items-center gap-2"
            >
              <i className="fa-solid fa-user-check"></i>
              <span>Qo&apos;lda ruxsat berish</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xl">
            <i className="fa-solid fa-crown"></i>
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Pulli kurslar</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{courses.length} ta</p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xl">
            <i className="fa-solid fa-users-rectangle"></i>
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Faol xaridlar / Kutilayotgan</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">
              {activeCount} ta
              {pendingCount > 0 && (
                <span className="ml-2 text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  +{pendingCount} kutilmoqda
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-5 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xl">
            <i className="fa-solid fa-wallet"></i>
          </div>
          <div>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-medium">Umumiy tushum</p>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatPrice(totalRevenue)}</p>
          </div>
        </div>
      </div>

      {/* Default Payment Card Configuration (Admin only) / Read-only Status (Teacher) */}
      {IS_ADMIN_PANEL ? (
        <form
          onSubmit={handleSaveDefaultCard}
          className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i className="fa-regular fa-credit-card text-indigo-500"></i>
                <span>Yagona to&apos;lov kartasi (Barcha kurslar uchun)</span>
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Admin bitta karta biriktiradi va ushbu karta barcha pulli kurslar uchun umumiy amal qiladi. O&apos;qituvchilar karta raqamini o&apos;zgartira olmaydi.
              </p>
            </div>
            {cardFeedback && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1 rounded-lg">
                <i className="fa-solid fa-check mr-1"></i>
                {cardFeedback}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Karta raqami (Uzcard / Humo)
              </label>
              <input
                type="text"
                value={cardConfig.default_card_number}
                onChange={(e) => setCardConfig((prev) => ({ ...prev, default_card_number: e.target.value }))}
                placeholder="8600 0000 0000 0000"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-600 dark:text-gray-300 mb-1">
                Karta egasi (F.I.SH)
              </label>
              <input
                type="text"
                value={cardConfig.default_card_holder}
                onChange={(e) => setCardConfig((prev) => ({ ...prev, default_card_holder: e.target.value }))}
                placeholder="IZZATBEK BOYMIRZAYEV"
                className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 text-gray-900 dark:text-white border border-gray-200 dark:border-gray-600 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={savingCard}
              className="px-5 py-2.5 bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white rounded-xl text-sm font-semibold shadow-sm transition disabled:opacity-60"
            >
              {savingCard ? 'Saqlanmoqda...' : 'Kartani saqlash'}
            </button>
          </div>
        </form>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <i className="fa-solid fa-shield-halved"></i>
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 dark:text-white">
                Yagona to&apos;lov kartasi faqat Super Admin tomonidan boshqariladi
              </h2>
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                Siz yaratgan barcha pulli kurslar uchun to&apos;lovlar Admin biriktirgan yagona kartaga qabul qilinadi va Admin tasdig&apos;i bilan ochiladi.
              </p>
            </div>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 self-start sm:self-center ${
              cardConfig.default_card_number
                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                : 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
            }`}
          >
            <i className={`fa-solid ${cardConfig.default_card_number ? 'fa-circle-check' : 'fa-clock'}`}></i>
            {cardConfig.default_card_number ? 'Admin kartasi ulangan' : 'Admin kartasi kutilmoqda'}
          </span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 dark:border-gray-700">
        <button
          type="button"
          onClick={() => setActiveTab('courses')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
            activeTab === 'courses'
              ? 'border-amber-500 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700'
          }`}
        >
          Premium kurslar ({courses.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('enrollments')}
          className={`px-4 py-2.5 text-sm font-semibold border-b-2 transition flex items-center gap-2 ${
            activeTab === 'enrollments'
              ? 'border-amber-500 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700'
          }`}
        >
          <span>To&apos;lovlar va xaridlar ({enrollments.length})</span>
          {pendingCount > 0 && (
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-amber-500 text-white">
              {pendingCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'courses' ? (
        courses.length === 0 ? (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-dashed border-gray-300 dark:border-gray-700 space-y-3">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center text-2xl">
              <i className="fa-solid fa-crown"></i>
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white">Hozircha pulli kurslar yo&apos;q</h3>
            <p className="text-sm text-gray-500 dark:text-gray-400 max-w-md mx-auto">
              &laquo;Baza&raquo; bo&apos;limida yangi blok yaratishda yoki mavjud blokni tahrirlashda{' '}
              <b>Premium (Pulli)</b> rejimini tanlab istalgan narxni belgilang.
            </p>
            <Link
              to="/database"
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-xl transition"
            >
              <i className="fa-solid fa-database"></i>
              <span>Bazaga o&apos;tish</span>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((course) => (
              <div
                key={course.id}
                className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`px-2.5 py-1 text-xs font-semibold rounded-lg ${course.badge_class || 'bg-indigo-100 text-indigo-700'}`}>
                        {course.badge || course.category}
                      </span>
                      {IS_ADMIN_PANEL && course.branch_name && (
                        <span className="px-2 py-0.5 rounded-lg text-[10px] font-semibold bg-cyan-50 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300">
                          <i className="fa-solid fa-building text-[9px] mr-1"></i>
                          {course.branch_name}
                        </span>
                      )}
                    </div>
                    <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 shrink-0">
                      {formatPrice(course.price_uzs)}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-gray-900 dark:text-white line-clamp-1">
                    {course.title}
                  </h3>
                  <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 line-clamp-2">
                    {course.desc || "Tavsif kiritilmagan."}
                  </p>

                  <div className="mt-4 p-3 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">To&apos;lov kartasi:</span>
                      {course.effective_card_number ? (
                        IS_ADMIN_PANEL ? (
                          <span className="font-mono font-semibold text-gray-900 dark:text-white">
                            {course.effective_card_number}
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                            Admin kartasi ulangan
                          </span>
                        )
                      ) : (
                        <span className="text-rose-600 font-semibold">Bog&apos;lanmagan!</span>
                      )}
                    </div>
                    {IS_ADMIN_PANEL && course.effective_card_holder && (
                      <div className="flex items-center justify-between">
                        <span className="text-gray-500 dark:text-gray-400">Karta egasi:</span>
                        <span className="font-medium text-gray-800 dark:text-gray-200">{course.effective_card_holder}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500 dark:text-gray-400">Ochilish tartibi:</span>
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                        Admin tasdig&apos;i bilan
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 dark:border-gray-700 space-y-3">
                  <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
                    <span>
                      <i className="fa-solid fa-user-check mr-1 text-emerald-500"></i>
                      {course.enrolled_count} ta o&apos;quvchi
                    </span>
                    <span className="font-semibold text-gray-700 dark:text-gray-300">
                      {formatPrice(course.revenue_uzs)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openCourseModal(course)}
                      className="flex-1 py-2 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-700 dark:text-amber-300 text-xs font-semibold transition"
                    >
                      <i className="fa-solid fa-tag mr-1.5"></i>
                      Narxni o&apos;zgartirish
                    </button>
                    <Link
                      to={`/database/blocks/${course.id}`}
                      className="py-2 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition"
                    >
                      Mavzular &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      ) : enrollments.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-10 text-center border border-gray-100 dark:border-gray-700">
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Hali birorta o&apos;quvchi premium kurs sotib olmagan.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase bg-gray-50/70 dark:bg-gray-900/40">
                <th className="py-3 px-4">O&apos;quvchi</th>
                <th className="py-3 px-4">Kurs</th>
                <th className="py-3 px-4">Summa</th>
                <th className="py-3 px-4">Karta / Chek</th>
                <th className="py-3 px-4">Holat</th>
                <th className="py-3 px-4 text-right">Amallar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {enrollments.map((enr) => {
                const badge = STATUS_BADGES[enr.status] || STATUS_BADGES.pending;
                return (
                  <tr key={enr.id} className="hover:bg-gray-50/60 dark:hover:bg-gray-900/40">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-gray-900 dark:text-white">{enr.student_name}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{enr.group_name}</p>
                    </td>
                    <td className="py-3 px-4 font-medium text-gray-800 dark:text-gray-200">
                      <p>{enr.block_title}</p>
                      {IS_ADMIN_PANEL && enr.branch_name && (
                        <p className="text-[11px] text-cyan-700 dark:text-cyan-300 mt-0.5">
                          <i className="fa-solid fa-building text-[9px] mr-1"></i>
                          {enr.branch_name}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 font-bold text-amber-600 dark:text-amber-400 whitespace-nowrap">
                      {enr.price_paid > 0 ? formatPrice(enr.price_paid) : 'Bepul (Qo\'lda)'}
                    </td>
                    <td className="py-3 px-4 text-xs text-gray-600 dark:text-gray-300 space-y-0.5">
                      {enr.payer_card_last4 && (
                        <div className="font-mono">**** {enr.payer_card_last4} {enr.payer_name ? `(${enr.payer_name})` : ''}</div>
                      )}
                      {enr.target_card_number && (
                        <div className="text-gray-400 font-mono">&rarr; {enr.target_card_number}</div>
                      )}
                      {enr.receipt_url && (
                        <a
                          href={enr.receipt_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                        >
                          <i className="fa-regular fa-image"></i> Chekni ko&apos;rish
                        </a>
                      )}
                      {enr.note && <div className="text-gray-400 italic">{enr.note}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                      {IS_ADMIN_PANEL ? (
                        <>
                          {enr.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateEnrollmentStatus(enr.id, 'active')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                            >
                              Ochish
                            </button>
                          )}
                          {enr.status !== 'rejected' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateEnrollmentStatus(enr.id, 'rejected')}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-semibold hover:bg-amber-200 transition"
                            >
                              To&apos;xtatish
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteEnrollment(enr.id)}
                            className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-semibold hover:bg-red-100 transition"
                            title="O'chirish"
                          >
                            <i className="fa-solid fa-trash-can"></i>
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-gray-400 italic">Admin tasdig&apos;i</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Course Price Modal */}
      {editingCourse && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 border border-gray-100 dark:border-gray-700">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">
                {editingCourse.title} — Kurs narxi
              </h3>
              <button
                type="button"
                onClick={() => setEditingCourse(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <form onSubmit={handleSaveCourseCard} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Kurs narxi (so&apos;m) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={100000000}
                  value={courseForm.price_uzs}
                  onChange={(e) => setCourseForm({ price_uzs: e.target.value })}
                  required
                  className="w-full px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 text-xs text-amber-900 dark:text-amber-300 space-y-1">
                <p className="font-semibold">
                  <i className="fa-solid fa-circle-info mr-1.5"></i>
                  Yagona to&apos;lov kartasi qoidasi:
                </p>
                <p>
                  To&apos;lovlar barcha kurslar uchun Super Admin biriktirgan yagona karta orqali qabul qilinadi va Admin to&apos;lov tushganini tasdiqlaganidan so&apos;ng kurs ochiladi.
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setEditingCourse(null)}
                  className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-medium"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={savingCourse}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-sm font-bold shadow-sm transition disabled:opacity-60"
                >
                  {savingCourse ? 'Saqlanmoqda...' : 'Saqlash'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manual Grant Modal (Admin only) */}
      {IS_ADMIN_PANEL && isGrantModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-6 space-y-4 border border-gray-100 dark:border-gray-700">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">
                O&apos;quvchiga kursni ochib berish
              </h3>
              <button
                type="button"
                onClick={() => setIsGrantModalOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <form onSubmit={handleManualGrant} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  O&apos;quvchi *
                </label>
                <select
                  value={grantForm.student_id}
                  onChange={(e) => setGrantForm((prev) => ({ ...prev, student_id: e.target.value }))}
                  required
                  className="w-full px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">O&apos;quvchini tanlang</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name} (@{st.username}) — {st.group_name}{st.branch_name ? ` [${st.branch_name}]` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Premium kurs *
                </label>
                <select
                  value={grantForm.block_id}
                  onChange={(e) => setGrantForm((prev) => ({ ...prev, block_id: e.target.value }))}
                  required
                  className="w-full px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Kursni tanlang</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({formatPrice(c.price_uzs)}){c.branch_name ? ` [${c.branch_name}]` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Izoh (ixtiyoriy)
                </label>
                <input
                  type="text"
                  value={grantForm.note}
                  onChange={(e) => setGrantForm((prev) => ({ ...prev, note: e.target.value }))}
                  placeholder="Masalan: Naqd to'lov qabul qilindi"
                  className="w-full px-4 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="pt-2 flex justify-end gap-2 border-t border-gray-100 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => setIsGrantModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 rounded-xl text-sm font-medium"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={savingGrant}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-bold shadow-sm transition disabled:opacity-60"
                >
                  {savingGrant ? 'Ochilmoqda...' : 'Kursni ochish'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Premium;
