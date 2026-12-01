import React, { useState, useEffect, useCallback } from 'react';
import { ADMIN_API_URL, apiFetch } from '../api';
import { IS_ADMIN_PANEL, AUTH_STORAGE_KEY } from '../config/panelMode';
import { BranchContext, BRANCH_STORAGE_KEY } from './branchStore';

export const BranchProvider = ({ children }) => {
  const [branches, setBranches] = useState([]);
  const [selectedBranchId, setSelectedBranchIdState] = useState(() =>
    IS_ADMIN_PANEL ? localStorage.getItem(BRANCH_STORAGE_KEY) || '' : ''
  );
  const [loadingBranches, setLoadingBranches] = useState(IS_ADMIN_PANEL);

  const setSelectedBranchId = useCallback((nextId) => {
    const clean = nextId ? String(nextId) : '';
    setSelectedBranchIdState(clean);
    if (clean) {
      localStorage.setItem(BRANCH_STORAGE_KEY, clean);
    } else {
      localStorage.removeItem(BRANCH_STORAGE_KEY);
    }
  }, []);

  const refreshBranches = useCallback(async () => {
    if (!IS_ADMIN_PANEL || !localStorage.getItem(AUTH_STORAGE_KEY)) {
      return [];
    }
    const res = await apiFetch(`${ADMIN_API_URL}/branches`);
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.detail || "Filiallarni yuklashda xatolik");
    }
    const list = Array.isArray(data) ? data : [];
    setBranches(list);
    setSelectedBranchIdState((prev) => {
      if (prev && !list.some((b) => String(b.id) === String(prev))) {
        localStorage.removeItem(BRANCH_STORAGE_KEY);
        return '';
      }
      return prev;
    });
    return list;
  }, []);

  useEffect(() => {
    if (!IS_ADMIN_PANEL || !localStorage.getItem(AUTH_STORAGE_KEY)) {
      return undefined;
    }
    let cancelled = false;
    apiFetch(`${ADMIN_API_URL}/branches`)
      .then(async (res) => ({ ok: res.ok, data: await res.json() }))
      .then(({ ok, data }) => {
        if (cancelled || !ok) return;
        const list = Array.isArray(data) ? data : [];
        setBranches(list);
        setSelectedBranchIdState((prev) => {
          if (prev && !list.some((b) => String(b.id) === String(prev))) {
            localStorage.removeItem(BRANCH_STORAGE_KEY);
            return '';
          }
          return prev;
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoadingBranches(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BranchContext.Provider
      value={{
        branches,
        selectedBranchId,
        setSelectedBranchId,
        refreshBranches,
        loadingBranches,
      }}
    >
      {children}
    </BranchContext.Provider>
  );
};
