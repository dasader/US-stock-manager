/** CashFlow 섹션들이 공유하는 타입·날짜 헬퍼. */

export type FilterTab = 'all' | 'cash' | 'dividend';

export interface UnifiedTimelineItem {
  id: string;
  date: string;
  type: 'DEPOSIT' | 'WITHDRAW' | 'BUY' | 'SELL' | 'DIVIDEND';
  amount_usd: number;
  account_id?: number;
  ticker?: string;
  note?: string;
  amountPerShare?: number;
  sharesHeld?: number;
  taxWithheld?: number;
  isAutoImported?: boolean;
  sourceType: 'cash' | 'dividend';
  sourceId: number;
  relatedTradeId?: number;
  relatedDividendId?: number;
}

export interface MonthlyChartData {
  month: string;
  deposits: number;
  dividends: number;
  withdrawals: number;
}

export function getMonthKey(dateStr: string): string {
  const d = new Date(dateStr);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabel(key: string): string {
  const [y, m] = key.split('-');
  return `${y}년 ${parseInt(m)}월`;
}

export function formatShortMonth(key: string): string {
  const [, m] = key.split('-');
  return `${parseInt(m)}월`;
}
