'use client';

import React, { useMemo, useState } from 'react';
import { ArrowUp, ArrowDown } from 'lucide-react';
import { EditorialGridMark } from '../PixelIcons';

/**
 * Ref 05 Inspired Precision Financial Table.
 * Strictly renders on unobstructed white paper (#FFFFFF) without background noise or grain.
 */
export function FinancialTable({
  title,
  subtitle,
  columns = [],
  rows = [],
  rowKey = (row, i) => row.id || i,
  getRowTone,
  onRowClick,
  emptyContent,
  headerActions,
  defaultSort = null,
}) {
  const [sortState, setSortState] = useState(defaultSort);

  const handleSort = (col) => {
    if (!col.sortable) return;
    setSortState((prev) => {
      if (prev && prev.key === col.key) {
        return { key: col.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key: col.key, dir: 'desc' };
    });
  };

  const sortedRows = useMemo(() => {
    if (!sortState || !sortState.key) return rows;
    const col = columns.find((c) => c.key === sortState.key);
    if (!col) return rows;
    const dirFactor = sortState.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const av = col.sortValue ? col.sortValue(a) : a[col.key];
      const bv = col.sortValue ? col.sortValue(b) : b[col.key];
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dirFactor;
      return String(av ?? '').localeCompare(String(bv ?? '')) * dirFactor;
    });
  }, [rows, columns, sortState]);

  const toneStyles = {
    positive: { bg: 'rgba(217, 226, 250, 0.35)', bar: '#2446C8' },
    negative: { bg: 'rgba(240, 197, 183, 0.38)', bar: '#D65B3E' },
    sand: { bg: 'rgba(232, 216, 188, 0.3)', bar: '#28201C' },
    neutral: { bg: '#FFFFFF', bar: 'transparent' },
  };

  return (
    <div className="eb-card ledger-surface overflow-hidden">
      {(title || subtitle || headerActions) && (
        <div className="px-4 sm:px-5 py-4 border-b-2 border-[var(--rs-ink)] flex flex-wrap items-center justify-between gap-3 bg-[#FFFFFF]">
          <div className="flex items-start gap-3">
            <EditorialGridMark size={26} className="shrink-0 mt-0.5" />
            <div>
              {title && (
                <h3 className="font-display text-lg sm:text-xl font-bold tracking-tight text-[var(--rs-ink)]">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
              )}
            </div>
          </div>
          {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}
        </div>
      )}

      {sortedRows.length === 0 ? (
        <div className="p-6 bg-[#FFFFFF]">{emptyContent}</div>
      ) : (
        <div className="overflow-x-auto bg-[#FFFFFF]">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b-2 border-[var(--rs-ink)] bg-[#FAF7F0]">
                {columns.map((col) => {
                  const isSorted = sortState && sortState.key === col.key;
                  const alignRight = col.align === 'right';
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      onClick={() => handleSort(col)}
                      className={`px-3.5 py-2.5 editorial-kicker text-[var(--text-muted)] whitespace-nowrap ${
                        alignRight ? 'text-right' : 'text-left'
                      } ${col.sortable ? 'cursor-pointer select-none hover:text-[var(--rs-ink)]' : ''}`}
                    >
                      <span className={`inline-flex items-center gap-1 ${alignRight ? 'justify-end' : ''}`}>
                        {col.label}
                        {col.sortable && isSorted && (
                          sortState.dir === 'asc'
                            ? <ArrowUp size={12} aria-hidden="true" />
                            : <ArrowDown size={12} aria-hidden="true" />
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--rs-warm-grey)]">
              {sortedRows.map((row, idx) => {
                const toneKey = getRowTone ? getRowTone(row) : 'neutral';
                const tone = toneStyles[toneKey] || toneStyles.neutral;
                return (
                  <tr
                    key={rowKey(row, idx)}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    className={`${onRowClick ? 'cursor-pointer hover:bg-[#FAF7F0]' : ''} transition-colors`}
                    style={{ backgroundColor: tone.bg }}
                  >
                    {columns.map((col, colIdx) => (
                      <td
                        key={col.key}
                        className={`px-3.5 py-3 text-sm align-middle ${
                          col.align === 'right' ? 'text-right font-mono-num' : 'text-left'
                        } ${col.nowrap ? 'whitespace-nowrap' : ''}`}
                        style={
                          colIdx === 0
                            ? { borderLeft: `4px solid ${tone.bar}` }
                            : undefined
                        }
                      >
                        {col.render ? col.render(row, idx) : row[col.key]}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
