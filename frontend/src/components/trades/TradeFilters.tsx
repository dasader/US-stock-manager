import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Search } from 'lucide-react';
import type { TradeFilterState } from './shared';

interface TradeFiltersProps {
  filters: TradeFilterState;
  onChange: (filters: TradeFilterState) => void;
}

export default function TradeFilters({ filters, onChange }: TradeFiltersProps) {
  return (
    <Card className="border-border/50 bg-card/50 backdrop-blur-sm">
      <CardContent className="pt-4 pb-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="relative col-span-2 md:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={filters.ticker}
              onChange={(e) => onChange({ ...filters, ticker: e.target.value.toUpperCase() })}
              placeholder="티커 검색"
              className="pl-9 h-9 bg-background/50"
            />
          </div>
          <Input
            type="date"
            value={filters.start_date}
            onChange={(e) => onChange({ ...filters, start_date: e.target.value })}
            className="h-9 bg-background/50"
            placeholder="시작일"
          />
          <Input
            type="date"
            value={filters.end_date}
            onChange={(e) => onChange({ ...filters, end_date: e.target.value })}
            className="h-9 bg-background/50"
            placeholder="종료일"
          />
          <select
            value={filters.side}
            onChange={(e) => onChange({ ...filters, side: e.target.value })}
            className="flex h-9 w-full rounded-lg border border-border bg-background/50 px-3 py-1 text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value="">전체</option>
            <option value="BUY">매수</option>
            <option value="SELL">매도</option>
          </select>
        </div>
      </CardContent>
    </Card>
  );
}
