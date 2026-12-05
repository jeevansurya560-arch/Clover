'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { formatINR, toPaise } from '@roomsync/shared';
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
import { UserAvatar } from '../PixelIcons.jsx';
import { ArrowRight, ArrowLeftRight, CheckCircle2, Send } from 'lucide-react';

export function SettlementsView() {
  const { currentHousehold, currentUser, members } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [confirmTransfer, setConfirmTransfer] = useState(null);
  const [senderId, setSenderId] = useState(currentUser?.id || '');
  const [recipientId, setRecipientId] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState('');

  const { data: balData, isLoading: balLoading, error: balError } = useQuery({
    queryKey: ['balances', hid],
    queryFn: () => fetchApi('/api/balances', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: setData, isLoading: setLoading } = useQuery({
    queryKey: ['settlements', hid],
    queryFn: () => fetchApi('/api/settlements', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const settleMutation = useMutation({
    mutationFn: (payload) =>
      fetchApi('/api/settlements', {
        method: 'POST',
        householdId: hid,
        body: payload,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['balances'] });
      queryClient.invalidateQueries({ queryKey: ['settlements'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      queryClient.invalidateQueries({ queryKey: ['activity'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      setAmountStr('');
      setNotes('');
      setFormError('');
    },
    onError: (err) => setFormError(err.message),
  });

  const handleManualSubmit = (e) => {
    e.preventDefault();
    setFormError('');
    const sId = senderId || currentUser?.id;
    const rId = recipientId || members.find((m) => m.user_id !== sId)?.user_id;
    if (!sId || !rId || sId === rId) {
      setFormError('Sender and recipient must be two distinct members.');
      return;
    }
    let paise;
    try {
      paise = toPaise(amountStr);
      if (paise <= 0) throw new Error();
    } catch {
      setFormError('Enter a valid positive INR transfer amount.');
      return;
    }

    settleMutation.mutate({
      sender_id: sId,
      recipient_id: rId,
      amount_paise: paise,
      notes: notes.trim() || 'Direct roommate settlement',
    });
  };

  const balancesMap = balData?.balances || {};
  const suggestions = balData?.suggestions || balData?.settlementSuggestions || [];
  const settlements = setData?.settlements || [];

  const totalPendingPaise = suggestions.reduce((s, x) => s + x.amountPaise, 0);
  const totalSettledPaise = settlements.reduce((s, x) => s + x.amount_paise, 0);
  const myBalance = balancesMap[currentUser?.id] || { netPaise: 0 };

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="03"
        kicker="CLEARINGHOUSE"
        title="Debt Settlements"
        subtitle="Minimum-edge debt simplification graph and immutable payment verification log."
        accent="ultramarine"
      />

      <ErrorBanner error={balError || settleMutation.error} />

      <EditorialMetricBand
        title="CLEARING SUMMARY"
        indexCode="03"
        footnote="ZERO-SUM INVARIANT ENFORCED ACROSS ALL MEMBERS"
        items={[
          {
            label: 'OPEN CLEARING VOLUME',
            value: formatINR(totalPendingPaise),
            caption: `${suggestions.length} optimal transfer(s) remaining`,
            badge: suggestions.length === 0 ? 'CLEAR' : 'OPEN',
            tone: suggestions.length === 0 ? 'ultramarine' : 'terracotta',
          },
          {
            label: 'HISTORICAL SETTLED',
            value: formatINR(totalSettledPaise),
            caption: `${settlements.length} verified settlement records`,
            badge: 'VERIFIED',
            tone: 'ink',
          },
          {
            label: 'YOUR NET STANDING',
            value: `${myBalance.netPaise > 0 ? '+' : ''}${formatINR(myBalance.netPaise)}`,
            caption: myBalance.netPaise >= 0 ? 'Net receivable' : 'Net payable',
            badge: 'BALANCE',
            tone: myBalance.netPaise >= 0 ? 'ultramarine' : 'terracotta',
          },
          {
            label: 'ACTIVE MEMBERS',
            value: String(members.length),
            caption: 'Participating ledger accounts',
            badge: 'ROSTER',
            tone: 'ink',
          },
        ]}
      />

      {/* Asymmetric Top Split: 5 cols Minimum-Transfer Plan + 7 cols Custom Recording Chamber */}
      <div className="bento-grid mb-5">
        <BentoCard
          span={5}
          variant="ultramarine"
          headerStrip="OPTIMAL CLEARING PLAN"
          indexLabel="MIN-PATH"
          halftone="blue"
        >
          {balLoading ? (
            <SkeletonCard height="160px" />
          ) : suggestions.length === 0 ? (
            <div className="p-5 border-2 border-[#28201C] bg-[#FAF7F0] text-[#28201C] flex items-center gap-3 my-auto">
              <CheckCircle2 size={24} className="text-[#2446C8] shrink-0" />
              <div>
                <div className="font-bold text-sm">Households Fully Balanced</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  No transfers required right now.
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {suggestions.map((s) => (
                <div
                  key={`${s.fromUserId}-${s.toUserId}`}
                  className="p-3.5 border-2 border-[#28201C] bg-[#FAF7F0] text-[#28201C] flex items-center justify-between gap-3 shadow-[3px_3px_0_#28201C]"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span>{s.fromUserName || s.fromName || 'Member'}</span>
                      <ArrowRight size={14} className="text-[#D65B3E]" />
                      <span>{s.toUserName || s.toName || 'Member'}</span>
                    </div>
                    <div className="font-mono-num text-xl font-bold text-[#B03D22] mt-1">
                      {formatINR(s.amountPaise)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={settleMutation.isPending}
                    onClick={() => setConfirmTransfer(s)}
                  >
                    Record Paid
                  </Button>
                </div>
              ))}
            </div>
          )}
        </BentoCard>

        <BentoCard
          span={7}
          variant="paper"
          kicker="MANUAL PAYMENT"
          title="Record Custom Transfer"
          indexLabel="FORM"
        >
          <form onSubmit={handleManualSubmit} className="flex flex-col gap-3.5">
            <ErrorBanner error={formError} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settle-sender" className="editorial-kicker block mb-1">From (Sender)</label>
                <select
                  id="settle-sender"
                  className="eb-input"
                  value={senderId || currentUser?.id || ''}
                  onChange={(e) => setSenderId(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="settle-recipient" className="editorial-kicker block mb-1">To (Recipient)</label>
                <select
                  id="settle-recipient"
                  className="eb-input"
                  value={recipientId || members.find((m) => m.user_id !== (senderId || currentUser?.id))?.user_id || ''}
                  onChange={(e) => setRecipientId(e.target.value)}
                >
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="settle-amount" className="editorial-kicker block mb-1">Amount (INR)</label>
                <input
                  id="settle-amount"
                  type="number"
                  step="0.01"
                  min="0.01"
                  className="eb-input font-mono-num"
                  placeholder="500"
                  value={amountStr}
                  onChange={(e) => setAmountStr(e.target.value)}
                  required
                />
              </div>
              <div>
                <label htmlFor="settle-notes" className="editorial-kicker block mb-1">Reference / UPI Note</label>
                <input
                  id="settle-notes"
                  type="text"
                  className="eb-input"
                  placeholder="e.g., GPay #4819"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button type="submit" variant="ultramarine" disabled={settleMutation.isPending}>
                <Send size={15} /> {settleMutation.isPending ? 'Recording...' : 'Commit Settlement'}
              </Button>
            </div>
          </form>
        </BentoCard>
      </div>

      {/* Bottom Row: 8 cols Verified History Table + 4 cols Member Breakdown */}
      <div className="bento-grid">
        <div className="bento-span-8">
          {setLoading ? (
            <SkeletonCard height="240px" />
          ) : (
            <FinancialTable
              title="Verified Settlement Ledger"
              subtitle="Completed peer-to-peer debt clearings"
              rows={settlements}
              getRowTone={() => 'positive'}
              emptyContent={
                <EmptyState
                  icon={<ArrowLeftRight size={26} />}
                  title="No settlements recorded yet"
                  subtitle="Use the clearing plan or custom transfer form above when debts are paid."
                />
              }
              columns={[
                {
                  key: 'sender_name',
                  label: 'TRANSFER ROUTE',
                  render: (row) => (
                    <div className="flex items-center gap-2">
                      <UserAvatar name={row.sender_name || 'S'} avatar={row.sender_avatar} size={24} />
                      <span className="font-bold text-sm">{row.sender_name}</span>
                      <ArrowRight size={13} className="text-[var(--rs-terracotta)]" />
                      <UserAvatar name={row.recipient_name || 'R'} avatar={row.recipient_avatar} size={24} />
                      <span className="font-bold text-sm">{row.recipient_name}</span>
                    </div>
                  ),
                },
                {
                  key: 'notes',
                  label: 'MEMO',
                  render: (row) => (
                    <span className="text-xs text-[var(--text-muted)]">{row.notes || 'Settlement'}</span>
                  ),
                },
                {
                  key: 'settlement_date',
                  label: 'TIMESTAMP',
                  sortable: true,
                  nowrap: true,
                  sortValue: (row) => new Date(row.settlement_date || row.created_at).getTime(),
                  render: (row) => (
                    <span className="font-mono-num text-xs text-[var(--text-muted)]">
                      {new Date(row.settlement_date || row.created_at).toLocaleDateString()}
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
                    <Badge color="mutedBlue" size="sm">{formatINR(row.amount_paise)}</Badge>
                  ),
                },
              ]}
            />
          )}
        </div>

        <BentoCard span={4} variant="sand" kicker="POSITION BREAKDOWN" title="Roommate Totals" indexLabel="NET">
          <div className="flex flex-col gap-2.5">
            {Object.values(balancesMap).map((b) => (
              <div
                key={b.userId}
                className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex flex-col gap-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm">{b.user_name}</span>
                  <span
                    className="font-mono-num font-bold text-sm"
                    style={{ color: b.netPaise >= 0 ? '#1C3AA9' : '#B03D22' }}
                  >
                    {b.netPaise > 0 ? '+' : ''}{formatINR(b.netPaise)}
                  </span>
                </div>
                <div className="font-mono-num text-[11px] text-[var(--text-muted)] flex justify-between">
                  <span>Paid: {formatINR(b.totalPaidPaise)}</span>
                  <span>Share: {formatINR(b.totalSharePaise)}</span>
                </div>
              </div>
            ))}
          </div>
        </BentoCard>
      </div>

      <ConfirmDialog
        isOpen={Boolean(confirmTransfer)}
        onClose={() => setConfirmTransfer(null)}
        title="Verify Settlement Payment"
        message={
          confirmTransfer
            ? `Mark ${formatINR(confirmTransfer.amountPaise)} as settled from ${confirmTransfer.fromUserName || confirmTransfer.fromName || 'Member'} to ${confirmTransfer.toUserName || confirmTransfer.toName || 'Member'}?`
            : ''
        }
        confirmText="Confirm Settlement"
        isDanger={false}
        onConfirm={() =>
          confirmTransfer &&
          settleMutation.mutate({
            sender_id: confirmTransfer.fromUserId,
            recipient_id: confirmTransfer.toUserId,
            amount_paise: confirmTransfer.amountPaise,
            notes: 'Clearinghouse minimal transfer',
          })
        }
      />
    </div>
  );
}
