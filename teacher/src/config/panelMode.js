export const IS_ADMIN_PANEL =
  import.meta.env.MODE === 'admin' ||
  (typeof window !== 'undefined' && window.location.pathname.startsWith('/admin'));

export const PANEL_BASENAME = IS_ADMIN_PANEL ? '/admin' : '/teacher';
export const AUTH_STORAGE_KEY = IS_ADMIN_PANEL ? 'admin_user' : 'teacher_user';
export const EXPECTED_ROLE = IS_ADMIN_PANEL ? 'admin' : 'teacher';
