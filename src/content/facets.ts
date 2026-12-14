/**
 * Allowed facet values. Add a new value here (one line) before using it in a recipe.
 * Keys are what you write in frontmatter; values are display labels.
 */

export const COURSES = {
  main: 'Main',
  side: 'Side',
  sauce: 'Sauce',
  rub: 'Rub & spice mix',
  breakfast: 'Breakfast',
  dessert: 'Dessert',
  drink: 'Drink',
  snack: 'Snack',
} as const;

export const CUISINES = {
  american: 'American',
  bbq: 'Barbecue',
  italian: 'Italian',
  mexican: 'Mexican',
  korean: 'Korean',
  thai: 'Thai',
  chinese: 'Chinese',
  japanese: 'Japanese',
  asian: 'Asian',
  greek: 'Greek',
  mediterranean: 'Mediterranean',
  middleeastern: 'Middle Eastern',
  indian: 'Indian',
  french: 'French',
} as const;

export const PROTEINS = {
  beef: 'Beef',
  pork: 'Pork',
  chicken: 'Chicken',
  turkey: 'Turkey',
  lamb: 'Lamb',
  fish: 'Fish',
  shellfish: 'Shellfish',
  egg: 'Egg',
  tofu: 'Tofu',
  beans: 'Beans',
  vegetarian: 'Vegetarian',
} as const;

export const EQUIPMENT = {
  'breville-smart-oven': 'Breville Smart Oven',
  'pressure-cooker': 'Pressure cooker',
  'slow-cooker': 'Slow cooker',
  'dutch-oven': 'Dutch oven',
  grill: 'Grill',
  smoker: 'Smoker',
  'cast-iron': 'Cast iron',
  'stand-mixer': 'Stand mixer',
  blender: 'Blender',
  'food-processor': 'Food processor',
  'deep-fryer': 'Deep fryer',
} as const;

/** How often a main comes up in the dinner planner. Unset means everyday. */
export const ROTATIONS = {
  everyday: 'Everyday',
  occasional: 'Now and then',
  special: 'Special occasions only',
} as const;

export type Course = keyof typeof COURSES;
export type Cuisine = keyof typeof CUISINES;
export type Protein = keyof typeof PROTEINS;
export type Equipment = keyof typeof EQUIPMENT;
export type Rotation = keyof typeof ROTATIONS;

export const FACETS = {
  course: { label: 'Course', values: COURSES as Record<string, string> },
  cuisine: { label: 'Cuisine', values: CUISINES as Record<string, string> },
  protein: { label: 'Protein', values: PROTEINS as Record<string, string> },
  equipment: { label: 'Equipment', values: EQUIPMENT as Record<string, string> },
} as const;

export type FacetKey = keyof typeof FACETS;
