import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency, cn } from '@/lib/utils';
import { Plus, X, CheckCircle, XCircle, Loader2, AlertTriangle } from 'lucide-react';
import type { Account, Position } from '@/types';
import type { TradeFormState, TickerValidation } from './shared';

interface TradeFormPanelProps {
  open: boolean;
  onClose: () => void;
  formData: TradeFormState;
  setFormData: React.Dispatch<React.SetStateAction<TradeFormState>>;
  accounts: Account[] | undefined;
  allAccounts: Account[] | undefined;
  tickerValidation: TickerValidation;
  isValidatingTicker: boolean;
  onTickerBlur: () => void;
  currentPosition: Position | null | undefined;
  onSubmit: (e: React.FormEvent) => void;
  isSubmitting: boolean;
}

export default function TradeFormPanel({
  open,
  onClose,
  formData,
  setFormData,
  accounts,
  allAccounts,
  tickerValidation,
  isValidatingTicker,
  onTickerBlur,
  currentPosition,
  onSubmit,
  isSubmitting,
}: TradeFormPanelProps) {
  return (
    <>
      {/* Backdrop */}
      {open && (
        <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      )}

      {/* Panel */}
      <div
        className={cn(
          'fixed inset-y-0 right-0 w-full sm:w-[420px] z-50',
          'bg-card border-l border-border shadow-2xl',
          'transform transition-transform duration-300 ease-out',
          'flex flex-col',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        {/* Panel header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
          <h3 className="text-lg font-bold text-foreground">새 거래 등록</h3>
          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </div>

        {/* Panel body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <form id="trade-form" onSubmit={onSubmit} className="space-y-5">
            {/* Account toggle */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">계정 *</Label>
              {!accounts || accounts.length === 0 ? (
                <p className="text-xs text-loss">사용 가능한 계정이 없습니다.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {accounts.map((account: Account) => (
                    <button
                      key={account.id}
                      type="button"
                      onClick={() => setFormData({ ...formData, account_id: account.id })}
                      className={cn(
                        'px-3 py-1.5 rounded-lg text-sm font-medium transition-all duration-200 border',
                        formData.account_id === account.id
                          ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                          : 'bg-transparent text-muted-foreground border-border hover:border-primary/50 hover:text-foreground',
                      )}
                    >
                      {account.name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Side toggle */}
            <div className="space-y-2">
              <Label className="text-sm font-medium">매매유형 *</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, side: 'BUY' })}
                  className={cn(
                    'h-11 rounded-lg text-sm font-semibold transition-all duration-200 border',
                    formData.side === 'BUY'
                      ? 'bg-profit/15 text-profit border-profit/40 shadow-sm'
                      : 'bg-transparent text-muted-foreground border-border hover:border-profit/30',
                  )}
                >
                  매수 (BUY)
                </button>
                <button
                  type="button"
                  onClick={() => setFormData({ ...formData, side: 'SELL' })}
                  className={cn(
                    'h-11 rounded-lg text-sm font-semibold transition-all duration-200 border',
                    formData.side === 'SELL'
                      ? 'bg-loss/15 text-loss border-loss/40 shadow-sm'
                      : 'bg-transparent text-muted-foreground border-border hover:border-loss/30',
                  )}
                >
                  매도 (SELL)
                </button>
              </div>
            </div>

            {/* Ticker */}
            <div className="space-y-2">
              <Label htmlFor="panel-ticker" className="text-sm font-medium">
                티커 *
              </Label>
              <div className="relative">
                <Input
                  id="panel-ticker"
                  value={formData.ticker}
                  onChange={(e) => setFormData({ ...formData, ticker: e.target.value.toUpperCase() })}
                  onBlur={onTickerBlur}
                  placeholder="AAPL"
                  required
                  className={cn(
                    'h-11 pr-10',
                    tickerValidation.valid === true && 'border-profit',
                    tickerValidation.valid === false && 'border-loss',
                  )}
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2">
                  {isValidatingTicker ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : tickerValidation.valid === true ? (
                    <CheckCircle className="h-4 w-4 text-profit" />
                  ) : tickerValidation.valid === false ? (
                    <XCircle className="h-4 w-4 text-loss" />
                  ) : null}
                </div>
              </div>
              {tickerValidation.message && (
                <p className={cn('text-xs', tickerValidation.valid ? 'text-profit' : 'text-loss')}>
                  {tickerValidation.message}
                </p>
              )}
            </div>

            {/* Shares */}
            <div className="space-y-2">
              <Label htmlFor="panel-shares" className="text-sm font-medium">
                수량 *
                {formData.side === 'SELL' && currentPosition && (
                  <span className="ml-2 text-xs text-muted-foreground font-normal">(보유: {currentPosition.shares})</span>
                )}
              </Label>
              <Input
                id="panel-shares"
                type="number"
                step="0.0001"
                value={formData.shares}
                onChange={(e) => setFormData({ ...formData, shares: e.target.value })}
                placeholder="10"
                required
                className={cn(
                  'h-11 font-numeric',
                  formData.side === 'SELL' &&
                    currentPosition &&
                    formData.shares &&
                    parseFloat(formData.shares) > currentPosition.shares &&
                    'border-loss',
                )}
              />
              {formData.side === 'SELL' &&
                currentPosition &&
                formData.shares &&
                parseFloat(formData.shares) > currentPosition.shares && (
                  <div className="flex items-center gap-1 text-xs text-loss">
                    <AlertTriangle className="h-3 w-3" />
                    <span>보유 수량을 초과할 수 없습니다</span>
                  </div>
                )}
            </div>

            {/* Price */}
            {(() => {
              const aid = typeof formData.account_id === 'string' ? parseInt(formData.account_id) : formData.account_id;
              const selAcc = (accounts ?? allAccounts)?.find((a: Account) => a.id === aid);
              const accCur = (selAcc?.base_currency ?? 'USD') as 'USD' | 'KRW';
              return (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="panel-price" className="text-sm font-medium">
                      단가 ({accCur}) *
                    </Label>
                    <Input
                      id="panel-price"
                      type="number"
                      step={accCur === 'KRW' ? '1' : '0.01'}
                      value={formData.price_usd}
                      onChange={(e) => setFormData({ ...formData, price_usd: e.target.value })}
                      placeholder={accCur === 'KRW' ? '75000' : '100.00'}
                      required
                      className="h-11 font-numeric"
                    />
                  </div>

                  {/* Total preview */}
                  {formData.shares && formData.price_usd && (
                    <div className="rounded-lg bg-muted/30 border border-border/50 px-4 py-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs text-muted-foreground">총 거래금액</span>
                        <span className="text-base font-bold font-numeric text-foreground">
                          {formatCurrency(parseFloat(formData.shares) * parseFloat(formData.price_usd), accCur)}
                        </span>
                      </div>
                    </div>
                  )}
                </>
              );
            })()}

            {/* Date */}
            <div className="space-y-2">
              <Label htmlFor="panel-date" className="text-sm font-medium">
                거래일 *
              </Label>
              <Input
                id="panel-date"
                type="date"
                value={formData.trade_date}
                onChange={(e) => setFormData({ ...formData, trade_date: e.target.value })}
                required
                className="h-11"
              />
            </div>

            {/* Note */}
            <div className="space-y-2">
              <Label htmlFor="panel-note" className="text-sm font-medium">
                메모
              </Label>
              <Input
                id="panel-note"
                value={formData.note}
                onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                placeholder="메모 (선택사항)"
                className="h-11"
              />
            </div>
          </form>
        </div>

        {/* Panel footer */}
        <div className="px-5 py-4 border-t border-border/50">
          <Button
            type="submit"
            form="trade-form"
            className="w-full h-12 text-base font-semibold"
            variant="gold"
            disabled={isSubmitting || isValidatingTicker}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 mr-2 animate-spin" />
                등록 중...
              </>
            ) : (
              <>
                <Plus className="h-5 w-5 mr-2" />
                거래 등록
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );
}
