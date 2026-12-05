'use client';

import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import {
  ModuleMasthead,
  BentoCard,
  Button,
  Badge,
  ConfirmDialog,
  ErrorBanner,
} from '../ui/Primitives.jsx';
import { FinancialTable } from '../ui/DataTable.jsx';
import { UserAvatar } from '../PixelIcons.jsx';
import { Copy, Check, MailPlus, Trash2, Shield, Plus, KeyRound } from 'lucide-react';

export function HouseholdSettingsView() {
  const {
    currentHousehold,
    currentUser,
    members,
    invitations,
    refreshSession,
    refreshHouseholdData,
  } = useRoomSync();

  const hid = currentHousehold?.id;
  const isAdmin = currentHousehold?.role === 'admin';

  const [copied, setCopied] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteResult, setInviteResult] = useState('');
  const [newHouseName, setNewHouseName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [actionError, setActionError] = useState('');
  const [removeTarget, setRemoveTarget] = useState(null);

  const copyCode = () => {
    if (!currentHousehold?.join_code) return;
    navigator.clipboard?.writeText(currentHousehold.join_code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const inviteMutation = useMutation({
    mutationFn: (payload) =>
      fetchApi('/api/households/invitations', { method: 'POST', householdId: hid, body: payload }),
    onSuccess: (res) => {
      setInviteEmail('');
      setActionError('');
      setInviteResult(`Invitation generated for ${res.email}. Token: ${res.token}`);
      refreshHouseholdData();
    },
    onError: (err) => setActionError(err.message),
  });

  const revokeInviteMutation = useMutation({
    mutationFn: (id) =>
      fetchApi(`/api/households/invitations/${id}`, { method: 'DELETE', householdId: hid }),
    onSuccess: refreshHouseholdData,
    onError: (err) => setActionError(err.message),
  });

  const roleMutation = useMutation({
    mutationFn: ({ userId, role }) =>
      fetchApi(`/api/households/members/${userId}/role`, {
        method: 'PATCH',
        householdId: hid,
        body: { role },
      }),
    onSuccess: refreshHouseholdData,
    onError: (err) => setActionError(err.message),
  });

  const removeMemberMutation = useMutation({
    mutationFn: (userId) =>
      fetchApi(`/api/households/members/${userId}`, { method: 'DELETE', householdId: hid }),
    onSuccess: async () => {
      await refreshSession();
      refreshHouseholdData();
    },
    onError: (err) => setActionError(err.message),
  });

  const createHouseMutation = useMutation({
    mutationFn: (name) => fetchApi('/api/households', { method: 'POST', body: { name, currency: 'INR' } }),
    onSuccess: async () => {
      setNewHouseName('');
      await refreshSession();
    },
    onError: (err) => setActionError(err.message),
  });

  const joinHouseMutation = useMutation({
    mutationFn: (code) => fetchApi('/api/households/join', { method: 'POST', body: { joinCode: code } }),
    onSuccess: async () => {
      setJoinCodeInput('');
      await refreshSession();
    },
    onError: (err) => setActionError(err.message),
  });

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="10"
        kicker="CHARTER & GOVERNANCE"
        title="Household Directory & Settings"
        subtitle="Manage multi-tenant room membership, role permissions, invite codes, and workspace switching."
        accent="sand"
      />

      <ErrorBanner error={actionError} />

      <div className="bento-grid">
        {/* Left 5 cols: Household Charter + Join Code Monument */}
        <BentoCard
          span={5}
          variant="ultramarine"
          headerStrip="HOUSEHOLD CHARTER"
          indexLabel="ISOLATED"
          halftone="blue"
        >
          <div className="flex flex-col gap-4 flex-1 justify-between">
            <div>
              <div className="editorial-kicker text-[#A9D5E8]">REGISTERED ROOM</div>
              <h3 className="font-display text-2xl font-bold text-[#FAF7F0] mt-1">
                {currentHousehold?.name}
              </h3>
              <p className="text-xs text-[#D9E2FA] mt-1 leading-relaxed">
                Currency locked to <strong>{currentHousehold?.currency || 'INR'}</strong> · Your role:{' '}
                <strong className="uppercase">{currentHousehold?.role}</strong>
              </p>
            </div>

            <div className="p-4 border-2 border-[#28201C] bg-[#FAF7F0] text-[#28201C] shadow-[4px_4px_0_#28201C]">
              <div className="editorial-kicker text-[var(--text-muted)] mb-1">SHAREABLE INVITE CODE</div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num text-2xl font-bold tracking-widest">
                  {currentHousehold?.join_code || 'DREAM2026'}
                </span>
                <Button size="sm" variant="sand" onClick={copyCode}>
                  {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
            </div>
          </div>
        </BentoCard>

        {/* Right 7 cols: Member Roster Matrix */}
        <div className="bento-span-7">
          <FinancialTable
            title="Member Directory"
            subtitle="Active residents & RBAC privileges"
            rows={members}
            rowKey={(m) => m.user_id}
            getRowTone={(m) => (m.role === 'admin' ? 'positive' : 'neutral')}
            columns={[
              {
                key: 'full_name',
                label: 'RESIDENT',
                render: (m) => (
                  <div className="flex items-center gap-2.5">
                    <UserAvatar name={m.full_name} avatar={m.avatar_url} size={28} />
                    <div>
                      <div className="font-bold text-sm">
                        {m.full_name}
                        {m.user_id === currentUser?.id && !String(m.full_name || '').toLowerCase().includes('you')
                          ? ' (You)'
                          : ''}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--text-muted)]">{m.email}</div>
                    </div>
                  </div>
                ),
              },
              {
                key: 'role',
                label: 'ROLE',
                render: (m) => (
                  <Badge color={m.role === 'admin' ? 'ultramarine' : 'sand'} size="xs">
                    {m.role.toUpperCase()}
                  </Badge>
                ),
              },
              {
                key: 'actions',
                label: 'GOVERNANCE',
                align: 'right',
                render: (m) => (
                  <div className="inline-flex items-center gap-1.5">
                    {isAdmin && m.user_id !== currentUser?.id && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          roleMutation.mutate({
                            userId: m.user_id,
                            role: m.role === 'admin' ? 'member' : 'admin',
                          })
                        }
                      >
                        <Shield size={12} /> {m.role === 'admin' ? 'Demote' : 'Make Admin'}
                      </Button>
                    )}
                    {(isAdmin || m.user_id === currentUser?.id) && members.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(m)}
                        aria-label={`Remove ${m.full_name}`}
                        className="p-1.5 border border-[var(--rs-ink)] bg-[var(--rs-muted-terracotta)] cursor-pointer"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>

        {/* Bottom Left 6 cols: Email Invitation Dispatch */}
        <BentoCard span={6} variant="paper" kicker="INVITATIONS" title="Dispatch Email Invitation" indexLabel="INVITE">
          {isAdmin ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!inviteEmail.trim()) return;
                inviteMutation.mutate({ email: inviteEmail.trim(), role: inviteRole });
              }}
              className="flex flex-col gap-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label htmlFor="inv-email" className="editorial-kicker block mb-1">Invitee Email</label>
                  <input
                    id="inv-email"
                    type="email"
                    className="eb-input"
                    placeholder="roommate@example.com"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label htmlFor="inv-role" className="editorial-kicker block mb-1">Role</label>
                  <select id="inv-role" className="eb-input" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    <option value="member">Member</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
              </div>
              <Button type="submit" variant="primary" disabled={inviteMutation.isPending}>
                <MailPlus size={15} /> Send Household Invitation
              </Button>
              {inviteResult && (
                <div className="p-2.5 border border-[var(--rs-ink)] bg-[var(--rs-muted-blue)] font-mono-num text-xs">
                  {inviteResult}
                </div>
              )}
            </form>
          ) : (
            <p className="text-xs text-[var(--text-muted)]">
              Only household admins can dispatch email invitations. Share the code <strong>{currentHousehold?.join_code}</strong> directly.
            </p>
          )}

          {invitations && invitations.length > 0 && (
            <div className="mt-4 pt-3 border-t border-[var(--rs-warm-grey)] flex flex-col gap-2">
              <div className="editorial-kicker text-[var(--text-muted)]">PENDING INVITES ({invitations.length})</div>
              {invitations.map((inv) => (
                <div key={inv.id} className="p-2.5 border border-[var(--rs-ink)] bg-[#FFFFFF] flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold">{inv.email}</div>
                    <div className="font-mono-num text-[11px] text-[var(--text-muted)]">
                      {inv.role} · {inv.status}
                    </div>
                  </div>
                  {isAdmin && inv.status === 'pending' && (
                    <Button size="sm" variant="secondary" onClick={() => revokeInviteMutation.mutate(inv.id)}>
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </BentoCard>

        {/* Bottom Right 6 cols: Multi-Household Creation / Join */}
        <BentoCard span={6} variant="sand" kicker="MULTI-HOUSEHOLD" title="Create or Join Another Household" indexLabel="SWITCH">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newHouseName.trim()) createHouseMutation.mutate(newHouseName.trim());
              }}
              className="flex flex-col gap-2.5"
            >
              <label htmlFor="new-house-name" className="editorial-kicker">Create Household</label>
              <input
                id="new-house-name"
                type="text"
                className="eb-input"
                placeholder="e.g., Koramangala Villa"
                value={newHouseName}
                onChange={(e) => setNewHouseName(e.target.value)}
                required
              />
              <Button type="submit" variant="dark" size="sm" disabled={createHouseMutation.isPending}>
                <Plus size={14} /> Create Room
              </Button>
            </form>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (joinCodeInput.trim()) joinHouseMutation.mutate(joinCodeInput.trim());
              }}
              className="flex flex-col gap-2.5"
            >
              <label htmlFor="join-house-code" className="editorial-kicker">Join via Code</label>
              <input
                id="join-house-code"
                type="text"
                className="eb-input font-mono-num uppercase"
                placeholder="ROOM2026"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                required
              />
              <Button type="submit" variant="ultramarine" size="sm" disabled={joinHouseMutation.isPending}>
                <KeyRound size={14} /> Join Room
              </Button>
            </form>
          </div>
        </BentoCard>
      </div>

      <ConfirmDialog
        isOpen={Boolean(removeTarget)}
        onClose={() => setRemoveTarget(null)}
        title="Remove Resident"
        message={
          removeTarget
            ? `Remove ${removeTarget.full_name} from ${currentHousehold?.name}? Their historical ledger entries stay preserved.`
            : ''
        }
        confirmText="Remove Member"
        onConfirm={() => removeTarget && removeMemberMutation.mutate(removeTarget.user_id)}
      />
    </div>
  );
}
