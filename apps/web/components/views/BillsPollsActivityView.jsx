'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { UserAvatar } from '../PixelIcons.jsx';
import { Button, Card, Badge, Modal, ConfirmDialog, ErrorBanner, EmptyState, SkeletonCard } from '../ui/Primitives.jsx';
import { Plus, Wifi, Zap, Home, Trash2, Lock, History } from 'lucide-react';
import { formatINR, toPaise } from '@roomsync/shared';

export function BillsPollsActivityView() {
  const { currentHousehold, currentUser, profiles, activeTab } = useRoomSync();
  const queryClient = useQueryClient();

  const [showPollModal, setShowPollModal] = useState(false);
  const [showBillModal, setShowBillModal] = useState(false);
  const [confirmDeleteBill, setConfirmDeleteBill] = useState(null);
  const [showPaymentsFor, setShowPaymentsFor] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Poll Form (supports 2+ options + expiration)
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);
  const [pollExpiresDays, setPollExpiresDays] = useState('3');

  // Bill Form
  const [billTitle, setBillTitle] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  const [billRecurring, setBillRecurring] = useState(true);
  const [billInterval, setBillInterval] = useState('monthly');
  const [customDays, setCustomDays] = useState('30');

  const { data: billsData, isLoading: billsLoading, error: billsError, refetch: refetchBills } = useQuery({
    queryKey: ['bills', currentHousehold.id],
    queryFn: () => fetchApi('/api/bills', { householdId: currentHousehold.id })
  });

  const { data: pollsData } = useQuery({
    queryKey: ['polls', currentHousehold.id],
    queryFn: () => fetchApi('/api/polls', { householdId: currentHousehold.id })
  });

  const { data: activityData } = useQuery({
    queryKey: ['activity', currentHousehold.id],
    queryFn: () => fetchApi('/api/activity?limit=30', { householdId: currentHousehold.id })
  });

  const voteMutation = useMutation({
    mutationFn: ({ pollId, optionId }) => fetchApi(`/api/polls/${pollId}/vote`, { method: 'POST', body: { optionId }, householdId: currentHousehold.id }),
    onSuccess: () => {
      setErrorMsg('');
      queryClient.invalidateQueries();
    },
    onError: (err) => setErrorMsg(err.message)
  });

  const closePollMutation = useMutation({
    mutationFn: (pollId) => fetchApi(`/api/polls/${pollId}/close`, { method: 'POST', householdId: currentHousehold.id }),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (err) => setErrorMsg(err.message)
  });

  const payBillMutation = useMutation({
    mutationFn: (billId) => fetchApi(`/api/bills/${billId}/pay`, { method: 'POST', householdId: currentHousehold.id }),
    onSuccess: () => queryClient.invalidateQueries(),
    onError: (err) => setErrorMsg(err.message)
  });

  const deleteBillMutation = useMutation({
    mutationFn: (billId) => fetchApi(`/api/bills/${billId}`, { method: 'DELETE', householdId: currentHousehold.id }),
    onSuccess: () => {
      setConfirmDeleteBill(null);
      queryClient.invalidateQueries();
    },
    onError: (err) => setErrorMsg(err.message)
  });

  const createPollMutation = useMutation({
    mutationFn: (body) => fetchApi('/api/polls', { method: 'POST', body, householdId: currentHousehold.id }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      setShowPollModal(false);
      setPollQuestion('');
      setPollOptions(['', '']);
    },
    onError: (err) => setErrorMsg(err.message)
  });

  const createBillMutation = useMutation({
    mutationFn: (body) => fetchApi('/api/bills', { method: 'POST', body, householdId: currentHousehold.id }),
    onSuccess: () => {
      queryClient.invalidateQueries();
      setShowBillModal(false);
      setBillTitle('');
      setBillAmount('');
    },
    onError: (err) => setErrorMsg(err.message)
  });

  const bills = billsData?.bills || [];
  const polls = pollsData?.polls || [];
  const activities = activityData?.activity || [];

  if (billsLoading) return <SkeletonCard height="260px" />;

  // Dedicated full-width Activity Feed view when 'activity' tab is selected
  if (activeTab === 'activity') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '32px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800 }}>Household Activity Log</h1>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Complete chronological audit trail of financial and household actions.</p>
        </div>
        <Card style={{ padding: '20px' }}>
          {activities.length === 0 ? (
            <EmptyState title="No events recorded yet" description="Expenses, settlements, chores, bills, and poll events appear here." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {activities.map((act) => (
                <div key={act.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 12px', border: '1.5px solid var(--da-ink)', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <UserAvatar name={act.actor_name || 'Member'} avatar={act.actor_avatar} size={28} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{act.description}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{act.event_type}</div>
                    </div>
                  </div>
                  <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(act.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingBottom: '32px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ fontSize: '26px', fontWeight: 800 }}>Recurring Bills & Polls</h1>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)' }}>Track recurring utilities, payment history, and household votes.</p>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <Button variant="yellow" onClick={() => setShowBillModal(true)}>
            <Plus size={16} /> Add Bill
          </Button>
          <Button variant="primary" onClick={() => setShowPollModal(true)}>
            <Plus size={16} /> Create Poll
          </Button>
        </div>
      </div>

      <ErrorBanner error={billsError || errorMsg} onRetry={refetchBills} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '18px' }}>
        {/* Recurring Bills Column */}
        <Card style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Bills & Schedules</h2>
            <Badge tone="cream">{bills.length} total</Badge>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {bills.length === 0 ? (
              <EmptyState title="No bills added" description="Add rent, internet, or utility bills with recurring reminders." />
            ) : (
              bills.map((bill) => (
                <div key={bill.id} style={{ padding: '12px', border: '1.5px solid var(--da-ink)', borderRadius: '10px', background: bill.status === 'overdue' ? '#FEE2E2' : 'var(--surface-card)', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {bill.title.toLowerCase().includes('internet') ? <Wifi size={18} /> : bill.title.toLowerCase().includes('electricity') ? <Zap size={18} /> : <Home size={18} />}
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '14px' }}>{bill.title}</div>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          {formatINR(bill.amount_paise)} • Due {new Date(bill.due_date).toLocaleDateString()}
                          {bill.is_recurring ? ` • ${bill.recurrence_interval}` : ''}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      {bill.status === 'paid' ? (
                        <Badge tone="mint">Paid</Badge>
                      ) : (
                        <Button
                          variant={bill.status === 'overdue' ? 'primary' : 'mint'}
                          onClick={() => payBillMutation.mutate(bill.id)}
                          disabled={payBillMutation.isPending}
                          style={{ padding: '4px 10px', fontSize: '11px', minHeight: '28px' }}
                        >
                          {bill.status === 'overdue' ? 'Pay Overdue' : 'Mark Paid'}
                        </Button>
                      )}
                      {bill.payments?.length > 0 && (
                        <Button onClick={() => setShowPaymentsFor(showPaymentsFor === bill.id ? null : bill.id)} style={{ padding: '4px 8px', minHeight: '28px' }} aria-label="Payment history">
                          <History size={13} />
                        </Button>
                      )}
                      <Button onClick={() => setConfirmDeleteBill(bill)} style={{ padding: '4px 8px', minHeight: '28px' }} aria-label={`Delete ${bill.title}`}>
                        <Trash2 size={13} color="#B91C1C" />
                      </Button>
                    </div>
                  </div>

                  {showPaymentsFor === bill.id && bill.payments?.length > 0 && (
                    <div style={{ borderTop: '1px dashed var(--da-ink)', paddingTop: '6px', fontSize: '11px' }}>
                      {bill.payments.map((p) => (
                        <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Paid by {p.paid_by_name}</span>
                          <span>{new Date(p.paid_at).toLocaleDateString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Polls Column */}
        <Card style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Household Polls</h2>
            <Badge tone="yellow">{polls.filter((p) => p.status === 'active').length} active</Badge>
          </div>

          {polls.length === 0 ? (
            <EmptyState title="No polls yet" description="Create a poll to let roommates vote on shared purchases or house rules." />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {polls.map((poll) => {
                const isClosed = poll.status !== 'active';
                const hasVoted = Boolean(poll.userVotedOptionId);
                return (
                  <div key={poll.id} style={{ padding: '14px', border: '2px solid var(--da-ink)', borderRadius: '10px', background: 'var(--surface-muted)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                      <h3 style={{ fontSize: '15px', fontWeight: 800 }}>{poll.question}</h3>
                      <Badge tone={isClosed ? 'cream' : 'mint'}>{isClosed ? 'Closed' : 'Active'}</Badge>
                    </div>

                    {poll.options.map((opt) => {
                      const pct = poll.totalVotes > 0 ? Math.round((opt.votes_count / poll.totalVotes) * 100) : 0;
                      const isUserChoice = poll.userVotedOptionId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => voteMutation.mutate({ pollId: poll.id, optionId: opt.id })}
                          disabled={voteMutation.isPending || isClosed || hasVoted}
                          style={{
                            padding: '10px 12px',
                            border: isUserChoice ? '2.5px solid var(--da-forest)' : '2px solid var(--da-ink)',
                            borderRadius: '8px',
                            background: 'var(--surface-card)',
                            cursor: isClosed || hasVoted ? 'default' : 'pointer',
                            position: 'relative',
                            overflow: 'hidden',
                            textAlign: 'left',
                            fontFamily: 'inherit'
                          }}
                        >
                          <div style={{ position: 'absolute', top: 0, left: 0, bottom: 0, width: `${pct}%`, background: 'var(--da-mint)', opacity: 0.7, zIndex: 0 }} />
                          <div style={{ display: 'flex', justifyContent: 'space-between', position: 'relative', zIndex: 1, fontWeight: 700, fontSize: '13px' }}>
                            <span>{opt.text} {isUserChoice ? '✓' : ''}</span>
                            <span>{pct}% ({opt.votes_count})</span>
                          </div>
                        </button>
                      );
                    })}

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)' }}>
                      <span>{poll.totalVotes || 0} votes {poll.expires_at ? `• Ends ${new Date(poll.expires_at).toLocaleDateString()}` : ''}</span>
                      {!isClosed && (
                        <button
                          type="button"
                          onClick={() => closePollMutation.mutate(poll.id)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--da-ink)' }}
                        >
                          <Lock size={11} /> Close
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {/* Recent Activity Preview Column */}
        <Card style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h2 style={{ fontSize: '17px', fontWeight: 800 }}>Recent Activity</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {activities.length === 0 ? (
              <EmptyState title="Quiet house" description="Events will appear here as roommates interact." />
            ) : (
              activities.slice(0, 8).map((act) => (
                <div key={act.id} style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px', paddingBottom: '8px', borderBottom: '1px solid var(--surface-muted)' }}>
                  <UserAvatar name={act.actor_name || 'Member'} avatar={act.actor_avatar} size={26} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{act.description}</div>
                    <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      {new Date(act.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Add Bill Modal */}
      <Modal open={showBillModal} onClose={() => setShowBillModal(false)} title="Add Recurring or One-Time Bill" maxWidth="420px">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              createBillMutation.mutate({
                title: billTitle.trim(),
                amount_paise: toPaise(billAmount),
                due_date: new Date(billDueDate).toISOString(),
                responsible_member_id: currentUser.id,
                is_recurring: billRecurring,
                recurrence_interval: billInterval,
                custom_interval_days: billInterval === 'custom' ? parseInt(customDays || '30', 10) : null
              });
            } catch (err) {
              setErrorMsg(err.message);
            }
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div>
            <label style={{ fontSize: '12px', fontWeight: 800 }}>Bill Title</label>
            <input className="nb-input" value={billTitle} onChange={(e) => setBillTitle(e.target.value)} placeholder="e.g. WiFi Fiber, Rent" required autoFocus />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 800 }}>Amount (₹)</label>
              <input className="nb-input" type="number" step="0.01" min="0.01" value={billAmount} onChange={(e) => setBillAmount(e.target.value)} placeholder="1499" required />
            </div>
            <div>
              <label style={{ fontSize: '12px', fontWeight: 800 }}>Due Date</label>
              <input className="nb-input" type="date" value={billDueDate} onChange={(e) => setBillDueDate(e.target.value)} required />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 700, cursor: 'pointer' }}>
            <input type="checkbox" checked={billRecurring} onChange={(e) => setBillRecurring(e.target.checked)} />
            Repeat automatically after payment
          </label>
          {billRecurring && (
            <div style={{ display: 'grid', gridTemplateColumns: billInterval === 'custom' ? '1fr 1fr' : '1fr', gap: '10px' }}>
              <select className="nb-input" value={billInterval} onChange={(e) => setBillInterval(e.target.value)}>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom Days</option>
              </select>
              {billInterval === 'custom' && (
                <input type="number" min="1" max="365" className="nb-input" value={customDays} onChange={(e) => setCustomDays(e.target.value)} placeholder="Days" />
              )}
            </div>
          )}
          <Button type="submit" variant="primary" disabled={createBillMutation.isPending}>
            {createBillMutation.isPending ? 'Saving...' : 'Save Bill'}
          </Button>
        </form>
      </Modal>

      {/* Create Poll Modal */}
      <Modal open={showPollModal} onClose={() => setShowPollModal(false)} title="Create Household Poll" maxWidth="420px">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cleanOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
            if (!pollQuestion.trim() || cleanOpts.length < 2) return;
            createPollMutation.mutate({
              question: pollQuestion.trim(),
              options: cleanOpts,
              expires_at: new Date(Date.now() + parseInt(pollExpiresDays || '3', 10) * 86400000).toISOString()
            });
          }}
          style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
        >
          <div>
            <label style={{ fontSize: '12px', fontWeight: 800 }}>Question</label>
            <input className="nb-input" value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="e.g. Which internet plan?" required autoFocus />
          </div>
          {pollOptions.map((opt, idx) => (
            <div key={idx}>
              <label style={{ fontSize: '12px', fontWeight: 800 }}>Option {idx + 1}</label>
              <input
                className="nb-input"
                value={opt}
                onChange={(e) => {
                  const next = [...pollOptions];
                  next[idx] = e.target.value;
                  setPollOptions(next);
                }}
                placeholder={`Choice ${idx + 1}`}
                required={idx < 2}
              />
            </div>
          ))}
          {pollOptions.length < 5 && (
            <Button type="button" onClick={() => setPollOptions([...pollOptions, ''])} style={{ fontSize: '12px' }}>
              + Add Another Option
            </Button>
          )}
          <div>
            <label style={{ fontSize: '12px', fontWeight: 800 }}>Expires In (Days)</label>
            <input type="number" min="1" max="30" className="nb-input" value={pollExpiresDays} onChange={(e) => setPollExpiresDays(e.target.value)} />
          </div>
          <Button type="submit" variant="primary" disabled={createPollMutation.isPending}>
            {createPollMutation.isPending ? 'Publishing...' : 'Publish Poll'}
          </Button>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmDeleteBill)}
        onClose={() => setConfirmDeleteBill(null)}
        onConfirm={() => confirmDeleteBill && deleteBillMutation.mutate(confirmDeleteBill.id)}
        title="Delete Bill"
        message={`Delete recurring bill "${confirmDeleteBill?.title}"?`}
        confirmLabel="Delete"
        isPending={deleteBillMutation.isPending}
      />
    </div>
  );
}
