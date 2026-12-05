'use client';

import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useRoomSync } from '../../lib/context.jsx';
import { fetchApi } from '../../lib/api.js';
import { formatINR } from '@roomsync/shared';
import {
  ModuleMasthead,
  EditorialMetricBand,
  BentoCard,
  Badge,
  SkeletonCard,
  ErrorBanner,
  EmptyState,
} from '../ui/Primitives.jsx';
import { FinancialTable } from '../ui/DataTable.jsx';
import { BarChart2 } from 'lucide-react';

const EDITORIAL_PALETTE = ['#2446C8', '#D65B3E', '#28201C', '#A9D5E8', '#E8D8BC', '#6B5C54'];

export function AnalyticsView() {
  const { currentHousehold } = useRoomSync();
  const hid = currentHousehold?.id;

  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics', hid],
    queryFn: () => fetchApi('/api/analytics', { householdId: hid }),
    enabled: Boolean(hid),
  });

  const weeklyChart = useMemo(() => {
    return (data?.weeklyBreakdown || []).map((w) => ({
      label: w.label,
      amount: Math.round((w.amountPaise || 0) / 100),
      count: w.count || 0,
    }));
  }, [data]);

  const categoryChart = useMemo(() => {
    const raw = data?.categoryBreakdown || {};
    return Object.entries(raw)
      .map(([name, paise]) => ({
        name: name.toUpperCase(),
        value: Math.round(paise / 100),
        paise,
      }))
      .sort((a, b) => b.paise - a.paise);
  }, [data]);

  const memberBars = useMemo(() => {
    return (data?.memberContributions || []).map((m) => ({
      name: m.fullName.split(' ')[0],
      fullName: m.fullName,
      paid: Math.round((m.paidPaise || 0) / 100),
      share: Math.round((m.sharePaise || 0) / 100),
      paidPaise: m.paidPaise || 0,
      sharePaise: m.sharePaise || 0,
      netPaise: m.netPaise || 0,
    }));
  }, [data]);

  if (isLoading) {
    return (
      <div className="bento-grid">
        <div className="bento-span-12"><SkeletonCard height="140px" /></div>
        <div className="bento-span-8"><SkeletonCard height="290px" /></div>
        <div className="bento-span-4"><SkeletonCard height="290px" /></div>
      </div>
    );
  }

  const totalSpent = data?.totalSpentPaise || 0;
  const settledTotal = data?.settlementSummary?.totalSettledPaise || 0;
  const pendingSettlement = data?.settlementSummary?.pendingTotalPaise || 0;
  const budgetPct = data?.budgetPaise ? Math.min(100, Math.round((totalSpent / data.budgetPaise) * 100)) : 0;

  return (
    <div className="flex flex-col">
      <ModuleMasthead
        indexCode="08"
        kicker="TELEMETRY & VARIANCE"
        title="Financial Analytics"
        subtitle="Spending velocity, category composition, and contribution equity variance across the household."
        accent="ultramarine"
      />

      <ErrorBanner error={error} />

      <EditorialMetricBand
        title="FISCAL TELEMETRY"
        indexCode="08"
        footnote={`BENCHMARK UTILIZATION: ${budgetPct}% OF HOUSEHOLD MONTHLY TARGET`}
        items={[
          {
            label: 'CUMULATIVE SPEND',
            value: formatINR(totalSpent),
            caption: `${data?.expenseCount || 0} expenses logged`,
            badge: 'GROSS',
            tone: 'ink',
          },
          {
            label: 'TOTAL CLEARED',
            value: formatINR(settledTotal),
            caption: `${data?.settlementSummary?.settlementCount || 0} completed settlements`,
            badge: 'SETTLED',
            tone: 'ultramarine',
          },
          {
            label: 'OPEN DEBT GRAPH',
            value: formatINR(pendingSettlement),
            caption: 'Remaining net imbalance',
            badge: pendingSettlement > 0 ? 'OPEN' : 'ZERO',
            tone: pendingSettlement > 0 ? 'terracotta' : 'ultramarine',
          },
          {
            label: 'PAID BILL CYCLES',
            value: formatINR(data?.billHistory?.totalPaidPaise || 0),
            caption: `${data?.billHistory?.paidCount || 0} completed bill receipts`,
            badge: 'BILLS',
            tone: 'ink',
          },
        ]}
      />

      <div className="bento-grid">
        {/* Weekly Spend Trajectory Area Chart (8 cols) */}
        <BentoCard
          span={8}
          variant="white"
          kicker="8-WEEK TRAJECTORY"
          title="Weekly Expense Velocity (INR)"
          indexLabel="TREND"
        >
          {weeklyChart.length === 0 ? (
            <EmptyState
              icon={<BarChart2 size={28} />}
              title="No trend data yet"
              subtitle="Record expenses to plot weekly household velocity."
            />
          ) : (
            <div style={{ width: '100%', height: 270, minWidth: 200 }}>
              <ResponsiveContainer width="100%" height={270}>
                <AreaChart data={weeklyChart} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="#D8D1C7" strokeDasharray="3 3" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#28201C', fontFamily: 'IBM Plex Mono' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#28201C', fontFamily: 'IBM Plex Mono' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FAF7F0',
                      border: '2px solid #28201C',
                      borderRadius: '2px',
                      boxShadow: '3px 3px 0 #28201C',
                      fontFamily: 'IBM Plex Mono',
                      fontSize: '12px',
                    }}
                    formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Spent']}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    stroke="#2446C8"
                    strokeWidth={2.5}
                    fill="#A9D5E8"
                    fillOpacity={0.75}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </BentoCard>

        {/* Category Mix Donut (4 cols) */}
        <BentoCard
          span={4}
          variant="paper"
          kicker="CATEGORY MIX"
          title="Allocation Share"
          indexLabel="MIX"
        >
          {categoryChart.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No categorized spend recorded.</p>
          ) : (
            <div className="flex flex-col gap-3">
              <div style={{ width: '100%', height: 190, minWidth: 180 }}>
                <ResponsiveContainer width="100%" height={190}>
                  <PieChart>
                    <Pie
                      data={categoryChart}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={76}
                      stroke="#28201C"
                      strokeWidth={2}
                      isAnimationActive={false}
                    >
                      {categoryChart.map((entry, idx) => (
                        <Cell key={entry.name} fill={EDITORIAL_PALETTE[idx % EDITORIAL_PALETTE.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FAF7F0',
                        border: '2px solid #28201C',
                        fontFamily: 'IBM Plex Mono',
                        fontSize: '12px',
                      }}
                      formatter={(val) => [`₹${Number(val).toLocaleString('en-IN')}`, 'Total']}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-col gap-1.5">
                {categoryChart.slice(0, 5).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-mono-num font-bold">
                      <span
                        className="w-2.5 h-2.5 border border-[var(--rs-ink)] inline-block"
                        style={{ backgroundColor: EDITORIAL_PALETTE[idx % EDITORIAL_PALETTE.length] }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono-num font-bold">{formatINR(item.paise)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </BentoCard>

        {/* Member Contribution vs Share BarChart (7 cols) */}
        <BentoCard
          span={7}
          variant="white"
          kicker="CONTRIBUTIONS"
          title="Paid vs Fair Share Comparison"
          indexLabel="BAR"
        >
          <div style={{ width: '100%', height: 250, minWidth: 200 }}>
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={memberBars} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#D8D1C7" strokeDasharray="3 3" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#28201C', fontFamily: 'IBM Plex Mono' }} />
                <YAxis tick={{ fontSize: 11, fill: '#28201C', fontFamily: 'IBM Plex Mono' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#FAF7F0',
                    border: '2px solid #28201C',
                    fontFamily: 'IBM Plex Mono',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="paid" name="Paid (INR)" fill="#2446C8" stroke="#28201C" strokeWidth={1.5} isAnimationActive={false} />
                <Bar dataKey="share" name="Share (INR)" fill="#D65B3E" stroke="#28201C" strokeWidth={1.5} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </BentoCard>

        {/* Ref 05 Equity Variance Table (5 cols) */}
        <div className="bento-span-5">
          <FinancialTable
            title="Member Variance Matrix"
            subtitle="Paid minus share equity delta"
            rows={memberBars}
            getRowTone={(row) => (row.netPaise >= 0 ? 'positive' : 'negative')}
            columns={[
              {
                key: 'fullName',
                label: 'MEMBER',
                render: (row) => <span className="font-bold text-sm">{row.fullName}</span>,
              },
              {
                key: 'paidPaise',
                label: 'PAID',
                align: 'right',
                render: (row) => <span className="font-mono-num text-xs">{formatINR(row.paidPaise)}</span>,
              },
              {
                key: 'netPaise',
                label: 'DELTA',
                align: 'right',
                render: (row) => (
                  <Badge color={row.netPaise >= 0 ? 'mutedBlue' : 'mutedTerracotta'} size="xs">
                    {row.netPaise > 0 ? '+' : ''}{formatINR(row.netPaise)}
                  </Badge>
                ),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
