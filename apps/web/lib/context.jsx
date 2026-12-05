'use client';

import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { EVENT_TYPES } from '@roomsync/shared';
import { getSocket, disconnectSocket } from './socket.js';
import { fetchApi } from './api.js';
import { useAppStore } from './store.js';

const RoomSyncContext = createContext(null);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 5,
      retry: 1,
      refetchOnWindowFocus: true
    }
  }
});

const REALTIME_EVENTS = [
  EVENT_TYPES.EXPENSE_CREATED,
  EVENT_TYPES.EXPENSE_UPDATED,
  EVENT_TYPES.EXPENSE_DELETED,
  EVENT_TYPES.SETTLEMENT_COMPLETED,
  EVENT_TYPES.BILL_UPDATED,
  EVENT_TYPES.SHOPPING_ITEM_ADDED,
  EVENT_TYPES.SHOPPING_ITEM_UPDATED,
  EVENT_TYPES.CHORE_ASSIGNED,
  EVENT_TYPES.CHORE_COMPLETED,
  EVENT_TYPES.POLL_CREATED,
  EVENT_TYPES.POLL_VOTED,
  EVENT_TYPES.NOTIFICATION_CREATED,
  EVENT_TYPES.MEMBER_JOINED,
  EVENT_TYPES.MEMBER_REMOVED,
  EVENT_TYPES.HOUSEHOLD_UPDATED
];

export function RoomSyncProvider({ children }) {
  const {
    token,
    activeHouseholdId,
    activeTab,
    mobileMenuOpen,
    notificationsOpen,
    setToken,
    setActiveHouseholdId,
    setActiveTab,
    setMobileMenuOpen,
    setNotificationsOpen,
    clearSession
  } = useAppStore();

  const [currentUser, setCurrentUser] = useState(null);
  const [memberships, setMemberships] = useState([]);
  const [pendingInvitations, setPendingInvitations] = useState([]);
  const [members, setMembers] = useState([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState('Connecting');
  const [lastSyncTime, setLastSyncTime] = useState('Just now');
  const [demoProfiles, setDemoProfiles] = useState([]);
  const seenEventIdsRef = useRef(new Set());

  const applySessionPayload = useCallback((res) => {
    if (res.token) setToken(res.token);
    setCurrentUser(res.user || null);
    const nextMemberships = res.memberships || [];
    setMemberships(nextMemberships);
    setPendingInvitations(res.pendingInvitations || []);

    const storedHid = useAppStore.getState().activeHouseholdId;
    const validHid = nextMemberships.some((m) => m.household_id === storedHid)
      ? storedHid
      : nextMemberships[0]?.household_id || null;
    setActiveHouseholdId(validHid);
    queryClient.clear();
  }, [setToken, setActiveHouseholdId]);

  const refreshSession = useCallback(async () => {
    const activeToken = useAppStore.getState().token;
    if (!activeToken) {
      setCurrentUser(null);
      setMemberships([]);
      setPendingInvitations([]);
      setAuthLoading(false);
      return;
    }
    try {
      const res = await fetchApi('/api/auth/me', { token: activeToken });
      applySessionPayload(res);
    } catch {
      clearSession();
      setCurrentUser(null);
      setMemberships([]);
    } finally {
      setAuthLoading(false);
    }
  }, [applySessionPayload, clearSession]);

  useEffect(() => {
    refreshSession();
    fetchApi('/api/auth/profiles')
      .then((res) => {
        if (res.profiles) setDemoProfiles(res.profiles);
      })
      .catch(() => setDemoProfiles([]));
  }, [refreshSession]);

  const currentHousehold = memberships.find((m) => m.household_id === activeHouseholdId)
    ? {
        id: activeHouseholdId,
        name: memberships.find((m) => m.household_id === activeHouseholdId).household_name,
        currency: memberships.find((m) => m.household_id === activeHouseholdId).currency,
        join_code: memberships.find((m) => m.household_id === activeHouseholdId).join_code,
        role: memberships.find((m) => m.household_id === activeHouseholdId).role
      }
    : null;

  // Fetch active household members whenever household changes
  useEffect(() => {
    if (!token || !activeHouseholdId) {
      setMembers([]);
      return;
    }
    fetchApi('/api/households/current', { token, householdId: activeHouseholdId })
      .then((res) => {
        if (res.members) setMembers(res.members);
      })
      .catch(() => {});
  }, [token, activeHouseholdId]);

  // Real-time connection & room authorization
  useEffect(() => {
    if (!token || !activeHouseholdId || !currentUser) {
      disconnectSocket();
      setSyncStatus('Offline');
      return;
    }

    const socket = getSocket({ token, householdId: activeHouseholdId });
    if (!socket) return;

    const joinRoom = () => {
      socket.emit('household:join', activeHouseholdId, (ack) => {
        if (ack?.success) {
          setSyncStatus('In Sync');
          setLastSyncTime('Just now');
        }
      });
    };

    const onConnect = () => {
      joinRoom();
    };

    const onDisconnect = () => {
      setSyncStatus('Reconnecting...');
    };

    const handleEvent = (data) => {
      if (data?.id) {
        if (seenEventIdsRef.current.has(data.id)) return;
        seenEventIdsRef.current.add(data.id);
      }
      setSyncStatus('In Sync');
      setLastSyncTime('Just now');
      queryClient.invalidateQueries();
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    joinRoom();

    for (const evt of REALTIME_EVENTS) {
      socket.on(evt, handleEvent);
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      for (const evt of REALTIME_EVENTS) {
        socket.off(evt, handleEvent);
      }
    };
  }, [token, activeHouseholdId, currentUser]);

  const login = async (credentials) => {
    const res = await fetchApi('/api/auth/login', { method: 'POST', body: credentials });
    applySessionPayload(res);
    return res;
  };

  const register = async (payload) => {
    const res = await fetchApi('/api/auth/register', { method: 'POST', body: payload });
    applySessionPayload(res);
    return res;
  };

  const demoSwitch = async (userId) => {
    const res = await fetchApi('/api/auth/demo-switch', { method: 'POST', body: { userId } });
    applySessionPayload(res);
    return res;
  };

  const logout = async () => {
    try {
      if (token) await fetchApi('/api/auth/logout', { method: 'POST', token });
    } catch {}
    disconnectSocket();
    clearSession();
    setCurrentUser(null);
    setMemberships([]);
    setMembers([]);
    queryClient.clear();
  };

  const switchHousehold = (householdId) => {
    setActiveHouseholdId(householdId);
    queryClient.invalidateQueries();
  };

  return (
    <RoomSyncContext.Provider
      value={{
        token,
        authLoading,
        currentUser,
        memberships,
        pendingInvitations,
        currentHousehold,
        members,
        profiles: members.length > 0 ? members.map((m) => ({ ...m, id: m.user_id, membership_id: m.id })) : demoProfiles,
        demoProfiles,
        login,
        register,
        logout,
        demoSwitch,
        switchUser: demoSwitch,
        refreshSession,
        switchHousehold,
        activeTab,
        setActiveTab,
        mobileMenuOpen,
        setMobileMenuOpen,
        notificationsOpen,
        setNotificationsOpen,
        syncStatus,
        lastSyncTime
      }}
    >
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </MotionConfig>
    </RoomSyncContext.Provider>
  );
}

export function useRoomSync() {
  const context = useContext(RoomSyncContext);
  if (!context) {
    throw new Error('useRoomSync must be used within RoomSyncProvider');
  }
  return context;
}
