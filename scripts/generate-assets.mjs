/**
 * توليد أصول المنصة (صور WebP + أيقونات PWA).
 * التشغيل: npm run assets
 *
 * المصادر الاختيارية في المجلد .assets-src (غير مرفوع إلى Git):
 *   teacher.png  → public/images/teacher.webp
 *   course-1.png → public/images/course-grammar.webp
 *   course-2.png → public/images/course-vocabulary.webp
 *   course-3.png → public/images/course-reading.webp
 *   course-4.png → public/images/course-foundation.webp
 *   cover.png    → public/images/og-cover.jpg
 * لو لم توجد المصادر تُستخدم الصور الموجودة في public/images كما هي.
 */
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { Resvg } from '@resvg/resvg-js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, '.assets-src');
const imagesDir = path.join(root, 'public', 'images');
const iconsDir = path.join(root, 'public', 'icons');

const exists = (file) =>
  access(file)
    .then(() => true)
    .catch(() => false);

const IMAGES = [
  { input: 'teacher.png', output: 'teacher.webp', width: 800, height: 1000 },
  { input: 'course-1.png', output: 'course-grammar.webp', width: 1200, height: 675 },
  { input: 'course-2.png', output: 'course-vocabulary.webp', width: 1200, height: 675 },
  // مصدر طولي: نقتطع من الأسفل حتى يظهر الكتاب المفتوح
  { input: 'course-3.png', output: 'course-reading.webp', width: 1200, height: 675, position: 'bottom' },
  { input: 'course-4.png', output: 'course-foundation.webp', width: 1200, height: 675 },
];

const GLYPH = `
  <g fill="none" stroke="#071324" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M50 28V38H14V44A8 8 0 0 0 22 52H26A8 8 0 0 0 34 44V41" />
    <path d="M41 38V29" />
    <path d="M32 38V29" />
  </g>
  <g fill="#071324">
    <circle cx="41" cy="15" r="2.8" />
    <circle cx="34.5" cy="21" r="2.8" />
    <circle cx="47.5" cy="21" r="2.8" />
  </g>`;

const iconSvg = (maskable) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#eac765" />
      <stop offset="0.55" stop-color="#d4af37" />
      <stop offset="1" stop-color="#b88d22" />
    </linearGradient>
  </defs>
  ${maskable ? '<rect width="64" height="64" fill="url(#gold)" />' : '<rect width="64" height="64" rx="16" fill="url(#gold)" />'}
  <g transform="${maskable ? 'translate(11.2 11.2) scale(0.65)' : 'translate(0 0)'}">${GLYPH}</g>
</svg>`;

async function generateImages() {
  await mkdir(imagesDir, { recursive: true });
  let converted = 0;
  for (const image of IMAGES) {
    const input = path.join(sourceDir, image.input);
    if (!(await exists(input))) continue;
    await sharp(input)
      .resize(image.width, image.height, { fit: 'cover', position: image.position ?? 'centre' })
      .webp({ quality: 82, effort: 5 })
      .toFile(path.join(imagesDir, image.output));
    converted += 1;
    console.log(`✔ ${image.output}`);
  }

  const coverSource = path.join(sourceDir, 'cover.png');
  if (await exists(coverSource)) {
    await sharp(coverSource)
      .resize(1200, 630, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(path.join(imagesDir, 'og-cover.jpg'));
    console.log('✔ og-cover.jpg');
  }

  if (converted === 0) {
    console.log('ℹ لم يُعثر على .assets-src — تم الإبقاء على الصور الموجودة في public/images.');
  }
}

async function generateIcons() {
  await mkdir(iconsDir, { recursive: true });
  const targets = [
    { file: 'icon-192.png', size: 192, maskable: false },
    { file: 'icon-512.png', size: 512, maskable: false },
    { file: 'maskable-512.png', size: 512, maskable: true },
    { file: 'apple-touch-icon.png', size: 180, maskable: true },
  ];
  for (const target of targets) {
    const svg = iconSvg(target.maskable);
    const renderer = new Resvg(svg, { fitTo: { mode: 'width', value: target.size } });
    const png = renderer.render().asPng();
    await writeFile(path.join(iconsDir, target.file), png);
    console.log(`✔ icons/${target.file}`);
  }

  // نسخة من الشعار كـ SVG في public للتأكد من وجوده
  const favicon = await readFile(path.join(root, 'public', 'favicon.svg'), 'utf8').catch(() => null);
  if (!favicon) {
    await writeFile(path.join(root, 'public', 'favicon.svg'), iconSvg(false).trim());
    console.log('✔ favicon.svg');
  }
}

await generateImages();
await generateIcons();
console.log('تم توليد الأصول بنجاح.');
