'use client';

import React, { useState } from 'react';
import { useRoomSync } from '../lib/context.jsx';
import { fetchApi } from '../lib/api.js';
import { PixelHouse, PixelClover } from './PixelIcons.jsx';
import { Button, BentoCard, Badge, ErrorBanner } from './ui/Primitives.jsx';
import { Plus, KeyRound, MailCheck, LogOut } from 'lucide-react';

export function HouseholdOnboarding() {
  const { currentUser, pendingInvitations, refreshSession, logout } = useRoomSync();
  const [name, setName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setError('');
    setLoading(true);
    try {
      await fetchApi('/api/households', { method: 'POST', body: { name: name.trim(), currency: 'INR' } });
      await refreshSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setError('');
    setLoading(true);
    try {
      await fetchApi('/api/households/join', { method: 'POST', body: { joinCode: joinCode.trim() } });
      await refreshSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptInvite = async (token) => {
    setError('');
    setLoading(true);
    try {
      await fetchApi('/api/households/invitations/accept', { method: 'POST', body: { token } });
      await refreshSession();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-editorial-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-[920px] flex flex-col gap-5">
        <header className="eb-card p-5 flex flex-wrap items-center justify-between gap-4 bg-[var(--rs-paper)]">
          <div className="flex items-center gap-3.5">
            <PixelClover size={34} />
            <div>
              <div className="editorial-kicker text-[var(--text-muted)]">RESIDENT ONBOARDING</div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">Welcome, {currentUser?.full_name}!</h1>
              <p className="text-sm text-[var(--text-muted)] mt-1">
                Create a new shared household charter or join roommates with a code.
              </p>
            </div>
          </div>
          <Button variant="secondary" onClick={logout}>
            <LogOut size={16} /> Sign Out
          </Button>
        </header>

        <ErrorBanner error={error} />

        {pendingInvitations && pendingInvitations.length > 0 && (
          <div className="eb-card eb-card-sand p-5">
            <div className="flex items-center gap-2 mb-3">
              <MailCheck size={18} />
              <h2 className="font-display text-base font-bold uppercase tracking-tight">
                Pending Household Invitations
              </h2>
            </div>
            <div className="flex flex-col gap-2.5">
              {pendingInvitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-3 bg-[var(--rs-white)] border-2 border-[var(--rs-ink)] p-3.5"
                >
                  <div>
                    <div className="font-bold text-sm">{inv.household_name || 'Shared Household'}</div>
                    <div className="text-xs font-mono-num text-[var(--text-muted)] mt-0.5">
                      Invited as <Badge color="mutedBlue" size="xs">{inv.role}</Badge> · Expires {new Date(inv.expires_at).toLocaleDateString()}
                    </div>
                  </div>
                  <Button variant="primary" size="sm" disabled={loading} onClick={() => handleAcceptInvite(inv.token)}>
                    Accept &amp; Enter
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="bento-grid">
          <BentoCard
            span={6}
            variant="paper"
            headerStrip="OPTION 01"
            headerColor="#2446C8"
            title="Create New Household"
            kicker="FOUNDER ROLE"
          >
            <div className="flex items-center gap-3 mb-4">
              <PixelHouse size={28} />
              <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">
                Establish a dedicated ledger, invite code, and shared chore schedule.
              </p>
            </div>
            <form onSubmit={handleCreate} className="flex flex-col gap-3 mt-auto">
              <div>
                <label htmlFor="create-household-name" className="editorial-kicker block mb-1.5">
                  Household Name
                </label>
                <input
                  id="create-household-name"
                  type="text"
                  className="eb-input"
                  placeholder="e.g., Flat 402 · Indiranagar"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" variant="primary" disabled={loading} className="w-full">
                <Plus size={16} /> {loading ? 'Creating...' : 'Create Household'}
              </Button>
            </form>
          </BentoCard>

          <BentoCard
            span={6}
            variant="sand"
            headerStrip="OPTION 02"
            headerColor="#28201C"
            title="Join With Room Code"
            kicker="RESIDENT ENTRY"
          >
            <div className="flex items-center gap-3 mb-4">
              <div className="p-2 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)]">
                <KeyRound size={20} />
              </div>
              <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">
                Enter your flatmates&apos; invite code (for demo access, use <strong className="font-mono-num">DREAM2026</strong>).
              </p>
            </div>
            <form onSubmit={handleJoin} className="flex flex-col gap-3 mt-auto">
              <div>
                <label htmlFor="join-household-code" className="editorial-kicker block mb-1.5">
                  Invite Code
                </label>
                <input
                  id="join-household-code"
                  type="text"
                  className="eb-input font-mono-num uppercase"
                  placeholder="DREAM2026"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  required
                />
              </div>
              <Button type="submit" variant="ultramarine" disabled={loading} className="w-full">
                <KeyRound size={16} /> {loading ? 'Joining...' : 'Join Household'}
              </Button>
            </form>
          </BentoCard>
        </div>
      </div>
    </div>
  );
}
