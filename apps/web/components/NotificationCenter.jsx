'use client';

import React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../lib/context.jsx';
import { fetchApi } from '../lib/api.js';
import { Modal, Button, Badge, EmptyState } from './ui/Primitives.jsx';
import { Bell, CheckCheck, Receipt, Zap, CheckSquare, Users, ArrowRight } from 'lucide-react';

export function NotificationCenter() {
  const { currentHousehold, notificationsOpen, setNotificationsOpen, setActiveTab } = useRoomSync();
  const queryClient = useQueryClient();

  const { data } = useQuery({
    queryKey: ['notifications', currentHousehold?.id],
    queryFn: () => fetchApi('/api/notifications', { householdId: currentHousehold.id }),
    enabled: Boolean(currentHousehold?.id),
  });

  const markReadMutation = useMutation({
    mutationFn: (id) => fetchApi(`/api/notifications/${id}/read`, { method: 'PATCH', householdId: currentHousehold.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllMutation = useMutation({
    mutationFn: () => fetchApi('/api/notifications/read-all', { method: 'POST', householdId: currentHousehold.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const notifications = data?.notifications || [];
  const unreadCount = data?.unreadCount || 0;

  const getIcon = (type) => {
    if (type?.includes('bill')) return <Zap size={16} />;
    if (type?.includes('chore')) return <CheckSquare size={16} />;
    if (type?.includes('member') || type?.includes('invitation')) return <Users size={16} />;
    return <Receipt size={16} />;
  };

  const getTargetTab = (type = '') => {
    if (type.includes('settlement')) return 'settlements';
    if (type.includes('bill')) return 'bills';
    if (type.includes('chore')) return 'chores';
    if (type.includes('poll')) return 'polls';
    if (type.includes('shopping')) return 'shopping';
    if (type.includes('member') || type.includes('invitation')) return 'settings';
    return 'expenses';
  };

  return (
    <Modal
      isOpen={notificationsOpen}
      onClose={() => setNotificationsOpen(false)}
      title={`Notifications (${unreadCount} unread)`}
      maxWidth="540px"
      headerColor="#2446C8"
    >
      <div className="flex flex-col gap-3">
        {unreadCount > 0 && (
          <div className="flex justify-end">
            <Button
              type="button"
              variant="sand"
              size="sm"
              onClick={() => markAllMutation.mutate()}
              disabled={markAllMutation.isPending}
            >
              <CheckCheck size={14} /> Mark All Read
            </Button>
          </div>
        )}

        {notifications.length === 0 ? (
          <EmptyState
            icon={<Bell size={32} />}
            title="All caught up"
            subtitle="No notifications right now. Bill reminders, chore alerts, and shared expense updates will appear here."
          />
        ) : (
          <div className="flex flex-col gap-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className="p-3.5 border-2 border-[var(--rs-ink)] flex items-start justify-between gap-3"
                style={{
                  backgroundColor: n.is_read ? '#FFFFFF' : '#E8D8BC',
                  borderLeft: n.is_read ? '2px solid #28201C' : '5px solid #D65B3E',
                }}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="p-2 border border-[var(--rs-ink)] bg-[var(--rs-paper)] shrink-0">
                    {getIcon(n.type)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[var(--rs-ink)]">{n.title}</span>
                      {!n.is_read && <Badge color="terracotta" size="xs">UNREAD</Badge>}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-1 leading-relaxed">{n.message}</p>
                    <div className="mt-1.5 flex items-center gap-3">
                      <span className="font-mono-num text-[11px] text-[var(--text-subtle)]">
                        {new Date(n.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab(getTargetTab(n.type));
                          setNotificationsOpen(false);
                        }}
                        className="inline-flex items-center gap-1 editorial-kicker text-[10px] text-[var(--rs-ultramarine)] bg-transparent border-0 cursor-pointer underline"
                      >
                        Open Module <ArrowRight size={11} />
                      </button>
                    </div>
                  </div>
                </div>

                {!n.is_read && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => markReadMutation.mutate(n.id)}
                    className="shrink-0"
                  >
                    Read
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
}
