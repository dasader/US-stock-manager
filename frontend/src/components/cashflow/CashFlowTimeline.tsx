import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { formatCurrency } from '@/lib/utils';
import { Trash2, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Currency } from '@/types';
import type { UnifiedTimelineItem, FilterTab } from './shared';
import { getMonthKey, formatMonthLabel } from './shared';

interface CashFlowTimelineProps {
  unifiedItems: UnifiedTimelineItem[];
  filteredItems: UnifiedTimelineItem[];
  activeFilter: FilterTab;
  setActiveFilter: (f: FilterTab) => void;
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  totalPages: number;
  pageSize: number;
  onDeleteItem: (item: UnifiedTimelineItem) => void;
  isDeletePending: boolean;
  getAccountCurrency: (id?: number) => Currency;
  toDisplay: (amount: number, sourceCurrency: Currency) => number;
  displayCurrency: Currency;
}

const typeBadge = (type: string) => {
  switch (type) {
    case 'DEPOSIT': return { label: '입금', cls: 'bg-profit/10 text-profit' };
    case 'WITHDRAW': return { label: '출금', cls: 'bg-loss/10 text-loss' };
    case 'BUY': return { label: '매수', cls: 'bg-loss/10 text-loss' };
    case 'SELL': return { label: '매도', cls: 'bg-profit/10 text-profit' };
    case 'DIVIDEND': return { label: '배당', cls: 'bg-primary/10 text-primary' };
    default: return { label: type, cls: 'bg-muted text-muted-foreground' };
  }
};

const isPositiveFlow = (type: string) => ['DEPOSIT', 'SELL', 'DIVIDEND'].includes(type);

const borderColor = (type: string) => {
  if (type === 'DIVIDEND') return 'border-l-primary';
  if (isPositiveFlow(type)) return 'border-l-profit';
  return 'border-l-loss';
};

export default function CashFlowTimeline({
  unifiedItems,
  filteredItems,
  activeFilter,
  setActiveFilter,
  currentPage,
  setCurrentPage,
  totalPages,
  pageSize,
  onDeleteItem,
  isDeletePending,
  getAccountCurrency,
  toDisplay,
  displayCurrency,
}: CashFlowTimelineProps) {
  // 주당 배당금: native 금액을 표시 통화로 환산 (USD는 소수 4자리 정밀도 유지)
  const formatPerShare = (nativeAmount: number, sourceCur: Currency): string => {
    const v = toDisplay(nativeAmount, sourceCur);
    return displayCurrency === 'USD'
      ? `$${v.toFixed(4)}`
      : `₩${Math.round(v).toLocaleString('ko-KR')}`;
  };

  // 월별 그룹핑 (현재 페이지 분량)
  const start = (currentPage - 1) * pageSize;
  const paged = filteredItems.slice(start, start + pageSize);
  const groupedByMonth: { label: string; items: UnifiedTimelineItem[] }[] = [];
  let currentMonth = '';
  for (const item of paged) {
    const mk = getMonthKey(item.date);
    if (mk !== currentMonth) {
      currentMonth = mk;
      groupedByMonth.push({ label: formatMonthLabel(mk), items: [] });
    }
    groupedByMonth[groupedByMonth.length - 1].items.push(item);
  }

  return (
    <Card className="animate-slide-up" style={{ animationDelay: '100ms' }}>
      <CardHeader>
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle>거래 내역</CardTitle>
          <div className="flex gap-1.5">
            {([
              { key: 'all', label: '전체' },
              { key: 'cash', label: '입출금' },
              { key: 'dividend', label: '배당' },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveFilter(tab.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                  activeFilter === tab.key
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted'
                }`}
              >
                {tab.label}
                {tab.key === 'all' && ` (${unifiedItems.length})`}
                {tab.key === 'cash' && ` (${unifiedItems.filter((i) => i.sourceType === 'cash').length})`}
                {tab.key === 'dividend' && ` (${unifiedItems.filter((i) => i.sourceType === 'dividend').length})`}
              </button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {filteredItems.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            거래 내역이 없습니다.
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByMonth.map((group) => (
              <div key={group.label}>
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                  {group.label}
                </h4>
                <div className="space-y-2">
                  {group.items.map((item) => {
                    const badge = typeBadge(item.type);
                    const positive = isPositiveFlow(item.type);
                    const itemCur = getAccountCurrency(item.account_id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 border-l-2 ${borderColor(item.type)} pl-3 py-2 rounded-r-lg hover:bg-muted/40 transition-colors group`}
                      >
                        {/* Badge */}
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 ${badge.cls}`}>
                          {badge.label}
                        </span>

                        {/* Content */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{item.date}</span>
                            {item.ticker && (
                              <span className="text-xs font-semibold text-primary">{item.ticker}</span>
                            )}
                            {item.note && item.sourceType !== 'dividend' && (
                              <span className="text-xs text-muted-foreground">
                                {item.note}
                              </span>
                            )}
                            {item.relatedTradeId && (
                              <span className="text-[10px] text-muted-foreground">(거래 #{item.relatedTradeId})</span>
                            )}
                          </div>
                          {item.sourceType === 'dividend' && item.amountPerShare && (
                            <div className="text-[10px] text-muted-foreground mt-0.5">
                              {formatPerShare(item.amountPerShare, itemCur)}/주
                              {item.sharesHeld ? ` x ${Math.round(item.sharesHeld)}주` : ''}
                              {item.taxWithheld ? ` (세금 -${formatCurrency(toDisplay(item.taxWithheld, itemCur), displayCurrency)})` : ''}
                            </div>
                          )}
                        </div>

                        {/* Amount */}
                        <span className={`text-sm font-semibold font-numeric shrink-0 ${positive ? 'text-profit' : 'text-loss'}`}>
                          {positive ? '+' : '-'}{formatCurrency(toDisplay(item.amount_usd, itemCur), displayCurrency)}
                        </span>

                        {/* Delete */}
                        <Button
                          variant="ghost"
                          size="sm"
                          className="opacity-0 group-hover:opacity-100 transition-opacity h-7 w-7 p-0 shrink-0"
                          onClick={() => onDeleteItem(item)}
                          disabled={
                            isDeletePending ||
                            !!(item.sourceType === 'cash' && (item.relatedTradeId || item.relatedDividendId))
                          }
                          title={
                            item.sourceType === 'cash' && (item.relatedTradeId || item.relatedDividendId)
                              ? '연결된 거래가 있어 삭제할 수 없습니다'
                              : '삭제'
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5 text-loss" />
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-3 border-t">
                <span className="text-xs text-muted-foreground">
                  총 {filteredItems.length}건 중 {(currentPage - 1) * pageSize + 1}-
                  {Math.min(currentPage * pageSize, filteredItems.length)}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <span className="text-xs font-medium">{currentPage} / {totalPages}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={currentPage >= totalPages}
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
