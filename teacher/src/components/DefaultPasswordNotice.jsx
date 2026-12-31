import React from 'react';
import { Link } from 'react-router-dom';
import { AUTH_STORAGE_KEY, IS_ADMIN_PANEL } from '../config/panelMode';

const usesDefaultPassword = () => {
  try {
    return Boolean(JSON.parse(localStorage.getItem(AUTH_STORAGE_KEY) || '{}').uses_default_password);
  } catch {
    return false;
  }
};

const DefaultPasswordNotice = () => {
  if (!usesDefaultPassword()) return null;
  return (
    <div role="alert" className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-sm text-amber-900 dark:text-amber-100">
      <p>
        <strong>Standart parol bilan kirdingiz.</strong> Uni boshqalar ham bilishi mumkin, hoziroq almashtiring va qaytadan kiring.
      </p>
      <Link to={IS_ADMIN_PANEL ? '/system' : '/settings'} className="shrink-0 font-semibold underline underline-offset-4">
        Parolni almashtirish
      </Link>
    </div>
  );
};

export default DefaultPasswordNotice;
