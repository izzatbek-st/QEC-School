import { Link } from 'react-router-dom';

const PisaCard = ({ pisa }) => {
  const known = pisa.level !== null;
  return (
    <section className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-5 sm:p-6 grid lg:grid-cols-2 gap-6 lg:gap-10">
      <div>
        <h2 className="font-bold text-gray-900 dark:text-white">Matematika: PISA darajangiz</h2>
        {known ? (
          <>
            <p className="mt-3 text-3xl font-bold text-indigo-700 dark:text-indigo-300">
              {pisa.level === 0 ? '1-darajagacha' : `${pisa.level}-daraja`}
            </p>
            <div className="mt-3 grid grid-cols-6 gap-1" role="img" aria-label={`6 darajadan ${pisa.level}-daraja`}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n}>
                  <div className={`h-2.5 rounded-sm ${n <= pisa.level ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-gray-200 dark:bg-gray-700'}`}></div>
                  <p className="raqam mt-1 text-center text-xs text-gray-500 dark:text-gray-400">{n}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-sm text-gray-700 dark:text-gray-200">{pisa.note}</p>
            <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
              {pisa.answered} ta savol asosidagi taxmin, rasmiy PISA bali emas. Savol ko&apos;paygan sari aniqlashadi.
            </p>
          </>
        ) : (
          <p className="mt-3 text-sm text-gray-700 dark:text-gray-200">
            Darajani aniqlash uchun yana {pisa.needed} ta savol yeching.
          </p>
        )}
      </div>

      <div>
        <h3 className="font-semibold text-gray-900 dark:text-white">Yo&apos;nalishlar bo&apos;yicha</h3>
        <ul className="mt-3 space-y-3">
          {pisa.domains.map((d) => (
            <li key={d.key}>
              <div className="flex justify-between gap-3 text-sm">
                <span className="text-gray-700 dark:text-gray-200">{d.title}</span>
                <span className="raqam text-gray-500 dark:text-gray-400 whitespace-nowrap">{d.correct} / {d.total}</span>
              </div>
              <div className="mt-1 h-2 rounded-sm bg-gray-200 dark:bg-gray-700 overflow-hidden">
                <div
                  className={`h-full ${d.key === pisa.weakest ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-indigo-400'}`}
                  style={{ width: `${d.percentage}%` }}
                ></div>
              </div>
            </li>
          ))}
        </ul>
        {pisa.weakest && (
          <div className="mt-4 text-sm text-gray-700 dark:text-gray-200">
            <p>Ko&apos;proq mashq kerak: <strong>{pisa.weakest_title}</strong></p>
            {pisa.review.map((topic) => (
              <Link
                key={topic.title}
                to={`/blocks/${topic.block_id}`}
                className="mt-1 block font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
              >
                Takrorlang: {topic.title.replace(/: test$/, '')}
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default PisaCard;
