export interface StorageAdapter {
  /** يرفع ملفاً ويُرجع رابط التحميل (للملفات العامة فقط) */
  upload(path: string, blob: Blob, contentType: string, onProgress?: (percent: number) => void): Promise<string>;
  /** يجلب رابط ملف خاص بعد التحقق من الصلاحية */
  getUrl(path: string): Promise<string>;
  remove(path: string): Promise<void>;
}
