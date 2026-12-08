import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatCurrency, formatNumber, formatPercent, cn } from '@/lib/utils';
import { Search, RefreshCw } from 'lucide-react';
import { SortHeader, plClass, plBg, type SortField } from './shared';
import type { Position, Currency } from '@/types';

interface Totals {
  shares: number;
  marketValue: number;
  totalCost: number;
  unrealizedPl: number;
  dayChange: number;
}

interface HoldingsSectionProps {
  sectionRef: React.RefObject<HTMLDivElement>;
  posLoading: boolean;
  isMobile: boolean;
  searchQuery: string;
  setSearchQuery: (v: string) => void;
  includeClosed: boolean;
  setIncludeClosed: (v: boolean) => void;
  sortedPositions: Position[];
  filteredPositions: Position[];
  totals: Totals;
  totalMarketValue: number;
  sortField: SortField;
  onSort: (field: SortField) => void;
  getPosCurrency: (p: { currency?: Currency; account_id: number }) => Currency;
  toDisplay: (amount: number, sourceCurrency: Currency) => number;
  displayCurrency: Currency;
}

export default function HoldingsSection({
  sectionRef,
  posLoading,
  isMobile,
  searchQuery,
  setSearchQuery,
  includeClosed,
  setIncludeClosed,
  sortedPositions,
  filteredPositions,
  totals,
  totalMarketValue,
  sortField,
  onSort,
  getPosCurrency,
  toDisplay,
  displayCurrency,
}: HoldingsSectionProps) {
  return (
    <section ref={sectionRef} className="pt-8 space-y-4 scroll-mt-[calc(var(--topbar-height)+var(--subnav-height))]">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">보유종목</h2>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="종목 검색..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 h-8 w-44 text-sm"
            />
          </div>
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="rounded border-border"
            />
            매도 종목 포함
          </label>
        </div>
      </div>

      <Card>
        <CardContent className="p-0">
          {posLoading ? (
            <div className="flex items-center justify-center h-40 text-muted-foreground">
              <RefreshCw className="h-5 w-5 animate-spin mr-2" /> 로딩 중...
            </div>
          ) : isMobile ? (
            /* ---- Mobile Card List ---- */
            <div className="divide-y divide-border">
              {sortedPositions.map((p) => {
                const posCur = getPosCurrency(p);
                const mvDisp = toDisplay(p.market_value_usd ?? 0, posCur);
                const urplDisp = toDisplay(p.unrealized_pl_usd ?? 0, posCur);
                const weight = totalMarketValue > 0 ? (mvDisp / totalMarketValue) * 100 : 0;
                return (
                  <div key={`${p.account_id}-${p.ticker}`} className={cn("p-4 space-y-2", posCur === 'KRW' && 'bg-amber-500/5')}>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <span className="font-bold text-sm" title={posCur === 'KRW' && p.longName ? p.longName : undefined}>{p.ticker}</span>
                        {posCur === 'KRW' && <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 select-none">KR</span>}
                      </span>
                      <span className={cn('font-numeric text-sm font-semibold', plClass(urplDisp))}>
                        {formatCurrency(urplDisp, displayCurrency)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs text-muted-foreground">
                      <div>
                        <span className="block">수량</span>
                        <span className="font-numeric text-foreground">{formatNumber(p.shares, p.shares % 1 === 0 ? 0 : 4)}</span>
                      </div>
                      <div>
                        <span className="block">평균단가</span>
                        <span className="font-numeric text-foreground">{formatCurrency(p.avg_cost_usd, posCur)}</span>
                      </div>
                      <div>
                        <span className="block">현재가</span>
                        <span className="font-numeric text-foreground">{formatCurrency(p.market_price_usd, posCur)}</span>
                      </div>
                      <div>
                        <span className="block">평가금액</span>
                        <span className="font-numeric text-foreground">{formatCurrency(mvDisp, displayCurrency)}</span>
                      </div>
                      <div>
                        <span className="block">비중</span>
                        <span className="font-numeric text-foreground">{weight.toFixed(1)}%</span>
                      </div>
                      <div>
                        <span className="block">수익률</span>
                        <span className={cn('font-numeric', plClass(p.unrealized_pl_percent))}>
                          {formatPercent(p.unrealized_pl_percent)}
                        </span>
                      </div>
                      <div>
                        <span className="block">전일대비</span>
                        <span className={cn('font-numeric', plClass(p.day_change_pl_percent))}>
                          {p.day_change_pl_percent != null ? formatPercent(p.day_change_pl_percent) : '-'}
                        </span>
                        <ExtSession p={p} />
                      </div>
                    </div>
                  </div>
                );
              })}
              {sortedPositions.length === 0 && (
                <div className="p-8 text-center text-muted-foreground text-sm">보유종목이 없습니다</div>
              )}
            </div>
          ) : (
            /* ---- Desktop Table ---- */
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortHeader field="ticker" sortField={sortField} onSort={onSort}>종목</SortHeader>
                    <SortHeader field="shares" sortField={sortField} onSort={onSort}>수량</SortHeader>
                    <SortHeader field="avg_cost_usd" sortField={sortField} onSort={onSort}>평균단가</SortHeader>
                    <SortHeader field="market_price_usd" sortField={sortField} onSort={onSort}>현재가</SortHeader>
                    <SortHeader field="market_value_usd" sortField={sortField} onSort={onSort}>평가금액</SortHeader>
                    <SortHeader field="weight" sortField={sortField} onSort={onSort}>비중</SortHeader>
                    <SortHeader field="unrealized_pl_usd" sortField={sortField} onSort={onSort}>미실현 손익</SortHeader>
                    <SortHeader field="unrealized_pl_percent" sortField={sortField} onSort={onSort}>수익률</SortHeader>
                    <SortHeader field="day_change_pl_usd" sortField={sortField} onSort={onSort}>일간변동</SortHeader>
                    <SortHeader field="day_change_pl_percent" sortField={sortField} onSort={onSort}>전일대비</SortHeader>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {sortedPositions.map((p) => {
                    const posCur = getPosCurrency(p);
                    const mvDisp = toDisplay(p.market_value_usd ?? 0, posCur);
                    const urplDisp = toDisplay(p.unrealized_pl_usd ?? 0, posCur);
                    const dayDisp = toDisplay(p.day_change_pl_usd ?? 0, posCur);
                    const weight = totalMarketValue > 0 ? (mvDisp / totalMarketValue) * 100 : 0;
                    return (
                      <TableRow
                        key={`${p.account_id}-${p.ticker}`}
                        className={cn(
                          'group relative transition-colors',
                          p.is_closed && 'opacity-50',
                          posCur === 'KRW' && 'bg-amber-500/5',
                        )}
                      >
                        <TableCell className="font-bold relative">
                          <span className={cn('absolute left-0 top-0 bottom-0 w-0.5 rounded-r transition-colors', posCur === 'KRW' ? 'bg-amber-500/0 group-hover:bg-amber-500' : 'bg-primary/0 group-hover:bg-primary')} />
                          <span className="flex items-center gap-1" title={posCur === 'KRW' && p.longName ? p.longName : undefined}>
                            {p.ticker}
                            {posCur === 'KRW' && <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 select-none">KR</span>}
                          </span>
                        </TableCell>
                        <TableCell className="font-numeric text-right">{formatNumber(p.shares, p.shares % 1 === 0 ? 0 : 4)}</TableCell>
                        <TableCell className="font-numeric text-right">{formatCurrency(p.avg_cost_usd, posCur)}</TableCell>
                        <TableCell className="font-numeric text-right">{formatCurrency(p.market_price_usd, posCur)}</TableCell>
                        <TableCell className="font-numeric text-right">{formatCurrency(mvDisp, displayCurrency)}</TableCell>
                        <TableCell className="font-numeric text-right">{weight.toFixed(1)}%</TableCell>
                        <TableCell className={cn('font-numeric text-right', plClass(urplDisp), plBg(urplDisp))}>
                          {formatCurrency(urplDisp, displayCurrency)}
                        </TableCell>
                        <TableCell className={cn('font-numeric text-right', plClass(p.unrealized_pl_percent))}>
                          {formatPercent(p.unrealized_pl_percent)}
                        </TableCell>
                        <TableCell className={cn('font-numeric text-right', plClass(dayDisp), plBg(dayDisp))}>
                          {formatCurrency(dayDisp, displayCurrency)}
                        </TableCell>
                        <TableCell className={cn('font-numeric text-right', plClass(p.day_change_pl_percent))}>
                          {p.day_change_pl_percent != null ? formatPercent(p.day_change_pl_percent) : '-'}
                          <ExtSession p={p} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  {/* Totals Row */}
                  {sortedPositions.length > 0 && (
                    <TableRow className="border-t-2 border-border font-semibold bg-muted/30">
                      <TableCell>합계 ({filteredPositions.filter((p) => !p.is_closed && p.shares > 0).length}종목)</TableCell>
                      <TableCell />
                      <TableCell />
                      <TableCell />
                      <TableCell className="font-numeric text-right">{formatCurrency(totals.marketValue, displayCurrency)}</TableCell>
                      <TableCell className="font-numeric text-right">100%</TableCell>
                      <TableCell className={cn('font-numeric text-right', plClass(totals.unrealizedPl))}>
                        {formatCurrency(totals.unrealizedPl, displayCurrency)}
                      </TableCell>
                      <TableCell className={cn('font-numeric text-right', plClass(totals.unrealizedPl))}>
                        {totals.totalCost > 0 ? formatPercent((totals.unrealizedPl / totals.totalCost) * 100) : '-'}
                      </TableCell>
                      <TableCell className={cn('font-numeric text-right', plClass(totals.dayChange))}>
                        {formatCurrency(totals.dayChange, displayCurrency)}
                      </TableCell>
                      <TableCell className={cn('font-numeric text-right', plClass(totals.dayChange))}>
                        {totals.marketValue - totals.dayChange > 0 ? formatPercent((totals.dayChange / (totals.marketValue - totals.dayChange)) * 100) : '-'}
                      </TableCell>
                    </TableRow>
                  )}
                  {sortedPositions.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                        보유종목이 없습니다
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}

/** 프리/애프터마켓 시세: 직전 정규장 종가 대비 등락률을 작게 덧붙인다. */
function ExtSession({ p }: { p: Position }) {
  if (!p.ext_session || p.ext_change_percent == null) return null;
  return (
    <span
      className={cn('block text-[10px] leading-tight', plClass(p.ext_change_percent))}
      title={`${p.ext_session === 'PRE' ? '프리마켓' : '애프터마켓'} ${p.ext_price ?? ''} (정규장 종가 대비)`}
    >
      {p.ext_session === 'PRE' ? '프리' : '애프터'} {formatPercent(p.ext_change_percent)}
    </span>
  );
}
