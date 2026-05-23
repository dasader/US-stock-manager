import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency } from '@/lib/utils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import type { Currency } from '@/types';
import { formatMonthLabel, formatShortMonth, type MonthlyChartData } from './shared';

interface ChartTheme {
  grid: string;
  muted: string;
  tooltipBg: string;
  tooltipBorder: string;
  profit: string;
  gold: string;
  loss: string;
}

interface MonthlyCashFlowChartProps {
  monthlyChartData: MonthlyChartData[];
  chartTheme: ChartTheme;
  displayCurrency: Currency;
}

export default function MonthlyCashFlowChart({ monthlyChartData, chartTheme, displayCurrency }: MonthlyCashFlowChartProps) {
  return (
    <Card className="animate-slide-up" style={{ animationDelay: '150ms' }}>
      <CardHeader>
        <CardTitle>월별 자금 흐름 (최근 12개월)</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyChartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={chartTheme.grid} vertical={false} />
              <XAxis
                dataKey="month"
                tickFormatter={formatShortMonth}
                tick={{ fontSize: 11, fill: chartTheme.muted }}
                axisLine={{ stroke: chartTheme.grid }}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: chartTheme.muted }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) => {
                  const abs = Math.abs(v);
                  if (displayCurrency === 'KRW') {
                    return abs >= 1_000_000 ? `₩${(v / 1_000_000).toFixed(0)}M` : abs >= 1000 ? `₩${(v / 1000).toFixed(0)}K` : `₩${v}`;
                  }
                  return abs >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`;
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: chartTheme.tooltipBg,
                  border: `1px solid ${chartTheme.tooltipBorder}`,
                  borderRadius: 8,
                  fontSize: 12,
                }}
                labelFormatter={formatMonthLabel}
                formatter={(value: number, name: string) => {
                  const labels: Record<string, string> = {
                    deposits: '입금/매도',
                    dividends: '배당',
                    withdrawals: '출금/매수',
                  };
                  return [formatCurrency(Math.abs(value), displayCurrency), labels[name] || name];
                }}
              />
              <ReferenceLine y={0} stroke={chartTheme.grid} />
              <Bar dataKey="deposits" stackId="pos" fill={chartTheme.profit} radius={[2, 2, 0, 0]} />
              <Bar dataKey="dividends" stackId="pos" fill={chartTheme.gold} radius={[2, 2, 0, 0]} />
              <Bar dataKey="withdrawals" fill={chartTheme.loss} radius={[0, 0, 2, 2]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  );
}
