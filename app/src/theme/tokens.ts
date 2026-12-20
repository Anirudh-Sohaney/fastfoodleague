// Ketchup / Mustard / Lettuce (colorhunt.co/palette/d90000ffea938db355000000). The only theme in the MVP.
// Components must read colors, type and spacing from here, never hard-code them.

export const colors = {
  // Mustard: same as the sign-up screen, so the whole app sits on one color.
  bg: '#FFEA93',
  // Warm cream instead of white so cards sit on the mustard like paper; outlined in ink.
  surface: '#FFF8E1',
  surfaceSoft: '#FFE066',
  text: '#000000',
  textMuted: '#5C5C5C',
  primary: '#D90000',
  onPrimary: '#FFFFFF',
  highlight: '#FFEA93',
  win: '#8DB355',
  // Rank went up on the board: a darker lettuce so the small arrow text stays readable on cream.
  moveUp: '#3F7A1E',
  divider: '#EAD9A0',
  camera: '#0D0D0D',
  // Derived tints used sparingly (avatars, tags, locked badges, camera chrome).
  loss: '#FFE0E0',
  lockedBadge: '#F3E3B0',
  lockedIcon: '#9A9A96',
  cameraChrome: 'rgba(255,255,255,0.12)',
  // Stakes screen: the two halves of the 1v1 split, and the back button on the red half.
  vsLeft: '#E65747',
  vsRight: '#1F1A17',
  chromeOnRed: 'rgba(0,0,0,0.18)',
  cameraText: '#FFFFFF',
  receiptPaper: '#F7F7F4',
  receiptRule: '#D6D6D0',
  receiptPaperDim: '#4A4A48',
  receiptInkRule: '#8A8A85',
  scrim: 'rgba(0,0,0,0.6)',
  leaderText: '#B00000',
  // Power Day fire: shimmer gradient and embers on the black stakes card only.
  fireCream: '#FFF8E8',
  fireMustard: '#F5C46B',
  fireOrange: '#FF8A3D',
  fireRed: '#E65747',
  // Power Day fire on light cards (challenge rows): darker so it reads on cream.
  fireInkRed: '#A3300A',
  fireInkOrange: '#C2410C',
} as const;

// JetBrains Mono everywhere; bold is reserved for headings. Emphasis elsewhere
// comes from Medium weight and color, not weight jumps.
export const fonts = {
  regular: 'JetBrainsMono_400Regular',
  medium: 'JetBrainsMono_500Medium',
  heading: 'JetBrainsMono_700Bold',
  receipt: 'CourierPrime_700Bold',
  receiptRegular: 'CourierPrime_400Regular',
} as const;

export const type = {
  display: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -1, color: colors.text },
  title: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: colors.text },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.text },
  bodySmall: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.textMuted },
  bodyStrong: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.text },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.textMuted },
  chip: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 18, color: colors.text },
  number: { fontFamily: fonts.medium, fontSize: 28, lineHeight: 32, letterSpacing: -0.5, color: colors.text },
  numberLarge: { fontFamily: fonts.medium, fontSize: 40, lineHeight: 44, letterSpacing: -1, color: colors.text },
  button: { fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.onPrimary },
  tab: { fontFamily: fonts.regular, fontSize: 12, lineHeight: 14 },
  receipt: { fontFamily: fonts.receipt, fontSize: 16, lineHeight: 22, color: colors.text },
  receiptSmall: { fontFamily: fonts.receiptRegular, fontSize: 14, lineHeight: 20, color: colors.text },
} as const;

// Ink outline for every cream container (cards, rows, inputs, tab bar). Same weight as the sticker border.
export const outline = { borderWidth: 2, borderColor: colors.text } as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, screen: 20 } as const;

export const radius = { button: 12, card: 20, cardSm: 16, hero: 24, pill: 999 } as const;

// Only floating elements get a shadow: bottom sheets and the floating tab bar.
export const floatingShadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: -2 },
  elevation: 8,
} as const;

export const layout = {
  minTarget: 48,
} as const;

// Grass at the edges of the illustrated Feed, including the area behind the tab bar.
export const blockColors = { day: '#B8E68F', night: '#598675' } as const;

export const blockTerrain = {
  day: { bank: '#fff1ce', water: '#6bcddd', glint: '#cbf7fc', curb: '#c8bd9e', road: '#9999a2', marking: '#fffbea' },
  night: { bank: '#898792', water: '#52618e', glint: '#999bc2', curb: '#545960', road: '#505264', marking: '#b2b7c4' },
} as const;

// Flat fills for the tug-of-war illustration.
export const tugColors = {
  red: '#ED4B36', blue: '#8DBAF3', fries: '#FFBD26', gold: '#FFCE37',
  rope: '#CD914E', braid: '#FFDF90', chalk: '#BAA67B', center: '#977D4F',
} as const;
