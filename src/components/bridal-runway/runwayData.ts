import { BRIDE_FRAMES } from '../bridal-studio/bridal-data';
export const EDITORIAL_GALLERY = {
  royal: '/images/bridal-studio/bridal_story_royal_1795241164167.webp',
  pastel: '/images/bridal-studio/bridal_story_pastel_1795241164087.webp',
  glam: '/images/bridal-studio/bridal_story_glam_1795241165203.webp',
};

export interface RunwayServiceOption {
  id: string;
  label: string;
  price: number;
  available: boolean;
}

export interface RunwayServiceItem {
  id: string;
  pinNumber: number;
  category: string;
  name: string;
  tag?: string;
  thumbnail: string;
  optionLegend: string;
  options: RunwayServiceOption[];
  pinLeft: number;
  pinTop: number;
}

export interface RunwayLook {
  id: string;
  number: string;
  name: string;
  occasion: string;
  description: string;
  modelImage: string;
  accentColor: string;
  services: RunwayServiceItem[];
}

export const RUNWAY_LOOKS: RunwayLook[] = [
  {
    id: 'royal-crimson-phere',
    number: '01',
    name: 'Royal Crimson Phere',
    occasion: 'Traditional Wedding',
    description:
      'Luminous HD bridal skin, double-draped crimson zari dupatta, and heirloom kundan setting.',
    modelImage: '/images/bridal-studio/runway_bride_royal_crimson_1795255271611.webp',
    accentColor: '#8B152B',
    services: [
      {
        id: 'rc-makeup',
        pinNumber: 1,
        category: 'Makeup Artistry',
        name: 'Signature HD Bridal Makeup',
        tag: 'Signature',
        thumbnail: BRIDE_FRAMES.rest,
        optionLegend: 'Finish tier',
        pinLeft: 50,
        pinTop: 20,
        options: [
          { id: 'rc-makeup-hd', label: 'HD Luminous', price: 28000, available: true },
          { id: 'rc-makeup-air', label: 'Airbrush Couture', price: 34000, available: true },
          { id: 'rc-makeup-dir', label: 'Senior Director', price: 40000, available: true },
        ],
      },
      {
        id: 'rc-hair',
        pinNumber: 2,
        category: 'Hair & Setting',
        name: 'Kundan Jewelry & Fresh Gajra Bun',
        thumbnail: EDITORIAL_GALLERY.royal,
        optionLegend: 'Hair finish',
        pinLeft: 51,
        pinTop: 28,
        options: [
          { id: 'rc-hair-bun', label: 'Sculpted Bun', price: 12000, available: true },
          { id: 'rc-hair-gajra', label: 'Rose & Mogra', price: 14500, available: true },
          { id: 'rc-hair-trial', label: 'Trial + Wedding', price: 19000, available: true },
        ],
      },
      {
        id: 'rc-drape',
        pinNumber: 3,
        category: 'Couture Draping',
        name: 'Heirloom Double Dupatta Drape',
        thumbnail: BRIDE_FRAMES.starry,
        optionLegend: 'Drape style',
        pinLeft: 56,
        pinTop: 43,
        options: [
          { id: 'rc-drape-guj', label: 'Classic Gujarati', price: 10000, available: true },
          { id: 'rc-drape-dbl', label: 'Double Veil Lock', price: 12000, available: true },
          { id: 'rc-drape-venue', label: 'At-Venue Drape', price: 14500, available: true },
        ],
      },
    ],
  },
  {
    id: 'blush-rose-day-wedding',
    number: '02',
    name: 'Blush Rose Day Edit',
    occasion: 'Morning Vows',
    description:
      'Sunlit glass-skin makeup paired with romantic soft waves and weightless organza draping.',
    modelImage: '/images/bridal-studio/runway_bride_blush_rose_1795255273710.webp',
    accentColor: '#B86278',
    services: [
      {
        id: 'br-makeup',
        pinNumber: 1,
        category: 'Skin-First Artistry',
        name: 'Dewy Glass-Skin Day Makeup',
        tag: 'New',
        thumbnail: BRIDE_FRAMES.lookPastel,
        optionLegend: 'Finish tier',
        pinLeft: 50,
        pinTop: 21,
        options: [
          { id: 'br-makeup-hd', label: 'Sunlit Dewy HD', price: 26000, available: true },
          { id: 'br-makeup-air', label: 'Silicone Airbrush', price: 32000, available: true },
          { id: 'br-makeup-dir', label: 'Senior Director', price: 38000, available: true },
        ],
      },
      {
        id: 'br-hair',
        pinNumber: 2,
        category: 'Hair Architecture',
        name: 'Romantic Waves & Fresh Florals',
        thumbnail: EDITORIAL_GALLERY.pastel,
        optionLegend: 'Hair finish',
        pinLeft: 43,
        pinTop: 26,
        options: [
          { id: 'br-hair-wave', label: 'Soft Waves', price: 11000, available: true },
          { id: 'br-hair-crown', label: 'Floral Half-Up', price: 13000, available: true },
          { id: 'br-hair-ext', label: 'Volume Extensions', price: 16500, available: true },
        ],
      },
      {
        id: 'br-drape',
        pinNumber: 3,
        category: 'Couture Draping',
        name: 'Organza Pastel Dupatta Styling',
        thumbnail: BRIDE_FRAMES.shy,
        optionLegend: 'Drape style',
        pinLeft: 55,
        pinTop: 42,
        options: [
          { id: 'br-drape-one', label: 'One-Shoulder', price: 9000, available: true },
          { id: 'br-drape-belt', label: 'Pleated Belted', price: 10500, available: true },
          { id: 'br-drape-touch', label: 'Studio + Touchup', price: 14000, available: true },
        ],
      },
    ],
  },
  {
    id: 'ivory-zari-heritage',
    number: '03',
    name: 'Ivory Zari Heritage',
    occasion: 'Royal Suite Wedding',
    description:
      'Warm champagne radiance, polki emerald jewelry anchoring, and pre-bridal glass skin prep.',
    modelImage: '/images/bridal-studio/runway_bride_ivory_gold_1795255278037.webp',
    accentColor: '#A98349',
    services: [
      {
        id: 'iz-makeup',
        pinNumber: 1,
        category: 'Royal Artistry',
        name: 'Champagne Glow Airbrush Makeup',
        tag: 'Signature',
        thumbnail: BRIDE_FRAMES.lookIvory,
        optionLegend: 'Finish tier',
        pinLeft: 51,
        pinTop: 19,
        options: [
          { id: 'iz-makeup-hd', label: 'Champagne HD', price: 30000, available: true },
          { id: 'iz-makeup-air', label: 'Waterproof Airbrush', price: 36000, available: true },
          { id: 'iz-makeup-dir', label: 'Senior Director', price: 42000, available: true },
        ],
      },
      {
        id: 'iz-veil',
        pinNumber: 2,
        category: 'Jewelry & Veil',
        name: 'Polki Choker & Sheer Tissue Veil',
        thumbnail: EDITORIAL_GALLERY.royal,
        optionLegend: 'Setting type',
        pinLeft: 51,
        pinTop: 27,
        options: [
          { id: 'iz-veil-head', label: 'Heritage Over-Head', price: 11000, available: true },
          { id: 'iz-veil-nath', label: 'Polki + Nath Lock', price: 13000, available: true },
          { id: 'iz-veil-full', label: 'Full Suite Styling', price: 16000, available: true },
        ],
      },
      {
        id: 'iz-prep',
        pinNumber: 3,
        category: 'Skin Ritual',
        name: 'Pre-Bridal Hydra Radiance Prep',
        thumbnail: BRIDE_FRAMES.before,
        optionLegend: 'Ritual plan',
        pinLeft: 48,
        pinTop: 46,
        options: [
          { id: 'iz-prep-24h', label: '24h Hydra-Glow', price: 13000, available: true },
          { id: 'iz-prep-7d', label: '7-Day Ritual', price: 18000, available: true },
          { id: 'iz-prep-kit', label: 'Studio + Home Kit', price: 21000, available: true },
        ],
      },
    ],
  },
  {
    id: 'emerald-sangeet-night',
    number: '04',
    name: 'Emerald Sangeet Night',
    occasion: 'Sangeet & Cocktail',
    description:
      'Softly smoked evening glam, voluminous glossy waves, and dance-proof organza pleating.',
    modelImage: '/images/bridal-studio/runway_bride_emerald_sangeet_1795255275537.webp',
    accentColor: '#134A32',
    services: [
      {
        id: 'es-makeup',
        pinNumber: 1,
        category: 'Evening Artistry',
        name: 'Smoked Velvet Sangeet Glam',
        thumbnail: BRIDE_FRAMES.lookEmerald,
        optionLegend: 'Finish tier',
        pinLeft: 50,
        pinTop: 18,
        options: [
          { id: 'es-makeup-hd', label: 'Soft Smoked HD', price: 19000, available: true },
          { id: 'es-makeup-air', label: 'Sweat-Proof Airbrush', price: 24000, available: true },
          { id: 'es-makeup-dir', label: 'Senior Director', price: 29000, available: true },
        ],
      },
      {
        id: 'es-hair',
        pinNumber: 2,
        category: 'Hair Architecture',
        name: 'Voluminous Glossy Glam Waves',
        tag: 'New',
        thumbnail: EDITORIAL_GALLERY.glam,
        optionLegend: 'Hair finish',
        pinLeft: 38,
        pinTop: 26,
        options: [
          { id: 'es-hair-wave', label: 'Bouncy Blowout', price: 9500, available: true },
          { id: 'es-hair-pony', label: 'Sculpted Pony', price: 11000, available: true },
          { id: 'es-hair-vol', label: 'Volume Extensions', price: 14000, available: true },
        ],
      },
      {
        id: 'es-drape',
        pinNumber: 3,
        category: 'Couture Draping',
        name: 'Dance-Proof Organza Wrist Drape',
        thumbnail: BRIDE_FRAMES.wink,
        optionLegend: 'Drape style',
        pinLeft: 56,
        pinTop: 43,
        options: [
          { id: 'es-drape-loop', label: 'Wrist-Loop Free', price: 7500, available: true },
          { id: 'es-drape-waist', label: 'Waist-Cinched', price: 8500, available: true },
          { id: 'es-drape-night', label: 'All-Night Touchup', price: 12000, available: true },
        ],
      },
    ],
  },
  {
    id: 'sunlit-marigold-haldi',
    number: '05',
    name: 'Sunlit Marigold Haldi',
    occasion: 'Haldi & Mehendi',
    description:
      'Splash-safe luminous skin, jasmine-woven braid artistry, and soothing turmeric barrier prep.',
    modelImage: '/images/bridal-studio/runway_bride_marigold_haldi_1795255268353.webp',
    accentColor: '#C58A28',
    services: [
      {
        id: 'mh-makeup',
        pinNumber: 1,
        category: 'Daytime Artistry',
        name: 'Splash-Safe Haldi Dewy Glow',
        thumbnail: EDITORIAL_GALLERY.pastel,
        optionLegend: 'Finish tier',
        pinLeft: 51,
        pinTop: 20,
        options: [
          { id: 'mh-makeup-hd', label: 'Fresh Dewy HD', price: 15000, available: true },
          { id: 'mh-makeup-air', label: 'Water-Resistant Air', price: 19500, available: true },
          { id: 'mh-makeup-dir', label: 'Senior Director', price: 24000, available: true },
        ],
      },
      {
        id: 'mh-hair',
        pinNumber: 2,
        category: 'Floral Hair',
        name: 'Jasmine-Woven Artisanal Braid',
        tag: 'New',
        thumbnail: BRIDE_FRAMES.laugh,
        optionLegend: 'Floral style',
        pinLeft: 59,
        pinTop: 28,
        options: [
          { id: 'mh-hair-mogra', label: 'Mogra Side Braid', price: 8500, available: true },
          { id: 'mh-hair-fish', label: 'Fishtail + Florals', price: 10000, available: true },
          { id: 'mh-hair-kal', label: 'Full Floral Set', price: 12500, available: true },
        ],
      },
      {
        id: 'mh-prep',
        pinNumber: 3,
        category: 'Skin Protection',
        name: 'Pre-Haldi Barrier & Glow Shield',
        thumbnail: BRIDE_FRAMES.before,
        optionLegend: 'Ritual type',
        pinLeft: 50,
        pinTop: 43,
        options: [
          { id: 'mh-prep-bar', label: 'Turmeric Shield', price: 6500, available: true },
          { id: 'mh-prep-mist', label: 'Hydra + Calm Mist', price: 8500, available: true },
          { id: 'mh-prep-mask', label: 'Post-Haldi Mask', price: 10500, available: true },
        ],
      },
    ],
  },
  {
    id: 'velvet-wine-reception',
    number: '06',
    name: 'Velvet Wine Reception',
    occasion: 'Evening Reception',
    description:
      'Candlelit sculpted contour with berry lip, vintage side-swept waves, and chandelier finish.',
    modelImage: '/images/bridal-studio/runway_bride_wine_reception_1795255270623.webp',
    accentColor: '#531832',
    services: [
      {
        id: 'vw-makeup',
        pinNumber: 1,
        category: 'Evening Artistry',
        name: 'Candlelit Reception Couture Makeup',
        tag: 'Signature',
        thumbnail: EDITORIAL_GALLERY.glam,
        optionLegend: 'Finish tier',
        pinLeft: 50,
        pinTop: 20,
        options: [
          { id: 'vw-makeup-hd', label: 'Velvet Berry HD', price: 22000, available: true },
          { id: 'vw-makeup-air', label: 'Flash-Proof Air', price: 27500, available: true },
          { id: 'vw-makeup-dir', label: 'Senior Director', price: 33000, available: true },
        ],
      },
      {
        id: 'vw-hair',
        pinNumber: 2,
        category: 'Hair Architecture',
        name: 'Side-Swept Hollywood Waves',
        thumbnail: BRIDE_FRAMES.pout,
        optionLegend: 'Hair finish',
        pinLeft: 40,
        pinTop: 26,
        options: [
          { id: 'vw-hair-wave', label: 'Vintage Waves', price: 10500, available: true },
          { id: 'vw-hair-bun', label: 'Sleek Chignon', price: 11500, available: true },
          { id: 'vw-hair-trial', label: 'Trial + Reception', price: 17000, available: true },
        ],
      },
      {
        id: 'vw-style',
        pinNumber: 3,
        category: 'Couture Finishing',
        name: 'Diamond Choker & Velvet Trail Lock',
        thumbnail: BRIDE_FRAMES.kiss,
        optionLegend: 'Service location',
        pinLeft: 55,
        pinTop: 37,
        options: [
          { id: 'vw-style-studio', label: 'Rajkot Studio', price: 8500, available: true },
          { id: 'vw-style-suite', label: 'Venue Suite Visit', price: 12500, available: true },
          { id: 'vw-style-stay', label: 'Full Retouch Stay', price: 16000, available: true },
        ],
      },
    ],
  },
];

export function formatINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function getLookBaseTotals(look: RunwayLook): { regular: number; bundle: number } {
  const regular = look.services.reduce((sum, s) => sum + s.options[0].price, 0);
  const bundle = Math.round(regular * 0.9);
  return { regular, bundle };
}
