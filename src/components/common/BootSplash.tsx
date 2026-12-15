/**
 * شاشة تحميل بسيطة بنفس شكل الحالة الثابتة اللي في index.html،
 * بتستخدم كـ fallback لأي Suspense في أول تحميل عشان الصفحة ما تبقاش فاضية.
 */
export function BootSplash() {
  return (
    <div className="fixed inset-0 grid place-content-center gap-3.5 bg-bg text-center text-fg">
      <span
        aria-hidden
        className="mx-auto grid h-14 w-14 place-items-center rounded-[18px] bg-primary text-[26px] font-extrabold leading-none text-primary-fg"
      >
        ش
      </span>
      <p role="status" className="text-sm font-semibold opacity-85">
        جارٍ التحميل…
      </p>
    </div>
  );
}
