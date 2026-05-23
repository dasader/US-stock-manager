import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountsApi } from '@/services/api';
import type { Account, Currency } from '@/types';
import { CurrencyBadge } from '@/components/accounts/CurrencyBadge';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/useToast';
import { useInvalidateQueries } from '@/hooks/useInvalidateQueries';
import { useMutationWithToast } from '@/hooks/useMutationWithToast';
import { Plus, Edit2, Trash2, Check, X, Loader2 } from 'lucide-react';

export default function AccountSection() {
  const { toast } = useToast();
  const invalidate = useInvalidateQueries();

  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [formData, setFormData] = useState({ name: '', description: '', is_active: true, base_currency: 'USD' as Currency });

  const { data: accounts, isLoading } = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await accountsApi.getAll()).data,
  });

  const resetForm = () => {
    setFormData({ name: '', description: '', is_active: true, base_currency: 'USD' });
  };

  const createMutation = useMutationWithToast(
    (data: Omit<Account, 'id' | 'created_at' | 'updated_at'>) => accountsApi.create(data),
    {
      errorMessage: '계정 생성 실패',
      onSuccess: () => {
        invalidate.afterAccountChange();
        resetForm();
        setIsCreating(false);
        toast({ title: '계정 생성 완료', description: '계정이 성공적으로 생성되었습니다.', variant: 'success' });
      },
    },
  );

  const updateMutation = useMutationWithToast(
    ({ id, data }: { id: number; data: Partial<Account> }) => accountsApi.update(id, data),
    {
      errorMessage: '계정 수정 실패',
      onSuccess: () => {
        invalidate.afterAccountChange();
        setEditingId(null);
        resetForm();
        setIsCreating(false);
        toast({ title: '계정 수정 완료', description: '계정이 성공적으로 수정되었습니다.', variant: 'success' });
      },
    },
  );

  const deleteMutation = useMutationWithToast(
    (id: number) => accountsApi.delete(id),
    {
      errorMessage: '계정 삭제 실패',
      onSuccess: () => {
        invalidate.afterAccountChange();
        toast({ title: '계정 삭제 완료', description: '계정이 삭제되었습니다.', variant: 'success' });
      },
    },
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      toast({ title: '입력 오류', description: '계정명은 필수입니다.', variant: 'destructive' });
      return;
    }
    if (editingId) {
      updateMutation.mutate({ id: editingId, data: { name: formData.name.trim(), description: formData.description.trim() || undefined, is_active: formData.is_active, base_currency: formData.base_currency } });
    } else {
      createMutation.mutate({ name: formData.name.trim(), description: formData.description.trim() || '', is_active: formData.is_active, base_currency: formData.base_currency });
    }
  };

  const handleEdit = (account: Account) => {
    setEditingId(account.id);
    setFormData({ name: account.name, description: account.description || '', is_active: account.is_active, base_currency: account.base_currency ?? 'USD' });
    setIsCreating(true);
  };

  const handleCancel = () => {
    setIsCreating(false);
    setEditingId(null);
    resetForm();
  };

  const handleDelete = (id: number) => {
    if (id === 1) return;
    if (window.confirm('정말로 이 계정을 삭제하시겠습니까?\n\n이 계정에 거래 내역이나 현금 거래가 있으면 삭제할 수 없습니다.')) {
      deleteMutation.mutate(id);
    }
  };

  const handleToggleActive = (account: Account) => {
    if (account.id === 1 && account.is_active) {
      toast({ title: '비활성화 불가', description: '기본 계정은 비활성화할 수 없습니다.', variant: 'destructive' });
      return;
    }
    updateMutation.mutate({ id: account.id, data: { is_active: !account.is_active } });
  };

  if (isLoading) {
    return <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" /> 불러오는 중...</div>;
  }

  return (
    <div className="space-y-5">
      {/* Add / Edit form */}
      {isCreating ? (
        <Card className="p-5 border-[#D4A853]/30">
          <form onSubmit={handleSubmit} className="space-y-4">
            <h3 className="font-semibold text-sm uppercase tracking-wider text-[#D4A853]">
              {editingId ? '계정 수정' : '새 계정 생성'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="acc-name">계정명 *</Label>
                <Input id="acc-name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="예: 키움증권" required />
              </div>
              <div>
                <Label htmlFor="acc-desc">설명</Label>
                <Input id="acc-desc" value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="선택사항" />
              </div>
              <div>
                <Label htmlFor="acc-currency">기준 통화</Label>
                <select
                  id="acc-currency"
                  value={formData.base_currency}
                  onChange={(e) => setFormData({ ...formData, base_currency: e.target.value as Currency })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="USD">USD (미국)</option>
                  <option value="KRW">KRW (한국)</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="acc-active" checked={formData.is_active} onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })} className="h-4 w-4 accent-[#D4A853]" />
              <Label htmlFor="acc-active" className="cursor-pointer">활성 계정</Label>
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {createMutation.isPending || updateMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {editingId ? '수정' : '생성'}
              </Button>
              <Button type="button" variant="outline" onClick={handleCancel}>취소</Button>
            </div>
          </form>
        </Card>
      ) : (
        <Button variant="outline" size="sm" onClick={() => setIsCreating(true)}>
          <Plus className="mr-1.5 h-4 w-4" /> 새 계정 추가
        </Button>
      )}

      {/* Account cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {accounts?.map((account) => (
          <Card
            key={account.id}
            className={`relative overflow-hidden ${
              account.is_active ? 'border-l-[3px] border-l-emerald-500' : 'border-l-[3px] border-l-muted-foreground/30 opacity-70'
            }`}
          >
            <CardContent className="p-4 space-y-3">
              <div className="flex justify-between items-start">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold truncate">{account.name}</span>
                    <CurrencyBadge currency={account.base_currency ?? 'USD'} />
                    {account.id === 1 && (
                      <span className="shrink-0 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[#D4A853]/15 text-[#D4A853] rounded">기본</span>
                    )}
                  </div>
                  {account.description && (
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{account.description}</p>
                  )}
                </div>
                <div className="flex gap-0.5 shrink-0">
                  <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => handleEdit(account)}>
                    <Edit2 className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className={`h-7 w-7 p-0 ${account.id === 1 ? 'opacity-20 cursor-not-allowed' : ''}`}
                    onClick={() => handleDelete(account.id)}
                    disabled={deleteMutation.isPending || account.id === 1}
                    title={account.id === 1 ? '기본 계정은 삭제할 수 없습니다' : '삭제'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="flex items-center justify-between pt-2 border-t">
                <span className="text-xs font-medium">
                  {account.is_active ? (
                    <span className="flex items-center text-emerald-500"><Check className="h-3.5 w-3.5 mr-1" />활성</span>
                  ) : (
                    <span className="flex items-center text-muted-foreground"><X className="h-3.5 w-3.5 mr-1" />비활성</span>
                  )}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs px-2"
                  onClick={() => handleToggleActive(account)}
                  disabled={updateMutation.isPending || (account.id === 1 && account.is_active)}
                >
                  {account.is_active ? '비활성화' : '활성화'}
                </Button>
              </div>
              <div className="text-[10px] text-muted-foreground tabular-nums">
                생성일: {new Date(account.created_at).toLocaleDateString('ko-KR')}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {accounts?.length === 0 && (
        <p className="text-center text-muted-foreground py-6 text-sm">등록된 계정이 없습니다.</p>
      )}
    </div>
  );
}
