import { useState, useMemo, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cashApi, dividendsApi, accountsApi, tradesApi } from '@/services/api';
import { useCurrencyConversion } from '@/hooks/useCurrencyConversion';
import { useAccountCurrencyMap } from '@/hooks/useAccountCurrencyMap';
import { QUERY_CONFIG } from '@/constants/queryConfig';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/lib/utils';
import { DisplayCurrencyToggle } from '@/components/dashboard/DisplayCurrencyToggle';
import { useToast } from '@/hooks/useToast';
import { useInvalidateQueries } from '@/hooks/useInvalidateQueries';
import { useMutationWithToast } from '@/hooks/useMutationWithToast';
import { useChartTheme } from '@/hooks/useChartTheme';
import { Plus, Download, Loader2, Calendar, Eye, X } from 'lucide-react';
import type { Cash, DividendPreviewItem, Currency } from '@/types';
import CashFlowKpis from './cashflow/CashFlowKpis';
import CashFlowTimeline from './cashflow/CashFlowTimeline';
import MonthlyCashFlowChart from './cashflow/MonthlyCashFlowChart';
import { getMonthKey, type FilterTab, type UnifiedTimelineItem, type MonthlyChartData } from './cashflow/shared';

interface CashFlowProps {
  accountId: number | null;
}

