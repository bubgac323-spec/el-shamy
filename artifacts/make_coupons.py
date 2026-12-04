"""يرسم معاينة طباعة للكوبونات بنفس هندسة CSS في CodesPrintPage (A4، 2×4، 66mm).
يُستخدم لإثبات أن 8 كوبونات تسع صفحة واحدة وأن الـ QR مقروء.
"""
import io
import os

import arabic_reshaper
import qrcode
from bidi.algorithm import get_display
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

FONT = 'Helvetica'
for cand in (
    '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSans.ttf',
):
    if os.path.exists(cand):
        pdfmetrics.registerFont(TTFont('AR', cand))
        FONT = 'AR'
        break

CODES = [
    'DEMOA1B2C3D4', 'DEMOE5F6G7H8', 'DEMOJ9K2L3M4', 'DEMON5P6Q7R8',
    'DEMOS9T2U3V4', 'DEMOW5X6Y7Z8', 'DEMO234567AB', 'DEMOCD9EF8GH',
]
ORIGIN = 'https://el-shamy-xi.vercel.app'
PAGE_W, PAGE_H = A4
MARGIN = 8 * mm
GAP = 4 * mm
COUPON_W = (PAGE_W - 2 * MARGIN - GAP) / 2
COUPON_H = 66 * mm


def ar(text):
    """تشكيل عربي صحيح للـ PDF (المتصفح يعمل ده تلقائياً في الصفحة الحقيقية)"""
    return get_display(arabic_reshaper.reshape(text))


def dashed_box(c, x, y):
    c.setDash(2, 2)
    c.setLineWidth(0.5)
    c.setStrokeColorRGB(0.58, 0.65, 0.73)
    c.rect(x, y, COUPON_W, COUPON_H)
    c.setDash()


def coupon(c, x, y, code):
    dashed_box(c, x, y)
    pad = 4 * mm
    text_x = x + pad
    top = y + COUPON_H - pad - 4 * mm

    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.setFont(FONT, 9.5)
    c.drawString(text_x, top, ar('منصة مستر رامي الشامي'))
    c.setFont(FONT, 6.5)
    c.setFillColorRGB(0.4, 0.45, 0.5)
    c.drawString(text_x, top - 8, ar('مستر رامي الشامي'))

    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.setFont(FONT, 7.5)
    c.drawString(text_x, top - 22, ar('كورس التأسيس — شهر واحد'))

    c.setFont(FONT, 5.8)
    c.setFillColorRGB(0.45, 0.5, 0.55)
    c.drawString(text_x, top - 33, ar('الكود'))

    c.setFillColorRGB(0.06, 0.09, 0.16)
    c.setFont('Courier-Bold', 15)
    spaced = '-'.join([code[0:4], code[4:8], code[8:12]])
    c.drawString(text_x, top - 47, spaced)

    url = f'{ORIGIN}/dashboard?code={spaced}'
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=10,
        border=2,
    )
    qr.add_data(url)
    qr.make(fit=True)
    image = qr.make_image(fill_color='#0f172a', back_color='white')
    buffer = io.BytesIO()
    image.save(buffer)
    buffer.seek(0)

    qr_size = 20 * mm
    c.drawImage(ImageReader(buffer), x + COUPON_W - pad - qr_size, y + pad, qr_size, qr_size)

    c.setFont(FONT, 5.6)
    c.setFillColorRGB(0.3, 0.35, 0.4)
    c.drawString(text_x, y + 9.5 * mm, ar('امسح الكود وفعّله من لوحتك'))
    c.setFont('Helvetica', 4.6)
    c.setFillColorRGB(0.55, 0.6, 0.65)
    c.drawString(text_x, y + 5.5 * mm, url.replace('https://', ''))
    return url


def main():
    out_dir = os.path.dirname(os.path.abspath(__file__))
    pdf_path = os.path.join(out_dir, 'activation-coupons-a4.pdf')
    c = canvas.Canvas(pdf_path, pagesize=A4)
    c.setTitle('Activation coupons — 8 per A4')
    urls = []
    for index, code in enumerate(CODES):
        row, col = divmod(index, 2)
        x = MARGIN + col * (COUPON_W + GAP)
        y = PAGE_H - MARGIN - (row + 1) * COUPON_H - row * GAP
        urls.append(coupon(c, x, y, code))
    c.showPage()
    c.save()

    with open(os.path.join(out_dir, 'qr-urls.txt'), 'w', encoding='utf-8') as handle:
        handle.write('\n'.join(urls))
    print('written', pdf_path)
    print('bottom edge of last row:', PAGE_H - MARGIN - 4 * COUPON_H - 3 * GAP, 'pt (>=', MARGIN, ')')
    assert PAGE_H - MARGIN - 4 * COUPON_H - 3 * GAP >= MARGIN, 'الكوبونات لا تسع الصفحة'


if __name__ == '__main__':
    main()
