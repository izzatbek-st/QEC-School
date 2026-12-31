import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, apiFetch } from '../api';

const Home = () => {
  const [stats, setStats] = useState({
    students: 0,
    groups: 0,
    blocks: 0,
    avg_score: 0
  });
  const [profile, setProfile] = useState({ name: "O'qituvchi" });
  const [attempts, setAttempts] = useState(null);
  
  useEffect(() => {
    apiFetch(`${API_URL}/dashboard`)
      .then(res => res.json())
      .then(data => setStats(data))
      .catch(console.error);
      
    apiFetch(`${API_URL}/attempts`)
      .then(res => (res.ok ? res.json() : []))
      .then(data => setAttempts(Array.isArray(data) ? data.slice(0, 6) : []))
      .catch(() => setAttempts([]));

    apiFetch(`${API_URL}/settings`)
      .then(res => res.json())
      .then(data => setProfile(data))
      .catch(console.error);
  }, []);

  const cards = [
    ["O'quvchilar", stats.students, '/students'],
    ['Guruhlar', stats.groups, '/groups'],
    ['Mavzu bloklari', stats.blocks, '/database'],
    ["O'rtacha o'zlashtirish", `${stats.avg_score}%`, '/results'],
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <section className="katak hoshiya [--chap:21px] sm:[--chap:43px] rounded-2xl border border-gray-200 dark:border-gray-700 pl-9 pr-5 py-7 sm:pl-[66px] sm:pr-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">Salom, {profile.name.split(' ')[0]}!</h1>
          {stats.branch_name && <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">{stats.branch_name}</p>}
        </div>
        <Link to="/database" className="self-start sm:self-auto inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition active:scale-[0.98]">
          <i className="fa-solid fa-plus text-sm"></i>
          <span>Dars yoki test qo&apos;shish</span>
        </Link>
      </section>

      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {cards.map(([label, value, to], i) => (
          <Link
            key={to}
            to={to}
            className={`p-4 sm:p-5 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition border-gray-200 dark:border-gray-700 ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
          >
            <span className="block text-sm text-gray-500 dark:text-gray-400">{label}</span>
            <span className="raqam block mt-1 text-2xl font-bold text-gray-900 dark:text-white">{value}</span>
          </Link>
        ))}
      </div>

      <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-gray-200 dark:border-gray-700">
          <h2 className="font-bold text-gray-900 dark:text-white">So&apos;nggi test natijalari</h2>
          <Link to="/results" className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 hover:underline">Hammasi</Link>
        </div>
        {attempts === null ? (
          <p className="p-5 text-sm text-gray-500 dark:text-gray-400">Yuklanmoqda...</p>
        ) : attempts.length === 0 ? (
          <p className="p-5 text-sm text-gray-500 dark:text-gray-400">Hali hech kim test topshirmagan. O&apos;quvchi topshirishi bilan natijasi shu yerda chiqadi.</p>
        ) : (
          <ul className="divide-y divide-gray-100 dark:divide-gray-700">
            {attempts.map((att) => (
              <li key={att.id} className="px-5 py-3 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-white truncate">{att.student_name}</p>
                  <p className="text-sm text-gray-500 dark:text-gray-400 truncate">{att.topic_title}{att.group_name ? `, ${att.group_name}` : ''}</p>
                </div>
                <p className="raqam text-right shrink-0">
                  <span className={`block font-bold ${att.percentage < 56 ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}>{att.percentage}%</span>
                  <span className="block text-xs text-gray-500 dark:text-gray-400">{att.total} tadan {att.correct} ta</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Home;
