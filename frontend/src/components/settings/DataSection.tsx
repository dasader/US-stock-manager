import { useState, useRef } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { backupApi } from '@/services/api';
import type { BackupCreateRequest, RestorePreview } from '@/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/useToast';
import { Download, Upload, Loader2, Eye, AlertTriangle } from 'lucide-react';

export default function DataSection() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ---- Backup state ----
  const [backupRequest, setBackupRequest] = useState<BackupCreateRequest>({
    include_accounts: true,
    include_trades: true,
    include_cash: true,
    include_dividends: true,
    include_realized_pl: true,
    include_snapshots: true,
    include_settings: true,
    backup_name: '',
  });

  // ---- Restore state ----
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [restoreMode, setRestoreMode] = useState<string>('smart_merge');
  const [accountNameConflict, setAccountNameConflict] = useState<string>('map');
  const [duplicateData, setDuplicateData] = useState<string>('skip');
  const [restoreStep, setRestoreStep] = useState<'upload' | 'preview' | 'restoring'>('upload');
  const [preview, setPreview] = useState<RestorePreview | null>(null);

  // ---- Backup mutation ----
  const backupMutation = useMutation({
    mutationFn: (req: BackupCreateRequest) => backupApi.createDownload(req),
    onSuccess: (response) => {
      const blob = new Blob([response.data], { type: 'application/json' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      link.download = backupRequest.backup_name
        ? `${backupRequest.backup_name}_${ts}.json`
        : `backup_${ts}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast({ title: '백업 완료', description: '백업 파일이 다운로드되었습니다.', variant: 'success' });
    },
    onError: (err: any) => {
      toast({ title: '백업 실패', description: err.message || '오류가 발생했습니다.', variant: 'destructive' });
    },
  });

  // ---- Restore mutations ----
  const previewMutation = useMutation({
    mutationFn: (file: File) =>
      backupApi.restorePreview(file, restoreMode, accountNameConflict, duplicateData),
    onSuccess: (data) => {
      setPreview(data.data);
      setRestoreStep('preview');
    },
    onError: (err: any) => {
      toast({ title: '미리보기 실패', description: err.message || '오류가 발생했습니다.', variant: 'destructive' });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (file: File) =>
      backupApi.restore(file, restoreMode, accountNameConflict, duplicateData),
    onSuccess: (data) => {
      if (data.data.success) {
        toast({ title: '복원 완료', description: data.data.message, variant: 'success' });
        queryClient.invalidateQueries();
        resetRestore();
      } else {
        toast({ title: '복원 실패', description: data.data.message, variant: 'destructive' });
        setRestoreStep('preview');
      }
    },
    onError: (err: any) => {
      toast({ title: '복원 실패', description: err.message || '오류가 발생했습니다.', variant: 'destructive' });
      setRestoreStep('preview');
    },
  });

  const resetRestore = () => {
    setSelectedFile(null);
    setPreview(null);
    setRestoreStep('upload');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setPreview(null);
      setRestoreStep('upload');
    }
  };

  const handleRestorePreview = () => {
    if (!selectedFile) {
      toast({ title: '파일 없음', description: '백업 파일을 선택해주세요.', variant: 'destructive' });
      return;
    }
    previewMutation.mutate(selectedFile);
  };

  const handleRestoreConfirm = () => {
    if (!selectedFile) return;
    if (!window.confirm('복원을 시작하시겠습니까?\n\n복원 모드에 따라 기존 데이터가 변경될 수 있습니다.')) return;
    setRestoreStep('restoring');
    restoreMutation.mutate(selectedFile);
  };

  const checkboxItems: { key: keyof BackupCreateRequest; label: string }[] = [
    { key: 'include_accounts', label: '계정' },
    { key: 'include_trades', label: '거래 내역' },
    { key: 'include_cash', label: '현금 내역' },
    { key: 'include_dividends', label: '배당금' },
    { key: 'include_realized_pl', label: '실현 손익' },
    { key: 'include_snapshots', label: '일일 스냅샷' },
    { key: 'include_settings', label: '설정' },
  ];

  return (
    <div className="space-y-8">
      {/* ---- Backup ---- */}
      <div className="space-y-4">
        <h4 className="font-semibold text-sm uppercase tracking-wider text-[#D4A853] flex items-center gap-2">
          <Download className="h-4 w-4" /> 백업 생성
        </h4>
        <div>
          <Label htmlFor="bk-name">백업 이름 (선택)</Label>
          <Input
            id="bk-name"
            value={backupRequest.backup_name || ''}
            onChange={(e) => setBackupRequest({ ...backupRequest, backup_name: e.target.value })}
            placeholder="예: monthly_backup"
          />
        </div>
        <div>
          <Label className="mb-2 block">백업할 항목</Label>
          <div className="grid grid-cols-2 gap-3">
            {checkboxItems.map(({ key, label }) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer text-sm">
                <input
                  type="checkbox"
                  checked={!!backupRequest[key]}
                  onChange={(e) => setBackupRequest({ ...backupRequest, [key]: e.target.checked })}
                  className="h-4 w-4 accent-[#D4A853]"
                />
                {label}
              </label>
            ))}
          </div>
        </div>
        <Button onClick={() => backupMutation.mutate(backupRequest)} disabled={backupMutation.isPending}>
          {backupMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}
          {backupMutation.isPending ? '생성 중...' : '백업 생성 및 다운로드'}
        </Button>
      </div>

      <hr className="border-border/50" />

      {/* ---- Restore ---- */}
      <div className="space-y-4">
        <h4 className="font-semibold text-sm uppercase tracking-wider text-[#D4A853] flex items-center gap-2">
          <Upload className="h-4 w-4" /> 데이터 복원
        </h4>

        {/* Step: Upload */}
        {restoreStep === 'upload' && (
          <div className="space-y-4">
            <div>
              <Label htmlFor="rs-file">백업 파일 선택 (JSON)</Label>
              <input
                ref={fileInputRef}
                id="rs-file"
                type="file"
                accept=".json"
                onChange={handleFileSelect}
                className="mt-2 block w-full text-sm file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-semibold file:bg-[#D4A853]/10 file:text-[#D4A853] hover:file:bg-[#D4A853]/20 file:cursor-pointer"
              />
              {selectedFile && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>

            {/* Restore mode */}
            <div>
              <Label>복원 모드</Label>
              <div className="mt-2 space-y-1.5">
                {([
                  ['smart_merge', '스마트 병합 (권장) - 기존 데이터와 병합'],
                  ['replace', '전체 교체 - 모든 기존 데이터 삭제 후 복원'],
                  ['append', '추가 - 기존 데이터 유지하고 추가'],
                ] as const).map(([val, label]) => (
                  <label key={val} className="flex items-center gap-2 cursor-pointer text-sm">
                    <input type="radio" value={val} checked={restoreMode === val} onChange={(e) => setRestoreMode(e.target.value)} className="accent-[#D4A853]" />
                    {label}
                  </label>
                ))}
              </div>
            </div>

            {/* Smart merge options */}
            {restoreMode === 'smart_merge' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pl-2 border-l-2 border-[#D4A853]/20">
                <div>
                  <Label className="text-xs">계정 이름 충돌 처리</Label>
                  <div className="mt-1.5 space-y-1">
                    {([
                      ['map', '기존 계정 매핑'],
                      ['overwrite', '덮어쓰기'],
                      ['create_new', '새 이름 생성'],
                    ] as const).map(([val, label]) => (
                      <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                        <input type="radio" value={val} checked={accountNameConflict === val} onChange={(e) => setAccountNameConflict(e.target.value)} className="accent-[#D4A853]" />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
                <div>
                  <Label className="text-xs">중복 데이터 처리</Label>
                  <div className="mt-1.5 space-y-1">
                    {([
                      ['skip', '건너뛰기'],
                      ['add_all', '모두 추가'],
                    ] as const).map(([val, label]) => (
                      <label key={val} className="flex items-center gap-2 cursor-pointer text-xs">
                        <input type="radio" value={val} checked={duplicateData === val} onChange={(e) => setDuplicateData(e.target.value)} className="accent-[#D4A853]" />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <Button onClick={handleRestorePreview} disabled={!selectedFile || previewMutation.isPending} className="w-full sm:w-auto">
              {previewMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Eye className="mr-2 h-4 w-4" />}
              {previewMutation.isPending ? '분석 중...' : '미리보기'}
            </Button>
          </div>
        )}

        {/* Step: Preview */}
        {restoreStep === 'preview' && preview && (
          <div className="space-y-4">
            {preview.warnings.length > 0 && (
              <div className="rounded p-3 bg-yellow-500/10 border border-yellow-500/20 text-sm space-y-1">
                <div className="flex items-center gap-2 font-semibold"><AlertTriangle className="h-4 w-4 text-yellow-500" /> 경고</div>
                <ul className="list-disc list-inside text-xs space-y-0.5">
                  {preview.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {([
                ['계정', `복원: ${preview.accounts_to_restore}`, `매핑: ${preview.accounts_to_map} | 생성: ${preview.accounts_to_create}`],
                ['거래 내역', `복원: ${preview.trades_to_restore}`, `중복: ${preview.trades_duplicate}`],
                ['현금', `${preview.cash_to_restore}`, ''],
                ['배당금', `${preview.dividends_to_restore}`, ''],
                ['실현 손익', `${preview.realized_pl_to_restore}`, ''],
                ['스냅샷', `${preview.snapshots_to_restore}`, ''],
              ] as const).map(([label, main, sub], i) => (
                <div key={i} className="rounded-md bg-muted/50 p-3">
                  <div className="text-[11px] text-muted-foreground">{label}</div>
                  <div className="text-sm font-semibold tabular-nums">{main}</div>
                  {sub && <div className="text-[10px] text-muted-foreground tabular-nums">{sub}</div>}
                </div>
              ))}
            </div>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setRestoreStep('upload')}>뒤로</Button>
              <Button onClick={handleRestoreConfirm} disabled={restoreMutation.isPending}>
                {restoreMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {restoreMutation.isPending ? '복원 중...' : '복원 실행'}
              </Button>
            </div>
          </div>
        )}

        {/* Step: Restoring */}
        {restoreStep === 'restoring' && (
          <div className="text-center py-8 space-y-3">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-[#D4A853]" />
            <p className="font-semibold">복원 중...</p>
            <p className="text-xs text-muted-foreground">잠시만 기다려주세요.</p>
          </div>
        )}
      </div>

      {/* Info note */}
      <div className="text-xs text-muted-foreground space-y-1 pt-2">
        <p className="font-medium">참고:</p>
        <ul className="list-disc list-inside space-y-0.5 ml-1">
          <li>백업 파일은 JSON 형식으로 저장됩니다.</li>
          <li>캐시 데이터(환율, 시세)는 백업에 포함되지 않습니다.</li>
          <li>정기적으로 백업을 생성하는 것을 권장합니다.</li>
        </ul>
      </div>
    </div>
  );
}
