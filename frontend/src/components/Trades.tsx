import { useState, useEffect, useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tradesApi, pricesApi, positionsApi, accountsApi } from '@/services/api';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/useToast';
import { useInvalidateQueries } from '@/hooks/useInvalidateQueries';
import { useMutationWithToast } from '@/hooks/useMutationWithToast';
import { useCurrencyConversion } from '@/hooks/useCurrencyConversion';
import { DisplayCurrencyToggle } from './dashboard/DisplayCurrencyToggle';
import CsvManagementModal from './CsvManagementModal';
import TradeFilters from './trades/TradeFilters';
import TradeList from './trades/TradeList';
import TradeFormPanel from './trades/TradeFormPanel';
import { PAGE_SIZE, type TradeFormState, type TradeFilterState, type TickerValidation } from './trades/shared';
import type { Trade, Account, Currency } from '@/types';
import { Plus, Trash2, FileSpreadsheet } from 'lucide-react';

interface TradesProps {
  accountId: number | null;
}

export default function Trades({ accountId }: TradesProps) {
  const { toast } = useToast();
  const invalidate = useInvalidateQueries();
  const { toDisplay, displayCurrency, setDisplayCurrency } = useCurrencyConversion();

  // --- State ---
  const [showPanel, setShowPanel] = useState(false);
  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [filters, setFilters] = useState<TradeFilterState>({ ticker: '', start_date: '', end_date: '', side: '' });
  const [debouncedFilters, setDebouncedFilters] = useState(filters);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedTrades, setSelectedTrades] = useState<number[]>([]);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<Partial<Trade>>({});

  // Trade form state
  const [formData, setFormData] = useState<TradeFormState>({
    account_id: accountId || '',
    ticker: '',
    side: 'BUY',
    shares: '',
    price_usd: '',
    trade_date: new Date().toISOString().split('T')[0],
    note: '',
  });
  const [tickerValidation, setTickerValidation] = useState<TickerValidation>({ valid: null, message: '' });
  const [isValidatingTicker, setIsValidatingTicker] = useState(false);

  // --- Debounced filter ---
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedFilters(filters);
      setCurrentPage(1);
    }, 500);
    return () => clearTimeout(timer);
  }, [filters]);

  // Sync accountId prop to form
  useEffect(() => {
    if (accountId) {
      setFormData((prev) => ({ ...prev, account_id: accountId }));
    }
  }, [accountId]);

  // Close panel on ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showPanel) setShowPanel(false);
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showPanel]);

  // --- Queries ---
  const { data: accounts } = useQuery({
    queryKey: ['accounts', 'active'],
    queryFn: async () => (await accountsApi.getAll(true)).data,
  });

  const { data: allAccounts } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await accountsApi.getAll()).data,
  });

  // 페이징은 클라이언트 측 slice로 처리하므로 currentPage는 쿼리키에서 제외한다.
  // (queryFn이 skip/limit을 쓰지 않아 currentPage를 키에 두면 페이지 이동마다
  //  전체 거래 이력을 불필요하게 재조회하게 됨)
  const { data: trades, isLoading } = useQuery({
    queryKey: ['trades', accountId, debouncedFilters],
    queryFn: async () =>
      (
        await tradesApi.getAll({
          account_id: accountId || undefined,
          ticker: debouncedFilters.ticker || undefined,
          start_date: debouncedFilters.start_date || undefined,
          end_date: debouncedFilters.end_date || undefined,
          side: debouncedFilters.side || undefined,
        })
      ).data,
  });

  const { data: currentPosition } = useQuery({
    queryKey: ['position', formData.ticker, formData.account_id],
    queryFn: async () => {
      if (!formData.ticker || !formData.account_id) return null;
      try {
        const aid = typeof formData.account_id === 'string' ? parseInt(formData.account_id) : formData.account_id;
        return (await positionsApi.getOne(formData.ticker, aid)).data;
      } catch {
        return null;
      }
    },
    enabled: Boolean(formData.ticker && formData.account_id && formData.side === 'SELL'),
  });

  // --- Mutations ---
  const createTradeMutation = useMutationWithToast(
    (data: Omit<Trade, 'id' | 'created_at' | 'updated_at'>) => tradesApi.create(data),
    {
      errorMessage: '거래 등록 실패',
      onSuccess: (_res, variables) => {
        invalidate.afterTradeChange();
        setFormData((prev) => ({ ...prev, shares: '', price_usd: '', note: '' }));
        toast({ title: '거래 등록 완료', description: `${variables.ticker} ${variables.side} 거래가 등록되었습니다.`, variant: 'success' });
        setShowPanel(false);
      },
    },
  );

  const updateTradeMutation = useMutationWithToast(
    ({ id, data }: { id: number; data: Partial<Trade> }) => tradesApi.update(id, data),
    {
      errorMessage: '거래 수정 실패',
      onSuccess: () => {
        invalidate.afterTradeChange();
        setEditingId(null);
        setEditForm({});
        toast({ title: '거래 수정 완료', variant: 'success' });
      },
    },
  );

  const deleteTradeMutation = useMutationWithToast(
    (id: number) => tradesApi.delete(id),
    {
      errorMessage: '거래 삭제 실패',
      onSuccess: () => {
        invalidate.afterTradeChange();
        toast({ title: '거래 삭제 완료', variant: 'success' });
      },
    },
  );

  const bulkDeleteMutation = useMutationWithToast(
    (ids: number[]) => tradesApi.bulkDelete(ids),
    {
      errorMessage: '거래 삭제 실패',
      onSuccess: () => {
        invalidate.afterTradeChange();
        setSelectedTrades([]);
        toast({ title: '선택 거래 삭제 완료', variant: 'success' });
      },
    },
  );

  // --- Helpers ---
  const getAccountName = useCallback(
    (id: number) => allAccounts?.find((a: Account) => a.id === id)?.name || `#${id}`,
    [allAccounts],
  );

  const getCur = useCallback(
    (accountId: number): Currency => {
      const allAccountsList = accounts ?? allAccounts ?? [];
      const a = allAccountsList.find((x: Account) => x.id === accountId);
      return (a?.base_currency ?? 'USD') as Currency;
    },
    [accounts, allAccounts],
  );

  const paginatedTrades = useMemo(() => {
    if (!trades) return [];
    const start = (currentPage - 1) * PAGE_SIZE;
    return trades.slice(start, start + PAGE_SIZE);
  }, [trades, currentPage]);

  const totalPages = useMemo(() => (trades ? Math.ceil(trades.length / PAGE_SIZE) : 1), [trades]);

  // Group trades by date
  const groupedTrades = useMemo<[string, Trade[]][]>(() => {
    const groups: Record<string, Trade[]> = {};
    for (const trade of paginatedTrades) {
      const date = trade.trade_date;
      if (!groups[date]) groups[date] = [];
      groups[date].push(trade);
    }
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [paginatedTrades]);

  // --- Handlers ---
  const handleTickerBlur = async () => {
    if (!formData.ticker) {
      setTickerValidation({ valid: null, message: '' });
      return;
    }
    setIsValidatingTicker(true);
    try {
      const res = await pricesApi.validateTicker(formData.ticker);
      setTickerValidation({ valid: res.data.valid, message: res.data.message || '' });
    } catch {
      setTickerValidation({ valid: false, message: '티커 검증 실패' });
    } finally {
      setIsValidatingTicker(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.account_id) {
      toast({ title: '입력 오류', description: '계정을 선택해주세요.', variant: 'destructive' });
      return;
    }
    if (!tickerValidation.valid) {
      toast({ title: '입력 오류', description: '유효한 티커를 입력해주세요.', variant: 'destructive' });
      return;
    }
    const sharesToTrade = parseFloat(formData.shares);
    if (formData.side === 'SELL' && currentPosition && sharesToTrade > currentPosition.shares) {
      toast({ title: '수량 초과', description: `보유 수량(${currentPosition.shares})을 초과할 수 없습니다.`, variant: 'destructive' });
      return;
    }
    createTradeMutation.mutate({
      account_id: typeof formData.account_id === 'string' ? parseInt(formData.account_id) : formData.account_id,
      ticker: formData.ticker.toUpperCase(),
      side: formData.side,
      shares: sharesToTrade,
      price_usd: parseFloat(formData.price_usd),
      trade_date: formData.trade_date,
      note: formData.note || undefined,
    });
  };

  const handleEdit = (trade: Trade) => {
    setEditingId(trade.id);
    setEditForm({
      account_id: trade.account_id,
      ticker: trade.ticker,
      side: trade.side,
      shares: trade.shares,
      price_usd: trade.price_usd,
      trade_date: trade.trade_date,
      note: trade.note,
    });
  };

  const handleSaveEdit = () => {
    if (editingId) updateTradeMutation.mutate({ id: editingId, data: editForm });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm({});
  };

  const handleDelete = (id: number) => {
    if (confirm('정말로 이 거래를 삭제하시겠습니까?')) deleteTradeMutation.mutate(id);
  };

  const handleBulkDelete = () => {
    if (selectedTrades.length === 0) return;
    if (confirm(`선택한 ${selectedTrades.length}건의 거래를 삭제하시겠습니까?`)) {
      bulkDeleteMutation.mutate(selectedTrades);
    }
  };

  const handleToggleSelect = (id: number) => {
    setSelectedTrades((prev) => (prev.includes(id) ? prev.filter((tid) => tid !== id) : [...prev, id]));
  };

  const handleToggleSelectAll = () => {
    if (selectedTrades.length === paginatedTrades.length) {
      setSelectedTrades([]);
    } else {
      setSelectedTrades(paginatedTrades.map((t) => t.id));
    }
  };

  const openPanel = () => {
    setFormData({
      account_id: accountId || '',
      ticker: '',
      side: 'BUY',
      shares: '',
      price_usd: '',
      trade_date: new Date().toISOString().split('T')[0],
      note: '',
    });
    setTickerValidation({ valid: null, message: '' });
    setShowPanel(true);
  };

  // --- Render ---
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h2 className="text-xl font-bold text-foreground tracking-tight">거래</h2>
        <div className="flex items-center gap-2">
          <DisplayCurrencyToggle value={displayCurrency} onChange={setDisplayCurrency} />
          {selectedTrades.length > 0 && (
            <Button variant="destructive" size="sm" onClick={handleBulkDelete} disabled={bulkDeleteMutation.isPending}>
              <Trash2 className="h-4 w-4 mr-1.5" />
              선택 삭제 ({selectedTrades.length})
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setIsCsvModalOpen(true)}>
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />
            CSV 관리
          </Button>
          <Button variant="gold" size="sm" onClick={openPanel}>
            <Plus className="h-4 w-4 mr-1.5" />
            새 거래
          </Button>
        </div>
      </div>

      {/* Filters */}
      <TradeFilters filters={filters} onChange={setFilters} />

      {/* Trade List */}
      <TradeList
        isLoading={isLoading}
        trades={trades}
        paginatedTrades={paginatedTrades}
        groupedTrades={groupedTrades}
        currentPage={currentPage}
        totalPages={totalPages}
        setCurrentPage={setCurrentPage}
        accountId={accountId}
        selectedTrades={selectedTrades}
        onToggleSelect={handleToggleSelect}
        onToggleSelectAll={handleToggleSelectAll}
        editingId={editingId}
        editForm={editForm}
        setEditForm={setEditForm}
        onEdit={handleEdit}
        onSaveEdit={handleSaveEdit}
        onCancelEdit={handleCancelEdit}
        isUpdating={updateTradeMutation.isPending}
        onDelete={handleDelete}
        isDeleting={deleteTradeMutation.isPending}
        accounts={accounts}
        allAccounts={allAccounts}
        getCur={getCur}
        getAccountName={getAccountName}
        toDisplay={toDisplay}
        displayCurrency={displayCurrency}
      />

      {/* Slide Panel — Trade Form */}
      <TradeFormPanel
        open={showPanel}
        onClose={() => setShowPanel(false)}
        formData={formData}
        setFormData={setFormData}
        accounts={accounts}
        allAccounts={allAccounts}
        tickerValidation={tickerValidation}
        isValidatingTicker={isValidatingTicker}
        onTickerBlur={handleTickerBlur}
        currentPosition={currentPosition}
        onSubmit={handleSubmit}
        isSubmitting={createTradeMutation.isPending}
      />

      {/* CSV Modal */}
      <CsvManagementModal
        isOpen={isCsvModalOpen}
        onClose={() => setIsCsvModalOpen(false)}
        accountId={accountId}
        filters={filters}
        onImportSuccess={() => invalidate.afterCsvImport()}
      />
    </div>
  );
}
