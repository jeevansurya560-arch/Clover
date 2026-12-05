'use client';

import React, { useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { toPaise } from '@roomsync/shared';
import {
  ModuleMasthead,
  BentoCard,
  Button,
  Badge,
  Modal,
  SkeletonCard,
  ErrorBanner,
  EmptyState,
} from '../ui/Primitives.jsx';
import { PixelBasket } from '../PixelIcons.jsx';
import { Plus, ShoppingCart, Check, Trash2, ArrowRightLeft } from 'lucide-react';

export function ShoppingView() {
  const { currentHousehold, currentUser, members } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [activeListId, setActiveListId] = useState('all');
  const [newListName, setNewListName] = useState('');
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [category, setCategory] = useState('groceries');
  const [assignedTo, setAssignedTo] = useState('');

  const [convertTarget, setConvertTarget] = useState(null);
  const [convertAmountStr, setConvertAmountStr] = useState('');
  const [convertParticipants, setConvertParticipants] = useState([]);
  const [convertError, setConvertError] = useState('');

  const { data: listData } = useQuery({
    queryKey: ['shopping-lists', hid],
    queryFn: () => fetchApi('/api/shopping/lists', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const { data: itemData, isLoading, error } = useQuery({
    queryKey: ['shopping', hid],
    queryFn: () => fetchApi('/api/shopping', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['shopping'] });
    queryClient.invalidateQueries({ queryKey: ['shopping-lists'] });
    queryClient.invalidateQueries({ queryKey: ['expenses'] });
    queryClient.invalidateQueries({ queryKey: ['balances'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
  };

  const createListMutation = useMutation({
    mutationFn: (name) => fetchApi('/api/shopping/lists', { method: 'POST', householdId: hid, body: { name } }),
    onSuccess: (res) => {
      invalidateAll();
      setNewListName('');
      if (res?.id) setActiveListId(res.id);
    },
  });

  const addItemMutation = useMutation({
    mutationFn: (payload) => fetchApi('/api/shopping', { method: 'POST', householdId: hid, body: payload }),
    onSuccess: () => {
      invalidateAll();
      setItemName('');
      setQuantity('1');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }) =>
      fetchApi(`/api/shopping/${id}`, { method: 'PATCH', householdId: hid, body: { status } }),
    onSuccess: invalidateAll,
  });

  const deleteItemMutation = useMutation({
    mutationFn: (id) => fetchApi(`/api/shopping/${id}`, { method: 'DELETE', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const convertMutation = useMutation({
    mutationFn: ({ id, amount_paise, participants }) =>
      fetchApi(`/api/shopping/${id}/convert-to-expense`, {
        method: 'POST',
        householdId: hid,
        body: { amount_paise, participants },
      }),
    onSuccess: () => {
      invalidateAll();
      setConvertTarget(null);
      setConvertAmountStr('');
      setConvertError('');
    },
    onError: (err) => setConvertError(err.message),
  });

  const lists = listData?.lists || [];
  const items = itemData?.items || [];

  const filteredItems = useMemo(() => {
    if (activeListId === 'all') return items;
    return items.filter((i) => i.list_id === activeListId);
  }, [items, activeListId]);

  const pendingItems = filteredItems.filter((i) => i.status === 'pending');
  const purchasedItems = filteredItems.filter((i) => i.status === 'purchased');
  const completionPct =
    filteredItems.length > 0 ? Math.round((purchasedItems.length / filteredItems.length) * 100) : 0;

  const handleAddItem = (e) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    addItemMutation.mutate({
      item_name: itemName.trim(),
      quantity: quantity.trim() || '1',
      category,
      assigned_to: assignedTo || null,
      list_id: activeListId !== 'all' ? activeListId : lists[0]?.id || null,
    });
  };

  const openConvert = (item) => {
    setConvertTarget(item);
    setConvertAmountStr('');
    setConvertParticipants(members.map((m) => m.user_id));
    setConvertError('');
  };

  const handleConvertSubmit = (e) => {
    e.preventDefault();
    setConvertError('');
    let paise;
    try {
      paise = toPaise(convertAmountStr);
      if (paise <= 0) throw new Error();
    } catch {
      setConvertError('Enter a valid positive INR price paid.');
      return;
    }
    convertMutation.mutate({
      id: convertTarget.id,
      amount_paise: paise,
      participants: convertParticipants.length > 0 ? convertParticipants : members.map((m) => m.user_id),
    });
  };

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="05"
        kicker="PANTRY & PROCUREMENT"
        title="Shared Shopping Lists"
        subtitle="Coordinate groceries and supplies, then convert purchased baskets directly into ledger expenses."
        accent="sand"
      />

      <ErrorBanner error={error || addItemMutation.error || updateStatusMutation.error} />

      {/* Asymmetric Split: 4 cols Lists & Quick-Add Rail + 8 cols 2-Zone Workspace */}
      <div className="bento-grid">
        <div className="bento-span-4 flex flex-col gap-4">
          <BentoCard span={4} variant="sand" headerStrip="ACTIVE LISTS & PROGRESS" indexLabel={`${completionPct}%`}>
            <div className="flex flex-col gap-2 mb-4">
              <button
                type="button"
                onClick={() => setActiveListId('all')}
                className="flex items-center justify-between px-3 py-2 border-2 border-[var(--rs-ink)] font-display font-bold text-xs cursor-pointer"
                style={{
                  backgroundColor: activeListId === 'all' ? '#2446C8' : '#FAF7F0',
                  color: activeListId === 'all' ? '#FAF7F0' : '#28201C',
                }}
              >
                <span>ALL HOUSEHOLD LISTS</span>
                <span className="font-mono-num">{items.length}</span>
              </button>

              {lists.map((l) => {
                const active = activeListId === l.id;
                const count = items.filter((i) => i.list_id === l.id).length;
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setActiveListId(l.id)}
                    className="flex items-center justify-between px-3 py-2 border-2 border-[var(--rs-ink)] font-display font-bold text-xs cursor-pointer"
                    style={{
                      backgroundColor: active ? '#D65B3E' : '#FAF7F0',
                      color: active ? '#FAF7F0' : '#28201C',
                    }}
                  >
                    <span className="truncate">{l.name}</span>
                    <span className="font-mono-num">{count}</span>
                  </button>
                );
              })}
            </div>

            <div className="mb-4">
              <div className="flex justify-between text-[11px] font-mono-num mb-1">
                <span>CART COMPLETION</span>
                <span>{purchasedItems.length}/{filteredItems.length}</span>
              </div>
              <div className="h-3 border-2 border-[var(--rs-ink)] bg-[#FAF7F0]">
                <div className="h-full bg-[#2446C8]" style={{ width: `${completionPct}%` }} />
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newListName.trim()) createListMutation.mutate(newListName.trim());
              }}
              className="flex gap-2 pt-3 border-t border-[var(--rs-ink)]"
            >
              <input
                type="text"
                value={newListName}
                onChange={(e) => setNewListName(e.target.value)}
                placeholder="New list title..."
                aria-label="New shopping list name"
                className="eb-input text-xs py-1.5"
              />
              <Button type="submit" size="sm" variant="dark" disabled={createListMutation.isPending}>
                Create
              </Button>
            </form>
          </BentoCard>

          <BentoCard span={4} variant="paper" kicker="QUICK APPEND" title="Add Item" indexLabel="INPUT">
            <form onSubmit={handleAddItem} className="flex flex-col gap-3">
              <div>
                <label htmlFor="shop-item" className="editorial-kicker block mb-1">Item Name</label>
                <input
                  id="shop-item"
                  type="text"
                  className="eb-input"
                  placeholder="e.g., Almond Milk & Coffee"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="shop-qty" className="editorial-kicker block mb-1">Quantity</label>
                  <input
                    id="shop-qty"
                    type="text"
                    className="eb-input font-mono-num"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="shop-cat" className="editorial-kicker block mb-1">Category</label>
                  <select id="shop-cat" className="eb-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option value="groceries">Groceries</option>
                    <option value="household">Household</option>
                    <option value="food">Pantry</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="shop-assign" className="editorial-kicker block mb-1">Assign Shopper</label>
                <select id="shop-assign" className="eb-input" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
                  <option value="">Any Roommate</option>
                  {members.map((m) => (
                    <option key={m.user_id} value={m.user_id}>{m.full_name}</option>
                  ))}
                </select>
              </div>
              <Button type="submit" variant="primary" disabled={addItemMutation.isPending}>
                <Plus size={15} /> Add to Cart
              </Button>
            </form>
          </BentoCard>
        </div>

        {/* Right 8 cols: Pending Checklist + Purchased / Expense Bridge */}
        <div className="bento-span-8 flex flex-col gap-4">
          {isLoading ? (
            <SkeletonCard height="260px" />
          ) : (
            <>
              <BentoCard
                span={8}
                variant="paper"
                kicker="TO PURCHASE"
                title={`Active Checklist (${pendingItems.length})`}
                indexLabel="QUEUE"
              >
                {pendingItems.length === 0 ? (
                  <EmptyState
                    icon={<PixelBasket size={44} />}
                    title="Shopping queue clear"
                    subtitle="Add household groceries or toiletries using the quick-append rail."
                  />
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pendingItems.map((item) => (
                      <div
                        key={item.id}
                        className="p-3.5 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex flex-col justify-between gap-3"
                        style={{ borderLeft: '4px solid #2446C8' }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-bold text-sm">{item.item_name}</div>
                            <div className="font-mono-num text-[11px] text-[var(--text-muted)] mt-0.5">
                              Qty: {item.quantity} · {item.category}
                            </div>
                          </div>
                          <Badge color="paleBlue" size="xs">
                            {item.assigned_name || 'Open'}
                          </Badge>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--rs-warm-grey)]">
                          <Button
                            size="sm"
                            variant="ultramarine"
                            onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'purchased' })}
                          >
                            <Check size={13} /> Bought
                          </Button>
                          <div className="flex items-center gap-1.5">
                            <Button size="sm" variant="sand" onClick={() => openConvert(item)}>
                              <ArrowRightLeft size={13} /> Split Bill
                            </Button>
                            <button
                              type="button"
                              onClick={() => deleteItemMutation.mutate(item.id)}
                              aria-label={`Remove ${item.item_name}`}
                              className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-muted-terracotta)] cursor-pointer"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </BentoCard>

              <BentoCard
                span={8}
                variant="paper"
                kicker="STAGING DECK"
                title={`Purchased Items (${purchasedItems.length})`}
                indexLabel="BOUGHT"
              >
                {purchasedItems.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    Items marked bought appear here and can be converted into a household expense anytime.
                  </p>
                ) : (
                  <div className="flex flex-col gap-2">
                    {purchasedItems.map((item) => (
                      <div
                        key={item.id}
                        className="px-3.5 py-2.5 border-2 border-[var(--rs-ink)] bg-[#FFFFFF] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-bold text-sm line-through opacity-75">{item.item_name}</div>
                          <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                            Qty: {item.quantity} · {item.linked_expense_id ? 'Posted to ledger' : 'Ready to split'}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          {item.linked_expense_id ? (
                            <Badge color="mutedBlue" size="xs">CONVERTED</Badge>
                          ) : (
                            <Button size="sm" variant="primary" onClick={() => openConvert(item)}>
                              <ShoppingCart size={13} /> Convert to Expense
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => updateStatusMutation.mutate({ id: item.id, status: 'pending' })}
                          >
                            Reopen
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </BentoCard>
            </>
          )}
        </div>
      </div>

      <Modal
        isOpen={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title="Convert Basket Item to Expense"
        maxWidth="440px"
        headerColor="#D65B3E"
      >
        {convertTarget && (
          <form onSubmit={handleConvertSubmit} className="flex flex-col gap-3.5">
            <ErrorBanner error={convertError} />
            <div className="p-3 border-2 border-[var(--rs-ink)] bg-[var(--rs-sand)]">
              <div className="editorial-kicker text-[var(--text-muted)]">ITEM TO SPLIT</div>
              <div className="font-display font-bold text-base mt-0.5">{convertTarget.item_name}</div>
            </div>
            <div>
              <label htmlFor="conv-amt" className="editorial-kicker block mb-1">Total Paid (INR)</label>
              <input
                id="conv-amt"
                type="number"
                step="0.01"
                min="0.01"
                className="eb-input font-mono-num"
                placeholder="350"
                value={convertAmountStr}
                onChange={(e) => setConvertAmountStr(e.target.value)}
                required
              />
            </div>
            <div>
              <span className="editorial-kicker block mb-1">Equal Split Participants ({convertParticipants.length || members.length})</span>
              <div className="flex flex-wrap gap-2">
                {members.map((m) => {
                  const active = convertParticipants.includes(m.user_id);
                  return (
                    <button
                      key={m.user_id}
                      type="button"
                      onClick={() =>
                        setConvertParticipants((prev) =>
                          prev.includes(m.user_id) ? prev.filter((id) => id !== m.user_id) : [...prev, m.user_id]
                        )
                      }
                      className="px-2.5 py-1 border border-[var(--rs-ink)] text-xs font-bold cursor-pointer"
                      style={{
                        backgroundColor: active ? '#2446C8' : '#FAF7F0',
                        color: active ? '#FAF7F0' : '#28201C',
                      }}
                    >
                      {m.full_name}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setConvertTarget(null)}>Cancel</Button>
              <Button type="submit" variant="primary" disabled={convertMutation.isPending}>
                {convertMutation.isPending ? 'Posting...' : `Post Expense as ${currentUser?.full_name?.split(' ')[0]}`}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
