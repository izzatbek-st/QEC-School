import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Home from './pages/Home';
import Database from './pages/Database';
import Groups from './pages/Groups';
import Students from './pages/Students';
import Results from './pages/Results';
import Market from './pages/Market';
import Settings from './pages/Settings';
import Login from './pages/Login';
import BlockDetails from './pages/BlockDetails';

import ErrorBoundary from './components/ErrorBoundary';
import AccessibilityModal from './components/AccessibilityModal';
import TextMagnifierOverlay from './components/TextMagnifierOverlay';

const ProtectedRoute = ({ children, user }) => {
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

function App() {
  const [user, setUser] = useState(() => {
    try {
      const savedUser = localStorage.getItem('teacher_user');
      return savedUser ? JSON.parse(savedUser) : null;
    } catch {
      localStorage.removeItem('teacher_user');
      return null;
    }
  });

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'teacher_user') {
        try {
          setUser(e.newValue ? JSON.parse(e.newValue) : null);
        } catch {
          setUser(null);
        }
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    localStorage.setItem('teacher_user', JSON.stringify(userData));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('teacher_user');
  };

  return (
    <ErrorBoundary>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login onLogin={handleLogin} />} />
        
        <Route path="/" element={<ProtectedRoute user={user}><MainLayout onLogout={handleLogout} /></ProtectedRoute>}>
          <Route index element={<Home />} />
          <Route path="database" element={<Database />} />
          <Route path="database/blocks/:id" element={<BlockDetails />} />
          <Route path="groups" element={<Groups />} />
          <Route path="students" element={<Students />} />
          <Route path="results" element={<Results />} />
          <Route path="market" element={<Market />} />
          <Route path="settings" element={<Settings />} />
        </Route>
      </Routes>
      <AccessibilityModal />
      <TextMagnifierOverlay />
    </ErrorBoundary>
  );
}

export default App;