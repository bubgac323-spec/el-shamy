import { backend } from '@/lib/backend';
import { MAX_RECEIPT_DATA_URL_CHARS, PAYMENT_METHOD_LABEL } from '@/lib/constants';
import { generateId, isReceiptDataUrl, normalizePhone } from '@/lib/utils';
import type { PaymentMethod } from '@/types/models';
import type { CreatePaymentInput, PaymentInstructions, PaymentProvider, PaymentSubmission } from './types';

const { db } = backend;

/**
 * مزوّد الدفع اليدوي (الطريقة الشائعة في مصر):
 * تحويل فودافون كاش أو إنستاباي ثم رفع الإيصال ورقم العملية، ومراجعة الأدمن.
 */
export const manualTransferProvider: PaymentProvider = {
  id: 'manual-transfer',
  name: 'تحويل يدوي (فودافون كاش / إنستاباي)',
  requiresManualReview: true,

  getMethods(): PaymentMethod[] {
    return ['vodafone_cash', 'instapay'];
  },

  getInstructions(course, settings, method): PaymentInstructions {
    const target = method === 'vodafone_cash' ? settings.vodafoneCashNumber : settings.instapayAddress;
    return {
      method,
      label: PAYMENT_METHOD_LABEL[method],
      target,
      amount: course.price,
      notes: settings.paymentNotes,
    };
  },

  async submit(input: CreatePaymentInput): Promise<PaymentSubmission> {
    // الإيصال صورة فقط (jpeg/png/webp) — لا روابط خارجية تُعرض للمستر
    const receipt = input.receiptUrl.trim();
    if (!isReceiptDataUrl(receipt)) {
      throw new Error('صورة الإيصال غير صالحة. أرفق صورة JPG أو PNG أو WEBP من جهازك.');
    }
    if (receipt.length > MAX_RECEIPT_DATA_URL_CHARS) {
      throw new Error('حجم الإيصال كبير جداً. اختر صورة أوضح وأصغر ثم أعد المحاولة.');
    }
    const id = generateId();
    // فودافون كاش: رقم موبايل ← نوحّده. إنستاباي: قد يكون عنوان دفع (name@instapay) ← نحفظه كما هو
    const sender = input.senderNumber.trim();
    const senderNumber = /^[+\d\s()\-٠-٩]+$/.test(sender) ? normalizePhone(sender) : sender.toLowerCase();
    await db.setDoc(db.doc(`paymentRequests/${id}`), {
      id,
      uid: input.user.uid,
      userName: input.user.name,
      userPhone: input.user.phone,
      userGrade: input.user.grade,
      courseId: input.course.id,
      courseTitle: input.course.title,
      amount: input.course.price,
      method: input.method,
      senderNumber,
      transactionRef: input.transactionRef.trim(),
      receiptUrl: receipt,
      status: 'pending',
      rejectionReason: null,
      createdAt: db.serverTimestamp(),
      reviewedAt: null,
      reviewedBy: null,
    });
    return { requestId: id, status: 'pending', requiresReview: true, checkoutUrl: null };
  },
};
