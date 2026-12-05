'use client';

import React from 'react';
import { MotionConfig } from 'framer-motion';
import { RoomSyncProvider, useRoomSync } from '../lib/context.jsx';
import { Sidebar } from '../components/Sidebar.jsx';
import { AuthScreen } from '../components/AuthScreen.jsx';
import { HouseholdOnboarding } from '../components/HouseholdOnboarding.jsx';
import { NotificationCenter } from '../components/NotificationCenter.jsx';
import { DashboardView } from '../components/views/DashboardView.jsx';
import { ExpensesView } from '../components/views/ExpensesView.jsx';
import { SettlementsView } from '../components/views/SettlementsView.jsx';
import { BillsView } from '../components/views/BillsView.jsx';
import { ShoppingView } from '../components/views/ShoppingView.jsx';
import { ChoresView } from '../components/views/ChoresView.jsx';
import { PollsView } from '../components/views/PollsView.jsx';
import { AnalyticsView } from '../components/views/AnalyticsView.jsx';
import { ActivityView } from '../components/views/ActivityView.jsx';
import { HouseholdSettingsView } from '../components/views/HouseholdSettingsView.jsx';
import { PixelClover, UserAvatar } from '../components/PixelIcons.jsx';
import { SkeletonCard } from '../components/ui/Primitives.jsx';
import { Menu, Bell } from 'lucide-react';

function AppLayout() {
  const {
    authLoading,
    currentUser,
    currentHousehold,
    activeTab,
    setMobileMenuOpen,
    setNotificationsOpen,
  } = useRoomSync();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-editorial-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-[420px]">
          <SkeletonCard height="180px" />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthScreen />;
  }

  if (!currentHousehold) {
    return <HouseholdOnboarding />;
  }

  return (
    <div className="clover-app-shell flex min-h-screen bg-editorial-canvas w-full overflow-x-clip">
      <Sidebar />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header (shown <= 900px) */}
        <header className="clover-mobile-header">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="eb-btn bg-[var(--rs-paper)] text-[var(--rs-ink)] px-2.5 py-1.5"
              aria-label="Open navigation menu"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-2">
              <PixelClover size={22} />
              <span className="font-display text-lg font-bold text-[#FAF7F0]">Clover</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              className="eb-btn bg-[var(--rs-sand)] text-[var(--rs-ink)] px-2 py-1.5"
              aria-label="Open notifications"
            >
              <Bell size={16} />
            </button>
            <UserAvatar name={currentUser.full_name} avatar={currentUser.avatar_url} size={28} />
          </div>
        </header>

        <main className="clover-main-content">
          {activeTab === 'dashboard' && <DashboardView />}
          {activeTab === 'expenses' && <ExpensesView />}
          {activeTab === 'settlements' && <SettlementsView />}
          {activeTab === 'bills' && <BillsView />}
          {activeTab === 'shopping' && <ShoppingView />}
          {activeTab === 'chores' && <ChoresView />}
          {activeTab === 'polls' && <PollsView />}
          {activeTab === 'analytics' && <AnalyticsView />}
          {activeTab === 'activity' && <ActivityView />}
          {activeTab === 'settings' && <HouseholdSettingsView />}
        </main>
      </div>

      <NotificationCenter />
    </div>
  );
}

export default function HomePage() {
  return (
    <MotionConfig reducedMotion="user">
      <RoomSyncProvider>
        <AppLayout />
      </RoomSyncProvider>
    </MotionConfig>
  );
}
