import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const AVATARS_DIR = path.join(process.cwd(), 'src', 'public', 'avatars');
const BASE_BARISTA = path.join(AVATARS_DIR, 'avatar-8.png');
const BASE_CLASSIC = path.join(AVATARS_DIR, 'avatar-1.png');

const SPECIAL_AVATARS = [
  {
    id: 'avatar-13',
    base: BASE_BARISTA,
    // Pastry Chef: golden chef toque hat + croissant sparkle badge
    svg: `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <!-- Chef Hat perched between ears -->
      <g transform="translate(86, 48)">
        <path d="M16 42 C2 38, 2 14, 20 12 C24 0, 56 0, 60 12 C78 14, 78 38, 64 42 Z" fill="#fffdf7" stroke="#255436" stroke-width="5" stroke-linejoin="round"/>
        <rect x="14" y="38" width="52" height="16" rx="6" fill="#fef3c7" stroke="#255436" stroke-width="5"/>
        <line x1="28" y1="22" x2="28" y2="34" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        <line x1="40" y1="18" x2="40" y2="34" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
        <line x1="52" y1="22" x2="52" y2="34" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round"/>
      </g>
      <!-- Golden Croissant sticker badge bottom-right -->
      <g transform="translate(174, 168)">
        <circle cx="28" cy="28" r="26" fill="#fef3c7" stroke="#d97706" stroke-width="4"/>
        <path d="M12 34 C12 20, 22 14, 28 14 C34 14, 44 20, 44 34 C40 38, 34 32, 28 32 C22 32, 16 38, 12 34 Z" fill="#f59e0b" stroke="#92400e" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M21 17 L23 31 M35 17 L33 31" stroke="#92400e" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <!-- Sparkles -->
      <path d="M36 60 L40 50 L44 60 L54 64 L44 68 L40 78 L36 68 L26 64 Z" fill="#fbbf24"/>
      <path d="M214 54 L217 47 L220 54 L227 57 L220 60 L217 67 L214 60 L207 57 Z" fill="#fbbf24"/>
    </svg>`,
  },
  {
    id: 'avatar-14',
    base: BASE_CLASSIC,
    // Cafe Maid: pink frilly ribbon bow + strawberry heart badge
    svg: `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <!-- Cute Pink Ribbon Bow on head -->
      <g transform="translate(82, 74)">
        <path d="M44 22 C24 4, 4 10, 8 28 C12 42, 30 36, 44 26 Z" fill="#f472b6" stroke="#831843" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M48 22 C68 4, 88 10, 84 28 C80 42, 62 36, 48 26 Z" fill="#f472b6" stroke="#831843" stroke-width="4.5" stroke-linejoin="round"/>
        <circle cx="46" cy="24" r="9" fill="#fbcfe8" stroke="#831843" stroke-width="4"/>
      </g>
      <!-- Frilly Pink Cafe Collar -->
      <g transform="translate(74, 166)">
        <path d="M8 10 Q28 28 54 24 Q80 28 100 10 L92 34 Q72 44 54 34 Q36 44 16 34 Z" fill="#fff1f2" stroke="#be185d" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="54" cy="26" r="6" fill="#f43f5e"/>
      </g>
      <!-- Strawberry dessert badge -->
      <g transform="translate(174, 172)">
        <circle cx="26" cy="26" r="24" fill="#ffe4e6" stroke="#ec4899" stroke-width="4"/>
        <path d="M26 14 C16 14, 14 26, 26 40 C38 26, 36 14, 26 14 Z" fill="#f43f5e" stroke="#881337" stroke-width="3"/>
        <path d="M18 15 L26 19 L34 15 L29 11 L23 11 Z" fill="#22c55e" stroke="#14532d" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="22" cy="24" r="1.5" fill="#fef08a"/>
        <circle cx="30" cy="25" r="1.5" fill="#fef08a"/>
        <circle cx="26" cy="31" r="1.5" fill="#fef08a"/>
      </g>
    </svg>`,
  },
  {
    id: 'avatar-15',
    base: BASE_BARISTA,
    // Matcha Master: Japanese headband + matcha tea bowl badge
    svg: `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <!-- Japanese Hachimaki Headband -->
      <g transform="translate(74, 86)">
        <path d="M10 18 Q54 4 98 18 L94 30 Q54 18 14 30 Z" fill="#dcfce7" stroke="#166534" stroke-width="4" stroke-linejoin="round"/>
        <circle cx="54" cy="18" r="7" fill="#22c55e" stroke="#166534" stroke-width="3"/>
      </g>
      <!-- Matcha Bowl & Leaf Badge -->
      <g transform="translate(174, 170)">
        <circle cx="28" cy="28" r="26" fill="#ecfdf5" stroke="#16a34a" stroke-width="4"/>
        <path d="M12 24 H44 C44 38, 36 42, 28 42 C20 42, 12 38, 12 24 Z" fill="#15803d" stroke="#14532d" stroke-width="3.5" stroke-linejoin="round"/>
        <ellipse cx="28" cy="24" rx="16" ry="5" fill="#86efac" stroke="#14532d" stroke-width="2.5"/>
        <path d="M22 14 Q24 8 28 14 M32 13 Q34 7 37 13" stroke="#4ade80" stroke-width="2.5" stroke-linecap="round" fill="none"/>
      </g>
      <!-- Floating Tea Leaves -->
      <path d="M36 74 Q48 64 52 78 Q40 86 36 74 Z" fill="#4ade80" stroke="#166534" stroke-width="2.5"/>
      <path d="M210 66 Q222 56 226 70 Q214 78 210 66 Z" fill="#4ade80" stroke="#166534" stroke-width="2.5"/>
    </svg>`,
  },
  {
    id: 'avatar-16',
    base: BASE_CLASSIC,
    // Starry Pajama: midnight starry nightcap + golden crescent moon badge
    svg: `<svg width="256" height="256" viewBox="0 0 256 256" xmlns="http://www.w3.org/2000/svg">
      <!-- Starry Nightcap -->
      <g transform="translate(78, 42)">
        <path d="M16 52 C18 16, 62 4, 88 26 C78 26, 72 34, 86 44 L80 54 Z" fill="#312e81" stroke="#1e1b4b" stroke-width="4.5" stroke-linejoin="round"/>
        <rect x="12" y="46" width="72" height="14" rx="7" fill="#e0e7ff" stroke="#1e1b4b" stroke-width="4"/>
        <circle cx="88" cy="36" r="9" fill="#fde047" stroke="#1e1b4b" stroke-width="3.5"/>
        <circle cx="42" cy="32" r="3" fill="#fde047"/>
        <circle cx="58" cy="24" r="2.5" fill="#fde047"/>
      </g>
      <!-- Golden Crescent Moon Badge -->
      <g transform="translate(174, 170)">
        <circle cx="28" cy="28" r="26" fill="#1e1b4b" stroke="#818cf8" stroke-width="4"/>
        <path d="M32 14 A14 14 0 1 0 42 36 A11 11 0 1 1 32 14 Z" fill="#fde047" stroke="#ca8a04" stroke-width="2"/>
        <circle cx="36" cy="20" r="2.5" fill="#fef08a"/>
      </g>
      <!-- Twinkling Stars -->
      <path d="M34 62 L38 52 L42 62 L52 66 L42 70 L38 80 L34 70 L24 66 Z" fill="#fde047"/>
      <path d="M214 58 L217 51 L220 58 L227 61 L220 64 L217 71 L214 64 L207 61 Z" fill="#c7d2fe"/>
    </svg>`,
  },
];

for (const item of SPECIAL_AVATARS) {
  const composed = sharp(item.base)
    .resize(256, 256, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .composite([{ input: Buffer.from(item.svg), top: 0, left: 0 }]);

  const pngPath = path.join(AVATARS_DIR, `${item.id}.png`);
  const webpPath = path.join(AVATARS_DIR, `${item.id}.webp`);

  await composed.clone().png().toFile(pngPath);
  await composed.clone().webp({ quality: 85 }).toFile(webpPath);

  console.log(
    `✓ ${item.id}: PNG ${(fs.statSync(pngPath).size / 1024).toFixed(1)} KB, WebP ${(fs.statSync(webpPath).size / 1024).toFixed(1)} KB`,
  );
}
