import React, { lazy, useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Login from './pages/Login';
import { IS_ADMIN_PANEL, AUTH_STORAGE_KEY, EXPECTED_ROLE } from './config/panelMode';
import { BranchProvider } from './context/BranchContext';

import ErrorBoundary from './components/ErrorBoundary';
import AccessibilityModal from './components/AccessibilityModal';
import TextMagnifierOverlay from './components/TextMagnifierOverlay';
import SnowEffect from './components/SnowEffect';

// Sahifalar kerak bo'lganda yuklanadi, birinchi ochilish tezlashadi
const Home = lazy(() => import('./pages/Home'));
const Database = lazy(() => import('./pages/Database'));
const Groups = lazy(() => import('./pages/Groups'));
const Students = lazy(() => import('./pages/Students'));
const Results = lazy(() => import('./pages/Results'));
const Premium = lazy(() => import('./pages/Premium'));
const Settings = lazy(() => import('./pages/Settings'));
const BlockDetails = lazy(() => import('./pages/BlockDetails'));
const AdminOverview = lazy(() => import('./pages/AdminOverview'));
const AdminBranches = lazy(() => import('./pages/AdminBranches'));
const AdminTeachers = lazy(() => import('./pages/AdminTeachers'));
const AdminSystem = lazy(() => import('./pages/AdminSystem'));

const ProtectedRoute = ({ children, user }) => {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function parseStoredUser(rawValue) {
  if (!rawValue) return null;
  try {
    const parsed = JSON.parse(rawValue);
    if (parsed && parsed.access_token && parsed.role === EXPECTED_ROLE) {
      return parsed;
    }
  } catch {
    // Corrupted JSON falls through to removal
  }
  return null;
}

function App() {
  const [user, setUser] = useState(() => {
    const validUser = parseStoredUser(localStorage.getItem(AUTH_STORAGE_KEY));
    if (!validUser) {
      localStorage.removeItem(AUTH_STORAGE_KEY);
    }
    return validUser;
  });

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === AUTH_STORAGE_KEY) {
        setUser(parseStoredUser(e.newValue));
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem(AUTH_STORAGE_KEY);
  };

  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login onLogin={handleLogin} />} />
        
        <Route path="/" element={<ProtectedRoute user={user}><BranchProvider><MainLayout onLogout={handleLogout} /></BranchProvider></ProtectedRoute>}>
          <Route index element={IS_ADMIN_PANEL ? <AdminOverview /> : <Home />} />
          <Route path="branches" element={IS_ADMIN_PANEL ? <AdminBranches /> : <Navigate to="/" replace />} />
          <Route path="database" element={<Database />} />
          <Route path="database/blocks/:id" element={<BlockDetails />} />
          <Route path="groups" element={<Groups />} />
          <Route path="students" element={<Students />} />
          <Route path="results" element={<Results />} />
          <Route path="premium" element={<Premium />} />
          <Route path="teachers" element={IS_ADMIN_PANEL ? <AdminTeachers /> : <Navigate to="/" replace />} />
          <Route path="system" element={IS_ADMIN_PANEL ? <AdminSystem /> : <Navigate to="/" replace />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AccessibilityModal />
      <TextMagnifierOverlay />
      <SnowEffect />
    </ErrorBoundary>
  );
}

export default App;