import { useState } from 'react';
import { ShieldCheck, UserMinus, UserPlus } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { findUserByEmail, listAdmins, setUserRole } from '@/services/admin';
import { getErrorMessage } from '@/lib/errors';
import { Badge, Button, Card, Field, Input, LoadingBlock } from '@/components/ui';

/** إدارة حسابات المشرفين — من لوحة التحكم فقط (بدون Firebase Console) */
export function AdminsCard() {
  const { user } = useAuth();
  const toast = useToast();
  const { data: admins, loading, reload } = useAsync(listAdmins, []);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);

  const handlePromote = async () => {
    const target = email.trim();
    if (!target) {
      toast.error('اكتب البريد الإلكتروني للحساب أولاً.');
      return;
    }
    setBusy(true);
    try {
      const found = await findUserByEmail(target);
      if (!found) {
        toast.error('لا يوجد حساب مسجّل بهذا البريد. اطلب منه إنشاء حساب من صفحة التسجيل أولاً.');
        return;
      }
      if (found.role === 'admin') {
        toast.info('هذا الحساب مشرف بالفعل.');
        return;
      }
      await setUserRole(found.uid, 'admin');
      toast.success(`تم ترقية ${found.name} إلى مشرف.`);
      setEmail('');
      reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر ترقية الحساب.'));
    } finally {
      setBusy(false);
    }
  };

  const handleDemote = async (uid: string, name: string) => {
    setBusy(true);
    try {
      await setUserRole(uid, 'student');
      toast.success(`تم إرجاع ${name} إلى حساب طالب.`);
      reload();
    } catch (error) {
      toast.error(getErrorMessage(error, 'تعذّر تعديل صلاحية الحساب.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <ShieldCheck className="h-5 w-5 text-gold-600 dark:text-gold-300" aria-hidden />
        حسابات المشرفين
      </h2>
      <p className="mt-1 text-xs text-muted">
        اكتب البريد الإلكتروني لأي حساب مسجّل لترقيته إلى مشرف يدخل لوحة التحكم. الحساب المُرقّى يحتاج تسجيل الخروج والدخول مرة أخرى.
      </p>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field label="البريد الإلكتروني للحساب" htmlFor="admin-email" className="flex-1">
          <Input
            id="admin-email"
            type="email"
            dir="ltr"
            className="text-start"
            placeholder="teacher@example.com"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Button type="button" variant="gold" loading={busy} onClick={() => void handlePromote()} icon={<UserPlus className="h-4 w-4" aria-hidden />}>
          ترقية إلى مشرف
        </Button>
      </div>

      <div className="mt-5">
        {loading && !admins ? (
          <LoadingBlock rows={2} />
        ) : !admins || admins.length === 0 ? (
          <p className="text-sm text-muted">لا يوجد مشرفون مسجّلون.</p>
        ) : (
          <ul className="space-y-2">
            {admins.map((admin) => {
              const isMe = admin.uid === user?.uid;
              return (
                <li key={admin.uid} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-3">
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-bold">
                      {admin.name}
                      {isMe && <Badge variant="gold">أنت</Badge>}
                    </p>
                    <p className="truncate text-xs text-muted" dir="ltr">
                      {admin.email}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-red-600"
                    disabled={busy || isMe || admins.length <= 1}
                    onClick={() => void handleDemote(admin.uid, admin.name)}
                    icon={<UserMinus className="h-4 w-4" aria-hidden />}
                  >
                    إرجاع طالباً
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}
