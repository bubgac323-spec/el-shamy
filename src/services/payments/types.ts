import type { AppUser, Course, PaymentMethod, PaymentSettings, PaymentStatus } from '@/types/models';

export interface PaymentInstructions {
  method: PaymentMethod;
  label: string;
  /** الرقم أو العنوان الذي يُحوَّل إليه المبلغ */
  target: string;
  amount: number;
  notes: string;
}

export interface CreatePaymentInput {
  user: AppUser;
  course: Course;
  method: PaymentMethod;
  senderNumber: string;
  transactionRef: string;
  /** رابط صورة الإيصال (data URL مضغوط أو رابط خارجي) */
  receiptUrl: string;
}

export interface PaymentSubmission {
  requestId: string;
  status: PaymentStatus;
  /** true: الطلب ينتظر مراجعة الأدمن — false: تفعيل تلقائي عبر بوابة دفع */
  requiresReview: boolean;
  /** رابط الدفع الخارجي (للبوابات الآلية مستقبلاً) */
  checkoutUrl: string | null;
}

/**
 * عقد طبقة الدفع. أي بوابة جديدة (Paymob مثلاً) تُنفّذ هذه الواجهة
 * وتُسجَّل في PaymentService بدون تعديل أي كود آخر في المنصة.
 */
export interface PaymentProvider {
  readonly id: string;
  readonly name: string;
  readonly requiresManualReview: boolean;
  getMethods(): PaymentMethod[];
  getInstructions(course: Course, settings: PaymentSettings, method: PaymentMethod): PaymentInstructions;
  submit(input: CreatePaymentInput): Promise<PaymentSubmission>;
}
