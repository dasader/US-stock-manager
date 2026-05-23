import { useQueryClient } from '@tanstack/react-query';

/**
 * React Query 캐시 무효화 중앙 관리.
 *
 * 키는 컴포넌트에서 실제 사용하는 queryKey와 정확히 일치시켜야 prefix 매칭으로 무효화된다.
 * 과거에는 mutation들이 ['dashboard-summary']/['positions']를 무효화했지만 실제 쿼리는
 * ['portfolio-summary']/['portfolio-positions']여서 갱신이 누락되던 드리프트가 있었다.
 */
export const QUERY_KEYS = {
  trades:          ['trades'] as const,              // Trades 목록: ['trades', accountId, filters]
  position:        ['position'] as const,            // Trades 단일 종목 조회
  positions:       ['portfolio-positions'] as const, // Portfolio 보유 종목표
  dashboard:       ['dashboard-summary'] as const,   // App TopBar + Portfolio 요약 (동일 키)
  analysis:        ['portfolio-analysis'] as const,
  snapshots:       ['portfolio-snapshots'] as const,
  cashTx:          ['cash-transactions'] as const,
  cashSummary:     ['cash-summary'] as const,
  dividends:       ['dividends'] as const,
  dividendSummary: ['dividend-summary'] as const,
  accounts:        ['accounts'] as const,            // prefix: ['accounts'|'all'|'active'] 모두 매칭
  splits:          ['stock-splits'] as const,
} as const;

export function useInvalidateQueries() {
  const queryClient = useQueryClient();

  const invalidate = (...keys: readonly (readonly unknown[])[]) =>
    Promise.all(keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));

  const K = QUERY_KEYS;
  return {
    /** 거래 추가/수정/삭제 후 — 보유표·요약·분석, BUY/SELL 연동 현금까지 갱신 */
    afterTradeChange: () =>
      invalidate(K.trades, K.position, K.positions, K.dashboard, K.analysis, K.cashTx, K.cashSummary),

    /** 현금 입출금 변경 후 — 잔액이 요약에도 반영됨 */
    afterCashChange: () =>
      invalidate(K.cashTx, K.cashSummary, K.dashboard),

    /** 배당 변경 후 — 배당은 현금도 생성하므로 함께 갱신 */
    afterDividendChange: () =>
      invalidate(K.dividends, K.dividendSummary, K.cashTx, K.cashSummary, K.dashboard, K.analysis),

    /** 계정 추가/수정/삭제 후 — 통화/구성 변경이 보유표·요약에 반영됨 */
    afterAccountChange: () =>
      invalidate(K.accounts, K.positions, K.dashboard),

    /** 스플릿 적용 후 — 거래/보유표/요약/분석 전체 갱신 */
    afterSplitApplied: () =>
      invalidate(K.splits, K.trades, K.positions, K.dashboard, K.analysis),

    /** CSV 임포트 후 — 거래 변경 + 계정 자동 생성 가능성까지 */
    afterCsvImport: () =>
      invalidate(K.trades, K.positions, K.dashboard, K.analysis, K.cashTx, K.cashSummary, K.accounts),
  };
}
