import { Card, CardContent, CardHeader, CardTitle, GlassCard } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency, formatCurrencyInt, formatPercent, formatNumber, cn } from '@/lib/utils';
import { CurrencyBadge } from '../accounts/CurrencyBadge';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from 'recharts';
import { BarChart2 } from 'lucide-react';
import { plClass, accentColor, ChartTooltip, DEFAULT_COLORS, CHART_RANGES, type ChartRange } from './shared';
import type { DashboardSummary, Currency } from '@/types';

interface SummarySectionProps {
  sectionRef: React.RefObject<HTMLDivElement>;
  summary: DashboardSummary | undefined;
  nasdaqData: { price: number; change: number; change_percent: number } | undefined;
  displayCurrency: Currency;
  toDisplay: (amount: number, sourceCurrency: Currency) => number;
  chartData: { date: string; value: number }[];
  chartRange: ChartRange;
  setChartRange: (r: ChartRange) => void;
  chartTheme: { gold: string; muted: string };
  compositionData: { ticker: string; value: number; weight: number }[];
  accountId: number | null;
  isMobile: boolean;
  getCurForAccount: (accountId?: number) => Currency;
}

export default function SummarySection({
  sectionRef,
  summary,
  nasdaqData,
  displayCurrency,
  toDisplay,
  chartData,
  chartRange,
  setChartRange,
  chartTheme,
  compositionData,
  accountId,
  isMobile,
  getCurForAccount,
}: SummarySectionProps) {
  // KPI: displayCurrency에 따라 _usd / _krw 변형 선택
  const unrealizedPL = displayCurrency === 'KRW'
    ? (summary?.total_unrealized_pl_krw ?? 0)
    : (summary?.total_unrealized_pl_usd ?? 0);
  const realizedPL = displayCurrency === 'KRW'
    ? (summary?.total_realized_pl_krw ?? 0)
    : (summary?.total_realized_pl_usd ?? 0);
  const dayChangePL = displayCurrency === 'KRW'
    ? toDisplay(summary?.day_change_pl_usd ?? 0, 'USD')
    : (summary?.day_change_pl_usd ?? 0);
  const totalPL = displayCurrency === 'KRW'
    ? (summary?.total_pl_krw ?? 0)
    : (summary?.total_pl_usd ?? 0);
  const totalMarketValueDisplay = displayCurrency === 'KRW'
    ? (summary?.total_market_value_krw ?? 0)
    : (summary?.total_market_value_usd ?? 0);

  return (
    <section ref={sectionRef} className="pt-6 space-y-5 scroll-mt-[calc(var(--topbar-height)+var(--subnav-height))]">
      {/* KPI Bento Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {/* NASDAQ */}
        <GlassCard className="p-4 animate-slide-up stagger-1 hover-lift">
          <div className="flex items-start gap-3">
            <div className={cn('w-1 h-full min-h-[48px] rounded-full', nasdaqData && nasdaqData.change >= 0 ? 'bg-emerald-500' : 'bg-red-500')} />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground mb-1">NASDAQ</p>
              <p className="text-lg font-bold font-numeric truncate">
                {nasdaqData ? formatNumber(nasdaqData.price, 0) : '--'}
              </p>
              {nasdaqData && (
                <p className={cn('text-xs font-numeric', plClass(nasdaqData.change))}>
                  {formatPercent(nasdaqData.change_percent)}
                </p>
              )}
            </div>
          </div>
        </GlassCard>

        {/* Total Market Value */}
        <GlassCard className="p-4 animate-slide-up stagger-2 hover-lift">
          <div className="flex items-start gap-3">
            <div className="w-1 h-full min-h-[48px] rounded-full bg-amber-500" />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground mb-1">총 평가금액</p>
              <p className="text-lg font-bold font-numeric truncate">
                {summary ? formatCurrencyInt(totalMarketValueDisplay, displayCurrency) : '--'}
              </p>
              <p className="text-xs text-muted-foreground font-numeric truncate">
                {summary && displayCurrency === 'USD'
                  ? formatCurrencyInt(summary.total_market_value_krw, 'KRW')
                  : summary
                  ? formatCurrencyInt(summary.total_market_value_usd, 'USD')
                  : ''}
              </p>
            </div>
          </div>
        </GlassCard>

        {/* Unrealized P&L */}
        <GlassCard className="p-4 animate-slide-up stagger-3 hover-lift">
          <div className="flex items-start gap-3">
            <div className={cn('w-1 h-full min-h-[48px] rounded-full', accentColor(unrealizedPL))} />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground mb-1">미실현 손익</p>
              <p className={cn('text-lg font-bold font-numeric truncate', plClass(unrealizedPL))}>
                {summary ? formatCurrencyInt(unrealizedPL, displayCurrency) : '--'}
              </p>
              <p className={cn('text-xs font-numeric', plClass(summary?.total_unrealized_pl_percent))}>
                {summary ? formatPercent(summary.total_unrealized_pl_percent) : ''}
              </p>
            </div>
          </div>
        </GlassCard>

        {/* Total P&L */}
        <GlassCard className="p-4 animate-slide-up stagger-4 hover-lift">
          <div className="flex items-start gap-3">
            <div className={cn('w-1 h-full min-h-[48px] rounded-full', accentColor(totalPL))} />
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground mb-1">총 손익</p>
              <p className={cn('text-lg font-bold font-numeric truncate', plClass(totalPL))}>
                {summary ? formatCurrencyInt(totalPL, displayCurrency) : '--'}
              </p>
              <p className="text-xs text-muted-foreground font-numeric truncate">
                실현 {formatCurrencyInt(realizedPL, displayCurrency)} | 일간 {formatCurrencyInt(dayChangePL, displayCurrency)}
              </p>
            </div>
          </div>
        </GlassCard>
      </div>

      {/* Portfolio Value Chart */}
      <Card className="animate-slide-up stagger-5">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2">
            <BarChart2 className="h-4 w-4 text-primary" />
            포트폴리오 가치 추이
          </CardTitle>
          <div className="flex gap-1 rounded-lg bg-muted/50 p-0.5">
            {CHART_RANGES.map((r) => (
              <button
                key={r.id}
                onClick={() => setChartRange(r.id)}
                className={cn(
                  'px-2.5 py-1 rounded-md text-xs font-medium transition-all',
                  chartRange === r.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {r.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={chartData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={chartTheme.gold} stopOpacity={0.3} />
                    <stop offset="100%" stopColor={chartTheme.gold} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <XAxis
                  dataKey="date"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: chartTheme.muted }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: chartTheme.muted }}
                  tickFormatter={(v) => `$${(v / 1000).toFixed(0)}k`}
                  width={55}
                  domain={[(dataMin: number) => Math.floor(dataMin * 0.97), (dataMax: number) => Math.ceil(dataMax * 1.03)]}
                />
                <RechartsTooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="value"
                  stroke={chartTheme.gold}
                  strokeWidth={2}
                  fill="url(#goldGradient)"
                  animationDuration={800}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex items-center justify-center h-[280px] text-muted-foreground text-sm">
              스냅샷 데이터가 없습니다
            </div>
          )}
        </CardContent>
      </Card>

      {/* Composition Bar */}
      {compositionData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">포트폴리오 구성</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex h-6 rounded-lg overflow-hidden">
              {compositionData.map((d, i) => (
                <div
                  key={d.ticker}
                  className="relative group transition-all hover:brightness-110"
                  style={{
                    width: `${d.weight}%`,
                    backgroundColor: DEFAULT_COLORS[i % DEFAULT_COLORS.length],
                    minWidth: d.weight > 2 ? undefined : '2px',
                  }}
                >
                  {d.weight > 6 && (
                    <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white/90">
                      {d.ticker}
                    </span>
                  )}
                  <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 hidden group-hover:block z-10">
                    <div className="glass rounded px-2 py-1 text-[10px] whitespace-nowrap border border-border/40 shadow-obsidian">
                      {d.ticker} {formatPercent(d.weight)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3">
              {compositionData.slice(0, 10).map((d, i) => (
                <div key={d.ticker} className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: DEFAULT_COLORS[i % DEFAULT_COLORS.length] }} />
                  <span className="font-medium text-foreground">{d.ticker}</span>
                  <span className="font-numeric">{d.weight.toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Account Summary Table (when no specific account selected) */}
      {accountId === null && summary?.accounts_summary && summary.accounts_summary.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">계정별 요약</CardTitle>
          </CardHeader>
          <CardContent className={isMobile ? 'p-0' : 'overflow-x-auto'}>
            {isMobile ? (
              /* ---- Mobile Card List ---- */
              <div className="divide-y divide-border">
                {summary.accounts_summary.map((acc) => {
                  const accCur = getCurForAccount(acc.account_id);
                  const mvDisplay = displayCurrency === 'KRW' ? acc.total_market_value_krw : acc.total_market_value_usd;
                  const urplDisplay = displayCurrency === 'KRW' ? acc.total_unrealized_pl_krw : acc.total_unrealized_pl_usd;
                  const rplDisplay = displayCurrency === 'KRW' ? acc.total_realized_pl_krw : acc.total_realized_pl_usd;
                  return (
                    <div key={acc.account_id} className="p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 font-semibold text-sm">
                          {acc.account_name}
                          <CurrencyBadge currency={accCur} />
                        </span>
                        <span className="text-xs text-muted-foreground">종목 {acc.active_positions_count}개</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                        <div>
                          <span className="block">평가금액</span>
                          <span className="font-numeric text-foreground">{formatCurrency(mvDisplay, displayCurrency)}</span>
                        </div>
                        <div>
                          <span className="block">미실현 손익</span>
                          <span className={cn('font-numeric', plClass(urplDisplay))}>{formatCurrency(urplDisplay, displayCurrency)}</span>
                        </div>
                        <div>
                          <span className="block">실현 손익</span>
                          <span className={cn('font-numeric', plClass(rplDisplay))}>{formatCurrency(rplDisplay, displayCurrency)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ---- Desktop Table ---- */
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>계정</TableHead>
                    <TableHead className="text-right">평가금액</TableHead>
                    <TableHead className="text-right">미실현 손익</TableHead>
                    <TableHead className="text-right">실현 손익</TableHead>
                    <TableHead className="text-right">종목 수</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.accounts_summary.map((acc) => {
                    const accCur = getCurForAccount(acc.account_id);
                    const mvDisplay = displayCurrency === 'KRW' ? acc.total_market_value_krw : acc.total_market_value_usd;
                    const urplDisplay = displayCurrency === 'KRW' ? acc.total_unrealized_pl_krw : acc.total_unrealized_pl_usd;
                    const rplDisplay = displayCurrency === 'KRW' ? acc.total_realized_pl_krw : acc.total_realized_pl_usd;
                    return (
                      <TableRow key={acc.account_id}>
                        <TableCell className="font-medium">
                          <span className="flex items-center gap-1.5">
                            {acc.account_name}
                            <CurrencyBadge currency={accCur} />
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-numeric">{formatCurrency(mvDisplay, displayCurrency)}</TableCell>
                        <TableCell className={cn('text-right font-numeric', plClass(urplDisplay))}>
                          {formatCurrency(urplDisplay, displayCurrency)}
                        </TableCell>
                        <TableCell className={cn('text-right font-numeric', plClass(rplDisplay))}>
                          {formatCurrency(rplDisplay, displayCurrency)}
                        </TableCell>
                        <TableCell className="text-right font-numeric">{acc.active_positions_count}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}
    </section>
  );
}
