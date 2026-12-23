import { FAMILY, topTier } from './engine.ts'

export const FAMILY_NAMES = [
  '',
  'Blooms',
  'Light orbs',
  'Mosslings',
  'Old stones',
  'Mushrooms',
  'Chests',
  'Seashells',
  'Harvest',
  'Pottery',
  'Waymarks',
  'Crystals',
  'Honey',
] as const
export const FAMILY_NOTES = [
  '',
  'From Daisy up they ripen every minute. Tap a ripe one to pick an orb.',
  'Tap one to release its light and burn off fog.',
  'They fill your basket, even while you are away. Those left on a finished island retire to the sanctuary and improve your finds.',
  'Slow, sturdy and well paid.',
  'Soft, spotted and hard to come by.',
  'Full of coins and matching items. Merge chests for better ones.',
  'Washed up by every tide.',
  'Ripe, and best picked before the birds get to it.',
  'Dug, thrown and fired by whoever lived here first.',
  'Left by travellers who knew the way.',
  'They grow where the fog lay thickest.',
  'The bees came back when the light did.',
] as const
const NAMES: readonly (readonly string[])[] = [
  [],
  ['Seed', 'Sprout', 'Bud', 'Daisy', 'Posy', 'Rose bush', 'Blossom tree', 'Golden bough'],
  ['Spark', 'Candle', 'Firefly jar', 'Lantern', 'Beacon', 'Halo', 'Little moon', 'Dawnstar'],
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
  ['Cockle', 'Scallop', 'Conch', 'Starfish', 'Pearl oyster', 'Coral crown'],
  ['Berries', 'Apple', 'Carrots', 'Pumpkin', 'Full basket', 'Harvest cart'],
  ['Clay', 'Cup', 'Fruit bowl', 'Vase', 'Teapot', 'Kiln'],
  ['Peg', 'Pennant', 'Signpost', 'Compass', 'Tent', 'Windmill'],
  ['Ice chip', 'Shard', 'Cluster', 'Geode', 'Prism spire', 'Crystal heart'],
  ['Honey drop', 'Bumblebee', 'Honeycomb', 'Honey jar', 'Beehive', 'Bee palace'],
]
export const itemOf = (family: number, tier: number) => family * 16 + tier
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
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
/** The first island where a family can be found, or 0 for families found anywhere. */
export const homeOf = (family: number) =>
  family > FAMILY.chest ? ((family - FAMILY.chest) % PLACES.length) + (family === FAMILY.honey ? 7 : 1) : 0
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
