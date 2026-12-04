import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  dashboardApi,
  backgroundApi,
  positionsApi,
  marketApi,
  snapshotsApi,
  analysisApi,
} from '@/services/api';
import { QUERY_CONFIG } from '@/constants/queryConfig';
import { useCurrencyConversion } from '@/hooks/useCurrencyConversion';
import { useAccountCurrencyMap } from '@/hooks/useAccountCurrencyMap';
import { Button } from '@/components/ui/button';
import { formatNumber, cn } from '@/lib/utils';
import { useChartTheme } from '@/hooks/useChartTheme';
import { useToast } from '@/hooks/useToast';
import { DisplayCurrencyToggle } from './dashboard/DisplayCurrencyToggle';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { format } from 'date-fns';
import type { DailySnapshot, Currency } from '@/types';
import {
  TABS,
  rangeStartDate,
  type TabId,
  type ChartRange,
  type SortField,
  type SortDirection,
  type LoadingStatus,
} from './portfolio/shared';
import SummarySection from './portfolio/SummarySection';
import HoldingsSection from './portfolio/HoldingsSection';
import AnalysisSection from './portfolio/AnalysisSection';

interface PortfolioProps {
  accountId: number | null;
}

// ---------------------------------------------------------------------------
// Container: 상태·쿼리·파생값·핸들러를 보유하고 섹션 프레젠테이션 컴포넌트로 렌더
// ---------------------------------------------------------------------------

