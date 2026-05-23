import { GlassCard } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import { Wallet, TrendingUp, ArrowRightLeft } from 'lucide-react';
import type { Currency } from '@/types';

interface CashSummaryLike {
  total_cash_usd: number;
  total_cash_krw: number;
  total_deposits_usd: number;
  total_withdrawals_usd: number;
}
interface DividendSummaryLike {
  total_dividends_usd: number;
  dividend_count: number;
  tickers_with_dividends: number;
}

interface CashFlowKpisProps {
  cashSummary: CashSummaryLike | undefined;
  dividendSummary: DividendSummaryLike | undefined;
  toDisplay: (amount: number, sourceCurrency: Currency) => number;
  displayCurrency: Currency;
}

export default function CashFlowKpis({ cashSummary, dividendSummary, toDisplay, displayCurrency }: CashFlowKpisProps) {
  const totalCashUsd = cashSummary?.total_cash_usd ?? 0;
  const totalCashKrw = cashSummary?.total_cash_krw ?? 0;
  const totalDepositsUsd = cashSummary?.total_deposits_usd ?? 0;
  const totalWithdrawalsUsd = cashSummary?.total_withdrawals_usd ?? 0;
  const totalDividendsUsd = dividendSummary?.total_dividends_usd ?? 0;
  const netCashFlowUsd = totalDepositsUsd - totalWithdrawalsUsd;

  const subCurrency: Currency = displayCurrency === 'KRW' ? 'USD' : 'KRW';
  // 현금 잔고는 백엔드가 양 통화를 모두 주므로 정확한 값을 그대로 사용
  const cashBalanceDisplay = displayCurrency === 'KRW' ? totalCashKrw : totalCashUsd;
  const cashBalanceSub = displayCurrency === 'KRW' ? totalCashUsd : totalCashKrw;
  // 나머지는 USD 기준값을 표시 통화로 환산
  const totalDividendsDisplay = toDisplay(totalDividendsUsd, 'USD');
  const netCashFlowDisplay = toDisplay(netCashFlowUsd, 'USD');
  const totalDepositsDisplay = toDisplay(totalDepositsUsd, 'USD');
  const totalWithdrawalsDisplay = toDisplay(totalWithdrawalsUsd, 'USD');

  return (
    <div className="grid gap-4 md:grid-cols-3 animate-slide-up" style={{ animationDelay: '50ms' }}>
      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground">현금 잔고</span>
          <Wallet className="h-4 w-4 text-primary" />
        </div>
        <div className="text-2xl font-bold font-numeric">{formatCurrency(cashBalanceDisplay, displayCurrency)}</div>
        <div className="text-xs text-muted-foreground mt-1 font-numeric">
          {formatCurrency(cashBalanceSub, subCurrency)}
        </div>
      </GlassCard>

      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground">총 배당금</span>
          <TrendingUp className="h-4 w-4 text-primary" />
        </div>
        <div className="text-2xl font-bold font-numeric text-primary">
          {formatCurrency(totalDividendsDisplay, displayCurrency)}
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          {dividendSummary ? `${dividendSummary.dividend_count}회 / ${dividendSummary.tickers_with_dividends}종목` : '-'}
        </div>
      </GlassCard>

      <GlassCard className="p-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-medium text-muted-foreground">순 입출금</span>
          <ArrowRightLeft className="h-4 w-4 text-muted-foreground" />
        </div>
        <div className={`text-2xl font-bold font-numeric ${netCashFlowUsd >= 0 ? 'text-profit' : 'text-loss'}`}>
          {netCashFlowUsd >= 0 ? '+' : ''}{formatCurrency(netCashFlowDisplay, displayCurrency)}
        </div>
        <div className="text-xs text-muted-foreground mt-1 font-numeric">
          입금 {formatCurrency(totalDepositsDisplay, displayCurrency)} / 출금 {formatCurrency(totalWithdrawalsDisplay, displayCurrency)}
        </div>
      </GlassCard>
    </div>
  );
}
