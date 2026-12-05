'use client';

import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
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
import { Plus, Vote, Lock, CheckCircle2 } from 'lucide-react';

export function PollsView() {
  const { currentHousehold } = useRoomSync();
  const queryClient = useQueryClient();
  const hid = currentHousehold?.id;

  const [modalOpen, setModalOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [optionsText, setOptionsText] = useState('Option A\nOption B');

  const { data: pollData, isLoading, error } = useQuery({
    queryKey: ['polls', hid],
    queryFn: () => fetchApi('/api/polls', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['polls'] });
    queryClient.invalidateQueries({ queryKey: ['activity'] });
    queryClient.invalidateQueries({ queryKey: ['notifications'] });
  };

  const createPollMutation = useMutation({
    mutationFn: (payload) => fetchApi('/api/polls', { method: 'POST', householdId: hid, body: payload }),
    onSuccess: () => {
      invalidateAll();
      setModalOpen(false);
      setQuestion('');
      setOptionsText('Option A\nOption B');
    },
  });

  const voteMutation = useMutation({
    mutationFn: ({ pollId, optionId }) =>
      fetchApi(`/api/polls/${pollId}/vote`, { method: 'POST', householdId: hid, body: { optionId } }),
    onSuccess: invalidateAll,
  });

  const closeMutation = useMutation({
    mutationFn: (pollId) => fetchApi(`/api/polls/${pollId}/close`, { method: 'POST', householdId: hid }),
    onSuccess: invalidateAll,
  });

  const polls = pollData?.polls || [];
  const activePolls = polls.filter((p) => p.status !== 'closed');
  const closedPolls = polls.filter((p) => p.status === 'closed');
  const featuredPoll = activePolls[0] || closedPolls[0] || null;
  const secondaryPolls = polls.filter((p) => p.id !== featuredPoll?.id);

  const handleCreatePoll = (e) => {
    e.preventDefault();
    const opts = optionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (!question.trim() || opts.length < 2) return;
    createPollMutation.mutate({ question: question.trim(), options: opts });
  };

  const renderPollCard = (poll, span = 6, variant = 'paper') => {
    const isClosed = poll.status === 'closed';
    const total = poll.totalVotes || 0;
    return (
      <BentoCard
        key={poll.id}
        span={span}
        variant={variant}
        headerStrip={isClosed ? 'ARCHIVED BALLOT' : 'OPEN HOUSEHOLD BALLOT'}
        headerColor={isClosed ? '#28201C' : '#2446C8'}
        indexLabel={`${total} VOTES`}
      >
        <div className="flex flex-col gap-3.5 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-bold leading-snug">{poll.question}</h3>
            <Badge color={isClosed ? 'neutral' : 'paleBlue'} size="xs">
              {isClosed ? 'CLOSED' : 'LIVE'}
            </Badge>
          </div>

          <div className="flex flex-col gap-2">
            {(poll.options || []).map((opt) => {
              const votes = Number(opt.votes_count || 0);
              const pct = total > 0 ? Math.round((votes / total) * 100) : 0;
              const picked = poll.userVotedOptionId === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isClosed || poll.user_has_voted || voteMutation.isPending}
                  onClick={() => voteMutation.mutate({ pollId: poll.id, optionId: opt.id })}
                  className="text-left p-2.5 border-2 border-[var(--rs-ink)] relative overflow-hidden cursor-pointer disabled:cursor-default bg-[#FFFFFF]"
                >
                  <div
                    className="absolute inset-y-0 left-0 opacity-25 pointer-events-none"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: picked ? '#D65B3E' : '#2446C8',
                    }}
                  />
                  <div className="relative z-10 flex items-center justify-between gap-2 text-sm">
                    <span className="font-bold flex items-center gap-1.5 text-[var(--rs-ink)]">
                      {picked && <CheckCircle2 size={14} className="text-[#D65B3E]" />}
                      {opt.text || opt.option_text}
                    </span>
                    <span className="font-mono-num text-xs font-bold">
                      {votes} ({pct}%)
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {!isClosed && (
            <div className="mt-auto pt-2 flex justify-between items-center border-t border-[var(--rs-warm-grey)]">
              <span className="editorial-kicker text-[10px] text-[var(--text-muted)]">
                {poll.user_has_voted ? 'YOUR VOTE RECORDED' : 'SELECT AN OPTION TO VOTE'}
              </span>
              <Button size="sm" variant="secondary" onClick={() => closeMutation.mutate(poll.id)}>
                <Lock size={12} /> Close Poll
              </Button>
            </div>
          )}
        </div>
      </BentoCard>
    );
  };

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="07"
        kicker="DECISION BALLOT"
        title="Household Polls"
        subtitle="Binding roommate votes on house rules, bulk purchases, and schedule changes."
        accent="ultramarine"
        actions={
          <Button variant="primary" onClick={() => setModalOpen(true)}>
            <Plus size={15} /> Create Poll
          </Button>
        }
      />

      <ErrorBanner error={error || voteMutation.error || createPollMutation.error} />

      {isLoading ? (
        <SkeletonCard height="260px" />
      ) : polls.length === 0 ? (
        <EmptyState
          icon={<Vote size={32} />}
          title="No ballots open"
          subtitle="Propose a household decision and collect single-vote consensus from roommates."
          action={<Button onClick={() => setModalOpen(true)}>Launch First Ballot</Button>}
        />
      ) : (
        <div className="bento-grid">
          <BentoCard span={4} variant="sand" kicker="QUORUM SUMMARY" title="Consensus Pulse" indexLabel="QUORUM">
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF]">
                <div className="editorial-kicker text-[9px] text-[var(--text-muted)]">OPEN</div>
                <div className="font-mono-num text-3xl font-bold text-[#2446C8]">{activePolls.length}</div>
              </div>
              <div className="p-3 border-2 border-[var(--rs-ink)] bg-[#FFFFFF]">
                <div className="editorial-kicker text-[9px] text-[var(--text-muted)]">ARCHIVED</div>
                <div className="font-mono-num text-3xl font-bold">{closedPolls.length}</div>
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">
              One vote per verified household member enforced server-side. Closed polls lock results permanently.
            </p>
          </BentoCard>

          {featuredPoll && renderPollCard(featuredPoll, 8, 'paper')}

          {secondaryPolls.map((poll) => renderPollCard(poll, 6, poll.status === 'closed' ? 'sand' : 'paper'))}
        </div>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Launch Household Ballot" headerColor="#2446C8">
        <form onSubmit={handleCreatePoll} className="flex flex-col gap-3.5">
          <div>
            <label htmlFor="poll-question" className="editorial-kicker block mb-1">Question</label>
            <input
              id="poll-question"
              type="text"
              className="eb-input"
              placeholder="e.g., Switch ISP plan to 300 Mbps Fiber?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
            />
          </div>
          <div>
            <label htmlFor="poll-opts" className="editorial-kicker block mb-1">Options (one per line, min 2)</label>
            <textarea
              id="poll-opts"
              rows={4}
              className="eb-input font-mono-num text-xs"
              value={optionsText}
              onChange={(e) => setOptionsText(e.target.value)}
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createPollMutation.isPending}>
              {createPollMutation.isPending ? 'Publishing...' : 'Publish Ballot'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
