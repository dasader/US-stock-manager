/** Trades 섹션들이 공유하는 타입·상수·헬퍼. */

export const PAGE_SIZE = 20;

export interface TradeFormState {
  account_id: number | string;
  ticker: string;
  side: 'BUY' | 'SELL';
  shares: string;
  price_usd: string;
  trade_date: string;
  note: string;
}

export interface TradeFilterState {
  ticker: string;
  start_date: string;
  end_date: string;
  side: string;
}

export interface TickerValidation {
  valid: boolean | null;
  message: string;
}

/** "2026-05-23 (토)" 형식의 날짜 헤더 라벨 */
export function formatDateHeader(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  const weekday = d.toLocaleDateString('ko-KR', { weekday: 'short' });
  return `${dateStr} (${weekday})`;
}
