export interface ProductSizeOption {
  label: string;
  volume: string;
  priceDelta: number;
}

export interface ProductFinishOption {
  label: string;
  note: string;
  priceDelta: number;
}

export interface SalonProduct {
  id: string;
  index: number;
  title: string;
  collection: string;
  year: string;
  basePrice: number;
  defaultVolume: string;
  image: string;
  description: string;
  botanicals: string;
  ritual: string;
  delivery: string;
  sizes: ProductSizeOption[];
  editions: ProductFinishOption[];
}

export const SALON_PRODUCTS: SalonProduct[] = [
  {
    id: 'kumkumadi-bridal-elixir',
    index: 0,
    title: 'Kumkumadi Bridal Glow Elixir',
    collection: 'Blossom Skin Atelier',
    year: '2026',
    basePrice: 2850,
    defaultVolume: '30 ml',
    image: '/images/apothecary/salon_prod_kumkumadi_elixir_1795256392054.webp',
    description:
      'Cold-infused Kashmiri saffron, rosehip, and lotus stamen oil formulated in-studio for luminous glass-skin prep beneath HD and airbrush bridal makeup.',
    botanicals:
      'Pure Pampore saffron stigmas, wild rosehip seed oil, red sandalwood extract, and squalane. Free from mineral oil and synthetic fragrance.',
    ritual:
      'Press 3 drops into damp skin every evening for 14 days before your wedding week, or blend 1 drop into bridal foundation for lit-from-within radiance.',
    delivery:
      'Ready for same-day pickup at Blossom Family Salon, Rajkot, or dispatched within 24 hours in cushioned gift packaging across India.',
    sizes: [
      { label: '15 ml Travel', volume: '15 ml', priceDelta: -950 },
      { label: '30 ml Standard', volume: '30 ml', priceDelta: 0 },
      { label: '50 ml Trousseau', volume: '50 ml', priceDelta: 1350 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Ivory linen sleeve', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'damask-rose-glass-mist',
    index: 1,
    title: 'Damask Rose Glass-Skin Mist',
    collection: 'Blossom Botanicals',
    year: '2026',
    basePrice: 1650,
    defaultVolume: '100 ml',
    image: '/images/apothecary/salon_prod_rose_mist_1795256407876.webp',
    description:
      'Steam-distilled Kannauj damask rose hydrosol enriched with 2% niacinamide and white pearl ferment to refresh and lock dewy bridal finishes for 14 hours.',
    botanicals:
      'First-harvest Rosa damascena distillate, bio-fermented pearl amino acids, panthenol, and micro-hyaluronic acid.',
    ritual:
      'Mist generously over clean skin before moisturizer and once after powder setting to melt makeup seamlessly into a natural skin-like veil.',
    delivery:
      'Available at our Rajkot studio counter or shipped via express courier in 2–4 working days.',
    sizes: [
      { label: '50 ml Clutch', volume: '50 ml', priceDelta: -550 },
      { label: '100 ml Studio', volume: '100 ml', priceDelta: 0 },
      { label: '200 ml Salon', volume: '200 ml', priceDelta: 900 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Ivory linen sleeve', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'velvet-rose-berry-lip',
    index: 2,
    title: 'Velvet Rose-Berry Lip Crème',
    collection: 'Couture Color Edit',
    year: '2026',
    basePrice: 2150,
    defaultVolume: '3.8 g',
    image: '/images/apothecary/salon_prod_velvet_lip_1795256379837.webp',
    description:
      'Our signature bridal rose-crimson satin-matte bullet crafted for Indian undertones—one-stroke pigment cushioned with kokum butter that never feathers through pheras.',
    botanicals:
      'Cold-pressed kokum butter, sweet almond oil, vitamin E, and micro-milled mineral rose pigments. 100% cruelty-free.',
    ritual:
      'Line lips with neutral rose contour, swipe straight from the sculpted bullet, blot once with tissue, and re-apply for 10-hour ceremony wear.',
    delivery:
      'Ready for studio pickup in Rajkot or insured pan-India delivery in 2–4 working days.',
    sizes: [
      { label: 'Rose Crimson 01', volume: '3.8 g', priceDelta: 0 },
      { label: 'Blush Nude 02', volume: '3.8 g', priceDelta: 0 },
      { label: 'Velvet Wine 03', volume: '3.8 g', priceDelta: 150 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Ivory linen sleeve', priceDelta: 0 },
      { label: 'Monogrammed Cap', note: 'Custom bride initials', priceDelta: 450 },
      { label: 'Bridal Duo Set', note: 'Includes matching liner', priceDelta: 850 },
    ],
  },
  {
    id: 'gold-kesar-radiance-mask',
    index: 3,
    title: '24K Gold & Kesar Glow Mask',
    collection: 'Pre-Bridal Rituals',
    year: '2026',
    basePrice: 3400,
    defaultVolume: '50 g',
    image: '/images/apothecary/salon_prod_gold_mask_1795256376912.webp',
    description:
      'Whipped champagne-gold ceramic jar mask combining colloidal gold, Kashmiri kesar, and soothing oat ceramides used inside our private Rajkot pre-bridal suite.',
    botanicals:
      '24K colloidal gold leaf, saffron extract, colloidal oatmeal ceramides, licorice root, and bakuchiol.',
    ritual:
      'Glide an even layer across face and neck with the brass spatula for 15 minutes twice weekly during the month leading up to your wedding.',
    delivery:
      'Includes brushed brass applicator spatula. Studio pickup or 2–4 day pan-India shipping.',
    sizes: [
      { label: '50 g Ceramic Jar', volume: '50 g', priceDelta: 0 },
      { label: '100 g Bridal Jar', volume: '100 g', priceDelta: 1950 },
    ],
    editions: [
      { label: 'Standard Box', note: 'With brass spatula', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'mogra-jasmine-hair-perfume',
    index: 4,
    title: 'Mogra & Jasmine Hair Perfume Oil',
    collection: 'Hair Architecture',
    year: '2026',
    basePrice: 2250,
    defaultVolume: '50 ml',
    image: '/images/apothecary/salon_prod_mogra_oil_1795256384870.webp',
    description:
      'Feather-light botanical shine serum infused with night-blooming mogra jasmine essence that tames flyaways and leaves bridal waves delicately perfumed all evening.',
    botanicals:
      'Jasminum sambac absolute, cold-pressed camellia seed oil, moringa lipid complex, and argan oil.',
    ritual:
      'Warm 2 drops between palms and smooth through mid-lengths and ends after waves or bun styling—zero heaviness, mirror-silk gloss.',
    delivery:
      'Packed in heavy apothecary glass. Available for Rajkot pickup or 2–4 day insured courier.',
    sizes: [
      { label: '30 ml Purse', volume: '30 ml', priceDelta: -650 },
      { label: '50 ml Atelier', volume: '50 ml', priceDelta: 0 },
      { label: '100 ml Suite', volume: '100 ml', priceDelta: 1200 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Ivory linen sleeve', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'champagne-pearl-highlighter',
    index: 5,
    title: 'Champagne Pearl Silk Luminizer',
    collection: 'Couture Color Edit',
    year: '2026',
    basePrice: 2650,
    defaultVolume: '9 g',
    image: '/images/apothecary/salon_prod_highlighter_1795256378879.webp',
    description:
      'Finely baked champagne-pearl highlighter with zero chunky glitter—engineered for flash photography and candlelit mandap portraits in a weighted rose-gold compact.',
    botanicals:
      'Micro-spherical silk mica, jojoba esters, and white tea antioxidant extract. Non-comedogenic and flash-tested.',
    ritual:
      'Sweep lightly along cheekbones, brow bone, and collarbone using a tapered fan brush for a soft glass-like glow.',
    delivery:
      'Ships in protective velvet pouch with mirrored rose-gold compact.',
    sizes: [
      { label: 'Champagne Gold', volume: '9 g', priceDelta: 0 },
      { label: 'Rose Quartz', volume: '9 g', priceDelta: 0 },
      { label: 'Sunlit Bronze', volume: '9 g', priceDelta: 0 },
    ],
    editions: [
      { label: 'Standard Box', note: 'With velvet pouch', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'sandalwood-saffron-ubtan',
    index: 6,
    title: 'Sandalwood & Saffron Bridal Ubtan',
    collection: 'Pre-Bridal Rituals',
    year: '2026',
    basePrice: 1950,
    defaultVolume: '150 g',
    image: '/images/apothecary/salon_prod_ubtan_polish_1795256376992.webp',
    description:
      'Heirloom Mysore sandalwood, wild kasturi haldi, and crushed almond polish hand-milled to a cloud-soft grain for luminous Haldi and pre-wedding skin prep.',
    botanicals:
      'Mysore sandalwood heartwood powder, non-staining kasturi turmeric, Kashmiri saffron, chickpea flour, and rose petal dust.',
    ritual:
      'Blend two brass spoons with Damask Rose Mist or raw milk into a silky paste; massage gently for 2 minutes and rinse with lukewarm water.',
    delivery:
      'Housed in frosted blush apothecary glass with complimentary brass measuring spoon.',
    sizes: [
      { label: '150 g Apothecary', volume: '150 g', priceDelta: 0 },
      { label: '300 g Family Haldi', volume: '300 g', priceDelta: 1300 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Includes brass spoon', priceDelta: 0 },
      { label: 'Haldi Hamper', note: 'Paired with 50ml Rose Mist', priceDelta: 950 },
      { label: 'Trousseau Trunk', note: 'Velvet keepsake case', priceDelta: 950 },
    ],
  },
  {
    id: 'velvet-kohl-kajal-duo',
    index: 7,
    title: 'Velvet Kohl & Gold Liner Duo',
    collection: 'Couture Color Edit',
    year: '2026',
    basePrice: 1850,
    defaultVolume: '2 Pieces',
    image: '/images/apothecary/salon_prod_kohl_duo_1795256377949.webp',
    description:
      'Tear-proof plum-espresso waterline kohl paired with a precision brushed-gold liquid calligraphy liner—built to survive emotional vidaai moments without smudging.',
    botanicals:
      'Ophthalmologist-tested carbon-free plum-black pigments, castor oil, and chamomile wax for sensitive eyes and contact lens wearers.',
    ritual:
      'Tightline the upper lash line with Velvet Kohl for plush depth, then flick the micro-felt gold pen cleanly from the outer corner.',
    delivery:
      'Ready for Rajkot salon pickup or pan-India shipping in 2–4 working days.',
    sizes: [
      { label: 'Plum Espresso Duo', volume: '2 Pieces', priceDelta: 0 },
      { label: 'Jet Obsidian Duo', volume: '2 Pieces', priceDelta: 0 },
    ],
    editions: [
      { label: 'Standard Box', note: 'Ivory linen sleeve', priceDelta: 0 },
      { label: 'Bridal Gift Wrap', note: 'Silk ribbon & note card', priceDelta: 350 },
    ],
  },
  {
    id: 'bridal-brush-atelier-set',
    index: 8,
    title: 'Couture Bridal Brush Atelier',
    collection: 'Artist Tools',
    year: '2026',
    basePrice: 4450,
    defaultVolume: '5 Brushes + Vessel',
    image: '/images/apothecary/salon_prod_brush_set_1795256379244.webp',
    description:
      'Five hand-bundled vegan taklon brushes with matte blush-ivory handles and brushed rose-gold ferrules—the exact sculpting suite used by our senior Rajkot artists.',
    botanicals:
      'Ultra-plush cruelty-free synthetic cashmere bristles, weighted matte ceramic handles, and ribbed travertine-ivory counter vessel.',
    ritual:
      'Includes Airbrush Buff, Sculpted Cheek, Silk Highlighter, Soft Crease Blender, and Precision Lip/Kohl brushes.',
    delivery:
      'Presented in the ribbed ivory ceramic holder. Ships cushioned across India in 3–5 working days.',
    sizes: [
      { label: '5-Piece Essentials', volume: '5 Brushes', priceDelta: 0 },
      { label: '9-Piece Master Suite', volume: '9 Brushes', priceDelta: 2400 },
    ],
    editions: [
      { label: 'With Ceramic Vessel', note: 'Ribbed ivory holder', priceDelta: 0 },
      { label: 'Travel Leather Roll', note: 'Blush vegan suede', priceDelta: 650 },
    ],
  },
];

export function formatSalonINR(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}
