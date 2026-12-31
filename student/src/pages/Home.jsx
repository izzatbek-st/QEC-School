import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { API_URL, apiFetch, getStudentId } from '../api';
import LoadingScreen from '../components/LoadingScreen';
import SnowCap from '../components/SnowCap';
import PisaCard from '../components/PisaCard';

const LEVELS = ["Boshlang'ich", 'Izlanuvchi', 'Bilimdon', 'Mutaxassis', 'Grandmaster'];

const XP_RULES = [
  ["Darsni o'qib tugatish", 20],
  ["Testdagi har bir to'g'ri javob", 10],
  ["Testdan o'tish", 30],
  ['Testni xatosiz yechish', 50],
];

const Home = () => {
  const [data, setData] = useState({
    student: { name: "O'quvchi", score: 0, group_name: '' },
    stats: { 
      active_blocks: 0, 
      completed_tasks: 0, 
      completed_lessons: 0, 
      completed_quizzes: 0, 
      accuracy_pct: 0, 
      total_score: 0, 
      rank: 1, 
      group_rank: 1, 
      total_students: 1 
    },
    level_info: {
      level: 1,
      title: "Boshlang'ich",
      badge_color: "emerald",
      icon: "fa-seedling",
      current_xp: 0,
      min_xp: 0,
      max_xp: 100,
      next_level_xp: 101,
      xp_needed: 101,
      progress_pct: 0
    }
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const studentId = getStudentId();
    if (!studentId) return;

    apiFetch(`${API_URL}/student/${studentId}/dashboard`)
      .then(res => {
        if (!res.ok) {
          throw new Error("O'quvchi ma'lumotlari topilmadi");
        }
        return res.json();
      })
      .then(fetchedData => {
        setData(fetchedData);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setError(err.message);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return <LoadingScreen message="Bosh sahifa ko'rsatkichlari yuklanmoqda..." />;
  }

  if (error) {
    return (
      <div className="p-8 bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-3xl text-center border border-red-100 dark:border-red-800">
        <i className="fa-solid fa-triangle-exclamation text-3xl mb-3"></i>
        <h3 className="text-lg font-bold">Xatolik yuz berdi</h3>
        <p className="text-sm mt-1">{error}</p>
      </div>
    );
  }

  const level = data.level_info?.level || 1;
  const levelTitle = data.level_info?.title || LEVELS[level - 1];
  const progressPct = Math.min(100, Math.max(0, data.level_info?.progress_pct ?? 0));
  const currentXp = data.stats?.total_score || 0;
  const xpNeeded = data.level_info?.xp_needed;

  const stats = [
    ["Reytingdagi o'rin", `${data.stats?.rank || 1}`, `guruhda ${data.stats?.group_rank || 1}-o'rin`],
    ["O'rtacha aniqlik", `${data.stats?.accuracy_pct || 0}%`, "to'g'ri javoblar ulushi"],
    ["O'qilgan darslar", data.stats?.completed_lessons || 0, 'ta dars'],
    ['Topshirilgan testlar', data.stats?.completed_quizzes || 0, 'ta test'],
  ];

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="relative pt-3">
        <SnowCap variant="wide" topClass="-top-3 sm:-top-4" />
        <section className="katak hoshiya [--chap:21px] sm:[--chap:43px] rounded-2xl border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="pl-9 pr-5 py-8 sm:pl-[66px] sm:pr-10 sm:py-10 grid lg:grid-cols-[1fr_minmax(0,26rem)] gap-8 lg:gap-12 lg:items-center">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-300">{data.student?.group_name || 'Guruh biriktirilmagan'}</p>
              <h1 className="mt-1 text-3xl sm:text-4xl font-bold text-gray-900 dark:text-white">
                Salom, {data.student?.name}!
              </h1>
              <Link
                to="/database"
                className="mt-6 inline-flex items-center gap-2.5 px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold transition active:scale-[0.98]"
              >
                <span>Darslarni davom ettirish</span>
                <i className="fa-solid fa-arrow-right text-sm"></i>
              </Link>
            </div>

            <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <div className="flex items-baseline justify-between gap-3">
                <p className="font-semibold text-gray-900 dark:text-white">Unvon: {levelTitle}</p>
                <p className="raqam text-2xl font-bold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">{currentXp} XP</p>
              </div>
              <div
                className="mt-4 grid grid-cols-5 gap-1"
                role="img"
                aria-label={`5 unvondan ${level}-unvon, keyingisigacha ${progressPct}%`}
              >
                {LEVELS.map((title, i) => (
                  <div key={title} className="h-2.5 rounded-sm bg-gray-200 dark:bg-gray-700 overflow-hidden" title={title}>
                    <div
                      className="h-full bg-indigo-600 dark:bg-indigo-400"
                      style={{ width: i + 1 < level || level === 5 ? '100%' : i + 1 === level ? `${progressPct}%` : '0%' }}
                    ></div>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-sm text-gray-600 dark:text-gray-300">
                {level >= 5
                  ? 'Eng yuqori unvondasiz.'
                  : `«${LEVELS[level]}» unvonigacha yana ${xpNeeded || 0} XP`}
              </p>
            </div>
          </div>
        </section>
      </div>

      <dl className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 grid grid-cols-2 lg:grid-cols-4 overflow-hidden">
        {stats.map(([label, value, note], i) => (
          <div
            key={label}
            className={`p-4 sm:p-5 border-gray-200 dark:border-gray-700 ${i % 2 ? 'border-l' : ''} ${i > 1 ? 'border-t lg:border-t-0' : ''} ${i === 2 ? 'lg:border-l' : ''}`}
          >
            <dt className="text-sm text-gray-500 dark:text-gray-400">{label}</dt>
            <dd className="mt-1 flex flex-wrap items-baseline gap-x-2">
              <span className="raqam text-2xl font-bold text-gray-900 dark:text-white">{value}</span>
              <span className="text-xs text-gray-500 dark:text-gray-400">{note}</span>
            </dd>
          </div>
        ))}
      </dl>

      {data.pisa?.answered > 0 && <PisaCard pisa={data.pisa} />}

      <div className="grid lg:grid-cols-2 gap-6 items-start">
        <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5">
          <h2 className="font-bold text-gray-900 dark:text-white">XP qanday yig&apos;iladi</h2>
          <ul className="mt-2 divide-y divide-gray-100 dark:divide-gray-700">
            {XP_RULES.map(([label, xp]) => (
              <li key={label} className="py-2.5 flex justify-between gap-4 text-sm">
                <span className="text-gray-700 dark:text-gray-200">{label}</span>
                <span className="raqam font-semibold text-indigo-700 dark:text-indigo-300 whitespace-nowrap">+{xp} XP</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700 overflow-hidden">
          {[
            ['/results', 'Reyting', "Guruhdoshlaringiz orasidagi o'rningiz va test xatolari"],
            ['/premium', 'Premium kurslar', `Balansingiz: ${Number(data.student?.balance_uzs || 0).toLocaleString('ru-RU')} so'm`],
            ['/database', 'Mavzular', `Sizga ${data.stats?.active_blocks || 0} ta blok ochiq`],
          ].map(([to, title, note]) => (
            <Link key={to} to={to} className="flex items-center justify-between gap-4 p-5 hover:bg-gray-50 dark:hover:bg-gray-700/40 transition">
              <span>
                <span className="block font-semibold text-gray-900 dark:text-white">{title}</span>
                <span className="block mt-0.5 text-sm text-gray-500 dark:text-gray-400">{note}</span>
              </span>
              <i className="fa-solid fa-chevron-right text-xs text-gray-400"></i>
            </Link>
          ))}
        </section>
      </div>
    </div>
  );
};

export default Home;
