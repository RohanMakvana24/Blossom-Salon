export const BRIDE_FRAMES = {
  rest: '/images/bridal-studio/bride_master_rest_1795241165720.webp',
  closed: '/images/bridal-studio/bride_expr_closed_1795241271249.webp',
  lookLeft: '/images/bridal-studio/bride_expr_look_left_1795241269519.webp',
  lookRight: '/images/bridal-studio/bride_expr_look_right_1795241270404.webp',
  wink: '/images/bridal-studio/bride_expr_wink_1795241270760.webp',
  laugh: '/images/bridal-studio/bride_expr_laugh_1795241270401.webp',
  shock: '/images/bridal-studio/bride_expr_shock_1795241269199.webp',
  kiss: '/images/bridal-studio/bride_expr_kiss_1795241269387.webp',
  shy: '/images/bridal-studio/bride_expr_shy_1795241270832.webp',
  pout: '/images/bridal-studio/bride_expr_pout_1795253787211.webp',
  starry: '/images/bridal-studio/bride_expr_starry_1795253795223.webp',
  before: '/images/bridal-studio/bride_expr_before_1795241268586.webp',
  lookPastel: '/images/bridal-studio/bride_look_pastel_1795253788427.webp',
  lookIvory: '/images/bridal-studio/bride_look_ivory_1795253794555.webp',
  lookEmerald: '/images/bridal-studio/bride_look_emerald_1795253805165.webp',
} as const;

export type BrideFrameKey = keyof typeof BRIDE_FRAMES;

export type BridalOutfitId = 'crimson' | 'pastel' | 'ivory' | 'emerald';
export type LightingMood = 'studio' | 'golden' | 'candle';

export interface BridalOutfitOption {
  id: BridalOutfitId;
  label: string;
  frameKey: BrideFrameKey;
  swatch: string;
  accent: string;
}

export const BRIDAL_OUTFITS: BridalOutfitOption[] = [
  {
    id: 'crimson',
    label: 'Royal Crimson',
    frameKey: 'rest',
    swatch: '#8B152B',
    accent: '#D4A553',
  },
  {
    id: 'pastel',
    label: 'Blush Rose',
    frameKey: 'lookPastel',
    swatch: '#DFA4AC',
    accent: '#E9C9A3',
  },
  {
    id: 'ivory',
    label: 'Ivory Gold',
    frameKey: 'lookIvory',
    swatch: '#DECBB0',
    accent: '#C9A159',
  },
  {
    id: 'emerald',
    label: 'Royal Emerald',
    frameKey: 'lookEmerald',
    swatch: '#134A32',
    accent: '#D4AF5A',
  },
];
