import { getPaymentSettings } from '@/services/settings';
import { useAsync } from './useAsync';
import type { PaymentSettings } from '@/types/models';

/** بيانات الدفع مع كاش 30 دقيقة */
export function usePaymentSettings() {
  return useAsync<PaymentSettings>(getPaymentSettings, []);
}
