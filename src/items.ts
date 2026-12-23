import { FAMILY, topTier } from './engine.ts'

export const FAMILY_NAMES = ['', 'Blooms', 'Light orbs', 'Mosslings', 'Old stones', 'Mushrooms', 'Chests'] as const
export const FAMILY_NOTES = [
  '',
  'From Daisy up they ripen every minute. Tap a ripe one to pick an orb.',
  'Tap one to release its light and burn off fog.',
  'They fill your basket, even while you are away. Those left on a finished island retire to the sanctuary and improve your finds.',
  'Slow, sturdy and well paid.',
  'Soft, spotted and hard to come by.',
  'Full of coins and matching items. Merge chests for better ones.',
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
  ['Wooden chest', 'Banded chest', 'Silver chest', 'Royal chest'],
]
export const itemOf = (family: number, tier: number) => family * 16 + tier
export const itemName = (item: number) => NAMES[item >> 4]?.[(item & 15) - 1] ?? 'Unknown'
export const FAMILIES = Object.values(FAMILY)
export const tiersOf = (family: number) =>
  Array.from({ length: topTier(itemOf(family, 1)) }, (_, i) => itemOf(family, i + 1))

const PLACES = ['Meadow Rest', 'Long Shore', 'Bramblewick', 'Twin Hollows', 'The Crossroads', 'High Summit']
const AGAIN = ['', ' at Dusk', ' in Bloom', ' under Snow', ' by Starlight']
export const islandName = (island: number) => {
  const round = Math.floor((island - 1) / PLACES.length)
  return `${PLACES[(island - 1) % PLACES.length]}${AGAIN[round] ?? ` ${round + 1}`}`
}
export const goalText = (kind: number, need: number) =>
  [
    'Come back tomorrow',
    `Make ${need} merges`,
    `Merge five or more, ${need} times`,
    `Deliver ${need} orders`,
    `Clear ${need} foggy tiles`,
    `Reach a Flow streak of ${need}`,
    `Discover ${need} new items`,
  ][kind] ?? ''
