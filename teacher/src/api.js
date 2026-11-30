import { AUTH_STORAGE_KEY, PANEL_BASENAME } from './config/panelMode';

export const API_BASE_URL = `${import.meta.env.VITE_API_URL || '/api'}`.replace(/\/$/, '');
export const API_URL = `${API_BASE_URL}/teacher`;
export const ADMIN_API_URL = `${API_BASE_URL}/admin`;

export const apiFetch = (url, options = {}) => {
    const headers = new Headers(options.headers || {});
    const user = localStorage.getItem(AUTH_STORAGE_KEY);
    if (user) {
        try {
            const token = JSON.parse(user).access_token;
            if (token) headers.set('Authorization', `Bearer ${token}`);
        } catch {
            localStorage.removeItem(AUTH_STORAGE_KEY);
        }
    }
    return fetch(url, { ...options, headers }).then((response) => {
        if (response.status === 401 && !url.includes('/auth/login')) {
            localStorage.removeItem(AUTH_STORAGE_KEY);
            window.location.assign(`${PANEL_BASENAME}/login`);
        }
        return response;
    });
};
