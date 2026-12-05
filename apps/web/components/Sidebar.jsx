'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRoomSync } from '../lib/context.jsx';
import { fetchApi } from '../lib/api.js';
import { PixelClover, UserAvatar } from './PixelIcons.jsx';
import {
  Home,
  Receipt,
  ArrowLeftRight,
  Zap,
  ShoppingCart,
  CheckSquare,
  Vote,
  Activity,
  BarChart2,
  Settings,
  Bell,
  LogOut,
  X,
} from 'lucide-react';

export function Sidebar() {
  const {
    activeTab,
    setActiveTab,
    currentHousehold,
    memberships,
    switchHousehold,
    members,
    currentUser,
    demoProfiles,
    demoSwitch,
    logout,
    mobileMenuOpen,
    setMobileMenuOpen,
    setNotificationsOpen,
  } = useRoomSync();

  const { data: notifData } = useQuery({
    queryKey: ['notifications', currentHousehold?.id],
    queryFn: () => fetchApi('/api/notifications', { householdId: currentHousehold.id }),
    enabled: Boolean(currentHousehold?.id),
  });

  const unreadCount = notifData?.unreadCount || 0;

  const navItems = [
    { id: 'dashboard', code: '01', label: 'Dashboard', icon: Home },
    { id: 'expenses', code: '02', label: 'Expenses', icon: Receipt },
    { id: 'settlements', code: '03', label: 'Settlements', icon: ArrowLeftRight },
    { id: 'bills', code: '04', label: 'Bills', icon: Zap },
    { id: 'shopping', code: '05', label: 'Shopping', icon: ShoppingCart },
    { id: 'chores', code: '06', label: 'Chores', icon: CheckSquare },
    { id: 'polls', code: '07', label: 'Polls', icon: Vote },
    { id: 'analytics', code: '08', label: 'Analytics', icon: BarChart2 },
    { id: 'activity', code: '09', label: 'Activity Feed', icon: Activity },
    { id: 'settings', code: '10', label: 'Household', icon: Settings },
  ];

  const handleNavClick = (id) => {
    setActiveTab(id);
    if (setMobileMenuOpen) setMobileMenuOpen(false);
  };

  return (
    <>
      <div
        className={`clover-sidebar-backdrop ${mobileMenuOpen ? 'is-open' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      <aside
        className={`clover-sidebar ${mobileMenuOpen ? 'is-open' : ''}`}
        style={{
          width: '264px',
          backgroundColor: '#28201C',
          color: '#FAF7F0',
          display: 'flex',
          flexDirection: 'column',
          minHeight: '100vh',
          borderRight: '2px solid #28201C',
          flexShrink: 0,
        }}
        aria-label="Main Navigation"
      >
        {/* Top Masthead + Halftone Accent Band */}
        <div className="px-4 py-3.5 border-b-2 border-[#463B35] flex items-center justify-between bg-halftone-ultramarine">
          <div className="flex items-center gap-2.5">
            <PixelClover size={26} />
            <div>
              <div className="font-display text-lg font-bold tracking-tight text-[#FAF7F0] leading-none">
                Clover
              </div>
              <div className="editorial-kicker text-[9px] text-[#A9D5E8] mt-1">
                HOUSEHOLD OS
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label={`Open notifications (${unreadCount} unread)`}
              className="relative w-8 h-8 border-2 border-[#28201C] bg-[#FAF7F0] text-[#28201C] flex items-center justify-center cursor-pointer hover:bg-[#E8D8BC] shadow-[2px_2px_0_#28201C]"
            >
              <Bell size={15} />
              {unreadCount > 0 && (
                <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 bg-[#D65B3E] text-[#FAF7F0] border border-[#28201C] font-mono-num text-[10px] font-bold flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="clover-sidebar-close-btn w-8 h-8 border-2 border-[#FAF7F0] bg-[#28201C] text-[#FAF7F0] cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X size={17} />
            </button>
          </div>
        </div>

        <div className="p-3.5 flex-1 flex flex-col gap-3.5 overflow-y-auto">
          {/* Active Household Selector */}
          <div className="border-2 border-[#463B35] bg-[#1E1815] p-3">
            <div className="editorial-kicker text-[9px] text-[#A9D5E8] mb-1.5">
              ACTIVE HOUSEHOLD
            </div>
            {memberships.length > 1 ? (
              <select
                value={currentHousehold?.id || ''}
                onChange={(e) => switchHousehold(e.target.value)}
                aria-label="Switch active household"
                className="w-full bg-[#28201C] text-[#FAF7F0] border border-[#E8D8BC] px-2 py-1.5 font-display font-bold text-xs mb-2.5 cursor-pointer"
              >
                {memberships.map((m) => (
                  <option key={m.household_id} value={m.household_id}>
                    {m.household_name} ({m.role})
                  </option>
                ))}
              </select>
            ) : (
              <div className="font-display text-sm font-bold text-[#FAF7F0] mb-2.5 truncate">
                {currentHousehold?.name || 'No Household'}
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-[#3E332E]">
              <div className="flex items-center gap-1">
                {members.slice(0, 4).map((m) => (
                  <UserAvatar key={m.user_id} name={m.full_name} avatar={m.avatar_url} size={22} />
                ))}
                {members.length > 4 && (
                  <span className="font-mono-num text-[10px] text-[#E8D8BC] font-bold ml-1">
                    +{members.length - 4}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                className="editorial-kicker text-[10px] text-[#E8D8BC] underline bg-transparent border-0 cursor-pointer"
              >
                Manage
              </button>
            </div>
          </div>

          {/* 10 Module Index Navigation */}
          <nav className="flex flex-col gap-1 flex-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className="flex items-center justify-between px-3 py-2 text-left cursor-pointer transition-colors"
                  style={{
                    backgroundColor: isActive ? '#D65B3E' : 'transparent',
                    color: isActive ? '#FAF7F0' : '#E8D8BC',
                    border: isActive ? '2px solid #FAF7F0' : '2px solid transparent',
                    boxShadow: isActive ? '2px 2px 0 #000000' : 'none',
                  }}
                >
                  <span className="flex items-center gap-2.5">
                    <span className="font-mono-num text-[10px] opacity-75">{item.code}</span>
                    <Icon size={15} strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
                    <span className="font-display font-bold text-[13.5px]">{item.label}</span>
                  </span>
                  {isActive && <span className="w-1.5 h-1.5 bg-[#FAF7F0]" aria-hidden="true" />}
                </button>
              );
            })}
          </nav>

          {/* Demo Roommate Switcher */}
          {demoProfiles.length > 0 && currentUser?.email?.endsWith('@roomsync.app') && (
            <div className="pt-2.5 border-t border-[#463B35]">
              <div className="editorial-kicker text-[9px] text-[#A9D5E8] mb-1.5">
                DEMO ROOMMATE SWITCH
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {demoProfiles.map((p) => {
                  const active = currentUser?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => demoSwitch(p.id)}
                      title={`Switch session to ${p.full_name}`}
                      className="py-1.5 px-1 font-mono-num text-[11px] font-bold cursor-pointer border"
                      style={{
                        backgroundColor: active ? '#E8D8BC' : '#1E1815',
                        color: active ? '#28201C' : '#FAF7F0',
                        borderColor: active ? '#FAF7F0' : '#463B35',
                      }}
                    >
                      {p.full_name.split(' ')[0]}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* User Footer */}
        <div className="px-3.5 py-3 border-t-2 border-[#463B35] bg-[#1E1815] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar name={currentUser?.full_name} avatar={currentUser?.avatar_url} size={30} />
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#FAF7F0] truncate">
                {currentUser?.full_name}
              </div>
              <div className="editorial-kicker text-[9px] text-[#E8D8BC] opacity-80 truncate">
                {currentHousehold?.role || 'member'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            aria-label="Sign out"
            className="w-8 h-8 border border-[#E8D8BC] bg-[#28201C] text-[#FAF7F0] flex items-center justify-center cursor-pointer hover:bg-[#D65B3E]"
          >
            <LogOut size={14} />
          </button>
        </div>
      </aside>
    </>
  );
}
