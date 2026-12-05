'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useAppStore = create(
  persist(
    (set) => ({
      token: null,
      activeHouseholdId: null,
      activeTab: 'dashboard',
      mobileMenuOpen: false,
      notificationsOpen: false,

      setToken: (token) => set({ token }),
      setActiveHouseholdId: (activeHouseholdId) => set({ activeHouseholdId }),
      setActiveTab: (activeTab) => set({ activeTab }),
      setMobileMenuOpen: (mobileMenuOpen) => set({ mobileMenuOpen }),
      setNotificationsOpen: (notificationsOpen) => set({ notificationsOpen }),
      clearSession: () => set({ token: null, activeHouseholdId: null, activeTab: 'dashboard', notificationsOpen: false })
    }),
    {
      name: 'clover-roomsync-session',
      partialize: (state) => ({
        token: state.token,
        activeHouseholdId: state.activeHouseholdId,
        activeTab: state.activeTab
      })
    }
  )
);
