export interface Category {
  id: number;
  label: string;
  children?: Category[];
}

/**
 * The categories of TTC's search form, as of December 2026. Ids are unique on
 * each of the three levels, not across them.
 */
export const CATEGORIES: Category[] = [
  {
    id: 0,
    label: 'Weapons',
    children: [
      {
        id: 0,
        label: 'One-Handed',
        children: [
          { id: 0, label: 'Axe' },
          { id: 1, label: 'Mace' },
          { id: 2, label: 'Sword' },
          { id: 3, label: 'Dagger' },
        ],
      },
      {
        id: 1,
        label: 'Two-Handed',
        children: [
          { id: 4, label: 'Axe' },
          { id: 5, label: 'Sword' },
          { id: 6, label: 'Mace' },
          { id: 7, label: 'Bow' },
          { id: 8, label: 'Healing Staff' },
          { id: 9, label: 'Inferno Staff' },
          { id: 10, label: 'Ice Staff' },
          { id: 11, label: 'Lightning Staff' },
        ],
      },
    ],
  },
  {
    id: 1,
    label: 'Apparel',
    children: [
      {
        id: 2,
        label: 'Light Armor',
        children: [
          { id: 12, label: 'Chest' },
          { id: 13, label: 'Feet' },
          { id: 14, label: 'Hands' },
          { id: 15, label: 'Head' },
          { id: 16, label: 'Legs' },
          { id: 17, label: 'Shoulders' },
          { id: 18, label: 'Waist' },
        ],
      },
      {
        id: 3,
        label: 'Medium Armor',
        children: [
          { id: 19, label: 'Chest' },
          { id: 20, label: 'Feet' },
          { id: 21, label: 'Hands' },
          { id: 22, label: 'Head' },
          { id: 23, label: 'Legs' },
          { id: 24, label: 'Shoulders' },
          { id: 25, label: 'Waist' },
        ],
      },
      {
        id: 4,
        label: 'Heavy Armor',
        children: [
          { id: 26, label: 'Chest' },
          { id: 27, label: 'Feet' },
          { id: 28, label: 'Hands' },
          { id: 29, label: 'Head' },
          { id: 30, label: 'Legs' },
          { id: 31, label: 'Shoulders' },
          { id: 32, label: 'Waist' },
        ],
      },
      { id: 5, label: 'Shield' },
    ],
  },
  {
    id: 2,
    label: 'Jewelry',
    children: [
      { id: 6, label: 'Ring' },
      { id: 7, label: 'Neck' },
    ],
  },
  {
    id: 3,
    label: 'Consumables',
    children: [
      { id: 8, label: 'Food' },
      { id: 9, label: 'Food Recipe' },
      { id: 10, label: 'Drink' },
      { id: 11, label: 'Drink Recipe' },
      { id: 12, label: 'Potion' },
      { id: 13, label: 'Poison' },
      {
        id: 14,
        label: 'Motif',
        children: [
          { id: 33, label: 'Motif Book' },
          { id: 34, label: 'Motif Chapter' },
        ],
      },
      {
        id: 15,
        label: 'Furnishing Plan',
        children: [
          { id: 35, label: 'Furnishing Diagram' },
          { id: 36, label: 'Furnishing Pattern' },
          { id: 37, label: 'Furnishing Praxis' },
          { id: 38, label: 'Furnishing Formula' },
          { id: 39, label: 'Furnishing Design' },
          { id: 40, label: 'Furnishing Blueprint' },
          { id: 41, label: 'Furnishing Sketch' },
        ],
      },
      { id: 16, label: 'Master Writ' },
      { id: 17, label: 'Container' },
      { id: 18, label: 'Alliance War Repair' },
      { id: 19, label: 'Miscellaneous' },
    ],
  },
  {
    id: 4,
    label: 'Materials',
    children: [
      {
        id: 20,
        label: 'Blacksmithing',
        children: [
          { id: 42, label: 'Raw Material' },
          { id: 43, label: 'Material' },
          { id: 44, label: 'Temper' },
        ],
      },
      {
        id: 21,
        label: 'Clothing',
        children: [
          { id: 45, label: 'Raw Material' },
          { id: 46, label: 'Material' },
          { id: 47, label: 'Tannin' },
        ],
      },
      {
        id: 22,
        label: 'Woodworking',
        children: [
          { id: 48, label: 'Raw Material' },
          { id: 49, label: 'Material' },
          { id: 50, label: 'Resin' },
        ],
      },
      {
        id: 23,
        label: 'Jewelry Crafting',
        children: [
          { id: 51, label: 'Raw Material' },
          { id: 52, label: 'Material' },
          { id: 53, label: 'Raw Plating' },
          { id: 54, label: 'Plating' },
        ],
      },
      {
        id: 24,
        label: 'Alchemy',
        children: [
          { id: 55, label: 'Potion Solvent' },
          { id: 56, label: 'Poison Solvent' },
          { id: 57, label: 'Reagent' },
        ],
      },
      {
        id: 25,
        label: 'Enchanting',
        children: [
          { id: 58, label: 'Aspect Runestone' },
          { id: 59, label: 'Essence Runestone' },
          { id: 60, label: 'Potency Runestone' },
        ],
      },
      {
        id: 26,
        label: 'Provisioning',
        children: [
          { id: 61, label: 'Food Ingredients' },
          { id: 62, label: 'Drink Ingredients' },
          { id: 63, label: 'Rare Ingredients' },
        ],
      },
      {
        id: 27,
        label: 'Style Material',
        children: [
          { id: 64, label: 'Material' },
          { id: 65, label: 'Raw Material' },
        ],
      },
      {
        id: 28,
        label: 'Trait Material',
        children: [
          { id: 66, label: 'Weapon Trait' },
          { id: 67, label: 'Armor Trait' },
          { id: 68, label: 'Raw Trait' },
          { id: 69, label: 'Jewelry Trait' },
        ],
      },
      { id: 29, label: 'Furnishing Material' },
    ],
  },
  {
    id: 5,
    label: 'Glyphs',
    children: [
      { id: 30, label: 'Armor Glyph' },
      { id: 31, label: 'Weapon Glyph' },
      { id: 32, label: 'Jewelry Glyph' },
    ],
  },
  {
    id: 6,
    label: 'Furnishings',
    children: [
      { id: 33, label: 'Crafting Station' },
      { id: 34, label: 'Target Dummy' },
      { id: 35, label: 'Lighting' },
      { id: 36, label: 'Seating' },
      { id: 37, label: 'Other Furnishings' },
    ],
  },
  {
    id: 7,
    label: 'Companion Equipment',
    children: [
      {
        id: 38,
        label: 'Weapons',
        children: [
          { id: 70, label: 'One-Handed Melee' },
          { id: 71, label: 'Two-Handed Melee' },
          { id: 72, label: 'Bow' },
          { id: 73, label: 'Destruction Staff' },
          { id: 74, label: 'Restoration Staff' },
        ],
      },
      {
        id: 39,
        label: 'Armor',
        children: [
          { id: 75, label: 'Light Armor' },
          { id: 76, label: 'Medium Armor' },
          { id: 77, label: 'Heavy Armor' },
          { id: 78, label: 'Shield' },
        ],
      },
      {
        id: 40,
        label: 'Jewelry',
        children: [
          { id: 79, label: 'Ring' },
          { id: 80, label: 'Neck' },
        ],
      },
    ],
  },
  {
    id: 8,
    label: 'Miscellaneous',
    children: [
      { id: 41, label: 'Soul Gem' },
      { id: 42, label: 'Lure' },
      { id: 43, label: 'Tool' },
      { id: 44, label: 'Siege' },
      {
        id: 45,
        label: 'Trophy',
        children: [
          { id: 81, label: 'Treasure Map' },
          { id: 82, label: 'Recipe Fragment' },
          { id: 83, label: 'Scroll' },
          { id: 84, label: 'Runebox Fragment' },
          { id: 85, label: 'Other Trophies' },
        ],
      },
      { id: 46, label: 'Tabard' },
      { id: 47, label: 'Grimoire' },
      { id: 48, label: 'Script' },
      { id: 49, label: 'Ink' },
      { id: 50, label: 'Miscellaneous' },
    ],
  },
];
