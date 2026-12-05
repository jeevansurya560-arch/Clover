'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { formatINR } from '@roomsync/shared';
import {
  ModuleMasthead,
  EditorialMetricBand,
  BentoCard,
  Button,
  Badge,
  ConfirmDialog,
  SkeletonCard,
  ErrorBanner,
  EmptyState,
} from '../ui/Primitives.jsx';
import { FinancialTable } from '../ui/DataTable.jsx';
import { PixelCat, UserAvatar } from '../PixelIcons.jsx';
import { ArrowRight, CheckCircle2, Plus, Receipt, ShoppingCart, Zap, Vote } from 'lucide-react';

export function DashboardView() {
  const { currentHousehold, currentUser, members, setActiveTab } = useRoomSync();
  const queryClient = useQueryClient();
  const [confirmSuggestion, setConfirmSuggestion] = useState(null);

  const hid = currentHousehold?.id;

  const { data: balanceData, isLoading: balLoading, error: balError, refetch } = useQuery({
    queryKey: ['balances', hid],
    queryFn: () => fetchApi('/api/balances', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: expData, isLoading: expLoading } = useQuery({
    queryKey: ['expenses', hid],
    queryFn: () => fetchApi('/api/expenses', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: choreData } = useQuery({
    queryKey: ['chores', hid],
    queryFn: () => fetchApi('/api/chores', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: billData } = useQuery({
    queryKey: ['bills', hid],
    queryFn: () => fetchApi('/api/bills', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: shopData } = useQuery({
    queryKey: ['shopping', hid],
    queryFn: () => fetchApi('/api/shopping', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: pollData } = useQuery({
    queryKey: ['polls', hid],
    queryFn: () => fetchApi('/api/polls', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const settleMutation = useMutation({
    mutationFn: (s) =>
      fetchApi('/api/settlements', {
        method: 'POST',
        householdId: hid,
        body: {
          sender_id: s.fromUserId,
          recipient_id: s.toUserId,
          amount_paise: s.amountPaise,
          notes: 'Dashboard quick settlement',
        },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['balances'] });
      queryClient.invalidateQueries({ queryKey: ['settlements'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const payBillMutation = useMutation({
    mutationFn: (billId) => fetchApi(`/api/bills/${billId}/pay`, { method: 'POST', householdId: hid, body: {} }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['bills'] });
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['balances'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });

  const completeChoreMutation = useMutation({
    mutationFn: (choreId) => fetchApi(`/api/chores/${choreId}/complete`, { method: 'POST', householdId: hid }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chores'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
    },
  });

  if (balLoading || expLoading) {
    return (
      <div className="bento-grid">
        <div className="bento-span-4"><SkeletonCard height="210px" /></div>
        <div className="bento-span-8"><SkeletonCard height="210px" /></div>
        <div className="bento-span-7"><SkeletonCard height="240px" /></div>
        <div className="bento-span-5"><SkeletonCard height="240px" /></div>
      </div>
    );
  }

  const balancesMap = balanceData?.balances || {};
  const myBalance = balancesMap[currentUser?.id] || { netPaise: 0, totalPaidPaise: 0, totalSharePaise: 0 };
  const suggestions = balanceData?.suggestions || balanceData?.settlementSuggestions || [];
  const expenses = expData?.expenses || [];
  const chores = choreData?.chores || [];
  const bills = billData?.bills || [];
  const shopping = shopData?.items || [];
  const polls = pollData?.polls || [];

  const totalSpentPaise = expenses.reduce((sum, e) => sum + e.amount_paise, 0);
  const openBills = bills.filter((b) => b.status !== 'paid');
  const overdueBills = openBills.filter((b) => b.status === 'overdue');
  const pendingChores = chores.filter((c) => !c.is_completed);
  const myPendingChores = pendingChores.filter((c) => c.assigned_to === currentUser?.id);
  const pendingShop = shopping.filter((i) => i.status === 'pending');
  const openPolls = polls.filter((p) => p.status === 'active' || p.status === 'open');

  const isPositiveNet = myBalance.netPaise >= 0;

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="01"
        kicker="COMMAND SPREAD"
        title={currentHousehold?.name || 'Household Ledger'}
        subtitle="Real-time financial clearing, recurring commitments, and shared domestic state."
        accent="ultramarine"
        actions={
          <>
            <Button variant="primary" onClick={() => setActiveTab('expenses')}>
              <Plus size={15} /> Log Expense
            </Button>
            <Button variant="secondary" onClick={() => setActiveTab('settlements')}>
              <ArrowRight size={15} /> Clear Debts
            </Button>
          </>
        }
      />

      <ErrorBanner error={balError || settleMutation.error} onRetry={refetch} />

      {/* Top Editorial Numeric Band (Ref 04) */}
      <EditorialMetricBand
        title="HOUSEHOLD OVERVIEW"
        indexCode="01"
        footnote={`${members.length} ACTIVE MEMBERS · ${expenses.length} POSTED ENTRIES`}
        items={[
          {
            label: 'HOUSEHOLD SPEND',
            value: formatINR(totalSpentPaise),
            caption: `Across ${expenses.length} recorded transactions`,
            badge: 'LEDGER',
            tone: 'ink',
          },
          {
            label: 'YOUR TOTAL PAID',
            value: formatINR(myBalance.totalPaidPaise),
            caption: `Share owed: ${formatINR(myBalance.totalSharePaise)}`,
            badge: 'CONTRIB',
            tone: 'ultramarine',
          },
          {
            label: 'BILLS PENDING',
            value: String(openBills.length),
            caption: overdueBills.length > 0 ? `${overdueBills.length} overdue attention needed` : 'All active cycles current',
            badge: overdueBills.length > 0 ? 'OVERDUE' : 'ON TIME',
            tone: overdueBills.length > 0 ? 'terracotta' : 'ink',
          },
          {
            label: 'OPEN CHORES',
            value: String(pendingChores.length),
            caption: `${myPendingChores.length} assigned to you today`,
            badge: 'ROTATION',
            tone: myPendingChores.length > 0 ? 'terracotta' : 'ultramarine',
          },
        ]}
      />

      {/* Asymmetric 12-Col Bento Spread */}
      <div className="bento-grid">
        {/* Net Balance Monument (Ref 02 tall hero card with footer action bar) */}
        <BentoCard
          span={4}
          variant={isPositiveNet ? 'ultramarine' : 'terracotta'}
          headerStrip="PERSONAL NET POSITION"
          indexLabel="NET"
          halftone={isPositiveNet ? 'blue' : 'terracotta'}
          footerBar={
            <div className="flex items-center justify-between gap-2">
              <span className="editorial-kicker text-[10px]">
                {suggestions.length} MIN TRANSFERS PENDING
              </span>
              <button
                type="button"
                onClick={() => setActiveTab('settlements')}
                className="editorial-kicker text-[10px] text-[#E8D8BC] underline bg-transparent border-0 cursor-pointer"
              >
                Open Clearinghouse →
              </button>
            </div>
          }
        >
          <div className="flex flex-col justify-between flex-1 gap-4 py-1">
            <div>
              <div className="editorial-kicker opacity-85 mb-2">
                {myBalance.netPaise === 0
                  ? 'ALL BALANCED'
                  : isPositiveNet
                    ? 'RECEIVABLE FROM HOUSEHOLD'
                    : 'PAYABLE TO HOUSEHOLD'}
              </div>
              <div className="font-mono-num text-4xl sm:text-[2.65rem] font-bold tracking-tight leading-none text-[#FAF7F0]">
                {myBalance.netPaise > 0 ? '+' : ''}
                {formatINR(myBalance.netPaise)}
              </div>
            </div>

            <div className="p-3 border-2 border-[#28201C] bg-[#FAF7F0] text-[#28201C] flex items-center justify-between gap-3">
              <div className="text-xs leading-snug">
                <strong>RoomSync Formula:</strong>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-0.5">
                  Paid − Share + Sent − Recv
                </div>
              </div>
              <PixelCat width={54} height={32} />
            </div>
          </div>
        </BentoCard>

        {/* Roommate Standing & Minimum Transfers */}
        <BentoCard
          span={8}
          variant="paper"
          kicker="SETTLEMENT MATRIX"
          title="Member Positions & Suggested Transfers"
          indexLabel="02"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1">
            {/* Member list */}
            <div className="flex flex-col gap-2">
              <div className="editorial-kicker text-[var(--text-muted)] mb-0.5">NET STANDING</div>
              {Object.values(balancesMap).map((b) => {
                const pos = b.netPaise >= 0;
                return (
                  <div
                    key={b.userId}
                    className="flex items-center justify-between gap-2 px-3 py-2 border-2 border-[var(--rs-ink)] bg-[#FFFFFF]"
                    style={{ borderLeft: `4px solid ${b.netPaise === 0 ? '#D8D1C7' : pos ? '#2446C8' : '#D65B3E'}` }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <UserAvatar name={b.user_name || 'User'} avatar={b.avatar_url} size={26} />
                      <span className="font-bold text-sm truncate">
                        {b.user_name}
                        {b.userId === currentUser?.id && !String(b.user_name || '').toLowerCase().includes('you')
                          ? ' (You)'
                          : ''}
                      </span>
                    </div>
                    <span
                      className="font-mono-num text-sm font-bold shrink-0"
                      style={{ color: b.netPaise === 0 ? '#28201C' : pos ? '#1C3AA9' : '#B03D22' }}
                    >
                      {b.netPaise > 0 ? '+' : ''}{formatINR(b.netPaise)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Minimal Settlement Queue */}
            <div className="flex flex-col gap-2">
              <div className="editorial-kicker text-[var(--text-muted)] mb-0.5">OPTIMAL PATHS</div>
              {suggestions.length === 0 ? (
                <div className="p-4 border-2 border-dashed border-[var(--rs-ink)] bg-[var(--rs-muted-blue)] flex items-center gap-3">
                  <CheckCircle2 size={20} className="text-[#2446C8] shrink-0" />
                  <span className="text-xs font-bold">Zero net debt across all roommates.</span>
                </div>
              ) : (
                suggestions.map((s) => (
                  <div
                    key={`${s.fromUserId}-${s.toUserId}`}
                    className="p-3 border-2 border-[var(--rs-ink)] bg-[var(--rs-sand)] flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">
                        {s.fromUserName || s.fromName || 'Member'} <span aria-hidden="true">→</span> {s.toUserName || s.toName || 'Member'}
                      </div>
                      <div className="font-mono-num text-base font-bold text-[#B03D22] mt-0.5">
                        {formatINR(s.amountPaise)}
                      </div>
                    </div>
                    <Button size="sm" variant="primary" onClick={() => setConfirmSuggestion(s)}>
                      Settle
                    </Button>
                  </div>
                ))
              )}
            </div>
          </div>
        </BentoCard>

        {/* Row 2: Recent Financial Table (Ref 05 clean white) */}
        <div className="bento-span-7">
          <FinancialTable
            title="Recent Household Ledger"
            subtitle="Clean verified expense log in integer INR"
            rows={expenses.slice(0, 5)}
            getRowTone={(row) => (row.payer_id === currentUser?.id ? 'positive' : 'neutral')}
            headerActions={
              <Button size="sm" variant="secondary" onClick={() => setActiveTab('expenses')}>
                Full Ledger <ArrowRight size={13} />
              </Button>
            }
            emptyContent={
              <EmptyState
                icon={<Receipt size={26} />}
                title="No posted expenses yet"
                subtitle="Record rent, groceries, or utilities to populate the household ledger."
                action={<Button size="sm" onClick={() => setActiveTab('expenses')}>Add First Expense</Button>}
              />
            }
            columns={[
              {
                key: 'id',
                label: 'REF',
                nowrap: true,
                render: (_r, idx) => (
                  <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 border border-[var(--rs-ink)] bg-[var(--rs-paper)]">
                    EX-{String(idx + 1).padStart(2, '0')}
                  </span>
                ),
              },
              {
                key: 'description',
                label: 'DESCRIPTION',
                render: (row) => (
                  <div>
                    <div className="font-bold text-sm text-[var(--rs-ink)]">{row.description}</div>
                    <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                      Paid by {row.payer_name || 'Roommate'} · {row.category}
                    </div>
                  </div>
                ),
              },
              {
                key: 'split_type',
                label: 'SPLIT',
                nowrap: true,
                render: (row) => <Badge color="sand" size="xs">{row.split_type?.toUpperCase()}</Badge>,
              },
              {
                key: 'amount_paise',
                label: 'AMOUNT',
                align: 'right',
                nowrap: true,
                render: (row) => (
                  <span className="font-mono-num font-bold text-sm text-[var(--rs-ink)]">
                    {formatINR(row.amount_paise)}
                  </span>
                ),
              },
            ]}
          />
        </div>

        {/* Row 2 Right: Upcoming Bills Queue */}
        <BentoCard
          span={5}
          variant="paper"
          kicker="RECURRING COMMITMENTS"
          title="Upcoming & Overdue Bills"
          indexLabel="04"
          footerBar={
            <div className="flex items-center justify-between">
              <span className="editorial-kicker text-[10px]">{openBills.length} CYCLES REMAINING</span>
              <button
                type="button"
                onClick={() => setActiveTab('bills')}
                className="editorial-kicker text-[10px] text-[#E8D8BC] underline bg-transparent border-0 cursor-pointer"
              >
                Manage Bills →
              </button>
            </div>
          }
        >
          {openBills.length === 0 ? (
            <EmptyState
              icon={<Zap size={24} />}
              title="All bills settled"
              subtitle="No unpaid utility or rent commitments pending."
              action={<Button size="sm" variant="secondary" onClick={() => setActiveTab('bills')}>View History</Button>}
            />
          ) : (
            <div className="flex flex-col gap-2.5">
              {openBills.slice(0, 4).map((bill) => {
                const overdue = bill.status === 'overdue';
                return (
                  <div
                    key={bill.id}
                    className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex items-center justify-between gap-2"
                    style={{ borderLeft: `4px solid ${overdue ? '#D65B3E' : '#2446C8'}` }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm truncate">{bill.title}</span>
                        {overdue && <Badge color="terracotta" size="xs">OVERDUE</Badge>}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-0.5">
                        Due {new Date(bill.due_date).toLocaleDateString()} · {formatINR(bill.amount_paise)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant={overdue ? 'primary' : 'ultramarine'}
                      disabled={payBillMutation.isPending}
                      onClick={() => payBillMutation.mutate(bill.id)}
                    >
                      Pay
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </BentoCard>

        {/* Row 3: Asymmetric 3-way Pulse (Shopping 05, Chores 06, Active Ballots 07) */}
        <BentoCard span={4} variant="paper" kicker="SHARED PANTRY" title="Shopping Queue" indexLabel="05">
          <div className="flex items-baseline justify-between mb-3">
            <span className="font-mono-num text-3xl font-bold">{pendingShop.length}</span>
            <Badge color="paleBlue">{pendingShop.length === 1 ? 'ITEM LEFT' : 'ITEMS LEFT'}</Badge>
          </div>
          {pendingShop.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] m-0">Pantry checklist is empty.</p>
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {pendingShop.slice(0, 4).map((item) => (
                <li
                  key={item.id}
                  className="px-2.5 py-1.5 border border-[var(--rs-ink)] bg-[#FFFFFF] flex items-center justify-between text-xs"
                >
                  <span className="font-semibold truncate">{item.item_name}</span>
                  <span className="font-mono-num text-[11px] text-[var(--text-muted)]">{item.quantity}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-auto pt-3">
            <Button size="sm" variant="secondary" className="w-full" onClick={() => setActiveTab('shopping')}>
              <ShoppingCart size={14} /> Open Shopping Lists
            </Button>
          </div>
        </BentoCard>

        <BentoCard span={4} variant="sand" kicker="CHORE ROTATION" title="Pending Duties" indexLabel="06">
          {pendingChores.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] m-0">Everything spotless! Zero pending chores.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {pendingChores.slice(0, 3).map((chore) => (
                <div
                  key={chore.id}
                  className="p-2.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs truncate">{chore.title}</div>
                    <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                      {chore.assigned_name || chore.assigned_to_name || 'Unassigned'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={completeChoreMutation.isPending}
                    onClick={() => completeChoreMutation.mutate(chore.id)}
                  >
                    Done
                  </Button>
                </div>
              ))}
            </div>
          )}
          <div className="mt-auto pt-3">
            <Button size="sm" variant="dark" className="w-full" onClick={() => setActiveTab('chores')}>
              Open Chore Board
            </Button>
          </div>
        </BentoCard>

        <BentoCard span={4} variant="paper" kicker="HOUSEHOLD CONSENSUS" title="Active Ballots" indexLabel="07">
          <div className="flex items-baseline justify-between mb-3">
            <span className="font-mono-num text-3xl font-bold">{openPolls.length}</span>
            <Badge color={openPolls.length > 0 ? 'terracotta' : 'neutral'}>
              {openPolls.length > 0 ? 'VOTING OPEN' : 'NO OPEN POLLS'}
            </Badge>
          </div>
          {openPolls.length > 0 ? (
            <div className="p-3 border-2 border-[var(--rs-ink)] bg-[var(--rs-muted-blue)]">
              <div className="font-bold text-sm leading-snug">{openPolls[0].question}</div>
              <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-1">
                {openPolls[0].totalVotes || 0} votes cast
              </div>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] m-0">Start a poll for house purchases, guests, or rules.</p>
          )}
          <div className="mt-auto pt-3">
            <Button size="sm" variant="ultramarine" className="w-full" onClick={() => setActiveTab('polls')}>
              <Vote size={14} /> Go to Ballots
            </Button>
          </div>
        </BentoCard>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmSuggestion)}
        onClose={() => setConfirmSuggestion(null)}
        title="Confirm Transfer Settlement"
        message={
          confirmSuggestion
            ? `Record an official settlement of ${formatINR(confirmSuggestion.amountPaise)} from ${confirmSuggestion.fromUserName || confirmSuggestion.fromName || 'Member'} to ${confirmSuggestion.toUserName || confirmSuggestion.toName || 'Member'}?`
            : ''
        }
        confirmText="Record Settlement"
        isDanger={false}
        onConfirm={() => confirmSuggestion && settleMutation.mutate(confirmSuggestion)}
      />
    </div>
  );
}
