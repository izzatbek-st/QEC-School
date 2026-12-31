import React, { Suspense, useState } from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Header from '../components/Header';
import AIChatWidget from '../components/AIChatWidget';
import { IS_ADMIN_PANEL } from '../config/panelMode';
import DefaultPasswordNotice from '../components/DefaultPasswordNotice';
import { useBranch } from '../context/branchStore';

const MainLayout = ({ onLogout }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { selectedBranchId } = useBranch();

  const toggleSidebar = () => {
    setIsSidebarOpen(prev => !prev);
  };

  const closeSidebar = () => {
    setIsSidebarOpen(false);
  };

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-200">
      {/* Mobile backdrop overlay: closes sidebar when tapping outside on phone */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-20 md:hidden transition-opacity duration-200"
          onClick={closeSidebar}
          aria-hidden="true"
        />
      )}

      <Sidebar 
        isOpen={isSidebarOpen} 
        toggleSidebar={toggleSidebar} 
        closeSidebar={closeSidebar} 
        onLogout={onLogout} 
      />
      
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header toggleSidebar={toggleSidebar} />
        
        <main className="flex-1 overflow-x-hidden overflow-y-auto bg-gray-50 dark:bg-gray-900 px-4 pb-24 pt-2 md:px-8 transition-colors duration-200 relative">
          <DefaultPasswordNotice />
          <Suspense fallback={<p className="p-6 text-sm text-gray-500 dark:text-gray-400">Yuklanmoqda...</p>}>
            <Outlet key={IS_ADMIN_PANEL ? (selectedBranchId || 'all') : 'teacher'} />
          </Suspense>
        </main>
      </div>
      <AIChatWidget role={IS_ADMIN_PANEL ? 'admin' : 'teacher'} />
    </div>
  );
};

export default MainLayout;
