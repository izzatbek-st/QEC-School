import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { ADMIN_API_URL, apiFetch } from '../api';
import { useBranch } from '../context/branchStore';

const EMPTY_FORM = {
  name: '',
  username: '',
  email: '',
  specialty: "O'qituvchi",
  avatar_url: '',
  password: '',
  is_active: true,
  branch_id: '',
};

const DEFAULT_AVATAR = 'https://placehold.co/100x100/6366f1/ffffff?text=Teacher';

const AdminTeachers = () => {
  const { branches, selectedBranchId } = useBranch();
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [modalError, setModalError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [busyId, setBusyId] = useState(null);

  const fetchTeachers = useCallback(async () => {
    const res = await apiFetch(`${ADMIN_API_URL}/teachers`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "O'qituvchilar ro'yxatini yuklashda xatolik");
    }
    return Array.isArray(data) ? data : [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchTeachers()
      .then((list) => {
        if (!cancelled) {
          setTeachers(list);
          setError('');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err.message || "O'qituvchilarni yuklashda xatolik");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fetchTeachers]);

  const reloadTeachers = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchTeachers();
      setTeachers(list);
    } catch (err) {
      setError(err.message || "O'qituvchilarni yuklashda xatolik");
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingTeacher(null);
    const defaultBranchId = selectedBranchId || (branches[0] ? String(branches[0].id) : '');
    setForm({ ...EMPTY_FORM, branch_id: defaultBranchId });
    setModalError('');
    setIsModalOpen(true);
  };

  const openEditModal = (teacher) => {
    setEditingTeacher(teacher);
    setForm({
      name: teacher.name || '',
      username: teacher.username || '',
      email: teacher.email || '',
      specialty: teacher.specialty || "O'qituvchi",
      avatar_url: teacher.avatar_url || '',
      password: '',
      is_active: Boolean(teacher.is_active),
      branch_id: teacher.branch_id ? String(teacher.branch_id) : (selectedBranchId || (branches[0] ? String(branches[0].id) : '')),
    });
    setModalError('');
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingTeacher(null);
    setModalError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanName = form.name.trim();
    const cleanUsername = form.username.trim();
    const cleanPassword = form.password.trim();

    if (!cleanName) {
      setModalError("O'qituvchi ismini kiriting.");
      return;
    }
    if (!editingTeacher && cleanUsername.length < 2) {
      setModalError("Kirish logini kamida 2 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (!editingTeacher && cleanPassword.length < 4) {
      setModalError("Parol kamida 4 ta belgidan iborat bo'lishi kerak.");
      return;
    }
    if (editingTeacher && cleanPassword && cleanPassword.length < 4) {
      setModalError("Yangi parol kamida 4 ta belgidan iborat bo'lishi kerak.");
      return;
    }

    setSubmitting(true);
    setModalError('');
    setStatusMessage('');

    try {
      const url = editingTeacher
        ? `${ADMIN_API_URL}/teachers/${editingTeacher.id}`
        : `${ADMIN_API_URL}/teachers`;
      const method = editingTeacher ? 'PUT' : 'POST';

      const payload = editingTeacher
        ? {
            name: cleanName,
            ...(editingTeacher.is_primary ? {} : { username: cleanUsername }),
            email: form.email.trim(),
            specialty: form.specialty.trim() || "O'qituvchi",
            avatar_url: form.avatar_url.trim(),
            is_active: editingTeacher.is_primary ? true : Boolean(form.is_active),
            ...(form.branch_id ? { branch_id: Number(form.branch_id) } : {}),
            ...(cleanPassword ? { new_password: cleanPassword } : {}),
          }
        : {
            name: cleanName,
            username: cleanUsername,
            email: form.email.trim() || null,
            specialty: form.specialty.trim() || "O'qituvchi",
            avatar_url: form.avatar_url.trim() || null,
            password: cleanPassword,
            is_active: Boolean(form.is_active),
            ...(form.branch_id ? { branch_id: Number(form.branch_id) } : {}),
          };

      const res = await apiFetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.detail || "O'qituvchini saqlashda xatolik");
      }

      if (editingTeacher) {
        setTeachers((prev) => prev.map((t) => (t.id === data.id ? data : t)));
        setStatusMessage(`"${data.name}" hisobi muvaffaqiyatli yangilandi.`);
      } else {
        setTeachers((prev) => [...prev, data]);
        setStatusMessage(`Yangi o'qituvchi "${data.name}" (@${data.username}) qo'shildi.`);
      }
      setIsModalOpen(false);
      setEditingTeacher(null);
    } catch (err) {
      setModalError(err.message || 'Xatolik yuz berdi');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (teacher) => {
    if (teacher.is_primary || busyId) return;
    setBusyId(teacher.id);
    setError('');
    setStatusMessage('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/teachers/${teacher.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !teacher.is_active }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Holatni o'zgartirishda xatolik");
      setTeachers((prev) => prev.map((t) => (t.id === data.id ? data : t)));
      setStatusMessage(
        data.is_active
          ? `"${data.name}" hisobi qayta faollashtirildi.`
          : `"${data.name}" hisobi vaqtincha faolsizlantirildi.`
      );
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (teacher) => {
    if (teacher.is_primary || busyId) return;
    const confirmed = window.confirm(
      `"${teacher.name}" (@${teacher.username}) o'qituvchi hisobini o'chirishga ishonchingiz komilmi?`
    );
    if (!confirmed) return;

    setBusyId(teacher.id);
    setError('');
    setStatusMessage('');
    try {
      const res = await apiFetch(`${ADMIN_API_URL}/teachers/${teacher.id}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "O'qituvchini o'chirishda xatolik");
      setTeachers((prev) => prev.filter((t) => t.id !== teacher.id));
      setStatusMessage(`"${teacher.name}" o'qituvchi hisobi o'chirildi.`);
    } catch (err) {
      setError(err.message || 'Xatolik yuz berdi');
    } finally {
      setBusyId(null);
    }
  };

  const counts = useMemo(() => {
    const active = teachers.filter((t) => t.is_active).length;
    return {
      total: teachers.length,
      active,
      inactive: teachers.length - active,
    };
  }, [teachers]);

  const filteredTeachers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teachers.filter((t) => {
      if (statusFilter === 'active' && !t.is_active) return false;
      if (statusFilter === 'inactive' && t.is_active) return false;
      if (!q) return true;
      return (
        (t.name || '').toLowerCase().includes(q) ||
        (t.username || '').toLowerCase().includes(q) ||
        (t.email || '').toLowerCase().includes(q) ||
        (t.specialty || '').toLowerCase().includes(q)
      );
    });
  }, [teachers, search, statusFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
            <i className="fa-solid fa-chalkboard-user text-indigo-500"></i>
            <span>O&apos;qituvchilar boshqaruvi</span>
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
            Platformada dars olib boruvchi o&apos;qituvchi hisoblarini qo&apos;shish, tahrirlash va kirish ruxsatini boshqarish.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={reloadTeachers}
            disabled={loading}
            className="px-3.5 py-2.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 text-sm font-medium transition disabled:opacity-60"
            title="Ro'yxatni yangilash"
          >
            <i className={`fa-solid ${loading ? 'fa-spinner fa-spin' : 'fa-rotate-right'}`}></i>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center space-x-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition"
          >
            <i className="fa-solid fa-user-plus"></i>
            <span>Yangi o&apos;qituvchi</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-users"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{counts.total}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Jami o&apos;qituvchilar</p>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-circle-check"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{counts.active}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Faol hisoblar</p>
          </div>
        </div>
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center text-lg">
            <i className="fa-solid fa-user-lock"></i>
          </div>
          <div>
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{counts.inactive}</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">Faolsizlantirilgan</p>
          </div>
        </div>
      </div>

      {/* Feedback Alerts */}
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

      {/* Search & Status Filter */}
      <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1">
          <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 text-sm"></i>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ism, login, fan yoki email bo'yicha qidirish..."
            className="w-full pl-10 pr-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-100 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-700 p-1 rounded-xl self-start sm:self-auto">
          {[
            { key: 'all', label: 'Barchasi' },
            { key: 'active', label: 'Faol' },
            { key: 'inactive', label: 'Nofaol' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                statusFilter === tab.key
                  ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 shadow-sm'
                  : 'text-gray-600 dark:text-gray-300 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Teachers List */}
      {loading && teachers.length === 0 ? (
        <div className="flex items-center justify-center h-48 bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700">
          <i className="fa-solid fa-spinner fa-spin text-2xl text-indigo-500"></i>
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-500 flex items-center justify-center mx-auto text-xl">
            <i className="fa-solid fa-chalkboard-user"></i>
          </div>
          <p className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Mos keluvchi o&apos;qituvchi hisoblari topilmadi.
          </p>
          {search || statusFilter !== 'all' ? (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
              }}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Filtrlarni tozalash
            </button>
          ) : null}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-xs font-semibold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                  <th className="py-3.5 px-5">O&apos;qituvchi</th>
                  <th className="py-3.5 px-4">Filial</th>
                  <th className="py-3.5 px-4">Kirish logini &amp; Email</th>
                  <th className="py-3.5 px-4">Mutaxassislik</th>
                  <th className="py-3.5 px-4">Holati</th>
                  <th className="py-3.5 px-5 text-right">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-sm">
                {filteredTeachers.map((teacher) => {
                  const isBusy = busyId === teacher.id;
                  return (
                    <tr key={teacher.id} className="hover:bg-gray-50/60 dark:hover:bg-gray-700/30 transition">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <img
                            src={teacher.avatar_url || DEFAULT_AVATAR}
                            alt={teacher.name}
                            className="w-10 h-10 rounded-xl object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-gray-900 dark:text-white truncate">
                                {teacher.name}
                              </p>
                              {teacher.is_primary && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                  Asosiy
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300">
                          <i className="fa-solid fa-building text-[10px]"></i>
                          {teacher.branch_name || 'Kokand IT Academy'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <code className="text-xs bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded font-semibold">
                          @{teacher.username}
                        </code>
                        {teacher.email && (
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{teacher.email}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-gray-700 dark:text-gray-300">
                        {teacher.specialty || "O'qituvchi"}
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold ${
                            teacher.is_active
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                              : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              teacher.is_active ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                          ></span>
                          {teacher.is_active ? 'Faol' : 'Nofaol'}
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(teacher)}
                            disabled={isBusy}
                            className="px-2.5 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-xs font-semibold transition"
                            title="Tahrirlash yoki parolni yangilash"
                          >
                            <i className="fa-solid fa-pen-to-square mr-1"></i>
                            Tahrirlash
                          </button>
                          {!teacher.is_primary && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(teacher)}
                                disabled={isBusy}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                                  teacher.is_active
                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100'
                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                                }`}
                                title={teacher.is_active ? 'Hisobni faolsizlantirish' : 'Hisobni faollashtirish'}
                              >
                                <i className={`fa-solid ${teacher.is_active ? 'fa-ban' : 'fa-check'}`}></i>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(teacher)}
                                disabled={isBusy}
                                className="px-2.5 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/50 text-xs font-semibold transition"
                                title="Hisobni o'chirish"
                              >
                                <i className="fa-solid fa-trash"></i>
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {filteredTeachers.map((teacher) => {
              const isBusy = busyId === teacher.id;
              return (
                <div
                  key={teacher.id}
                  className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-100 dark:border-gray-700 p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={teacher.avatar_url || DEFAULT_AVATAR}
                        alt={teacher.name}
                        className="w-11 h-11 rounded-xl object-cover border border-indigo-200 dark:border-indigo-800 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h3 className="font-bold text-gray-900 dark:text-white text-sm truncate">
                            {teacher.name}
                          </h3>
                          {teacher.is_primary && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                              Asosiy
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                          {teacher.specialty || "O'qituvchi"}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        teacher.is_active
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
                      }`}
                    >
                      {teacher.is_active ? 'Faol' : 'Nofaol'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50 text-cyan-800 dark:bg-cyan-950/50 dark:text-cyan-300 font-semibold">
                      <i className="fa-solid fa-building text-[10px]"></i>
                      {teacher.branch_name || 'Kokand IT Academy'}
                    </span>
                    <code className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 px-2 py-0.5 rounded font-semibold">
                      @{teacher.username}
                    </code>
                    {teacher.email && <span className="truncate">{teacher.email}</span>}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
                    <button
                      type="button"
                      onClick={() => openEditModal(teacher)}
                      disabled={isBusy}
                      className="flex-1 py-2 px-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 text-xs font-semibold text-center"
                    >
                      <i className="fa-solid fa-pen-to-square mr-1.5"></i>
                      Tahrirlash
                    </button>
                    {!teacher.is_primary && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(teacher)}
                          disabled={isBusy}
                          className={`py-2 px-3 rounded-xl text-xs font-semibold ${
                            teacher.is_active
                              ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                              : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {teacher.is_active ? 'Bloklash' : 'Yoqish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(teacher)}
                          disabled={isBusy}
                          className="py-2 px-3 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 text-xs font-semibold"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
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
                <i className={`fa-solid ${editingTeacher ? 'fa-user-pen text-indigo-500' : 'fa-user-plus text-indigo-500'}`}></i>
                <span>{editingTeacher ? "O'qituvchini tahrirlash" : "Yangi o'qituvchi qo'shish"}</span>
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
                  Ism va Familiya *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Masalan: Dilshod Karimov"
                  className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Kirish logini *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={Boolean(editingTeacher?.is_primary)}
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: e.target.value })}
                    placeholder="dilshod_teacher"
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-60"
                  />
                  {editingTeacher?.is_primary && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                      Asosiy login o&apos;zgarmaydi
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Mutaxassislik / Fan
                  </label>
                  <input
                    type="text"
                    value={form.specialty}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                    placeholder="Masalan: Python va Web"
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Elektron pochta (ixtiyoriy)
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="teacher@qecschool.uz"
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    {editingTeacher ? 'Yangi parol (ixtiyoriy)' : 'Kirish paroli *'}
                  </label>
                  <input
                    type="password"
                    required={!editingTeacher}
                    minLength={editingTeacher ? undefined : 4}
                    maxLength={128}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder={editingTeacher ? "O'zgarmaslik uchun bo'sh qoldiring" : 'Kamida 4 ta belgi'}
                    className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Filial *
                </label>
                <select
                  value={form.branch_id}
                  onChange={(e) => setForm({ ...form, branch_id: e.target.value })}
                  required
                  className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                  Profil rasmi havolasi (ixtiyoriy URL)
                </label>
                <input
                  type="text"
                  value={form.avatar_url}
                  onChange={(e) => setForm({ ...form, avatar_url: e.target.value })}
                  placeholder="https://..."
                  className="w-full px-3.5 py-2.5 bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <label className="flex items-center gap-2.5 text-sm text-gray-700 dark:text-gray-300 select-none cursor-pointer">
                <input
                  type="checkbox"
                  disabled={Boolean(editingTeacher?.is_primary)}
                  checked={editingTeacher?.is_primary ? true : form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span>Faol hisob (o&apos;qituvchi tizimga kira oladi)</span>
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
                  {submitting ? 'Saqlanmoqda...' : editingTeacher ? 'Saqlash' : "Qo'shish"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminTeachers;
