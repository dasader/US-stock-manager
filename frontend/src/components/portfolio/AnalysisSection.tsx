import { useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatCurrency, formatPercent, cn } from '@/lib/utils';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
} from 'recharts';
import { Activity, TrendingUp, TrendingDown, ShieldAlert, Award } from 'lucide-react';
import { getSectorColor, scoreColor, PieTooltip } from './shared';
import type { PortfolioAnalysis } from '@/types';

interface AnalysisSectionProps {
  analysis: PortfolioAnalysis | undefined;
  analysisLoading: boolean;
  sectionRef: React.RefObject<HTMLDivElement>;
}

export default function AnalysisSection({ analysis, analysisLoading, sectionRef }: AnalysisSectionProps) {
  // 수익/손실 기여 상위 종목
  const { topGainers, topLosers } = useMemo(() => {
    if (!analysis?.positions_with_info) return { topGainers: [], topLosers: [] };
    const sorted = [...analysis.positions_with_info].sort(
      (a, b) => (b.unrealized_pl_usd ?? 0) - (a.unrealized_pl_usd ?? 0)
    );
    return {
      topGainers: sorted.filter((p) => (p.unrealized_pl_usd ?? 0) > 0).slice(0, 5),
      topLosers: sorted.filter((p) => (p.unrealized_pl_usd ?? 0) < 0).slice(-5).reverse(),
    };
  }, [analysis]);

  return (
    <section ref={sectionRef} className="pt-8 space-y-5 scroll-mt-[calc(var(--topbar-height)+var(--subnav-height))]">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold tracking-tight">분석</h2>
        {analysis && (
          <div className={cn('inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold', scoreColor(analysis.diversification_score))}>
            <Award className="h-3.5 w-3.5" />
            분산투자 점수 {analysis.diversification_score.toFixed(1)}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Sector Donut */}
        <Card className="animate-slide-up">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-primary" />
              섹터 배분
            </CardTitle>
          </CardHeader>
          <CardContent>
            {analysis && analysis.sector_allocations.length > 0 ? (
              <div className="flex flex-col items-center">
                <ResponsiveContainer width="100%" height={260}>
                  <PieChart>
                    <Pie
                      data={analysis.sector_allocations}
                      cx="50%"
                      cy="50%"
                      innerRadius={60}
                      outerRadius={100}
                      dataKey="total_value_usd"
                      nameKey="sector"
                      paddingAngle={2}
                      animationDuration={600}
                    >
                      {analysis.sector_allocations.map((entry, i) => (
                        <Cell key={entry.sector} fill={getSectorColor(entry.sector, i)} />
                      ))}
                    </Pie>
                    <RechartsTooltip content={<PieTooltip />} />
                    {/* Center label */}
                    <text
                      x="50%"
                      y="46%"
                      textAnchor="middle"
                      className="fill-muted-foreground text-[10px]"
                    >
                      총 평가금액
                    </text>
                    <text
                      x="50%"
                      y="56%"
                      textAnchor="middle"
                      className="fill-foreground font-numeric text-sm font-semibold"
                    >
                      {formatCurrency(analysis.total_market_value_usd, 'USD')}
                    </text>
                  </PieChart>
                </ResponsiveContainer>
                {/* Legend */}
                <div className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 mt-2">
                  {analysis.sector_allocations.map((s, i) => (
                    <div key={s.sector} className="flex items-center gap-1.5 text-xs">
                      <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: getSectorColor(s.sector, i) }} />
                      <span className="text-muted-foreground">{s.sector}</span>
                      <span className="font-numeric font-medium">{s.percentage.toFixed(1)}%</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center h-[260px] text-muted-foreground text-sm">
                {analysisLoading ? '분석 중...' : '분석 데이터가 없습니다'}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Performance Contributors */}
        <Card className="animate-slide-up">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-profit" />
              수익 기여 종목
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Top Gainers */}
            {topGainers.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-2">상위 수익 종목</p>
                <div className="space-y-1.5">
                  {topGainers.map((p) => (
                    <div key={p.ticker} className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-muted/40 transition-colors">
                      <div className="flex items-center gap-2">
                        <TrendingUp className="h-3 w-3 text-profit" />
                        <span className="font-medium text-sm">{p.ticker}</span>
                        <span className="text-xs text-muted-foreground">{p.longName?.split(' ').slice(0, 2).join(' ')}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-profit font-numeric text-sm font-semibold">
                          {formatCurrency(p.unrealized_pl_usd, 'USD')}
                        </span>
                        <span className="text-profit font-numeric text-xs ml-1.5">
                          {formatPercent(p.unrealized_pl_percent)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top Losers */}
            {topLosers.length > 0 && (
              <div>
                <p className="text-xs text-muted-foreground mb-2">하위 손실 종목</p>
                <div className="space-y-1.5">
                  {topLosers.map((p) => (
                    <div key={p.ticker} className="flex items-center justify-between py-1.5 px-2 rounded-md hover:bg-muted/40 transition-colors">
                      <div className="flex items-center gap-2">
                        <TrendingDown className="h-3 w-3 text-loss" />
                        <span className="font-medium text-sm">{p.ticker}</span>
                        <span className="text-xs text-muted-foreground">{p.longName?.split(' ').slice(0, 2).join(' ')}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-loss font-numeric text-sm font-semibold">
                          {formatCurrency(p.unrealized_pl_usd, 'USD')}
                        </span>
                        <span className="text-loss font-numeric text-xs ml-1.5">
                          {formatPercent(p.unrealized_pl_percent)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {topGainers.length === 0 && topLosers.length === 0 && (
              <div className="flex items-center justify-center h-32 text-muted-foreground text-sm">
                데이터가 없습니다
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Concentration Warnings */}
      {analysis && analysis.concentration_warnings.length > 0 && (
        <Card className="border-amber-500/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2 text-amber-500">
              <ShieldAlert className="h-4 w-4" />
              집중도 경고
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {analysis.concentration_warnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 text-sm px-3 py-2 rounded-lg bg-amber-500/5 border border-amber-500/15"
                >
                  <ShieldAlert className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <span className="text-muted-foreground">{w.message}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
