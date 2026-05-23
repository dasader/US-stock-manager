import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { splitsApi } from '@/services/api';
import type { StockSplitPreview } from '@/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/hooks/useToast';
import { useInvalidateQueries } from '@/hooks/useInvalidateQueries';
import { useMutationWithToast } from '@/hooks/useMutationWithToast';
import { Loader2, Eye, AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

export default function SplitSection() {
  const { toast } = useToast();
  const invalidate = useInvalidateQueries();

  const [formData, setFormData] = useState({
    ticker: '',
    split_date: new Date().toISOString().split('T')[0],
    ratio_from: '',
    ratio_to: '',
    note: '',
  });
  const [previewData, setPreviewData] = useState<StockSplitPreview | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);

  const { data: splits, isLoading: splitsLoading } = useQuery({
    queryKey: ['stock-splits'],
    queryFn: async () => (await splitsApi.getAll()).data,
  });

  const validateForm = (): boolean => {
    if (!formData.ticker || !formData.split_date || !formData.ratio_from || !formData.ratio_to) {
      toast({ title: '입력 오류', description: '티커, 날짜, 비율을 모두 입력해주세요.', variant: 'destructive' });
      return false;
    }
    const rf = parseFloat(formData.ratio_from);
    const rt = parseFloat(formData.ratio_to);
    if (isNaN(rf) || isNaN(rt) || rf <= 0 || rt <= 0) {
      toast({ title: '입력 오류', description: '비율은 0보다 큰 숫자여야 합니다.', variant: 'destructive' });
      return false;
    }
    return true;
  };

  const handlePreview = async () => {
    if (!validateForm()) return;
    setPreviewLoading(true);
    try {
      const resp = await splitsApi.preview({
        ticker: formData.ticker.toUpperCase(),
        split_date: formData.split_date,
        ratio_from: parseFloat(formData.ratio_from),
        ratio_to: parseFloat(formData.ratio_to),
      });
      setPreviewData(resp.data);
      setShowPreview(true);
    } catch (err: any) {
      toast({ title: '미리보기 실패', description: err.message || '오류가 발생했습니다.', variant: 'destructive' });
    } finally {
      setPreviewLoading(false);
    }
  };

  const createSplitMutation = useMutationWithToast(
    (apply: boolean) =>
      splitsApi.create(
        {
          ticker: formData.ticker.toUpperCase(),
          split_date: formData.split_date,
          ratio_from: parseFloat(formData.ratio_from),
          ratio_to: parseFloat(formData.ratio_to),
          note: formData.note || undefined,
        },
        apply,
      ),
    {
      errorMessage: '분할/병합 실패',
      onSuccess: (_resp, apply) => {
        invalidate.afterSplitApplied();
        toast({
          title: apply ? '분할/병합 적용 완료' : '분할/병합 등록 완료',
          description: apply
            ? '거래 내역이 성공적으로 조정되었습니다.'
            : '등록되었습니다. 목록에서 "적용" 버튼으로 실행하세요.',
          variant: 'success',
        });
        setFormData({ ticker: '', split_date: new Date().toISOString().split('T')[0], ratio_from: '', ratio_to: '', note: '' });
        setShowPreview(false);
        setPreviewData(null);
      },
    },
  );

  const applySplitMutation = useMutationWithToast(
    (splitId: number) => splitsApi.apply(splitId, true),
    {
      errorMessage: '적용 실패',
      onSuccess: () => {
        invalidate.afterSplitApplied();
        toast({ title: '적용 완료', description: '분할/병합이 성공적으로 적용되었습니다.', variant: 'success' });
      },
    },
  );

  const handleCreateAndApply = () => {
    if (!validateForm()) return;
    if (window.confirm('분할/병합을 생성하고 즉시 적용하시겠습니까?\n이 작업은 되돌릴 수 없습니다.')) {
      createSplitMutation.mutate(true);
    }
  };

  const formDisabled = !formData.ticker || !formData.split_date || !formData.ratio_from || !formData.ratio_to;

  return (
    <div className="space-y-6">
      {/* Form */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <Label htmlFor="sp-ticker">티커 *</Label>
          <Input id="sp-ticker" value={formData.ticker} onChange={(e) => setFormData({ ...formData, ticker: e.target.value.toUpperCase() })} placeholder="예: TQQQ" />
        </div>
        <div>
          <Label htmlFor="sp-date">분할/병합 날짜 *</Label>
          <Input id="sp-date" type="date" value={formData.split_date} onChange={(e) => setFormData({ ...formData, split_date: e.target.value })} />
        </div>
        <div>
          <Label htmlFor="sp-from">분할 전 비율 *</Label>
          <Input id="sp-from" type="number" step="0.01" min="0" value={formData.ratio_from} onChange={(e) => setFormData({ ...formData, ratio_from: e.target.value })} placeholder="예: 1" />
        </div>
        <div>
          <Label htmlFor="sp-to">분할 후 비율 *</Label>
          <Input id="sp-to" type="number" step="0.01" min="0" value={formData.ratio_to} onChange={(e) => setFormData({ ...formData, ratio_to: e.target.value })} placeholder="예: 10 (분할) 또는 0.2 (병합)" />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="sp-note">메모</Label>
          <Input id="sp-note" value={formData.note} onChange={(e) => setFormData({ ...formData, note: e.target.value })} placeholder="선택사항" />
        </div>
      </div>

      <div className="flex gap-2 flex-wrap">
        <Button variant="outline" onClick={handlePreview} disabled={previewLoading || formDisabled}>
          {previewLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
          미리보기
        </Button>
        <Button onClick={handleCreateAndApply} disabled={createSplitMutation.isPending || formDisabled}>
          {createSplitMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
          생성 및 적용
        </Button>
      </div>

      {/* Preview */}
      {showPreview && previewData && (
        <Card className="border-[#D4A853]/30">
          <CardContent className="p-4 space-y-4">
            <h4 className="font-semibold text-sm text-[#D4A853] uppercase tracking-wider">미리보기</h4>
            {previewData.warning && (
              <div className="flex items-center gap-2 p-3 rounded bg-yellow-500/10 border border-yellow-500/20 text-sm">
                <AlertTriangle className="h-4 w-4 text-yellow-500 shrink-0" />
                <span>{previewData.warning}</span>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-muted-foreground">영향받을 거래</span>
                <p className="text-lg font-semibold tabular-nums">{previewData.trades_count}건</p>
              </div>
              <div>
                <span className="text-muted-foreground">영향받을 계정</span>
                <p className="text-lg font-semibold tabular-nums">{previewData.accounts_count}개</p>
              </div>
            </div>
            {previewData.sample_trades.length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>계정</TableHead>
                      <TableHead>유형</TableHead>
                      <TableHead>거래일</TableHead>
                      <TableHead className="text-right">기존 수량</TableHead>
                      <TableHead className="text-right">기존 단가</TableHead>
                      <TableHead className="text-right">수정 수량</TableHead>
                      <TableHead className="text-right">수정 단가</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {previewData.sample_trades.map((t, i) => (
                      <TableRow key={i}>
                        <TableCell>{t.account_name}</TableCell>
                        <TableCell>{t.side}</TableCell>
                        <TableCell className="tabular-nums">{t.trade_date}</TableCell>
                        <TableCell className="text-right tabular-nums">{t.old_shares.toFixed(2)}</TableCell>
                        <TableCell className="text-right tabular-nums">${t.old_price_usd.toFixed(2)}</TableCell>
                        <TableCell className="text-right tabular-nums">{t.new_shares.toFixed(2)}</TableCell>
                        <TableCell className="text-right tabular-nums">${t.new_price_usd.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* History */}
      <div>
        <h4 className="font-semibold text-sm mb-3">분할/병합 이력</h4>
        {splitsLoading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : !splits || splits.length === 0 ? (
          <p className="text-center text-muted-foreground text-sm py-6">등록된 분할/병합이 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>티커</TableHead>
                  <TableHead>날짜</TableHead>
                  <TableHead>유형</TableHead>
                  <TableHead>비율</TableHead>
                  <TableHead>적용 여부</TableHead>
                  <TableHead className="text-right">영향 거래</TableHead>
                  <TableHead>작업</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {splits.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{s.ticker}</TableCell>
                    <TableCell className="tabular-nums">{s.split_date}</TableCell>
                    <TableCell>{s.split_type === 'SPLIT' ? '분할' : '병합'}</TableCell>
                    <TableCell className="tabular-nums">{s.ratio_from}:{s.ratio_to}</TableCell>
                    <TableCell>
                      {s.applied_at ? (
                        <span className="inline-flex items-center gap-1 text-emerald-500 text-xs"><CheckCircle className="h-3.5 w-3.5" />적용됨</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-muted-foreground text-xs"><XCircle className="h-3.5 w-3.5" />미적용</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{s.trades_affected ?? '-'}</TableCell>
                    <TableCell>
                      {!s.applied_at && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={applySplitMutation.isPending}
                          onClick={() => {
                            if (window.confirm(`${s.ticker}의 분할/병합을 적용하시겠습니까? 되돌릴 수 없습니다.`)) {
                              applySplitMutation.mutate(s.id);
                            }
                          }}
                        >
                          {applySplitMutation.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : '적용'}
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
