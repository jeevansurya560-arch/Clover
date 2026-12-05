'use client';

import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { registerSchema, loginSchema } from '@roomsync/shared';
import { useRoomSync } from '../lib/context.jsx';
import { PixelClover, PixelHouse, PixelCoins, UserAvatar } from './PixelIcons.jsx';
import { Button, Badge, ErrorBanner } from './ui/Primitives.jsx';
import { LogIn, UserPlus, ArrowUpRight, ShieldCheck } from 'lucide-react';

export function AuthScreen() {
  const { login, register: registerAccount, demoSwitch, demoProfiles } = useRoomSync();
  const [mode, setMode] = useState('login');
  const [serverError, setServerError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loginForm = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const registerForm = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: '', email: '', password: '' },
  });

  const onLogin = async (values) => {
    setServerError('');
    setSubmitting(true);
    try {
      await login(values);
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const onRegister = async (values) => {
    setServerError('');
    setSubmitting(true);
    try {
      await registerAccount(values);
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (userId) => {
    setServerError('');
    setSubmitting(true);
    try {
      await demoSwitch(userId);
    } catch (err) {
      setServerError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-editorial-canvas flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-[1120px] grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Architectural Editorial Spread (Ref 01 + Ref 03 + Ref 06) */}
        <section className="lg:col-span-7 eb-card eb-card-ultramarine flex flex-col justify-between overflow-hidden relative">
          <div className="flex items-center justify-between px-5 py-3 border-b-2 border-[var(--rs-ink)] bg-[var(--rs-ink)] text-[var(--rs-paper)]">
            <div className="flex items-center gap-3">
              <span className="editorial-kicker">01 // HOUSEHOLD OS</span>
              <span aria-hidden="true" className="opacity-40">|</span>
              <span className="editorial-kicker text-[var(--rs-pale-blue)]">ARCHITECTURAL LEDGER</span>
            </div>
            <span className="editorial-kicker bg-[var(--rs-terracotta)] text-[var(--rs-paper)] px-2 py-0.5 border border-[var(--rs-paper)]">
              EDITION 02
            </span>
          </div>

          <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-8 relative">
            {/* Decorative halftone geometric strip (Ref 06) */}
            <div
              className="hidden sm:block absolute top-0 right-0 w-36 h-36 bg-halftone-pale opacity-25 pointer-events-none border-l-2 border-b-2 border-[var(--rs-ink)]"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-6">
                <PixelClover size={36} />
                <div>
                  <div className="font-display text-2xl font-bold tracking-tight text-[var(--rs-paper)]">
                    Clover
                  </div>
                  <div className="editorial-kicker text-[var(--rs-pale-blue)]">ROOMSYNC HOUSEHOLD ENGINE</div>
                </div>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.6rem] font-bold leading-[1.06] text-[var(--rs-paper)] max-w-xl">
                One household. Shared ledger, chores, and decisions.
              </h1>

              <p className="mt-4 text-sm sm:text-base text-[var(--rs-muted-blue)] leading-relaxed max-w-xl">
                Track roommate expenses in exact integer currency units, settle debts in minimal transfers, rotate chores fairly, and sync every update in real time.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 relative z-10">
              <div className="p-4 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] text-[var(--rs-ink)] shadow-[4px_4px_0_#28201C]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <PixelCoins size={20} />
                    <span className="editorial-kicker font-bold">ZERO-DRIFT SPLITS</span>
                  </div>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Equal, custom, and percentage splits verified server-side with deterministic remainder allocation.
                </p>
              </div>

              <div className="p-4 border-2 border-[var(--rs-ink)] bg-[var(--rs-sand)] text-[var(--rs-ink)] shadow-[4px_4px_0_#28201C]">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <PixelHouse size={20} />
                    <span className="editorial-kicker font-bold">HOUSEHOLD ISOLATED</span>
                  </div>
                  <ShieldCheck size={15} aria-hidden="true" />
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                  Strict multi-tenant room &amp; API authorization boundaries across Postgres RLS and WebSockets.
                </p>
              </div>
            </div>
          </div>

          <div className="px-6 py-3 border-t-2 border-[var(--rs-ink)] bg-[var(--rs-sand)] text-[var(--rs-ink)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-num">
            <span>INTEGER PAISE ACCURACY</span>
            <span>MIN-TRANSFER CLEARING</span>
            <span>REAL-TIME SYNC</span>
          </div>
        </section>

        {/* Right Access Form Chamber */}
        <section className="lg:col-span-5 eb-card ledger-surface flex flex-col justify-between">
          <div className="p-6 sm:p-7 flex flex-col gap-5">
            <div className="flex items-center justify-between border-b-2 border-[var(--rs-ink)] pb-3">
              <div>
                <div className="editorial-kicker text-[var(--text-muted)]">RESIDENT ACCESS</div>
                <h2 className="font-display text-xl font-bold mt-0.5">
                  {mode === 'login' ? 'Sign In to Ledger' : 'Register Resident'}
                </h2>
              </div>
              <Badge color="sand">AUTH</Badge>
            </div>

            <div className="grid grid-cols-2 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] p-1 gap-1">
              <button
                type="button"
                onClick={() => { setMode('login'); setServerError(''); }}
                className="py-2 px-3 font-display font-bold text-sm cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'login' ? '#D65B3E' : 'transparent',
                  color: mode === 'login' ? '#FAF7F0' : '#28201C',
                  border: mode === 'login' ? '1.5px solid #28201C' : '1.5px solid transparent',
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode('register'); setServerError(''); }}
                className="py-2 px-3 font-display font-bold text-sm cursor-pointer transition-colors"
                style={{
                  backgroundColor: mode === 'register' ? '#D65B3E' : 'transparent',
                  color: mode === 'register' ? '#FAF7F0' : '#28201C',
                  border: mode === 'register' ? '1.5px solid #28201C' : '1.5px solid transparent',
                }}
              >
                Create Account
              </button>
            </div>

            <ErrorBanner error={serverError} />

            {mode === 'login' ? (
              <form onSubmit={loginForm.handleSubmit(onLogin)} className="flex flex-col gap-3.5">
                <div>
                  <label htmlFor="login-email" className="editorial-kicker block mb-1.5">Email Address</label>
                  <input id="login-email" type="email" className="eb-input" placeholder="you@roomsync.app" {...loginForm.register('email')} />
                  {loginForm.formState.errors.email && (
                    <p className="text-xs font-bold text-[#B03D22] mt-1">{loginForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="login-password" className="editorial-kicker block mb-1.5">Password</label>
                  <input id="login-password" type="password" className="eb-input" placeholder="••••••••" {...loginForm.register('password')} />
                  {loginForm.formState.errors.password && (
                    <p className="text-xs font-bold text-[#B03D22] mt-1">{loginForm.formState.errors.password.message}</p>
                  )}
                </div>
                <Button type="submit" variant="primary" size="lg" disabled={submitting} className="w-full mt-1">
                  <LogIn size={16} /> {submitting ? 'Signing In...' : 'Sign In to Household'}
                </Button>
              </form>
            ) : (
              <form onSubmit={registerForm.handleSubmit(onRegister)} className="flex flex-col gap-3.5">
                <div>
                  <label htmlFor="reg-name" className="editorial-kicker block mb-1.5">Full Name</label>
                  <input id="reg-name" type="text" className="eb-input" placeholder="Maya Sharma" {...registerForm.register('full_name')} />
                  {registerForm.formState.errors.full_name && (
                    <p className="text-xs font-bold text-[#B03D22] mt-1">{registerForm.formState.errors.full_name.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="reg-email" className="editorial-kicker block mb-1.5">Email Address</label>
                  <input id="reg-email" type="email" className="eb-input" placeholder="maya@example.com" {...registerForm.register('email')} />
                  {registerForm.formState.errors.email && (
                    <p className="text-xs font-bold text-[#B03D22] mt-1">{registerForm.formState.errors.email.message}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="reg-password" className="editorial-kicker block mb-1.5">Password (min 8 chars)</label>
                  <input id="reg-password" type="password" className="eb-input" placeholder="Create a strong password" {...registerForm.register('password')} />
                  {registerForm.formState.errors.password && (
                    <p className="text-xs font-bold text-[#B03D22] mt-1">{registerForm.formState.errors.password.message}</p>
                  )}
                </div>
                <Button type="submit" variant="ultramarine" size="lg" disabled={submitting} className="w-full mt-1">
                  <UserPlus size={16} /> {submitting ? 'Creating Account...' : 'Create Account'}
                </Button>
              </form>
            )}

            {demoProfiles.length > 0 && (
              <div className="pt-4 border-t-2 border-[var(--rs-ink)]">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="editorial-kicker text-[var(--text-muted)]">
                    QUICK DEMO ACCESS
                  </span>
                  <Badge color="sand">DreamHouse</Badge>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  {demoProfiles.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDemoLogin(p.id)}
                      className="eb-btn bg-[var(--rs-paper)] text-[var(--rs-ink)] py-2.5 px-2 flex-col gap-1.5 text-xs"
                    >
                      <UserAvatar name={p.full_name} avatar={p.avatar_url} size={28} />
                      <span className="font-bold">{p.full_name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
