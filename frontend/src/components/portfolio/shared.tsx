/**
 * Portfolio 섹션들이 공유하는 타입·상수·헬퍼·프레젠테이션 조각.
 * (Portfolio 갓 컴포넌트를 섹션별 파일로 분리하면서 추출)
 */
import type { ReactNode } from 'react';
import { format, subDays, subMonths, subYears } from 'date-fns';
import { TableHead } from '@/components/ui/table';
import { ArrowUpDown } from 'lucide-react';
import { formatCurrency, formatPercent, cn } from '@/lib/utils';

// ---- Types ----
export type TabId = 'summary' | 'holdings' | 'analysis';
export type ChartRange = '1W' | '1M' | '3M' | '1Y' | 'ALL';
export type SortField =
  | 'ticker' | 'shares' | 'avg_cost_usd' | 'market_price_usd'
  | 'market_value_usd' | 'weight' | 'unrealized_pl_usd'
  | 'unrealized_pl_percent' | 'day_change_pl_usd' | 'day_change_pl_percent';
export type SortDirection = 'asc' | 'desc';

export interface LoadingStatus {
  total: number;
  completed: number;
  failed: number;
  current_ticker: string | null;
  progress_percent: number;
  estimated_remaining_seconds: number;
  start_time: string;
  estimated_completion: string | null;
  batch_quote_error?: string | null;
}

// ---- Constants ----
export const TABS: { id: TabId; label: string }[] = [
  { id: 'summary', label: '요약' },
  { id: 'holdings', label: '보유종목' },
  { id: 'analysis', label: '분석' },
];

export const CHART_RANGES: { id: ChartRange; label: string }[] = [
  { id: '1W', label: '1W' },
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '1Y', label: '1Y' },
  { id: 'ALL', label: 'ALL' },
];

const SECTOR_COLORS: Record<string, string> = {
  'Technology': '#3b82f6', 'Healthcare': '#10b981', 'Financial Services': '#f59e0b',
  'Consumer Cyclical': '#ec4899', 'Communication Services': '#8b5cf6',
  'Industrials': '#06b6d4', 'Consumer Defensive': '#84cc16', 'Energy': '#ef4444',
  'Basic Materials': '#f97316', 'Real Estate': '#6366f1', 'Utilities': '#14b8a6',
  'Broad Market': '#2563eb', 'International Equity': '#0891b2',
  'Emerging Markets': '#d946ef', 'Fixed Income': '#64748b',
  'Commodities': '#ca8a04', 'Alternative': '#78716c',
  'Other ETF': '#a1a1aa', 'Unknown': '#9ca3af',
};

export const DEFAULT_COLORS = [
  '#D4A853', '#3b82f6', '#10b981', '#f59e0b', '#ec4899',
  '#8b5cf6', '#06b6d4', '#84cc16', '#ef4444', '#f97316',
];

export function getSectorColor(sector: string, idx: number): string {
  return SECTOR_COLORS[sector] ?? DEFAULT_COLORS[idx % DEFAULT_COLORS.length];
}

export function rangeStartDate(range: ChartRange): string {
  const today = new Date();
  switch (range) {
    case '1W': return format(subDays(today, 7), 'yyyy-MM-dd');
    case '1M': return format(subMonths(today, 1), 'yyyy-MM-dd');
    case '3M': return format(subMonths(today, 3), 'yyyy-MM-dd');
    case '1Y': return format(subYears(today, 1), 'yyyy-MM-dd');
    case 'ALL': return format(subYears(today, 10), 'yyyy-MM-dd');
  }
}

// ---- P&L color helpers ----
export const plClass = (v: number | null | undefined) =>
  (v ?? 0) >= 0 ? 'text-profit' : 'text-loss';

export const plBg = (v: number | null | undefined) =>
  (v ?? 0) > 0
    ? 'bg-emerald-500/8 dark:bg-emerald-400/8'
    : (v ?? 0) < 0
      ? 'bg-red-500/8 dark:bg-red-400/8'
      : '';

export const accentColor = (v: number | null | undefined) =>
  (v ?? 0) >= 0 ? 'bg-emerald-500' : 'bg-red-500';

export const scoreColor = (score: number) =>
  score >= 80 ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' :
  score >= 60 ? 'text-yellow-400 border-yellow-500/30 bg-yellow-500/10' :
  'text-red-400 border-red-500/30 bg-red-500/10';

// ---- Recharts tooltips ----
export function ChartTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg glass border border-border/40 px-3 py-2 shadow-obsidian text-xs space-y-1">
      <p className="text-muted-foreground">{label}</p>
      <p className="font-numeric font-semibold text-foreground">
        {formatCurrency(payload[0]?.value, 'USD')}
      </p>
    </div>
  );
}

export function PieTooltip({ active, payload }: any) {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div className="rounded-lg glass border border-border/40 px-3 py-2 shadow-obsidian text-xs space-y-0.5">
      <p className="font-semibold">{d.name}</p>
      <p className="font-numeric">{formatCurrency(d.value, 'USD')}</p>
      <p className="font-numeric text-muted-foreground">{formatPercent(d.payload?.percentage)}</p>
    </div>
  );
}

// ---- Sortable table header (모듈 스코프 — 매 렌더 리마운트 방지) ----
export function SortHeader({ field, children, sortField, onSort }: {
  field: SortField;
  children: ReactNode;
  sortField: SortField;
  onSort: (field: SortField) => void;
}) {
  return (
    <TableHead
      className={cn(
        "cursor-pointer select-none hover:text-foreground transition-colors",
        field !== 'ticker' && 'text-right'
      )}
      onClick={() => onSort(field)}
    >
      <span className={cn("inline-flex items-center gap-1", field !== 'ticker' && 'justify-end')}>
        {children}
        <ArrowUpDown className={cn('h-3 w-3', sortField === field ? 'text-primary' : 'text-muted-foreground/50')} />
      </span>
    </TableHead>
  );
}
