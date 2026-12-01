import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ADMIN_API_URL, apiFetch } from '../api';
import { useBranch } from '../context/branchStore';

const EMPTY_FORM = {
  name: '',
  address: '',
  phone: '',
  desc: '',
  is_active: true,
};

const AdminBranches = () => {
  const navigate = useNavigate();
  const { selectedBranchId, setSelectedBranchId, refreshBranches } = useBranch();

  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const fetchList = useCallback(async () => {
    const res = await apiFetch(`${ADMIN_API_URL}/branches`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.detail || "Filiallarni yuklashda xatolik");
    return Array.isArray(data) ? data : [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchList()
      .then((list) => {
        if (!cancelled) {
          setBranches(list);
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
  }, [fetchList]);

  const reloadAll = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchList();
      setBranches(list);
      await refreshBranches();
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setModalError('');
    setIsModalOpen(true);
  };

  const openEditModal = (branch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name || '',
      address: branch.address || '',
      phone: branch.phone || '',
      desc: branch.desc || '',
      is_active: Boolean(branch.is_active),
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingBranch(null);
    setModalError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanName = form.name.trim();
    if (cleanName.length < 2) {
      setModalError("Filial nomi kamida 2 ta belgidan iborat bo'lishi kerak.");
      return;
    }

    setSubmitting(true);
    setModalError('');
    setStatusMessage('');
    try {
      const url = editingBranch
        ? `${ADMIN_API_URL}/branches/${editingBranch.id}`
        : `${ADMIN_API_URL}/branches`;
      const method = editingBranch ? 'PUT' : 'POST';

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: cleanName,
          address: form.address.trim() || null,
          phone: form.phone.trim() || null,
          desc: form.desc.trim() || null,
          is_active: Boolean(form.is_active),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || 'Filialni saqlashda xatolik');

      if (editingBranch) {
        setBranches((prev) => prev.map((b) => (b.id === data.id ? data : b)));
        setStatusMessage(`"${data.name}" filiali muvaffaqiyatli yangilandi.`);
      } else {
        setBranches((prev) => [...prev, data]);
        setStatusMessage(`Yangi filial "${data.name}" qo'shildi.`);
      }
      setIsModalOpen(false);
      setEditingBranch(null);
      await refreshBranches();
    } catch (err) {
      setModalError(err.message || 'Xatolik yuz berdi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (branch) => {
    if (branch.is_default || busyId) return;
    const confirmed = window.confirm(`"${branch.name}" filialini o'chirishga ishonchingiz komilmi?`);
    if (!confirmed) return;

    setBusyId(branch.id);
    setError('');
    setStatusMessage('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/branches/${branch.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Filialni o'chirishda xatolik");
      setBranches((prev) => prev.filter((b) => b.id !== branch.id));
      if (String(selectedBranchId) === String(branch.id)) {
        setSelectedBranchId('');
      }
      setStatusMessage(`"${branch.name}" filiali o'chirildi.`);
      await refreshBranches();
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setBusyId(null);
    }
  };

  const summary = useMemo(() => {
    const active = branches.filter((b) => b.is_active).length;
    const totalStudents = branches.reduce((acc, b) => acc + (b.counts?.students || 0), 0);
    return { total: branches.length, active, totalStudents };
  }, [branches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <i className="fa-solid fa-building text-indigo-500"></i>
            <span>Filiallar boshqaruvi</span>
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Har bir majmua va filial o&apos;qituvchilari, guruhlari, mavzulari hamda o&apos;quvchilarini alohida saqlash va boshqarish.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={reloadAll}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition disabled:opacity-60"
            title="Yangilash"
          >
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-rotate-right'}`}></i>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <i className="fa-solid fa-plus"></i>
            <span>Yangi filial qo&apos;shish</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-building"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{summary.total}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Jami filiallar</p>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{summary.active}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Faol filiallar</p>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-graduation-cap"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{summary.totalStudents}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Barcha o&apos;quvchilar</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>
            <i className="fa-solid fa-triangle-exclamation mr-2"></i>
            {error}
          </span>
          <button type="button" onClick={() => setError('')} className="text-xs font-semibold hover:underline">
            Yopish
          </button>
        </div>
      )}

      {statusMessage && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 px-4 py-3 rounded-xl text-sm flex items-center justify-between gap-3">
          <span>
            <i className="fa-solid fa-circle-check mr-2"></i>
            {statusMessage}
          </span>
          <button type="button" onClick={() => setStatusMessage('')} className="text-xs font-semibold hover:underline">
            Yopish
          </button>
        </div>
      )}

      {/* Branch Grid */}
      {loading && branches.length === 0 ? (
        <div className="flex items-center justify-center h-48 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
          <i className="fa-solid fa-spinner fa-spin text-2xl text-indigo-500"></i>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {branches.map((branch) => {
            const isSelected = String(selectedBranchId) === String(branch.id);
            const c = branch.counts || {};
            const hasData = (c.teachers || 0) + (c.groups || 0) + (c.students || 0) + (c.blocks || 0) > 0;
            return (
              <div
                key={branch.id}
                className={`bg-white dark:bg-gray-800 rounded-2xl border p-5 shadow-sm flex flex-col justify-between gap-4 transition ${
                  isSelected
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                    : 'border-gray-100 dark:border-gray-700 hover:shadow-md'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-lg font-bold text-gray-900 dark:text-white truncate">
                          {branch.name}
                        </h3>
                        {branch.is_default && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                            Asosiy
                          </span>
                        )}
                      </div>
                      {branch.address && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-1.5">
                          <i className="fa-solid fa-location-dot text-indigo-400"></i>
                          <span className="truncate">{branch.address}</span>
                        </p>
                      )}
                      {branch.phone && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 flex items-center gap-1.5">
                          <i className="fa-solid fa-phone text-emerald-500"></i>
                          <span>{branch.phone}</span>
                        </p>
                      )}
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        branch.is_active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {branch.is_active ? 'Faol' : 'Nofaol'}
                    </span>
                  </div>

                  {branch.desc && (
                    <p className="text-xs text-gray-600 dark:text-gray-300 line-clamp-2">{branch.desc}</p>
                  )}

                  <div className="grid grid-cols-4 gap-2 pt-1 text-center">
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{c.teachers ?? 0}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">O&apos;qituvchi</p>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{c.groups ?? 0}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">Guruh</p>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{c.students ?? 0}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">O&apos;quvchi</p>
                    </div>
                    <div className="p-2 rounded-xl bg-gray-50 dark:bg-gray-900/60">
                      <p className="text-sm font-bold text-gray-900 dark:text-white">{c.blocks ?? 0}</p>
                      <p className="text-[10px] text-gray-500 dark:text-gray-400">Blok</p>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBranchId(isSelected ? '' : String(branch.id));
                      if (!isSelected) navigate('/');
                    }}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold transition ${
                      isSelected
                        ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                        : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100'
                    }`}
                  >
                    <i className={`fa-solid ${isSelected ? 'fa-check mr-1.5' : 'fa-filter mr-1.5'}`}></i>
                    {isSelected ? 'Tanlangan (Barchasiga qaytish)' : "Filialga o'tish"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(branch)}
                    className="py-2 px-3 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-600 text-xs font-semibold transition"
                    title="Tahrirlash"
                  >
                    <i className="fa-solid fa-pen"></i>
                  </button>
                  {!branch.is_default && (
                    <button
                      type="button"
                      onClick={() => handleDelete(branch)}
                      disabled={hasData || busyId === branch.id}
                      className="py-2 px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 text-xs font-semibold transition disabled:opacity-40 disabled:cursor-not-allowed"
                      title={
                        hasData
                          ? "Ichida ma'lumotlari bor filialni o'chirib bo'lmaydi"
                          : "Filialni o'chirish"
                      }
                    >
                      <i className="fa-solid fa-trash"></i>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            className="bg-white dark:bg-gray-800 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-gray-100 dark:border-gray-700 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-gray-100 dark:border-gray-700">
              <h2 className="text-lg font-bold text-gray-900 dark:text-white flex items-center gap-2">
                <i className="fa-solid fa-building text-indigo-500"></i>
                <span>{editingBranch ? 'Filialni tahrirlash' : "Yangi filial qo'shish"}</span>
              </h2>
              <button
                type="button"
                onClick={closeModal}
                className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 p-1"
              >
                <i className="fa-solid fa-xmark text-lg"></i>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {modalError && (
                <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-red-700 dark:text-red-300 px-3.5 py-2.5 rounded-xl text-xs">
                  {modalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Filial nomi *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Masalan: Toshkent Chilonzor filiali"
                  className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Manzil (ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                    placeholder="Qo'qon shahri..."
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Telefon (ixtiyoriy)
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+998 90 ..."
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Tavsif (ixtiyoriy)
                </label>
                <textarea
                  rows="3"
                  value={form.desc}
                  onChange={(e) => setForm({ ...form, desc: e.target.value })}
                  placeholder="Filial haqida qisqacha ma'lumot..."
                  className="w-full px-3.5 py-2 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                ></textarea>
              </div>

              <label className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300 select-none cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Faol filial (ushbu filial foydalanuvchilari tizimga kira oladi)</span>
              </label>

              <div className="pt-3 border-t border-gray-100 dark:border-gray-700 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-600 transition"
                >
                  Bekor qilish
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition disabled:opacity-60"
                >
                  {submitting ? 'Saqlanmoqda...' : editingBranch ? 'Saqlash' : "Qo'shish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminBranches;
