import { FAMILY } from './engine.ts'

export const TIERS = 8
export const FAMILY_NAMES = ['', 'Blooms', 'Light orbs', 'Mosslings', 'Old stones', 'Mushrooms'] as const
export const FAMILY_NOTES = [
  '',
  'Grow them for orders.',
  'Tap one to release its light and burn off fog.',
  'They fill your basket with finds, even while you are away.',
  'Slow, sturdy and well paid.',
  'They appear at level 5.',
] as const
const NAMES: readonly (readonly string[])[] = [
  [],
  ['Seed', 'Sprout', 'Bud', 'Daisy', 'Posy', 'Bramble', 'Blossom tree', 'Golden bough'],
  ['Spark', 'Glimmer', 'Glow', 'Lantern', 'Beacon', 'Halo', 'Little moon', 'Dawnstar'],
  [
    'Egg',
    'Wobbly egg',
    'Hatchling',
    'Mossling',
    'Horned mossling',
    'Winged mossling',
    'Elder mossling',
    'Moss monarch',
  ],
  ['Pebble', 'Pebble pair', 'Stack', 'Cairn', 'Standing stone', 'Stone arch', 'Stone ring', 'Sky shrine'],
  ['Spore', 'Button', 'Toadstool', 'Toadstool trio', 'Tall cap', 'Mushroom house', 'Mushroom tower', 'Fungal court'],
]
export const itemOf = (family: number, tier: number) => family * 16 + tier
export const itemName = (item: number) => NAMES[item >> 4]?.[(item & 15) - 1] ?? 'Unknown'
export const FAMILIES = Object.values(FAMILY)
