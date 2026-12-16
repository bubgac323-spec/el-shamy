import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Bell, CheckCheck, CreditCard, Info, UserCheck } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { markAllNotificationsRead, markNotificationRead, subscribeNotifications } from '@/services/notifications';
import { formatRelativeTime, cn, formatNumber } from '@/lib/utils';
import { useClickOutside } from '@/hooks/useClickOutside';
import { Button } from '@/components/ui';
import type { AppNotification, NotificationType } from '@/types/models';

const ICONS: Record<NotificationType, typeof Info> = {
  payment: CreditCard,
  exam: Award,
  attendance: UserCheck,
  system: Info,
};

export function NotificationsMenu() {
  const { profile } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const ref = useClickOutside<HTMLDivElement>(() => setOpen(false), open);

  useEffect(() => {
    if (!profile) return;
    return subscribeNotifications(
      profile.uid,
      (notifications) => setItems(notifications),
      () => setItems([]),
    );
  }, [profile]);

  if (!profile) return null;

  const handleOpen = async (notification: AppNotification) => {
    setOpen(false);
    try {
      await markNotificationRead(profile.uid, notification.id);
    } catch {
      // الإشعار سيبقى ظاهراً حتى التحديث القادم
    }
  };

  const handleMarkAll = async () => {
    try {
      await markAllNotificationsRead(profile.uid);
      setItems([]);
    } catch {
      // تجاهل
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-fg transition-colors hover:bg-surface-2"
        aria-label={items.length > 0 ? `الإشعارات (${formatNumber(items.length)} غير مقروءة)` : 'الإشعارات'}
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {items.length > 0 && (
          <span className="absolute -top-0.5 -end-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white">
            {items.length > 9 ? '+٩' : formatNumber(items.length)}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-line bg-surface shadow-card animate-slide-down">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-bold">الإشعارات</p>
            {items.length > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAll()}
                className="inline-flex items-center gap-1 text-xs font-semibold text-gold-700 hover:underline dark:text-gold-300"
              >
                <CheckCheck className="h-3.5 w-3.5" aria-hidden />
                تحديد الكل كمقروء
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted">لا توجد إشعارات جديدة حالياً.</p>
            ) : (
              items.map((notification) => {
                const Icon = ICONS[notification.type] ?? Info;
                const content = (
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gold-100 text-gold-700 dark:bg-gold-500/15 dark:text-gold-300">
                      <Icon className="h-4 w-4" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-fg">{notification.title}</p>
                      <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">{notification.body}</p>
                      <p className="mt-1 text-[11px] text-muted/80">{formatRelativeTime(notification.createdAt)}</p>
                    </div>
                  </div>
                );
                return notification.link ? (
                  <Link
                    key={notification.id}
                    to={notification.link}
                    onClick={() => void handleOpen(notification)}
                    className={cn('block border-b border-line/70 px-4 py-3 transition-colors last:border-b-0 hover:bg-surface-2')}
                  >
                    {content}
                  </Link>
                ) : (
                  <button
                    key={notification.id}
                    type="button"
                    onClick={() => void handleOpen(notification)}
                    className="block w-full border-b border-line/70 px-4 py-3 text-start transition-colors last:border-b-0 hover:bg-surface-2"
                  >
                    {content}
                  </button>
                );
              })
            )}
          </div>
          <div className="border-t border-line p-2">
            <Button variant="ghost" size="sm" fullWidth onClick={() => setOpen(false)} className="text-muted">
              إغلاق
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
