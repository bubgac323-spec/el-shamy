import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { activationDurationLabel, formatCode, normalizeCode } from '@/services/codes';
import { getCode } from '@/services/codes';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { useDocumentMeta } from '@/hooks/useDocumentMeta';
import { Button, LoadingBlock } from '@/components/ui';
import { ACTIVATION_CODES_MAX_BATCH } from '@/lib/constants';
import type { ActivationCode } from '@/types/models';

/** عنوان الموقع الحقيقي الذي سيفتحه الطالب بعد مسح الكود */
function dashboardUrl(code: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/dashboard?code=${formatCode(code)}`;
}

export default function CodesPrintPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { data: settings } = useSiteSettings();
  const [codes, setCodes] = useState<ActivationCode[]>([]);
  const [loading, setLoading] = useState(true);

  useDocumentMeta({ title: 'طباعة أكواد التفعيل', description: 'كوبونات أكواد التفعيل جاهزة للطباعة.', noIndex: true });

  const requested = useMemo(() => {
    const raw = params.get('codes') ?? '';
    const list = raw
      .split(',')
      .map((value) => normalizeCode(value))
      .filter((value) => value.length === 12);
    // حد أقصى 50 كوبوناً في الصفحة حتى تظل الطباعة سريعة وواضحة
    return Array.from(new Set(list)).slice(0, ACTIVATION_CODES_MAX_BATCH);
  }, [params]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    (async () => {
      const found = await Promise.all(
        requested.map(async (codeId) => {
          try {
            return await getCode(codeId);
          } catch {
            return null;
          }
        }),
      );
      if (!alive) return;
      setCodes(found.filter((code): code is ActivationCode => Boolean(code)));
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [requested]);

  return (
    <div className="print-root min-h-dvh bg-white text-navy-950">
      <style>{`
        .coupon-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6mm; }
        .coupon {
          border: 1px dashed #94a3b8;
          border-radius: 3mm;
          padding: 4mm;
          height: 66mm;
          display: flex; flex-direction: column;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        @media print {
          @page { size: A4; margin: 8mm; }
          html, body { background: #fff !important; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .no-print { display: none !important; }
          /* 4 صفوف × 66mm + 3 فراغات × 4mm = 276mm داخل 281mm بعد هامش 8mm */
          .coupon-grid { gap: 4mm; }
          .coupon { height: 66mm; }
          /* صفحة جديدة كل 8 كوبونات (2×4) حتى لا يُقطع كوبون بين صفحتين */
          .coupon:nth-child(8n + 1) { break-before: page; page-break-before: always; }
          .coupon:nth-child(-n + 8) { break-before: auto; page-break-before: auto; }
        }
      `}</style>

      <div className="no-print sticky top-0 z-10 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-base font-black">طباعة أكواد التفعيل</h1>
            <p className="text-xs text-muted">
              {loading ? 'جارٍ التحميل...' : `${codes.length} كوبون • مقاس A4 • هامش 8mm • 8 كوبونات في الصفحة`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => navigate('/admin/codes')} size="sm">
              رجوع
            </Button>
            <Button onClick={() => window.print()} disabled={loading || codes.length === 0} size="sm" icon={<Printer className="h-4 w-4" aria-hidden />}>
              اطبع
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-5xl p-4 print:p-0">
        {loading ? (
          <LoadingBlock rows={6} />
        ) : codes.length === 0 ? (
          <div className="rounded-xl border border-line p-8 text-center">
            <p className="text-sm font-semibold">لا توجد أكواد صالحة للطباعة.</p>
            <p className="mt-2 text-xs text-muted">ارجع لصفحة الأكواد واختر «اطبع الأكواد دي» أو «اطبع اللي في الصفحة».</p>
          </div>
        ) : (
          <div className="coupon-grid">
            {codes.map((code) => {
              const url = dashboardUrl(code.code);
              return (
                <article key={code.id} className="coupon">
                  <header className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-black leading-tight">{settings?.platformName ?? 'منصة الكورسات'}</p>
                      {settings?.teacherName && <p className="truncate text-[9px] text-slate-500">{settings.teacherName}</p>}
                    </div>
                    <span className="shrink-0 rounded bg-navy-900 px-1.5 py-0.5 text-[8px] font-bold text-white">كوبون تفعيل</span>
                  </header>

                  <p className="mt-1.5 line-clamp-2 text-[10.5px] font-bold leading-snug">
                    {code.courseTitle}
                  </p>
                  <p className="text-[10px] font-semibold leading-snug text-navy-700">{activationDurationLabel(code.durationDays)}</p>

                  <div className="mt-2">
                    <p className="text-[9px] font-semibold text-slate-500">الكود</p>
                    <p className="select-all font-mono text-[19px] font-black leading-none tracking-[3px]" dir="ltr">
                      {formatCode(code.code)}
                    </p>
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                    <div className="min-w-0">
                      <p className="text-[9.5px] font-semibold leading-snug">امسح الكود وفعّله من لوحتك</p>
                      <p className="mt-0.5 truncate text-[7px] text-slate-500" dir="ltr">
                        {url.replace(/^https?:\/\//, '')}
                      </p>
                      {settings?.phone && (
                        <p className="mt-1 font-mono text-[9px] font-semibold" dir="ltr">
                          {settings.phone}
                        </p>
                      )}
                    </div>
                    {/* الهامش الأبيض حول الـ QR شرط لقراءته — 20mm كافية */}
                    <div className="shrink-0 rounded bg-white p-[2mm]">
                      <QRCodeSVG value={url} size={72} level="M" marginSize={2} bgColor="#ffffff" fgColor="#0f172a" />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
