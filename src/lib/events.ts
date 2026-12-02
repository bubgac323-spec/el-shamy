import { useEffect } from 'react';

const STATS_EVENT = 'el-shamy:stats-refresh';

/** يُطلق بعد أي إجراء يغيّر إحصائيات لوحة التحكم (قبول/رفض طلب، إضافة طالب…) */
export function emitStatsRefresh(): void {
  window.dispatchEvent(new Event(STATS_EVENT));
}

export function useStatsRefresh(callback: () => void): void {
  useEffect(() => {
    const handler = () => callback();
    window.addEventListener(STATS_EVENT, handler);
    return () => window.removeEventListener(STATS_EVENT, handler);
  }, [callback]);
}