export default function Portfolio({ accountId }: PortfolioProps) {
  const { toast } = useToast();
  const chartTheme = useChartTheme();

  // Display currency toggle
  const { toDisplay, displayCurrency, setDisplayCurrency } = useCurrencyConversion();
  const accountCurrencyMap = useAccountCurrencyMap();

  // Tab & section refs
  const [activeTab, setActiveTab] = useState<TabId>('summary');
  const summaryRef = useRef<HTMLDivElement>(null);
  const holdingsRef = useRef<HTMLDivElement>(null);
  const analysisRef = useRef<HTMLDivElement>(null);

  // Chart range
  const [chartRange, setChartRange] = useState<ChartRange>('3M');

  // Holdings state
  const [searchQuery, setSearchQuery] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);
  const [sortField, setSortField] = useState<SortField>('market_value_usd');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [isMobile, setIsMobile] = useState(false);

  // Loading status
  const [loadingStatus, setLoadingStatus] = useState<LoadingStatus | null>(null);
  const [showProgress, setShowProgress] = useState(false);

  // Mobile detection
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // -------------------------------------------------------------------------
  // Queries
  // -------------------------------------------------------------------------

  const { data: summary, refetch: refetchSummary } = useQuery({
    queryKey: ['dashboard-summary', accountId],
    queryFn: () =>
      dashboardApi
        .getSummary({ account_id: accountId ?? undefined, include_account_summaries: accountId === null })
        .then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: nasdaqData } = useQuery({
    queryKey: ['nasdaq-index'],
    queryFn: () => marketApi.getNasdaqIndex().then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
    retry: 1,
  });

  const { data: positions, isLoading: posLoading } = useQuery({
    queryKey: ['portfolio-positions', accountId, includeClosed],
    queryFn: () =>
      positionsApi
        .getAll({ account_id: accountId ?? undefined, include_closed: includeClosed })
        .then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: snapshots } = useQuery({
    queryKey: ['portfolio-snapshots', accountId, chartRange],
    queryFn: () =>
      snapshotsApi
        .getRange({
          start_date: rangeStartDate(chartRange),
          end_date: format(new Date(), 'yyyy-MM-dd'),
          account_id: accountId ?? undefined,
        })
        .then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: analysis, isLoading: analysisLoading } = useQuery({
    queryKey: ['portfolio-analysis', accountId],
    queryFn: () => analysisApi.getPortfolioAnalysis(accountId ?? undefined).then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: bgStatus } = useQuery({
    queryKey: ['background-loading-status'],
    queryFn: () => backgroundApi.getPriceLoadingStatus().then((r) => r.data),
    staleTime: 2_000,
    // 가격 로딩이 진행 중일 때만 2초로 빠르게 폴링하고, 유휴 상태(completed==total)에선
    // 15초로 낮춰 다음 백그라운드 사이클만 감지한다.
    refetchInterval: (query) => {
      const d = query.state.data as { total?: number; completed?: number } | undefined;
      const loading = !!d && (d.total ?? 0) > 0 && (d.completed ?? 0) < (d.total ?? 0);
      return loading ? 2_000 : 15_000;
    },
  });

  useEffect(() => {
    if (bgStatus) {
      setLoadingStatus(bgStatus);
      setShowProgress(bgStatus.completed < bgStatus.total && bgStatus.total > 0);
    }
  }, [bgStatus]);

  // -------------------------------------------------------------------------
  // Currency helpers
  // -------------------------------------------------------------------------

  const getCurForAccount = useCallback((accId?: number): Currency =>
    accId != null ? (accountCurrencyMap.get(accId) ?? 'USD') : 'USD',
  [accountCurrencyMap]);

  const getPosCurrency = useCallback((p: { currency?: Currency; account_id: number }): Currency =>
    (p.currency as Currency | undefined) ?? getCurForAccount(p.account_id),
  [getCurForAccount]);

  // -------------------------------------------------------------------------
  // Derived data
  // -------------------------------------------------------------------------

  const totalMarketValue = useMemo(() => {
    if (!positions) return 0;
    return positions
      .filter((p) => !p.is_closed && p.shares > 0)
      .reduce((sum, p) => {
        const cur = getPosCurrency(p);
        return sum + toDisplay(p.market_value_usd ?? 0, cur);
      }, 0);
  }, [positions, getPosCurrency, toDisplay]);

  const chartData = useMemo(() => {
    if (!snapshots?.length) return [];
    // Deduplicate by date — pick the summary-level row (ticker is null / undefined)
    const byDate = new Map<string, DailySnapshot>();
    for (const s of snapshots) {
      if (!s.ticker && s.total_market_value_usd != null) {
        byDate.set(s.snapshot_date, s);
      }
    }
    return Array.from(byDate.values())
      .sort((a, b) => a.snapshot_date.localeCompare(b.snapshot_date))
      .map((s) => ({
        date: format(new Date(s.snapshot_date), 'MM/dd'),
        value: s.total_market_value_usd ?? 0,
      }));
  }, [snapshots]);

  // Composition bar data (in displayCurrency)
  const compositionData = useMemo(() => {
    if (!positions) return [];
    return positions
      .filter((p) => !p.is_closed && p.shares > 0 && (p.market_value_usd ?? 0) > 0)
      .map((p) => {
        const cur = getPosCurrency(p);
        const displayValue = toDisplay(p.market_value_usd ?? 0, cur);
        return { ticker: p.ticker, value: displayValue };
      })
      .sort((a, b) => b.value - a.value)
      .map((d) => ({
        ...d,
        weight: totalMarketValue > 0 ? (d.value / totalMarketValue) * 100 : 0,
      }));
  }, [positions, totalMarketValue, getPosCurrency, toDisplay]);

  // Holdings: filter + sort
  const filteredPositions = useMemo(() => {
    if (!positions) return [];
    let list = positions;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((p) => p.ticker.toLowerCase().includes(q));
    }
    return list;
  }, [positions, searchQuery]);

  const sortedPositions = useMemo(() => {
    const list = [...filteredPositions];
    list.sort((a, b) => {
      let va: number | string = 0;
      let vb: number | string = 0;
      if (sortField === 'ticker') {
        va = a.ticker; vb = b.ticker;
        return sortDir === 'asc' ? (va as string).localeCompare(vb as string) : (vb as string).localeCompare(va as string);
      }
      if (sortField === 'weight') {
        va = totalMarketValue > 0 ? ((a.market_value_usd ?? 0) / totalMarketValue) : 0;
        vb = totalMarketValue > 0 ? ((b.market_value_usd ?? 0) / totalMarketValue) : 0;
      } else {
        va = (a as any)[sortField] ?? 0;
        vb = (b as any)[sortField] ?? 0;
      }
      return sortDir === 'asc' ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });
    return list;
  }, [filteredPositions, sortField, sortDir, totalMarketValue]);

  // Totals row (in displayCurrency)
  const totals = useMemo(() => {
    const active = filteredPositions.filter((p) => !p.is_closed && p.shares > 0);
    return {
      shares: active.reduce((s, p) => s + p.shares, 0),
      marketValue: active.reduce((s, p) => {
        const cur = getPosCurrency(p);
        return s + toDisplay(p.market_value_usd ?? 0, cur);
      }, 0),
      totalCost: active.reduce((s, p) => {
        const cur = getPosCurrency(p);
        return s + toDisplay(p.total_cost_usd, cur);
      }, 0),
      unrealizedPl: active.reduce((s, p) => {
        const cur = getPosCurrency(p);
        return s + toDisplay(p.unrealized_pl_usd ?? 0, cur);
      }, 0),
      dayChange: active.reduce((s, p) => {
        const cur = getPosCurrency(p);
        return s + toDisplay(p.day_change_pl_usd ?? 0, cur);
      }, 0),
    };
  }, [filteredPositions, getPosCurrency, toDisplay]);

  // -------------------------------------------------------------------------
  // Handlers
  // -------------------------------------------------------------------------

  const scrollTo = useCallback((tab: TabId) => {
    setActiveTab(tab);
    const ref = tab === 'summary' ? summaryRef : tab === 'holdings' ? holdingsRef : analysisRef;
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSort = useCallback((field: SortField) => {
    setSortDir((prev) => (sortField === field ? (prev === 'asc' ? 'desc' : 'asc') : 'desc'));
    setSortField(field);
  }, [sortField]);

  const handleForceRefresh = useCallback(async () => {
    try {
      await backgroundApi.forceRefresh();
      setTimeout(() => refetchSummary(), 1000);
    } catch {
      toast({ title: '새로고침 실패', description: '새로고침 중 오류가 발생했습니다.', variant: 'destructive' });
    }
  }, [refetchSummary, toast]);

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="space-y-0 pb-12">
      {/* ---- Background loading progress ---- */}
      {showProgress && loadingStatus && (
        <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-muted">
          <div
            className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-500"
            style={{ width: `${loadingStatus.progress_percent}%` }}
          />
        </div>
      )}

      {/* ---- 일괄 시세 API 실패 경고 ---- */}
      {bgStatus?.batch_quote_error && (
        <div className="flex items-center gap-2 p-3 my-2 rounded bg-yellow-500/10 border border-yellow-500/20 text-sm">
          <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0" />
          <span>
            Yahoo 일괄 시세 조회가 실패해 종목별 개별 조회로 대체 중입니다. 가격은 계속 갱신되지만 요청 수가 늘어 차단될 수 있습니다.
            <span className="text-muted-foreground"> ({bgStatus.batch_quote_error})</span>
          </span>
        </div>
      )}

      {/* ---- Sticky sub-nav pills ---- */}
      <div className="sticky top-[var(--topbar-height)] z-30 -mx-1 px-1 py-2 backdrop-blur-xl bg-background/80 border-b border-border/30">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex gap-1 rounded-lg bg-muted/50 p-1 shrink-0">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => scrollTo(tab.id)}
                className={cn(
                  'px-3 py-1.5 rounded-md text-sm font-medium transition-all duration-200',
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
            {summary && (
              <span className="text-xs text-muted-foreground font-numeric hidden lg:inline shrink-0">
                USD/KRW {formatNumber(summary.fx_rate_usd_krw, 0)}
              </span>
            )}
            <DisplayCurrencyToggle value={displayCurrency} onChange={setDisplayCurrency} />
            <Button onClick={handleForceRefresh} variant="outline" size="sm" className="hover-lift shrink-0">
              <RefreshCw className="h-3.5 w-3.5 sm:mr-1.5" />
              <span className="hidden sm:inline">새로고침</span>
            </Button>
          </div>
        </div>
      </div>

      <SummarySection
        sectionRef={summaryRef}
        summary={summary}
        nasdaqData={nasdaqData}
        displayCurrency={displayCurrency}
        toDisplay={toDisplay}
        chartData={chartData}
        chartRange={chartRange}
        setChartRange={setChartRange}
        chartTheme={chartTheme}
        compositionData={compositionData}
        accountId={accountId}
        isMobile={isMobile}
        getCurForAccount={getCurForAccount}
      />

      <HoldingsSection
        sectionRef={holdingsRef}
        posLoading={posLoading}
        isMobile={isMobile}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        includeClosed={includeClosed}
        setIncludeClosed={setIncludeClosed}
        sortedPositions={sortedPositions}
        filteredPositions={filteredPositions}
        totals={totals}
        totalMarketValue={totalMarketValue}
        sortField={sortField}
        onSort={handleSort}
        getPosCurrency={getPosCurrency}
        toDisplay={toDisplay}
        displayCurrency={displayCurrency}
      />

      <AnalysisSection
        sectionRef={analysisRef}
        analysis={analysis}
        analysisLoading={analysisLoading}
      />
    </div>
  );
}
