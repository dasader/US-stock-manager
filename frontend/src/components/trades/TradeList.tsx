import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatCurrency, formatNumber, cn } from '@/lib/utils';
import {
  X,
  Trash2,
  Edit2,
  Check,
  Loader2,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
} from 'lucide-react';
import type { Trade, Account, Currency } from '@/types';
import { PAGE_SIZE, formatDateHeader } from './shared';

interface TradeListProps {
  isLoading: boolean;
  trades: Trade[] | undefined;
  paginatedTrades: Trade[];
  groupedTrades: [string, Trade[]][];
  currentPage: number;
  totalPages: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  accountId: number | null;

  selectedTrades: number[];
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;

  editingId: number | null;
  editForm: Partial<Trade>;
  setEditForm: React.Dispatch<React.SetStateAction<Partial<Trade>>>;
  onEdit: (trade: Trade) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  isUpdating: boolean;

  onDelete: (id: number) => void;
  isDeleting: boolean;

  accounts: Account[] | undefined;
  allAccounts: Account[] | undefined;
  getCur: (accountId: number) => Currency;
  getAccountName: (id: number) => string;
  toDisplay: (amount: number, sourceCurrency: Currency) => number;
  displayCurrency: Currency;
}

export default function TradeList({
  isLoading,
  trades,
  paginatedTrades,
  groupedTrades,
  currentPage,
  totalPages,
  setCurrentPage,
  accountId,
  selectedTrades,
  onToggleSelect,
  onToggleSelectAll,
  editingId,
  editForm,
  setEditForm,
  onEdit,
  onSaveEdit,
  onCancelEdit,
  isUpdating,
  onDelete,
  isDeleting,
  accounts,
  allAccounts,
  getCur,
  getAccountName,
  toDisplay,
  displayCurrency,
}: TradeListProps) {
  return (
    <Card className="border-border/50 bg-card/80 backdrop-blur-sm overflow-hidden">
      <CardContent className="p-0">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            <span className="ml-2 text-muted-foreground">불러오는 중...</span>
          </div>
        ) : !trades || trades.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <FileSpreadsheet className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="text-sm">거래 내역이 없습니다.</p>
          </div>
        ) : (
          <>
            {/* Select all bar */}
            <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border/50 bg-muted/30">
              <input
                type="checkbox"
                checked={selectedTrades.length === paginatedTrades.length && paginatedTrades.length > 0}
                onChange={onToggleSelectAll}
                className="h-4 w-4 rounded border-border accent-primary"
              />
              <span className="text-xs text-muted-foreground">
                총 {trades.length}건 | {currentPage}/{totalPages} 페이지
              </span>
            </div>

            {/* Date-grouped timeline */}
            {groupedTrades.map(([date, dateTrades]) => (
              <div key={date}>
                {/* Date header */}
                <div className="px-4 py-2 bg-muted/20 border-b border-border/30 sticky top-0 z-10">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {formatDateHeader(date)}
                  </span>
                  <span className="ml-2 text-xs text-muted-foreground/60">{dateTrades.length}건</span>
                </div>

                {/* Trade rows */}
                {dateTrades.map((trade) => (
                  <div
                    key={trade.id}
                    className={cn(
                      'group relative flex items-center gap-3 px-4 py-3 border-b border-border/20',
                      'hover:bg-accent/30 transition-colors duration-150',
                      'before:absolute before:left-0 before:top-0 before:bottom-0 before:w-0.5',
                      'before:transition-all before:duration-200',
                      'hover:before:w-1',
                      trade.side === 'BUY' ? 'before:bg-profit' : 'before:bg-loss',
                      selectedTrades.includes(trade.id) && 'bg-accent/20',
                    )}
                  >
                    {/* Checkbox */}
                    <input
                      type="checkbox"
                      checked={selectedTrades.includes(trade.id)}
                      onChange={() => onToggleSelect(trade.id)}
                      className="h-4 w-4 rounded border-border accent-primary shrink-0"
                    />

                    {editingId === trade.id ? (
                      /* --- Inline edit mode --- */
                      <div className="flex-1 grid grid-cols-2 sm:grid-cols-7 gap-2 items-center">
                        <Input
                          type="date"
                          value={editForm.trade_date || ''}
                          onChange={(e) => setEditForm({ ...editForm, trade_date: e.target.value })}
                          className="h-8 text-sm col-span-1"
                        />
                        <Input
                          value={editForm.ticker || ''}
                          onChange={(e) => setEditForm({ ...editForm, ticker: e.target.value.toUpperCase() })}
                          className="h-8 text-sm col-span-1"
                        />
                        <select
                          value={editForm.side || 'BUY'}
                          onChange={(e) => setEditForm({ ...editForm, side: e.target.value as 'BUY' | 'SELL' })}
                          className="h-8 rounded-md border border-border bg-background px-2 text-sm col-span-1"
                        >
                          <option value="BUY">매수</option>
                          <option value="SELL">매도</option>
                        </select>
                        <select
                          value={editForm.account_id ?? ''}
                          onChange={(e) => setEditForm({ ...editForm, account_id: parseInt(e.target.value) })}
                          className="h-8 rounded-md border border-border bg-background px-2 text-sm col-span-1"
                        >
                          {(accounts ?? allAccounts ?? [])
                            .filter((a: Account) => a.base_currency === getCur(trade.account_id))
                            .map((a: Account) => (
                              <option key={a.id} value={a.id}>{a.name}</option>
                            ))}
                        </select>
                        <Input
                          type="number"
                          step="0.0001"
                          value={editForm.shares ?? ''}
                          onChange={(e) => setEditForm({ ...editForm, shares: parseFloat(e.target.value) })}
                          className="h-8 text-sm font-numeric col-span-1"
                          placeholder="수량"
                        />
                        <Input
                          type="number"
                          step="0.01"
                          value={editForm.price_usd ?? ''}
                          onChange={(e) => setEditForm({ ...editForm, price_usd: parseFloat(e.target.value) })}
                          className="h-8 text-sm font-numeric col-span-1"
                          placeholder="단가"
                        />
                        <div className="flex gap-1 col-span-1 justify-end">
                          <Button variant="ghost" size="sm" onClick={onSaveEdit} disabled={isUpdating}>
                            <Check className="h-4 w-4 text-profit" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={onCancelEdit}>
                            <X className="h-4 w-4 text-loss" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      /* --- Display mode --- */
                      <>
                        {/* Side badge */}
                        <span
                          className={cn(
                            'text-xs font-semibold px-2 py-0.5 rounded-md shrink-0',
                            trade.side === 'BUY' ? 'bg-profit/10 text-profit' : 'bg-loss/10 text-loss',
                          )}
                        >
                          {trade.side === 'BUY' ? '매수' : '매도'}
                        </span>

                        {/* Ticker */}
                        <button
                          onClick={() => window.open(`https://finance.yahoo.com/quote/${trade.ticker}/`, '_blank')}
                          className="font-semibold text-sm text-foreground hover:text-primary transition-colors shrink-0 min-w-[48px]"
                        >
                          {trade.ticker}
                        </button>

                        {/* Account name (when no filter) */}
                        {accountId === null && (
                          <span className="text-xs text-muted-foreground hidden sm:inline shrink-0">
                            {getAccountName(trade.account_id)}
                          </span>
                        )}

                        {/* Shares x Price */}
                        <div className="flex-1 min-w-0">
                          <span className="text-sm font-numeric text-muted-foreground">
                            {formatNumber(trade.shares, trade.shares % 1 === 0 ? 0 : 4)} x{' '}
                            {formatCurrency(toDisplay(trade.price_usd, getCur(trade.account_id)), displayCurrency)}
                          </span>
                        </div>

                        {/* Total amount */}
                        <span className="text-sm font-semibold font-numeric text-foreground shrink-0">
                          {formatCurrency(toDisplay(trade.shares * trade.price_usd, getCur(trade.account_id)), displayCurrency)}
                        </span>

                        {/* Note indicator */}
                        {trade.note && (
                          <span className="text-xs text-muted-foreground/50 truncate max-w-[80px] hidden lg:inline" title={trade.note}>
                            {trade.note}
                          </span>
                        )}

                        {/* Actions */}
                        <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => onEdit(trade)}>
                            <Edit2 className="h-3.5 w-3.5 text-muted-foreground hover:text-primary" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0"
                            onClick={() => onDelete(trade.id)}
                            disabled={isDeleting}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-loss" />
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))}

            {/* Pagination */}
            <div className="flex items-center justify-between px-4 py-3 border-t border-border/50 bg-muted/10">
              <span className="text-xs text-muted-foreground">
                {(currentPage - 1) * PAGE_SIZE + 1}~{Math.min(currentPage * PAGE_SIZE, trades.length)} / {trades.length}건
              </span>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  let page: number;
                  if (totalPages <= 5) {
                    page = i + 1;
                  } else if (currentPage <= 3) {
                    page = i + 1;
                  } else if (currentPage >= totalPages - 2) {
                    page = totalPages - 4 + i;
                  } else {
                    page = currentPage - 2 + i;
                  }
                  return (
                    <Button
                      key={page}
                      variant={currentPage === page ? 'default' : 'ghost'}
                      size="sm"
                      className="h-7 w-7 p-0 text-xs"
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </Button>
                  );
                })}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 w-7 p-0"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
