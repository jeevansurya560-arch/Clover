'use client';

import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';
import { EditorialGridMark } from '../PixelIcons';

const EASE_EDITORIAL = [0.23, 1, 0.32, 1];

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  style = {},
  disabled = false,
  onClick,
  type = 'button',
  title,
  'aria-label': ariaLabel,
}) {
  const variants = {
    primary: { backgroundColor: '#D65B3E', color: '#FAF7F0' },
    ultramarine: { backgroundColor: '#2446C8', color: '#FAF7F0' },
    secondary: { backgroundColor: '#FAF7F0', color: '#28201C' },
    sand: { backgroundColor: '#E8D8BC', color: '#28201C' },
    paleBlue: { backgroundColor: '#A9D5E8', color: '#28201C' },
    dark: { backgroundColor: '#28201C', color: '#FAF7F0' },
    mint: { backgroundColor: '#D9E2FA', color: '#28201C' },
    yellow: { backgroundColor: '#E8D8BC', color: '#28201C' },
    danger: { backgroundColor: '#D65B3E', color: '#FAF7F0' },
    ghost: { backgroundColor: 'transparent', color: '#28201C', border: '2px solid transparent', boxShadow: 'none' },
  };

  const sizes = {
    sm: { padding: '6px 11px', fontSize: '12px', lineHeight: '1.2' },
    md: { padding: '9px 15px', fontSize: '13.5px', lineHeight: '1.25' },
    lg: { padding: '12px 20px', fontSize: '15px', lineHeight: '1.25' },
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className={`eb-btn ${className}`}
      style={{
        ...variants[variant] || variants.primary,
        ...sizes[size] || sizes.md,
        ...style,
      }}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = '', style = {}, onClick, variant = 'paper' }) {
  const variantClass = {
    paper: '',
    sand: 'eb-card-sand',
    white: 'eb-card-white ledger-surface',
    ultramarine: 'eb-card-ultramarine',
    terracotta: 'eb-card-terracotta',
    dark: 'eb-card-dark',
  }[variant] || '';

  return (
    <div
      onClick={onClick}
      className={`eb-card ${variantClass} ${onClick ? 'eb-card-interactive cursor-pointer' : ''} ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

/**
 * Asymmetric Bento Grid Card with optional colored header strip, index marker, halftone accent, and footer action bar.
 */
export function BentoCard({
  children,
  span = 4,
  variant = 'paper',
  kicker,
  title,
  indexLabel,
  headerStrip,
  headerColor = '#28201C',
  headerTextColor = '#FAF7F0',
  footerBar,
  halftone = null,
  delay = 0,
  className = '',
  style = {},
}) {
  const spanClass = `bento-span-${span}`;
  const variantClass = {
    paper: '',
    sand: 'eb-card-sand',
    white: 'eb-card-white ledger-surface',
    ultramarine: 'eb-card-ultramarine',
    terracotta: 'eb-card-terracotta',
    dark: 'eb-card-dark',
  }[variant] || '';

  const halftoneClass = halftone === 'blue'
    ? 'bg-halftone-ultramarine'
    : halftone === 'terracotta'
      ? 'bg-halftone-terracotta'
      : halftone === 'sand'
        ? 'bg-halftone-sand'
        : '';

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, delay: Math.min(delay, 0.16), ease: EASE_EDITORIAL }}
      className={`eb-card ${variantClass} ${spanClass} flex flex-col overflow-hidden ${className}`}
      style={style}
    >
      {headerStrip && (
        <div
          className={`flex items-center justify-between px-4 py-2 border-b-2 border-[var(--rs-ink)] ${halftoneClass}`}
          style={
            !halftoneClass
              ? { backgroundColor: headerColor, color: headerTextColor }
              : { color: halftone === 'sand' ? '#28201C' : '#FAF7F0' }
          }
        >
          <span className="editorial-kicker">{headerStrip}</span>
          {indexLabel && <span className="editorial-kicker opacity-80">{indexLabel}</span>}
        </div>
      )}

      <div className="p-4 sm:p-5 flex-1 flex flex-col">
        {(kicker || title || (!headerStrip && indexLabel)) && (
          <div className="flex items-start justify-between gap-3 mb-3.5 pb-2.5 border-b border-[var(--rs-warm-grey)]">
            <div className="min-w-0">
              {kicker && (
                <div className="editorial-kicker text-[var(--text-muted)] mb-1">
                  {kicker}
                </div>
              )}
              {title && (
                <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-current">
                  {title}
                </h2>
              )}
            </div>
            {!headerStrip && indexLabel && (
              <span className="editorial-kicker px-1.5 py-0.5 border border-current shrink-0 opacity-75">
                {indexLabel}
              </span>
            )}
          </div>
        )}

        <div className="flex-1 flex flex-col">{children}</div>
      </div>

      {footerBar && (
        <div className="border-t-2 border-[var(--rs-ink)] bg-[var(--rs-ink)] text-[var(--rs-paper)] px-4 py-2.5">
          {footerBar}
        </div>
      )}
    </motion.section>
  );
}

/**
 * Editorial Page Masthead (Ref 01 & Ref 03 inspired)
 */
export function ModuleMasthead({ indexCode, kicker, title, subtitle, actions, accent = 'ultramarine' }) {
  const accentColors = {
    ultramarine: '#2446C8',
    terracotta: '#D65B3E',
    sand: '#E8D8BC',
    ink: '#28201C',
  };
  const stripeBg = accentColors[accent] || '#2446C8';
  const onStripe = accent === 'sand' ? '#28201C' : '#FAF7F0';

  return (
    <header className="mb-5 border-2 border-[var(--rs-ink)] bg-[var(--rs-paper)] shadow-[4px_4px_0_#28201C]">
      <div
        className="flex flex-wrap items-center justify-between gap-2 px-4 py-1.5 border-b-2 border-[var(--rs-ink)]"
        style={{ backgroundColor: stripeBg, color: onStripe }}
      >
        <div className="flex items-center gap-2.5">
          <span className="editorial-kicker font-bold">{indexCode}</span>
          <span aria-hidden="true" className="opacity-50">/</span>
          <span className="editorial-kicker">{kicker}</span>
        </div>
        <span className="editorial-kicker opacity-85">ARCHITECTURAL LEDGER SYSTEM</span>
      </div>

      <div className="p-4 sm:px-6 sm:py-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-2xl sm:text-3xl md:text-[2.125rem] font-bold tracking-tight text-[var(--rs-ink)]">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1.5 text-sm text-[var(--text-muted)] max-w-2xl leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5 shrink-0">{actions}</div>}
      </div>
    </header>
  );
}

/**
 * Ref 04 Inspired Framed Sand Editorial Numeric Band
 * Displays monumental tabular numerals separated by full-height thin vertical hairline rules.
 */
export function EditorialMetricBand({ title, indexCode = '04', footnote, items = [] }) {
  return (
    <section className="eb-card eb-card-sand mb-5 overflow-hidden">
      <div className="flex items-center justify-between px-4 sm:px-5 py-2.5 border-b border-[var(--rs-ink)]">
        <div className="flex items-center gap-2.5">
          <EditorialGridMark size={18} />
          <span className="font-display font-bold text-sm sm:text-base tracking-tight uppercase">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-3 pl-3 border-l border-[var(--rs-ink)]">
          <span className="font-mono-num text-sm font-bold">{indexCode}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--rs-ink)]">
        {items.map((item, idx) => (
          <div key={item.label || idx} className="p-4 sm:p-5 flex flex-col justify-between bg-transparent">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="editorial-kicker text-[var(--text-muted)]">{item.label}</span>
              {item.badge && (
                <span
                  className="editorial-kicker px-1.5 py-0.5 border border-[var(--rs-ink)]"
                  style={{
                    backgroundColor: item.tone === 'terracotta'
                      ? '#F0C5B7'
                      : item.tone === 'ultramarine'
                        ? '#D9E2FA'
                        : '#FAF7F0',
                  }}
                >
                  {item.badge}
                </span>
              )}
            </div>
            <div
              className="font-mono-num text-2xl sm:text-3xl font-bold tracking-tight"
              style={{
                color: item.tone === 'terracotta'
                  ? '#B03D22'
                  : item.tone === 'ultramarine'
                    ? '#1C3AA9'
                    : '#28201C',
              }}
            >
              {item.value}
            </div>
            {item.caption && (
              <div className="mt-2 text-xs text-[var(--text-muted)] leading-snug">{item.caption}</div>
            )}
          </div>
        ))}
      </div>

      {footnote && (
        <div className="px-4 sm:px-5 py-2 border-t border-[var(--rs-ink)] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono-num text-[var(--text-muted)] bg-[rgba(250,247,240,0.5)]">
          <span>{footnote}</span>
          <span>EXACT INTEGER PAISE ENGINE</span>
        </div>
      )}
    </section>
  );
}

export function Badge({ children, color, tone, size = 'sm', className = '' }) {
  const resolved = color || tone || 'sand';
  const colors = {
    terracotta: { backgroundColor: '#D65B3E', color: '#FAF7F0' },
    coral: { backgroundColor: '#D65B3E', color: '#FAF7F0' },
    ultramarine: { backgroundColor: '#2446C8', color: '#FAF7F0' },
    forest: { backgroundColor: '#2446C8', color: '#FAF7F0' },
    sand: { backgroundColor: '#E8D8BC', color: '#28201C' },
    yellow: { backgroundColor: '#E8D8BC', color: '#28201C' },
    paleBlue: { backgroundColor: '#A9D5E8', color: '#28201C' },
    mutedBlue: { backgroundColor: '#D9E2FA', color: '#28201C' },
    mint: { backgroundColor: '#D9E2FA', color: '#28201C' },
    mutedTerracotta: { backgroundColor: '#F0C5B7', color: '#28201C' },
    ink: { backgroundColor: '#28201C', color: '#FAF7F0' },
    cream: { backgroundColor: '#FAF7F0', color: '#28201C' },
    neutral: { backgroundColor: '#D8D1C7', color: '#28201C' },
  };
  const sizes = {
    xs: { padding: '2px 6px', fontSize: '10px' },
    sm: { padding: '3px 8px', fontSize: '11px' },
    md: { padding: '5px 11px', fontSize: '12px' },
  };
  return (
    <span className={`eb-badge ${className}`} style={{ ...colors[resolved] || colors.sand, ...sizes[size] || sizes.sm }}>
      {children}
    </span>
  );
}

export function Modal({ isOpen, open, onClose, title, children, maxWidth = '540px', headerColor = '#28201C' }) {
  const visible = Boolean(isOpen ?? open);
  useEffect(() => {
    const handleEsc = (e) => {
      if (e.key === 'Escape') onClose();
    };
    if (visible) window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [visible, onClose]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: EASE_EDITORIAL }}
          className="eb-modal-backdrop"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 6 }}
            transition={{ duration: 0.18, ease: EASE_EDITORIAL }}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="eb-card ledger-surface w-full"
            style={{
              maxWidth,
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '6px 6px 0 #28201C',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between px-5 py-3.5 border-b-2 border-[var(--rs-ink)]"
              style={{ backgroundColor: headerColor, color: '#FAF7F0' }}
            >
              <div>
                <div className="editorial-kicker opacity-75">CHAMBER DIALOG</div>
                <h2 className="font-display text-lg font-bold text-[#FAF7F0] mt-0.5">{title}</h2>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={onClose}
                className="w-8 h-8 border-2 border-[#FAF7F0] bg-[#FAF7F0] text-[#28201C] flex items-center justify-center cursor-pointer hover:bg-[#D65B3E] hover:text-[#FAF7F0] transition-colors"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function ConfirmDialog({ isOpen, onClose, onConfirm, title, message, confirmText = 'Confirm', isDanger = true }) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={title} maxWidth="430px" headerColor={isDanger ? '#D65B3E' : '#2446C8'}>
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-3 p-3.5 border-2 border-[var(--rs-ink)] bg-[var(--rs-muted-terracotta)]">
          <AlertTriangle size={20} className="shrink-0 mt-0.5 text-[var(--rs-ink)]" />
          <p className="text-sm font-medium text-[var(--rs-ink)] leading-relaxed m-0">{message}</p>
        </div>
        <div className="flex justify-end gap-2.5 pt-2 border-t border-[var(--rs-warm-grey)]">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={isDanger ? 'danger' : 'ultramarine'} onClick={() => { onConfirm(); onClose(); }}>
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function SkeletonCard({ height = '140px' }) {
  return (
    <div className="eb-card p-4" style={{ minHeight: height }}>
      <div className="eb-skeleton w-2/5 h-3.5 mb-3" />
      <div className="eb-skeleton w-3/4 h-7 mb-2.5" />
      <div className="eb-skeleton w-3/5 h-3.5" />
    </div>
  );
}

export function ErrorBanner({ error, onRetry }) {
  if (!error) return null;
  const message = typeof error === 'string' ? error : error.message || 'An unexpected error occurred.';
  return (
    <div
      role="alert"
      className="eb-card mb-4 p-3.5 flex flex-wrap items-center justify-between gap-3"
      style={{ backgroundColor: '#F0C5B7' }}
    >
      <div className="flex items-center gap-2.5 font-semibold text-sm text-[var(--rs-ink)]">
        <AlertTriangle size={18} />
        <span>{message}</span>
      </div>
      {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Retry</Button>}
    </div>
  );
}

export function EmptyState({ icon, title, subtitle, description, action }) {
  const bodyText = subtitle || description;
  return (
    <div className="eb-card bg-paper-grain text-center px-6 py-10">
      {icon && (
        <div className="inline-flex items-center justify-center p-3 border-2 border-[var(--rs-ink)] bg-[var(--rs-sand)] shadow-[3px_3px_0_#28201C] mb-4">
          {icon}
        </div>
      )}
      <h3 className="font-display text-lg font-bold text-[var(--rs-ink)] mb-1.5">{title}</h3>
      <p className="text-sm text-[var(--text-muted)] max-w-md mx-auto mb-5 leading-relaxed">{bodyText}</p>
      {action && <div>{action}</div>}
    </div>
  );
}