export default function CashFlow({ accountId }: CashFlowProps) {
  const { toast } = useToast();
  const invalidate = useInvalidateQueries();
  const chartTheme = useChartTheme();
  const { toDisplay, displayCurrency, setDisplayCurrency } = useCurrencyConversion();
  const accountCurrencyMap = useAccountCurrencyMap();

  // --- State ---
  const [activeFilter, setActiveFilter] = useState<FilterTab>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 20;

  // Cash form
  const [showCashForm, setShowCashForm] = useState(false);
  const [cashForm, setCashForm] = useState({
    account_id: accountId || '' as string | number,
    amount_usd: '',
    transaction_type: 'DEPOSIT' as 'DEPOSIT' | 'WITHDRAW',
    transaction_date: new Date().toISOString().split('T')[0],
    note: '',
  });

  // Dividend import
  const [showDividendImport, setShowDividendImport] = useState(false);
  const [yearImportData, setYearImportData] = useState({
    account_id: accountId || '' as string | number,
    year: new Date().getFullYear(),
    tickers: [] as string[],
  });
  const [yearPreviewData, setYearPreviewData] = useState<DividendPreviewItem[] | null>(null);
  const [yearPreviewLoading, setYearPreviewLoading] = useState(false);

  // Ticker list for dividend import
  const [importTickers, setImportTickers] = useState<string[]>([]);
  const [importTickerLoading, setImportTickerLoading] = useState(false);

  useEffect(() => {
    const aid = yearImportData.account_id;
    if (aid) {
      const parsedId = parseInt(aid as string, 10);
      if (!Number.isNaN(parsedId)) {
        setImportTickerLoading(true);
        tradesApi.getTickers(parsedId)
          .then((res) => {
            setImportTickers(res.data);
            setYearImportData((prev) => ({ ...prev, tickers: res.data }));
          })
          .catch(() => {
            setImportTickers([]);
            setYearImportData((prev) => ({ ...prev, tickers: [] }));
          })
          .finally(() => setImportTickerLoading(false));
      }
    } else {
      setImportTickers([]);
      setYearImportData((prev) => ({ ...prev, tickers: [] }));
    }
  }, [yearImportData.account_id]);

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [activeFilter]);

  // --- Queries ---
  const { data: accounts } = useQuery({
    queryKey: ['accounts', 'active'],
    queryFn: () => accountsApi.getAll(true).then((r) => r.data),
  });

  const getAccountCurrency = (id?: number): Currency =>
    id != null ? (accountCurrencyMap.get(id) ?? 'USD') : 'USD';

  const { data: cashSummary } = useQuery({
    queryKey: ['cash-summary', accountId],
    queryFn: () => cashApi.getSummary(accountId || undefined).then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: dividendSummary } = useQuery({
    queryKey: ['dividend-summary', accountId],
    queryFn: () => dividendsApi.getSummary(accountId || undefined).then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: cashTransactions } = useQuery({
    queryKey: ['cash-transactions', accountId],
    queryFn: () => cashApi.getAll({ account_id: accountId || undefined }).then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  const { data: dividends } = useQuery({
    queryKey: ['dividends', accountId],
    queryFn: () => dividendsApi.getAll({ account_id: accountId || undefined }).then((r) => r.data),
    ...QUERY_CONFIG.MEDIUM,
  });

  // --- Derived: Unified Timeline ---
  const unifiedItems = useMemo<UnifiedTimelineItem[]>(() => {
    const items: UnifiedTimelineItem[] = [];

    if (cashTransactions) {
      for (const c of cashTransactions) {
        // Dividend 레코드와 연결된 Cash는 건너뜀 — Dividend 레코드가 상세 정보와 함께 표시됨
        if (c.related_dividend_id != null) continue;
        items.push({
          id: `cash-${c.id}`,
          date: c.transaction_date,
          type: c.transaction_type,
          amount_usd: c.amount_usd,
          account_id: c.account_id,
          note: c.note,
          sourceType: 'cash',
          sourceId: c.id,
          relatedTradeId: c.related_trade_id,
          relatedDividendId: c.related_dividend_id,
        });
      }
    }

    if (dividends) {
      for (const d of dividends) {
        items.push({
          id: `div-${d.id}`,
          date: d.dividend_date,
          type: 'DIVIDEND',
          amount_usd: d.amount_usd,
          account_id: d.account_id,
          ticker: d.ticker,
          note: d.note,
          amountPerShare: d.amount_per_share,
          sharesHeld: d.shares_held,
          taxWithheld: d.tax_withheld_usd,
          isAutoImported: d.is_auto_imported,
          sourceType: 'dividend',
          sourceId: d.id,
        });
      }
    }

    // Sort descending by date
    items.sort((a, b) => b.date.localeCompare(a.date));
    return items;
  }, [cashTransactions, dividends]);

  // Filter
  const filteredItems = useMemo(() => {
    if (activeFilter === 'cash') return unifiedItems.filter((i) => i.sourceType === 'cash');
    if (activeFilter === 'dividend') return unifiedItems.filter((i) => i.sourceType === 'dividend');
    return unifiedItems;
  }, [unifiedItems, activeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));

  // --- Derived: Monthly Chart Data (last 12 months) ---
  const monthlyChartData = useMemo<MonthlyChartData[]>(() => {
    const now = new Date();
    const months: string[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const map: Record<string, MonthlyChartData> = {};
    for (const m of months) {
      map[m] = { month: m, deposits: 0, dividends: 0, withdrawals: 0 };
    }

    if (cashTransactions) {
      for (const c of cashTransactions) {
        const mk = getMonthKey(c.transaction_date);
        if (!map[mk]) continue;
        const cur = getAccountCurrency(c.account_id);
        const amount = toDisplay(c.amount_usd, cur);
        if (c.transaction_type === 'DEPOSIT' || c.transaction_type === 'SELL') {
          map[mk].deposits += amount;
        } else if (c.transaction_type === 'WITHDRAW' || c.transaction_type === 'BUY') {
          map[mk].withdrawals += amount;
        }
        // Cash DIVIDEND type is already counted via dividends query
      }
    }

    if (dividends) {
      for (const d of dividends) {
        const mk = getMonthKey(d.dividend_date);
        if (map[mk]) {
          const cur = getAccountCurrency(d.account_id);
          map[mk].dividends += toDisplay(d.amount_usd, cur);
        }
      }
    }

    return months.map((m) => ({
      ...map[m],
      withdrawals: -map[m].withdrawals, // negative for chart display
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cashTransactions, dividends, displayCurrency, toDisplay, accountCurrencyMap]);

  // --- Mutations ---
  const cashCreateMutation = useMutationWithToast(
    (data: Omit<Cash, 'id' | 'created_at' | 'updated_at' | 'related_trade_id'>) => cashApi.create(data),
    {
      errorMessage: '입출금 등록 실패',
      onSuccess: () => {
        invalidate.afterCashChange();
        setShowCashForm(false);
        setCashForm({
          account_id: accountId || '',
          amount_usd: '',
          transaction_type: 'DEPOSIT',
          transaction_date: new Date().toISOString().split('T')[0],
          note: '',
        });
        toast({ title: '입출금 등록 완료', variant: 'success' });
      },
    },
  );

  const cashDeleteMutation = useMutationWithToast(
    (id: number) => cashApi.delete(id),
    {
      errorMessage: '현금 내역 삭제 실패',
      onSuccess: () => {
        invalidate.afterCashChange();
        toast({ title: '현금 내역 삭제 완료' });
      },
    },
  );

  const dividendDeleteMutation = useMutationWithToast(
    (id: number) => dividendsApi.delete(id),
    {
      errorMessage: '배당금 삭제 실패',
      onSuccess: () => {
        invalidate.afterDividendChange();
        toast({ title: '배당금 삭제 완료' });
      },
    },
  );

  const yearImportMutation = useMutationWithToast(
    (data: { account_id: number; year: number; tickers?: string[]; preview_only?: boolean }) =>
      dividendsApi.yearImport(data),
    {
      errorMessage: '배당 가져오기 실패',
      onSuccess: (response) => {
        invalidate.afterDividendChange();
        setShowDividendImport(false);
        setYearPreviewData(null);
        const r = response.data;
        let desc = `${r.summary.imported_count}개 배당금 가져오기 완료`;
        if (r.summary.skipped_count > 0) desc += ` (중복 ${r.summary.skipped_count}개 건너뜀)`;
        toast({ title: '배당 가져오기 완료', description: desc, variant: 'success' });
      },
    },
  );

  // --- Handlers ---
  const handleCashSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashForm.account_id) {
      toast({ title: '계정을 선택해주세요.', variant: 'destructive' });
      return;
    }
    cashCreateMutation.mutate({
      account_id: typeof cashForm.account_id === 'string' ? parseInt(cashForm.account_id) : cashForm.account_id,
      amount_usd: parseFloat(cashForm.amount_usd),
      transaction_type: cashForm.transaction_type,
      transaction_date: cashForm.transaction_date,
      note: cashForm.note || undefined,
    });
  };

  const handleDeleteItem = (item: UnifiedTimelineItem) => {
    if (item.sourceType === 'cash') {
      if (item.relatedTradeId || item.relatedDividendId) {
        toast({ title: '연결된 거래가 있어 삭제할 수 없습니다.', variant: 'destructive' });
        return;
      }
      if (window.confirm('이 현금 내역을 삭제하시겠습니까?')) {
        cashDeleteMutation.mutate(item.sourceId);
      }
    } else {
      if (window.confirm('이 배당금을 삭제하시겠습니까?')) {
        dividendDeleteMutation.mutate(item.sourceId);
      }
    }
  };

  const handleYearPreview = async () => {
    if (!yearImportData.account_id) {
      toast({ title: '계정을 선택해주세요.', variant: 'destructive' });
      return;
    }
    setYearPreviewLoading(true);
    try {
      const res = await dividendsApi.getYearPreview(
        parseInt(yearImportData.account_id as string),
        yearImportData.year,
        yearImportData.tickers.length > 0 ? yearImportData.tickers : undefined,
      );
      setYearPreviewData(res.data.preview_data);
    } catch (err: any) {
      toast({
        title: '미리보기 실패',
        description: err.response?.data?.detail || err.message,
        variant: 'destructive',
      });
    } finally {
      setYearPreviewLoading(false);
    }
  };

  const handleYearImport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!yearImportData.account_id) {
      toast({ title: '계정을 선택해주세요.', variant: 'destructive' });
      return;
    }
    yearImportMutation.mutate({
      account_id: typeof yearImportData.account_id === 'string' ? parseInt(yearImportData.account_id) : yearImportData.account_id,
      year: yearImportData.year,
      tickers: yearImportData.tickers.length > 0 ? yearImportData.tickers : undefined,
      preview_only: false,
    });
  };

  // --- Render ---
  return (
    <div className="space-y-6">
      {/* ===== Header ===== */}
      <div className="flex items-center justify-between flex-wrap gap-3 animate-slide-up">
        <h2 className="text-xl font-bold tracking-tight">자금 흐름</h2>
        <div className="flex gap-2 items-center">
          <DisplayCurrencyToggle value={displayCurrency} onChange={setDisplayCurrency} />
          <Button
            size="sm"
            variant={showCashForm ? 'default' : 'outline'}
            onClick={() => { setShowCashForm(!showCashForm); setShowDividendImport(false); }}
          >
            <Plus className="h-4 w-4 mr-1.5" />
            입출금
          </Button>
          <Button
            size="sm"
            variant={showDividendImport ? 'default' : 'outline'}
            onClick={() => { setShowDividendImport(!showDividendImport); setShowCashForm(false); }}
          >
            <Download className="h-4 w-4 mr-1.5" />
            배당 가져오기
          </Button>
        </div>
      </div>

      {/* ===== KPI Cards ===== */}
      <CashFlowKpis
        cashSummary={cashSummary}
        dividendSummary={dividendSummary}
        toDisplay={toDisplay}
        displayCurrency={displayCurrency}
      />

      {/* ===== Cash Form (inline) ===== */}
      {showCashForm && (
        <Card className="animate-slide-up">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>입출금 등록</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => setShowCashForm(false)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCashSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="space-y-1.5">
                <Label>계정</Label>
                <select
                  value={cashForm.account_id}
                  onChange={(e) => setCashForm({ ...cashForm, account_id: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  required
                >
                  <option value="">선택</option>
                  {accounts?.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>유형</Label>
                <select
                  value={cashForm.transaction_type}
                  onChange={(e) => setCashForm({ ...cashForm, transaction_type: e.target.value as 'DEPOSIT' | 'WITHDRAW' })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  <option value="DEPOSIT">입금</option>
                  <option value="WITHDRAW">출금</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>금액 ({cashForm.account_id ? getAccountCurrency(typeof cashForm.account_id === 'string' ? parseInt(cashForm.account_id) : cashForm.account_id) : 'USD'})</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={cashForm.amount_usd}
                  onChange={(e) => setCashForm({ ...cashForm, amount_usd: e.target.value })}
                  placeholder="0.00"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>거래일</Label>
                <Input
                  type="date"
                  value={cashForm.transaction_date}
                  onChange={(e) => setCashForm({ ...cashForm, transaction_date: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>메모</Label>
                <div className="flex gap-2">
                  <Input
                    value={cashForm.note}
                    onChange={(e) => setCashForm({ ...cashForm, note: e.target.value })}
                    placeholder="선택"
                  />
                  <Button type="submit" disabled={cashCreateMutation.isPending} className="shrink-0">
                    {cashCreateMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : '저장'}
                  </Button>
                </div>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ===== Dividend Import Form ===== */}
      {showDividendImport && (
        <Card className="animate-slide-up">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                연도별 배당 가져오기
              </CardTitle>
              <Button variant="ghost" size="sm" onClick={() => { setShowDividendImport(false); setYearPreviewData(null); }}>
                <X className="h-4 w-4" />
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleYearImport} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>계정</Label>
                  <select
                    value={yearImportData.account_id}
                    onChange={(e) => setYearImportData({ ...yearImportData, account_id: e.target.value, tickers: [] })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                    required
                  >
                    <option value="">선택</option>
                    {accounts?.map((a) => (
                      <option key={a.id} value={a.id}>{a.name}</option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>연도</Label>
                  <select
                    value={yearImportData.year}
                    onChange={(e) => setYearImportData({ ...yearImportData, year: Number(e.target.value) })}
                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  >
                    {Array.from({ length: new Date().getFullYear() - 2019 }, (_, i) => {
                      const y = new Date().getFullYear() - i;
                      return <option key={y} value={y}>{y}년</option>;
                    })}
                  </select>
                </div>
              </div>

              {/* Ticker selection */}
              {importTickers.length > 0 && (
                <div className="space-y-1.5">
                  <Label>종목 선택</Label>
                  <div className="border rounded-md p-3 max-h-36 overflow-y-auto">
                    {importTickerLoading ? (
                      <div className="text-center text-muted-foreground py-2 text-sm">로딩 중...</div>
                    ) : (
                      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                        {importTickers.map((t) => (
                          <label key={t} className="flex items-center gap-1.5 cursor-pointer hover:bg-muted p-1 rounded text-sm">
                            <input
                              type="checkbox"
                              checked={yearImportData.tickers.includes(t)}
                              onChange={(e) => {
                                setYearImportData((prev) => ({
                                  ...prev,
                                  tickers: e.target.checked
                                    ? [...prev.tickers, t]
                                    : prev.tickers.filter((x) => x !== t),
                                }));
                              }}
                              className="rounded"
                            />
                            <span className="font-medium">{t}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {yearImportData.tickers.length}개 종목 선택됨
                  </p>
                </div>
              )}

              {/* Preview results */}
              {yearPreviewData && yearPreviewData.length > 0 && (
                <div className="border rounded-lg p-4 bg-muted/30 space-y-3">
                  <h4 className="font-semibold text-sm flex items-center gap-1.5">
                    <Eye className="h-4 w-4" />
                    미리보기 결과
                  </h4>
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div>
                      <div className="text-lg font-bold font-numeric">
                        {yearPreviewData.reduce((s, i) => s + i.dividend_count, 0)}
                      </div>
                      <div className="text-xs text-muted-foreground">총 배당 횟수</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold font-numeric text-primary">
                        {formatCurrency(yearPreviewData.reduce((s, i) => s + i.total_amount_usd, 0), 'USD')}
                      </div>
                      <div className="text-xs text-muted-foreground">예상 총액</div>
                    </div>
                    <div>
                      <div className="text-lg font-bold font-numeric text-muted-foreground">
                        {yearPreviewData.reduce((s, i) => s + i.existing_count, 0)}
                      </div>
                      <div className="text-xs text-muted-foreground">중복 제외</div>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {yearPreviewData.map((item) => (
                      <div key={item.ticker} className="flex items-center justify-between border rounded px-3 py-2 text-sm">
                        <span className="font-medium">{item.ticker}</span>
                        <span className="text-muted-foreground">
                          {item.dividend_count}회 &middot; {formatCurrency(item.total_amount_usd, 'USD')}
                          {item.existing_count > 0 && (
                            <span className="text-loss ml-2">(중복 {item.existing_count}건)</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleYearPreview}
                  disabled={yearPreviewLoading || !yearImportData.account_id}
                >
                  {yearPreviewLoading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Eye className="h-4 w-4 mr-1.5" />}
                  미리보기
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={yearImportMutation.isPending || yearImportData.tickers.length === 0}
                >
                  {yearImportMutation.isPending ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Download className="h-4 w-4 mr-1.5" />}
                  {yearImportMutation.isPending ? '가져오는 중...' : '가져오기 실행'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* ===== Filter Tabs + Timeline ===== */}
      <CashFlowTimeline
        unifiedItems={unifiedItems}
        filteredItems={filteredItems}
        activeFilter={activeFilter}
        setActiveFilter={setActiveFilter}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        totalPages={totalPages}
        pageSize={pageSize}
        onDeleteItem={handleDeleteItem}
        isDeletePending={cashDeleteMutation.isPending || dividendDeleteMutation.isPending}
        getAccountCurrency={getAccountCurrency}
        toDisplay={toDisplay}
        displayCurrency={displayCurrency}
      />

      {/* ===== Monthly Cash Flow Chart ===== */}
      <MonthlyCashFlowChart
        monthlyChartData={monthlyChartData}
        chartTheme={chartTheme}
        displayCurrency={displayCurrency}
      />
    </div>
  );
}
