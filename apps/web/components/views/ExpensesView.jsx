'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { EXPENSE_CATEGORIES, SPLIT_TYPES, formatINR, toPaise, toRupees } from '@roomsync/shared';
import {
  ModuleMasthead,
  EditorialMetricBand,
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
import { Plus, Receipt, Search, Edit2, Trash2, Eye } from 'lucide-react';

export function ExpensesView() {
  const { currentHousehold, currentUser, members, setActiveTab } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [inspectExpense, setInspectExpense] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  // Form states
  const [description, setDescription] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [payerId, setPayerId] = useState('');
  const [category, setCategory] = useState('groceries');
  const [splitType, setSplitType] = useState('equal');
  const [participants, setParticipants] = useState([]);
  const [customRupees, setCustomRupees] = useState({});
  const [percentages, setPercentages] = useState({});
  const [weights, setWeights] = useState({});
  const [formError, setFormError] = useState('');

  const { data: expData, isLoading, error } = useQuery({
    queryKey: ['expenses', hid],
    queryFn: () => fetchApi('/api/expenses', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['balances'] });
    queryClient.invalidateQueries({ queryKey: ['analytics'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const saveExpenseMutation = useMutation({
    mutationFn: (payload) => {
      if (editingExpense) {
        return fetchApi(`/api/expenses/${editingExpense.id}`, {
          method: 'PATCH',
          householdId: hid,
          body: payload,
        });
      }
      return fetchApi('/api/expenses', { method: 'POST', householdId: hid, body: payload });
    },
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
    },
    onError: (err) => setFormError(err.message),
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (id) => fetchApi(`/api/expenses/${id}`, { method: 'DELETE', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const openCreateModal = () => {
    const allIds = members.map((m) => m.user_id);
    setEditingExpense(null);
    setDescription('');
    setAmountStr('');
    setPayerId(currentUser?.id || allIds[0] || '');
    setCategory('groceries');
    setSplitType('equal');
    setParticipants(allIds);
    setCustomRupees({});
    setPercentages({});
    setWeights({});
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (exp) => {
    setEditingExpense(exp);
    setDescription(exp.description);
    setAmountStr(String(toRupees(exp.amount_paise)));
    setPayerId(exp.payer_id);
    setCategory(exp.category);
    setSplitType(exp.split_type || 'equal');
    setParticipants(exp.shares?.map((s) => s.user_id) || members.map((m) => m.user_id));
    const cMap = {};
    (exp.shares || []).forEach((s) => {
      cMap[s.user_id] = String(toRupees(s.share_paise));
    });
    setCustomRupees(cMap);
    setFormError('');
    setModalOpen(true);
  };

  const toggleParticipant = (uid) => {
    setParticipants((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const handleSaveExpense = (e) => {
    e.preventDefault();
    setFormError('');

    let amountPaise;
    try {
      amountPaise = toPaise(amountStr);
      if (amountPaise <= 0) throw new Error('Amount must be greater than zero');
    } catch {
      setFormError('Enter a valid positive INR amount');
      return;
    }

    if (!description.trim()) {
      setFormError('Description is required');
      return;
    }
    if (participants.length === 0) {
      setFormError('Select at least one participant');
      return;
    }

    const payload = {
      description: description.trim(),
      amount_paise: amountPaise,
      payer_id: payerId || currentUser.id,
      category,
      split_type: splitType,
      participants,
    };

    if (splitType === SPLIT_TYPES.CUSTOM) {
      const customAmounts = {};
      let sum = 0;
      for (const uid of participants) {
        try {
          const p = toPaise(customRupees[uid] || '0');
          customAmounts[uid] = p;
          sum += p;
        } catch {
          setFormError('Invalid custom split value');
          return;
        }
      }
      if (sum !== amountPaise) {
        setFormError(`Custom shares (${formatINR(sum)}) must equal ${formatINR(amountPaise)}`);
        return;
      }
      payload.custom_amounts = customAmounts;
    }

    if (splitType === SPLIT_TYPES.PERCENTAGE) {
      const pctMap = {};
      let totalPct = 0;
      for (const uid of participants) {
        const val = parseFloat(percentages[uid] || '0');
        if (isNaN(val) || val < 0) {
          setFormError('Invalid percentage');
          return;
        }
        pctMap[uid] = val;
        totalPct += val;
      }
      if (Math.abs(totalPct - 100) > 0.05) {
        setFormError(`Percentages must sum to 100% (currently ${totalPct.toFixed(1)}%)`);
        return;
      }
      payload.percentages = pctMap;
    }

    if (splitType === SPLIT_TYPES.WEIGHTED) {
      const wMap = {};
      for (const uid of participants) {
        const val = parseFloat(weights[uid] || '1');
        if (isNaN(val) || val <= 0) {
          setFormError('Weights must be positive numbers');
          return;
        }
        wMap[uid] = val;
      }
      payload.weights = wMap;
    }

    saveExpenseMutation.mutate(payload);
  };

  const expenses = expData?.expenses || [];

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
      if (searchQuery && !e.description.toLowerCase().includes(searchQuery.toLowerCase())) return false;
      return true;
    });
  }, [expenses, categoryFilter, searchQuery]);

  const filteredSumPaise = filteredExpenses.reduce((s, e) => s + e.amount_paise, 0);
  const myPaidFilteredPaise = filteredExpenses
    .filter((e) => e.payer_id === currentUser?.id)
    .reduce((s, e) => s + e.amount_paise, 0);

  const categoryShares = useMemo(() => {
    const totals = {};
    for (const e of filteredExpenses) {
      totals[e.category] = (totals[e.category] || 0) + e.amount_paise;
    }
    return Object.entries(totals)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, paise]) => ({
        cat,
        paise,
        pct: filteredSumPaise > 0 ? Math.round((paise / filteredSumPaise) * 100) : 0,
      }));
  }, [filteredExpenses, filteredSumPaise]);

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="02"
        kicker="PRECISION LEDGER"
        title="Household Expenses"
        subtitle="Audit-grade expense entry with equal, custom, percentage, and weighted share allocation."
        accent="terracotta"
        actions={
          <>
            <Button variant="secondary" onClick={() => setActiveTab('settlements')}>
              Settlement Plan
            </Button>
            <Button variant="primary" onClick={openCreateModal}>
              <Plus size={15} /> Add Expense
            </Button>
          </>
        }
      />

      <ErrorBanner error={error || deleteExpenseMutation.error} />

      <EditorialMetricBand
        title="FILTERED LEDGER TOTALS"
        indexCode="02"
        footnote={`SHOWING ${filteredExpenses.length} OF ${expenses.length} ENTRIES`}
        items={[
          {
            label: 'FILTERED VOLUME',
            value: formatINR(filteredSumPaise),
            caption: categoryFilter === 'all' ? 'All expense categories' : `Category: ${categoryFilter}`,
            badge: 'GROSS',
            tone: 'ink',
          },
          {
            label: 'PAID BY YOU',
            value: formatINR(myPaidFilteredPaise),
            caption: 'Direct outlay in current view',
            badge: 'OUTLAY',
            tone: 'ultramarine',
          },
          {
            label: 'ENTRY COUNT',
            value: String(filteredExpenses.length),
            caption: 'Server-verified paise rows',
            badge: 'ROWS',
            tone: 'ink',
          },
          {
            label: 'AVG TICKET',
            value: filteredExpenses.length > 0 ? formatINR(Math.round(filteredSumPaise / filteredExpenses.length)) : '₹0',
            caption: 'Per shared receipt',
            badge: 'MEAN',
            tone: 'terracotta',
          },
        ]}
      />

      {/* Asymmetric Split: 8 cols Precision Table + 4 cols Breakdown & Filter Rail */}
      <div className="bento-grid">
        <div className="bento-span-8">
          {isLoading ? (
            <SkeletonCard height="320px" />
          ) : (
            <FinancialTable
              title="Transaction Register"
              subtitle="Click any column header to sort; zero texture behind monetary cells"
              rows={filteredExpenses}
              getRowTone={(row) => (row.payer_id === currentUser?.id ? 'positive' : 'sand')}
              defaultSort={{ key: 'expense_date', dir: 'desc' }}
              headerActions={
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative w-52">
                    <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search receipts..."
                      aria-label="Search expenses"
                      className="eb-input pl-9 py-1.5 text-xs"
                      style={{ paddingLeft: '34px' }}
                    />
                  </div>
                </div>
              }
              emptyContent={
                <EmptyState
                  icon={<Receipt size={28} />}
                  title="No matching expenses"
                  subtitle="Record a shared household expense or adjust your search filter."
                  action={<Button size="sm" onClick={openCreateModal}>Add Expense</Button>}
                />
              }
              columns={[
                {
                  key: 'category',
                  label: 'CATEGORY',
                  sortable: true,
                  nowrap: true,
                  render: (row) => (
                    <Badge color="sand" size="xs">
                      {row.category.toUpperCase()}
                    </Badge>
                  ),
                },
                {
                  key: 'description',
                  label: 'ITEM & PAYER',
                  sortable: true,
                  render: (row) => (
                    <div>
                      <div className="font-bold text-sm text-[var(--rs-ink)]">{row.description}</div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                        {row.payer_name || 'Member'} · {row.split_type} ({row.shares?.length || 0}p)
                      </div>
                    </div>
                  ),
                },
                {
                  key: 'expense_date',
                  label: 'DATE',
                  sortable: true,
                  nowrap: true,
                  sortValue: (row) => new Date(row.expense_date).getTime(),
                  render: (row) => (
                    <span className="font-mono-num text-xs text-[var(--text-muted)]">
                      {new Date(row.expense_date).toLocaleDateString()}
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
                    <span className="font-mono-num font-bold text-sm text-[var(--rs-ink)]">
                      {formatINR(row.amount_paise)}
                    </span>
                  ),
                },
                {
                  key: 'actions',
                  label: 'CTRL',
                  align: 'right',
                  nowrap: true,
                  render: (row) => (
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectExpense(row)}
                        aria-label="Inspect shares"
                        className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-paper)] cursor-pointer hover:bg-[var(--rs-sand)]"
                      >
                        <Eye size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        aria-label="Edit expense"
                        className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-paper)] cursor-pointer hover:bg-[var(--rs-muted-blue)]"
                      >
                        <Edit2 size={13} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(row)}
                        aria-label="Delete expense"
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

        {/* Sticky Filter & Category Composition Rail (4 cols) */}
        <BentoCard
          span={4}
          variant="paper"
          kicker="LEDGER SLICING"
          title="Category Breakdown"
          indexLabel="ALLOC"
        >
          <div className="flex flex-wrap gap-1.5 mb-4">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className="px-2.5 py-1 border border-[var(--rs-ink)] font-mono-num text-[11px] font-bold cursor-pointer"
              style={{
                backgroundColor: categoryFilter === 'all' ? '#28201C' : '#FAF7F0',
                color: categoryFilter === 'all' ? '#FAF7F0' : '#28201C',
              }}
            >
              ALL
            </button>
            {EXPENSE_CATEGORIES.map((c) => {
              const active = categoryFilter === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategoryFilter(c.id)}
                  className="px-2.5 py-1 border border-[var(--rs-ink)] font-mono-num text-[11px] font-bold cursor-pointer"
                  style={{
                    backgroundColor: active ? '#2446C8' : '#FAF7F0',
                    color: active ? '#FAF7F0' : '#28201C',
                  }}
                >
                  {c.name.toUpperCase()}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 pt-2 border-t border-[var(--rs-warm-grey)]">
            {categoryShares.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">No category spend in current filter.</p>
            ) : (
              categoryShares.map((item) => (
                <div key={item.cat} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold uppercase font-mono-num">{item.cat}</span>
                    <span className="font-mono-num font-bold">
                      {formatINR(item.paise)} ({item.pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 border border-[var(--rs-ink)] bg-[var(--rs-paper)]">
                    <div
                      className="h-full bg-[#D65B3E]"
                      style={{ width: `${Math.max(4, item.pct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </BentoCard>
      </div>

      {/* Add / Edit Expense Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingExpense ? 'Edit Expense' : 'Record New Expense'}
        headerColor="#D65B3E"
      >
        <form onSubmit={handleSaveExpense} className="flex flex-col gap-3.5">
          <ErrorBanner error={formError} />
          <div>
            <label htmlFor="exp-desc" className="editorial-kicker block mb-1">Description</label>
            <input
              id="exp-desc"
              type="text"
              className="eb-input"
              placeholder="e.g., Monthly Groceries & Produce"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-amt" className="editorial-kicker block mb-1">Amount (INR)</label>
              <input
                id="exp-amt"
                type="number"
                step="0.01"
                min="0.01"
                className="eb-input font-mono-num"
                placeholder="1500"
                value={amountStr}
                onChange={(e) => setAmountStr(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="exp-cat" className="editorial-kicker block mb-1">Category</label>
              <select id="exp-cat" className="eb-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="exp-payer" className="editorial-kicker block mb-1">Paid By</label>
              <select id="exp-payer" className="eb-input" value={payerId} onChange={(e) => setPayerId(e.target.value)}>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="exp-split" className="editorial-kicker block mb-1">Split Method</label>
              <select id="exp-split" className="eb-input" value={splitType} onChange={(e) => setSplitType(e.target.value)}>
                <option value={SPLIT_TYPES.EQUAL}>Equal Split</option>
                <option value={SPLIT_TYPES.CUSTOM}>Custom INR</option>
                <option value={SPLIT_TYPES.PERCENTAGE}>Percentages (%)</option>
                <option value={SPLIT_TYPES.WEIGHTED}>Weighted Shares</option>
              </select>
            </div>
          </div>

          <div>
            <span className="editorial-kicker block mb-1.5">Participants</span>
            <div className="flex flex-col gap-2">
              {members.map((m) => {
                const checked = participants.includes(m.user_id);
                return (
                  <div
                    key={m.user_id}
                    className="flex items-center justify-between gap-2 px-3 py-2 border border-[var(--rs-ink)] bg-[var(--rs-paper)]"
                  >
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(m.user_id)}
                      />
                      <span>{m.full_name}</span>
                    </label>

                    {checked && splitType === SPLIT_TYPES.CUSTOM && (
                      <input
                        type="number"
                        step="0.01"
                        placeholder="₹0"
                        value={customRupees[m.user_id] || ''}
                        onChange={(e) => setCustomRupees((prev) => ({ ...prev, [m.user_id]: e.target.value }))}
                        className="eb-input w-24 py-1 text-xs font-mono-num"
                      />
                    )}
                    {checked && splitType === SPLIT_TYPES.PERCENTAGE && (
                      <input
                        type="number"
                        step="0.1"
                        placeholder="%"
                        value={percentages[m.user_id] || ''}
                        onChange={(e) => setPercentages((prev) => ({ ...prev, [m.user_id]: e.target.value }))}
                        className="eb-input w-24 py-1 text-xs font-mono-num"
                      />
                    )}
                    {checked && splitType === SPLIT_TYPES.WEIGHTED && (
                      <input
                        type="number"
                        step="0.5"
                        min="0.5"
                        placeholder="1"
                        value={weights[m.user_id] || '1'}
                        onChange={(e) => setWeights((prev) => ({ ...prev, [m.user_id]: e.target.value }))}
                        className="eb-input w-24 py-1 text-xs font-mono-num"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--rs-warm-grey)]">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={saveExpenseMutation.isPending}>
              {saveExpenseMutation.isPending ? 'Saving...' : 'Save Expense'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Share Inspector Modal */}
      <Modal
        isOpen={Boolean(inspectExpense)}
        onClose={() => setInspectExpense(null)}
        title="Expense Share Breakdown"
        maxWidth="460px"
        headerColor="#2446C8"
      >
        {inspectExpense && (
          <div className="flex flex-col gap-4">
            <div className="p-3.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-sand)]">
              <div className="editorial-kicker text-[var(--text-muted)]">RECEIPT TOTAL</div>
              <div className="font-display text-xl font-bold mt-0.5">{inspectExpense.description}</div>
              <div className="font-mono-num text-2xl font-bold text-[#1C3AA9] mt-1">
                {formatINR(inspectExpense.amount_paise)}
              </div>
              <div className="text-xs text-[var(--text-muted)] mt-1">
                Paid by <strong>{inspectExpense.payer_name}</strong> · {inspectExpense.split_type} split
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {(inspectExpense.shares || []).map((s) => (
                <div
                  key={s.user_id}
                  className="flex items-center justify-between px-3 py-2 border border-[var(--rs-ink)] bg-[#FFFFFF]"
                >
                  <span className="font-semibold text-sm">{s.user_name || s.user_id}</span>
                  <span className="font-mono-num font-bold text-sm">{formatINR(s.share_paise)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Expense"
        message={
          deleteTarget
            ? `Void "${deleteTarget.description}" (${formatINR(deleteTarget.amount_paise)}) and recalculate all household balances?`
            : ''
        }
        confirmText="Void Expense"
        onConfirm={() => deleteTarget && deleteExpenseMutation.mutate(deleteTarget.id)}
      />
    </div>
  );
}
