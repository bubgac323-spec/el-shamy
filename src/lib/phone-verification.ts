import { VERIFY_WHATSAPP_NUMBER } from '@/lib/constants';
import { normalizePhone } from '@/lib/utils';

/** حروف وأرقام واضحة، من غير 0/O و1/I عشان الكود ما يتقراش غلط في واتساب */
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/** كود تحقق قصير (6 حروف/أرقام) بيتكتب في رسالة واتساب */
export function generateVerificationCode(): string {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let code = '';
  for (const byte of bytes) code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  return code;
}

/** هل الكود اللي المستر شافه في واتساب يطابق الكود المحفوظ؟ (مقارنة بسيطة بعد التنظيف) */
export function isSameCode(input: string, stored: string): boolean {
  return input.replace(/\s+/g, '').toUpperCase() === stored.replace(/\s+/g, '').toUpperCase();
}

/** نص الرسالة اللي الطالب بيبعتها بنفسه من واتسابه */
export function verificationMessage(name: string, code: string): string {
  return `تأكيد رقم حسابي على منصة الشامي\nالاسم: ${name.trim()}\nالكود: ${code}`;
}

/** رابط واتساب جاهز: بيفتح واتساب الطالب برسالة مكتوبة، وهو اللي بيبعتها بنفسه */
export function verificationWhatsappHref(name: string, code: string): string {
  const text = encodeURIComponent(verificationMessage(name, code));
  return `https://wa.me/${VERIFY_WHATSAPP_NUMBER}?text=${text}`;
}

/** الرقم اللي الطالب هيبعت عليه — للعرض في الشاشة */
export function verificationDisplayNumber(): string {
  return normalizePhone(VERIFY_WHATSAPP_NUMBER);
}
