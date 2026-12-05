'use client';

import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import {
  ModuleMasthead,
  BentoCard,
  Badge,
  SkeletonCard,
  ErrorBanner,
  EmptyState,
} from '../ui/Primitives.jsx';
import { UserAvatar } from '../PixelIcons.jsx';
import { Activity, Receipt, Zap, CheckSquare, Vote, Users } from 'lucide-react';

export function ActivityView() {
  const { currentHousehold } = useRoomSync();
  const hid = currentHousehold?.id;
  const [filterType, setFilterType] = useState('all');

  const { data: actData, isLoading, error } = useQuery({
    queryKey: ['activity', hid],
    queryFn: () => fetchApi('/api/activity?limit=60', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const events = actData?.activity || [];

  const filtered = useMemo(() => {
    if (filterType === 'all') return events;
    return events.filter((ev) =>
      (ev.entity_type || ev.event_type || ev.action_type || '').toLowerCase().includes(filterType)
    );
  }, [events, filterType]);

  const getIcon = (ev) => {
    const t = (ev.entity_type || ev.event_type || ev.action_type || '').toLowerCase();
    if (t.includes('bill')) return <Zap size={15} />;
    if (t.includes('chore')) return <CheckSquare size={15} />;
    if (t.includes('poll')) return <Vote size={15} />;
    if (t.includes('member') || t.includes('household')) return <Users size={15} />;
    return <Receipt size={15} />;
  };

  const filters = [
    { id: 'all', label: 'ALL EVENTS' },
    { id: 'expense', label: 'EXPENSES' },
    { id: 'settlement', label: 'SETTLEMENTS' },
    { id: 'bill', label: 'BILLS' },
    { id: 'chore', label: 'CHORES' },
    { id: 'poll', label: 'POLLS' },
    { id: 'shopping', label: 'SHOPPING' },
  ];

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="09"
        kicker="IMMUTABLE AUDIT LOG"
        title="Household Activity Feed"
        subtitle="Chronological telemetry across expenses, debt clearings, chore completions, and household governance."
        accent="ink"
      />

      <ErrorBanner error={error} />

      <div className="bento-grid">
        {/* Left 4 cols: Signal Filters */}
        <BentoCard span={4} variant="sand" headerStrip="EVENT FILTER MATRIX" indexLabel={`${filtered.length}`}>
          <div className="flex flex-col gap-1.5">
            {filters.map((f) => {
              const active = filterType === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterType(f.id)}
                  className="flex items-center justify-between px-3 py-2 border-2 border-[var(--rs-ink)] font-mono-num text-xs font-bold cursor-pointer"
                  style={{
                    backgroundColor: active ? '#28201C' : '#FAF7F0',
                    color: active ? '#FAF7F0' : '#28201C',
                  }}
                >
                  <span>{f.label}</span>
                  {active && <span>ACTIVE</span>}
                </button>
              );
            })}
          </div>
        </BentoCard>

        {/* Right 8 cols: Vertical Spine Timeline */}
        <BentoCard span={8} variant="white" kicker="CHRONOLOGY" title="Verified Event Stream" indexLabel="STREAM">
          {isLoading ? (
            <SkeletonCard height="280px" />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={<Activity size={28} />}
              title="No matching activity"
              subtitle="Household mutations appear here in real time."
            />
          ) : (
            <div className="relative pl-5 border-l-2 border-[var(--rs-ink)] flex flex-col gap-3">
              {filtered.map((ev) => (
                <div
                  key={ev.id}
                  className="p-3.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] relative flex items-start justify-between gap-3"
                >
                  <span
                    className="w-3 h-3 bg-[#D65B3E] border-2 border-[var(--rs-ink)] absolute -left-[27px] top-4"
                    aria-hidden="true"
                  />
                  <div className="flex items-start gap-3 min-w-0">
                    <UserAvatar name={ev.actor_name || 'User'} avatar={ev.actor_avatar} size={28} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm">
                          {ev.description || ev.summary || ev.event_type || ev.action_type}
                        </span>
                        <Badge color="sand" size="xs">
                          <span className="inline-flex items-center gap-1">
                            {getIcon(ev)}
                            {(ev.entity_type || 'event').toUpperCase()}
                          </span>
                        </Badge>
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-1">
                        {ev.actor_name || 'System'} · {new Date(ev.created_at).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </BentoCard>
      </div>
    </div>
  );
}
