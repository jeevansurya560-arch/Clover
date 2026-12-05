'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { CHORE_RECURRENCE } from '@roomsync/shared';
import {
  ModuleMasthead,
  BentoCard,
  Button,
  Badge,
  Modal,
  ConfirmDialog,
  SkeletonCard,
  ErrorBanner,
  EmptyState,
} from '../ui/Primitives.jsx';
import { FinancialTable } from '../ui/DataTable.jsx';
import { PixelBroom, PixelTrophy, UserAvatar } from '../PixelIcons.jsx';
import { Plus, CheckSquare, Trash2, RotateCw } from 'lucide-react';

export function ChoresView() {
  const { currentHousehold, currentUser, members } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurrence, setRecurrence] = useState(CHORE_RECURRENCE.WEEKLY);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: choreData, isLoading, error } = useQuery({
    queryKey: ['chores', hid],
    queryFn: () => fetchApi('/api/chores', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: historyData } = useQuery({
    queryKey: ['chores-history', hid],
    queryFn: () => fetchApi('/api/chores/history', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['chores'] });
    queryClient.invalidateQueries({ queryKey: ['chores-history'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const createMutation = useMutation({
    mutationFn: (payload) => fetchApi('/api/chores', { method: 'POST', householdId: hid, body: payload }),
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setTitle('');
      setDescription('');
    },
  });

  const completeMutation = useMutation({
    mutationFn: (id) => fetchApi(`/api/chores/${id}/complete`, { method: 'POST', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => fetchApi(`/api/chores/${id}`, { method: 'DELETE', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const chores = choreData?.chores || [];
  const history = historyData?.history || [];
  const pendingChores = chores.filter((c) => !c.is_completed);

  const equityStats = useMemo(() => {
    const counts = {};
    members.forEach((m) => {
      counts[m.user_id] = { user: m, done: 0, open: 0 };
    });
    history.forEach((h) => {
      const uid = h.completed_by;
      if (uid && counts[uid]) counts[uid].done += 1;
    });
    pendingChores.forEach((c) => {
      if (c.assigned_to && counts[c.assigned_to]) counts[c.assigned_to].open += 1;
    });
    return Object.values(counts).sort((a, b) => b.done - a.done);
  }, [members, history, pendingChores]);

  const handleCreate = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    createMutation.mutate({
      title: title.trim(),
      description: description.trim(),
      assigned_to: assignedTo || members[0]?.user_id || currentUser?.id,
      due_date: dueDate || new Date().toISOString().slice(0, 10),
      recurrence,
    });
  };

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="06"
        kicker="EQUITY ROTATION"
        title="Household Chores"
        subtitle="Fair rotating duty queue, completion streaks, and automatic next-roommate handoff."
        accent="terracotta"
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus size={15} /> Assign Chore
          </Button>
        }
      />

      <ErrorBanner error={error || completeMutation.error || createMutation.error} />

      <div className="bento-grid">
        {/* Left 5 cols: Fairness Leaderboard */}
        <BentoCard
          span={5}
          variant="sand"
          headerStrip="FAIRNESS LEADERBOARD"
          indexLabel="EQUITY"
          halftone="sand"
        >
          <div className="flex items-center gap-3 mb-4 pb-3 border-b border-[var(--rs-ink)]">
            <PixelTrophy size={30} />
            <div>
              <div className="font-display font-bold text-base">Completion Standings</div>
              <div className="text-xs text-[var(--text-muted)]">
                Tracks historical chores logged across the flat.
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            {equityStats.map((row, idx) => (
              <div
                key={row.user.user_id}
                className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex items-center justify-between gap-2"
                style={{ borderLeft: idx === 0 ? '4px solid #2446C8' : '2px solid #28201C' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="font-mono-num text-xs font-bold w-5">#{idx + 1}</span>
                  <UserAvatar name={row.user.full_name} avatar={row.user.avatar_url} size={26} />
                  <span className="font-bold text-sm truncate">{row.user.full_name}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge color="mutedBlue" size="xs">{row.done} DONE</Badge>
                  <Badge color="mutedTerracotta" size="xs">{row.open} OPEN</Badge>
                </div>
              </div>
            ))}
          </div>
        </BentoCard>

        {/* Right 7 cols: Active Chore Queue */}
        <BentoCard
          span={7}
          variant="paper"
          kicker="ROTATION QUEUE"
          title={`Pending Duties (${pendingChores.length})`}
          indexLabel="ACTIVE"
        >
          {isLoading ? (
            <SkeletonCard height="220px" />
          ) : pendingChores.length === 0 ? (
            <EmptyState
              icon={<PixelBroom size={32} />}
              title="Zero pending chores"
              subtitle="Create a rotating schedule for kitchen cleanup, trash, or bathroom care."
              action={<Button size="sm" onClick={() => setModalOpen(true)}>Create Chore</Button>}
            />
          ) : (
            <div className="flex flex-col gap-3">
              {pendingChores.map((chore) => {
                const isMine = chore.assigned_to === currentUser?.id;
                return (
                  <div
                    key={chore.id}
                    className="p-3.5 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-3"
                    style={{ borderLeft: `4px solid ${isMine ? '#D65B3E' : '#2446C8'}` }}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm">{chore.title}</span>
                        <Badge color="sand" size="xs">
                          <RotateCw size={10} /> {(chore.recurrence || 'none').toUpperCase()}
                        </Badge>
                        {isMine && <Badge color="terracotta" size="xs">YOUR TURN</Badge>}
                      </div>
                      {chore.description && (
                        <p className="text-xs text-[var(--text-muted)] mt-1">{chore.description}</p>
                      )}
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-1">
                        Assigned: {chore.assigned_name || 'Unassigned'}
                        {chore.due_date ? ` · Due ${new Date(chore.due_date).toLocaleDateString()}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        variant={isMine ? 'primary' : 'ultramarine'}
                        disabled={completeMutation.isPending}
                        onClick={() => completeMutation.mutate(chore.id)}
                      >
                        <CheckSquare size={14} /> Complete &amp; Rotate
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(chore)}
                        aria-label={`Delete chore ${chore.title}`}
                        className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-muted-terracotta)] cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>

        {/* Bottom 12 cols: Chore Completion Audit Table */}
        <div className="bento-span-12">
          <FinancialTable
            title="Chore Completion Audit Trail"
            subtitle="Verified historical handoffs and timestamps"
            rows={history.slice(0, 12)}
            getRowTone={() => 'positive'}
            emptyContent={
              <p className="text-xs text-[var(--text-muted)] m-0">No completed chore records logged yet.</p>
            }
            columns={[
              {
                key: 'chore_title',
                label: 'CHORE DUTY',
                render: (row) => <span className="font-bold text-sm">{row.chore_title || 'Duty'}</span>,
              },
              {
                key: 'completed_by_name',
                label: 'COMPLETED BY',
                render: (row) => (
                  <span className="font-semibold text-xs">
                    {row.completed_by_name || row.assigned_to_name || 'Member'}
                  </span>
                ),
              },
              {
                key: 'completed_at',
                label: 'COMPLETED AT',
                align: 'right',
                nowrap: true,
                render: (row) => (
                  <span className="font-mono-num text-xs text-[var(--text-muted)]">
                    {new Date(row.completed_at || row.created_at).toLocaleString()}
                  </span>
                ),
              },
            ]}
          />
        </div>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Assign Rotating Chore" headerColor="#D65B3E">
        <form onSubmit={handleCreate} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="chore-title" className="editorial-kicker block mb-1">Chore Title</label>
            <input
              id="chore-title"
              type="text"
              className="eb-input"
              placeholder="e.g., Kitchen Counter & Trash Takeout"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="chore-desc" className="editorial-kicker block mb-1">Notes</label>
            <input
              id="chore-desc"
              type="text"
              className="eb-input"
              placeholder="Optional checklist notes"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="chore-assignee" className="editorial-kicker block mb-1">Start With</label>
              <select id="chore-assignee" className="eb-input" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="chore-rec" className="editorial-kicker block mb-1">Cadence</label>
              <select id="chore-rec" className="eb-input" value={recurrence} onChange={(e) => setRecurrence(e.target.value)}>
                <option value={CHORE_RECURRENCE.DAILY}>Daily</option>
                <option value={CHORE_RECURRENCE.WEEKLY}>Weekly</option>
                <option value={CHORE_RECURRENCE.BIWEEKLY}>Biweekly</option>
                <option value={CHORE_RECURRENCE.MONTHLY}>Monthly</option>
                <option value={CHORE_RECURRENCE.NONE}>One-Time</option>
              </select>
            </div>
            <div>
              <label htmlFor="chore-due" className="editorial-kicker block mb-1">Due Date</label>
              <input id="chore-due" type="date" className="eb-input font-mono-num" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createMutation.isPending}>
              {createMutation.isPending ? 'Saving...' : 'Create Chore'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Chore"
        message={deleteTarget ? `Remove "${deleteTarget.title}" from household rotation?` : ''}
        confirmText="Delete"
        onConfirm={() => deleteTarget && deleteMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
