'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { formatINR, toPaise } from '@roomsync/shared';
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
import { Plus, Zap, Trash2, CheckCircle2, CalendarClock } from 'lucide-react';

export function BillsView() {
  const { currentHousehold, currentUser, members } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billTitle, setBillTitle] = useState('');
  const [billAmountStr, setBillAmountStr] = useState('');
  const [billDueDate, setBillDueDate] = useState('');
  const [billResponsibleId, setBillResponsibleId] = useState('');
  const [billRecurring, setBillRecurring] = useState(true);
  const [billInterval, setBillInterval] = useState('monthly');
  const [billError, setBillError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: billData, isLoading, error } = useQuery({
    queryKey: ['bills', hid],
    queryFn: () => fetchApi('/api/bills', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['bills'] });
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['balances'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const createBillMutation = useMutation({
    mutationFn: (payload) => fetchApi('/api/bills', { method: 'POST', householdId: hid, body: payload }),
    onSuccess: () => {
      invalidateAll();
      setBillModalOpen(false);
      setBillTitle('');
      setBillAmountStr('');
    },
    onError: (err) => setBillError(err.message),
  });

  const payBillMutation = useMutation({
    mutationFn: (billId) => fetchApi(`/api/bills/${billId}/pay`, { method: 'POST', householdId: hid, body: {} }),
    onSuccess: invalidateAll,
  });

  const deleteBillMutation = useMutation({
    mutationFn: (billId) => fetchApi(`/api/bills/${billId}`, { method: 'DELETE', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const handleCreateBill = (e) => {
    e.preventDefault();
    setBillError('');
    let amountPaise;
    try {
      amountPaise = toPaise(billAmountStr);
      if (amountPaise <= 0) throw new Error();
    } catch {
      setBillError('Enter a valid positive INR bill amount.');
      return;
    }

    createBillMutation.mutate({
      title: billTitle.trim(),
      amount_paise: amountPaise,
      due_date: billDueDate || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      responsible_member_id: billResponsibleId || currentUser?.id,
      is_recurring: billRecurring,
      recurrence_interval: billInterval,
    });
  };

  const bills = billData?.bills || [];
  const overdueBills = bills.filter((b) => b.status === 'overdue');
  const upcomingBills = bills.filter((b) => b.status === 'upcoming');
  const paidBills = bills.filter((b) => b.status === 'paid');
  const openCommitmentsPaise = [...overdueBills, ...upcomingBills].reduce((s, b) => s + b.amount_paise, 0);

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="04"
        kicker="CYCLE CADENCE"
        title="Recurring & Utility Bills"
        subtitle="Track monthly rent, broadband, electricity, and automatic ledger posting on payment."
        accent="ink"
        actions={
          <Button variant="primary" onClick={() => setBillModalOpen(true)}>
            <Plus size={15} /> Add Bill Cycle
          </Button>
        }
      />

      <ErrorBanner error={error || payBillMutation.error || deleteBillMutation.error} />

      <div className="bento-grid">
        {/* Left Monument: Fixed Cycle Burden */}
        <BentoCard
          span={4}
          variant={overdueBills.length > 0 ? 'terracotta' : 'sand'}
          headerStrip="CURRENT DUE EXPOSURE"
          indexLabel="CYCLE"
          halftone={overdueBills.length > 0 ? 'terracotta' : 'sand'}
        >
          <div className="flex flex-col justify-between flex-1 gap-4">
            <div>
              <div className="editorial-kicker opacity-80 mb-1">TOTAL OPEN COMMITMENTS</div>
              <div className="font-mono-num text-4xl font-bold tracking-tight">
                {formatINR(openCommitmentsPaise)}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="p-2.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] text-[var(--rs-ink)]">
                <div className="editorial-kicker text-[9px] text-[var(--text-muted)]">OVERDUE</div>
                <div className="font-mono-num text-xl font-bold text-[#B03D22] mt-0.5">{overdueBills.length}</div>
              </div>
              <div className="p-2.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] text-[var(--rs-ink)]">
                <div className="editorial-kicker text-[9px] text-[var(--text-muted)]">UPCOMING</div>
                <div className="font-mono-num text-xl font-bold text-[#1C3AA9] mt-0.5">{upcomingBills.length}</div>
              </div>
              <div className="p-2.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] text-[var(--rs-ink)]">
                <div className="editorial-kicker text-[9px] text-[var(--text-muted)]">PAID</div>
                <div className="font-mono-num text-xl font-bold mt-0.5">{paidBills.length}</div>
              </div>
            </div>

            <p className="text-xs leading-relaxed opacity-90 m-0">
              Paying a bill creates a verified household expense split equally and advances recurring schedules automatically.
            </p>
          </div>
        </BentoCard>

        {/* Right: Clean Financial Table of Bills (Ref 05) */}
        <div className="bento-span-8">
          {isLoading ? (
            <SkeletonCard height="260px" />
          ) : (
            <FinancialTable
              title="Bill Due Schedule"
              subtitle="Sorted chronologically by due date"
              rows={bills}
              getRowTone={(row) =>
                row.status === 'overdue' ? 'negative' : row.status === 'paid' ? 'positive' : 'neutral'
              }
              emptyContent={
                <EmptyState
                  icon={<CalendarClock size={28} />}
                  title="No bills scheduled"
                  subtitle="Add monthly rent, internet, water, or electricity bills."
                  action={<Button size="sm" onClick={() => setBillModalOpen(true)}>Schedule Bill</Button>}
                />
              }
              columns={[
                {
                  key: 'title',
                  label: 'COMMITMENT',
                  sortable: true,
                  render: (row) => (
                    <div>
                      <div className="font-bold text-sm text-[var(--rs-ink)] flex items-center gap-2">
                        <span>{row.title}</span>
                        {row.is_recurring && (
                          <Badge color="sand" size="xs">{(row.recurrence_interval || 'monthly').toUpperCase()}</Badge>
                        )}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-0.5">
                        Owner: {row.responsible_name || 'Any Member'}
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'status',
                  label: 'STATE',
                  sortable: true,
                  nowrap: true,
                  render: (row) => (
                    <Badge
                      color={row.status === 'overdue' ? 'terracotta' : row.status === 'paid' ? 'mutedBlue' : 'paleBlue'}
                      size="xs"
                    >
                      {row.status.toUpperCase()}
                    </Badge>
                  ),
                },
                {
                  key: 'due_date',
                  label: 'DUE DATE',
                  sortable: true,
                  nowrap: true,
                  sortValue: (row) => new Date(row.due_date).getTime(),
                  render: (row) => (
                    <span className="font-mono-num text-xs text-[var(--text-muted)]">
                      {new Date(row.due_date).toLocaleDateString()}
                    </span>
                  ),
                },
                {
                  key: 'amount_paise',
                  label: 'AMOUNT',
                  sortable: true,
                  align: 'right',
                  nowrap: true,
                  render: (row) => (
                    <span className="font-mono-num font-bold text-sm">{formatINR(row.amount_paise)}</span>
                  ),
                },
                {
                  key: 'actions',
                  label: 'ACTION',
                  align: 'right',
                  nowrap: true,
                  render: (row) => (
                    <div className="inline-flex items-center gap-1.5">
                      {row.status !== 'paid' && (
                        <Button
                          size="sm"
                          variant={row.status === 'overdue' ? 'primary' : 'ultramarine'}
                          disabled={payBillMutation.isPending}
                          onClick={() => payBillMutation.mutate(row.id)}
                        >
                          <Zap size={13} /> Mark Paid
                        </Button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        aria-label={`Delete bill ${row.title}`}
                        className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-muted-terracotta)] cursor-pointer hover:bg-[#D65B3E] hover:text-[#FAF7F0]"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ),
                },
              ]}
            />
          )}
        </div>

        {/* Payment Audit Cards if payments exist */}
        {bills.some((b) => (b.payments || []).length > 0) && (
          <BentoCard span={12} variant="paper" kicker="AUDIT TRAIL" title="Recent Bill Payment Receipts" indexLabel="RECEIPTS">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {bills.flatMap((b) => (b.payments || []).map((p) => ({ ...p, billTitle: b.title }))).slice(0, 6).map((p) => (
                <div key={p.id} className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 size={16} className="text-[#2446C8] shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-xs truncate">{p.billTitle}</div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                        Paid by {p.paid_by_name} · {new Date(p.paid_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <span className="font-mono-num font-bold text-sm shrink-0">{formatINR(p.amount_paise)}</span>
                </div>
              ))}
            </div>
          </BentoCard>
        )}
      </div>

      <Modal isOpen={billModalOpen} onClose={() => setBillModalOpen(false)} title="Schedule Household Bill" headerColor="#28201C">
        <form onSubmit={handleCreateBill} className="flex flex-col gap-3.5">
          <ErrorBanner error={billError} />
          <div>
            <label htmlFor="bill-title" className="editorial-kicker block mb-1">Bill Title</label>
            <input
              id="bill-title"
              type="text"
              className="eb-input"
              placeholder="e.g., BESCOM Electricity / Fiber Internet"
              value={billTitle}
              onChange={(e) => setBillTitle(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bill-amt" className="editorial-kicker block mb-1">Amount (INR)</label>
              <input
                id="bill-amt"
                type="number"
                step="0.01"
                min="0.01"
                className="eb-input font-mono-num"
                placeholder="1200"
                value={billAmountStr}
                onChange={(e) => setBillAmountStr(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="bill-due" className="editorial-kicker block mb-1">Due Date</label>
              <input
                id="bill-due"
                type="date"
                className="eb-input font-mono-num"
                value={billDueDate}
                onChange={(e) => setBillDueDate(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="bill-owner" className="editorial-kicker block mb-1">Responsible Member</label>
              <select
                id="bill-owner"
                className="eb-input"
                value={billResponsibleId || currentUser?.id || ''}
                onChange={(e) => setBillResponsibleId(e.target.value)}
              >
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bill-interval" className="editorial-kicker block mb-1">Cadence</label>
              <select
                id="bill-interval"
                className="eb-input"
                value={billInterval}
                onChange={(e) => setBillInterval(e.target.value)}
                disabled={!billRecurring}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom Cycle</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input type="checkbox" checked={billRecurring} onChange={(e) => setBillRecurring(e.target.checked)} />
            Auto-generate next cycle when paid
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--rs-warm-grey)]">
            <Button variant="secondary" onClick={() => setBillModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createBillMutation.isPending}>
              {createBillMutation.isPending ? 'Saving...' : 'Save Bill'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove Bill Schedule"
        message={deleteTarget ? `Delete "${deleteTarget.title}" from scheduled bills?` : ''}
        confirmText="Delete Bill"
        onConfirm={() => deleteTarget && deleteBillMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
