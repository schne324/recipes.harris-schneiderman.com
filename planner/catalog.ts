/**
 * The planner's ingredient catalog: what each ingredient is called on the shopping list, which
 * aisle it's in, and whether we assume it's already in the pantry.
 *
 * Recipe ingredients are matched to an entry by phrase (see match() in build.ts). The longest
 * matching phrase wins, so "garlic powder" beats "garlic" and "bell pepper" beats "pepper".
 * Anything unmatched still reaches the list, in "Other", where its aisle can be set in the page.
 *
 * Pantry defaults are only a starting point: the page keeps each household's own answers.
 */

/** Store sections, in walking order for a typical Vons. Reorderable in the page. */
export const AISLES = [
  { id: 'produce', label: 'Produce' },
  { id: 'bakery', label: 'Bakery & bread' },
  { id: 'deli', label: 'Deli' },
  { id: 'meat', label: 'Meat & seafood' },
  { id: 'international', label: 'International' },
  { id: 'pasta', label: 'Pasta, rice & grains' },
  { id: 'canned', label: 'Canned goods & soup' },
  { id: 'condiments', label: 'Condiments & dressings' },
  { id: 'baking', label: 'Baking, spices & oils' },
  { id: 'breakfast', label: 'Breakfast & spreads' },
  { id: 'snacks', label: 'Chips & snacks' },
  { id: 'beverages', label: 'Beverages' },
  { id: 'dairy', label: 'Dairy & eggs' },
  { id: 'frozen', label: 'Frozen' },
  { id: 'household', label: 'Household' },
  { id: 'other', label: 'Other' },
] as const;

export type AisleId = (typeof AISLES)[number]['id'];

export interface CatalogEntry {
  key: string;
  name: string;
  aisle: AisleId;
  /** Phrases that identify this ingredient in a recipe (lowercase, no punctuation). */
  match: string[];
  /** Assumed on hand by default. */
  pantry?: boolean;
  /** Never put on the list (tap water). */
  skip?: boolean;
}

type Row = [key: string, name: string, match: string[], flags?: { pantry?: boolean; skip?: boolean }];

const P = { pantry: true };

const BY_AISLE: Record<AisleId, Row[]> = {
  produce: [
    ['garlic', 'Garlic', ['garlic', 'garlic cloves', 'garlic clove', 'fat cloves garlic', 'cloves garlic'], P],
    ['onion', 'Yellow onions', ['onion', 'onions', 'yellow onion', 'sweet onion', 'white onion', 'grated onion']],
    ['red-onion', 'Red onion', ['red onion']],
    ['green-onion', 'Green onions', ['green onion', 'green onions', 'scallion', 'scallions']],
    ['lemon', 'Lemons', ['lemon', 'lemons', 'lemon juice']],
    ['lime', 'Limes', ['lime', 'limes', 'lime juice']],
    ['orange', 'Oranges', ['orange', 'oranges', 'orange juice']],
    ['ginger', 'Fresh ginger', ['ginger']],
    ['cilantro', 'Cilantro', ['cilantro']],
    ['parsley', 'Parsley', ['parsley']],
    ['dill', 'Fresh dill', ['dill']],
    ['basil', 'Basil', ['basil']],
    ['jalapeno', 'Jalapeños', ['jalapeno', 'jalapenos', 'jalapeno pepper', 'jalapeno peppers']],
    ['bell-pepper', 'Bell peppers', ['bell pepper', 'bell peppers']],
    ['persian-cucumber', 'Persian cucumbers', ['persian cucumber', 'persian cucumbers', 'mini cucumbers']],
    ['cucumber', 'Cucumber', ['cucumber', 'cucumbers']],
    ['potato', 'Potatoes', ['potato', 'potatoes']],
    ['tomato', 'Tomatoes', ['tomato', 'tomatoes', 'roma tomatoes']],
    ['avocado', 'Avocados', ['avocado', 'avocados']],
    ['lettuce', 'Lettuce', ['lettuce', 'romaine']],
    ['cabbage', 'Cabbage', ['cabbage', 'coleslaw mix']],
    ['carrot', 'Carrots', ['carrot', 'carrots']],
    ['celery', 'Celery', ['celery']],
    ['grapes', 'Grapes', ['grapes']],
    ['bananas', 'Bananas', ['banana', 'bananas']],
    ['apples', 'Apples', ['apple', 'apples']],
    ['berries', 'Berries', ['berries', 'strawberries', 'blueberries', 'raspberries']],
    ['spinach', 'Spinach', ['spinach', 'baby spinach']],
    ['salad-greens', 'Salad greens', ['salad', 'salad mix', 'spring mix', 'arugula']],
    ['broccoli', 'Broccoli', ['broccoli']],
    ['mushrooms', 'Mushrooms', ['mushroom', 'mushrooms']],
    ['zucchini', 'Zucchini', ['zucchini']],
    ['sweet-potato', 'Sweet potatoes', ['sweet potato', 'sweet potatoes']],
    ['corn', 'Corn', ['corn', 'corn on the cob']],
    ['green-veg', 'Green vegetables', ['green vegetables', 'steamed green vegetables', 'green veggies']],
    ['green-beans', 'Green beans', ['green beans', 'haricots verts']],
    ['asparagus', 'Asparagus', ['asparagus']],
    ['brussels', 'Brussels sprouts', ['brussels sprouts']],
  ],
  bakery: [
    ['buns', 'Hamburger buns', ['hamburger buns', 'buns', 'slider buns']],
    ['bread', 'Sandwich bread', ['bread', 'white bread', 'sandwich bread', 'fresh breadcrumbs']],
    ['sub-rolls', 'Sub rolls', ['sub rolls', 'hoagie rolls']],
    ['pita', 'Pita', ['pita', 'pitas', 'pita bread']],
    ['sourdough', 'Sourdough', ['sourdough', 'sourdough bread']],
  ],
  deli: [
    ['deli-turkey', 'Deli turkey', ['deli turkey', 'sliced turkey']],
    ['salami', 'Salami', ['salami']],
    ['deli-ham', 'Deli ham', ['deli ham', 'ham']],
    ['provolone', 'Sliced provolone', ['provolone']],
    ['sliced-cheese', 'Sliced cheese', ['sliced cheese', 'cheese slices']],
    ['rotisserie-chicken', 'Rotisserie chicken', ['rotisserie chicken']],
    ['hummus', 'Hummus', ['hummus']],
  ],
  meat: [
    ['ground-beef', 'Ground beef', ['ground beef', 'ground beef chuck', 'ground chuck']],
    ['ground-pork', 'Ground pork', ['ground pork']],
    ['ground-turkey', 'Ground turkey', ['ground turkey']],
    ['ground-lamb', 'Ground lamb', ['ground lamb']],
    ['chicken-breast', 'Chicken breasts', ['chicken breast', 'chicken breasts', 'boneless skinless chicken', 'boneless skinless chicken breasts']],
    ['wings', 'Chicken wings', ['chicken wings', 'wings']],
    ['chicken-thighs', 'Chicken thighs', ['chicken thighs', 'boneless skinless chicken thighs']],
    ['pork-shoulder', 'Pork shoulder', ['pork shoulder', 'pork shoulder roast', 'pork butt', 'boston butt']],
    ['brisket', 'Beef brisket', ['brisket', 'beef brisket']],
    ['short-ribs', 'Beef short ribs', ['short ribs', 'beef short ribs']],
    ['ribs', 'Spare ribs', ['spare ribs', 'baby back ribs', 'ribs']],
    ['bacon', 'Bacon', ['bacon']],
    ['guanciale', 'Guanciale or pancetta', ['guanciale', 'pancetta']],
    ['steak', 'Steak', ['steak', 'flank steak', 'skirt steak', 'ribeye']],
    ['salmon', 'Salmon', ['salmon']],
    ['shrimp', 'Shrimp', ['shrimp']],
  ],
  international: [
    ['soy-sauce', 'Soy sauce', ['soy sauce', 'tamari'], P],
    ['fish-sauce', 'Fish sauce', ['fish sauce'], P],
    ['sesame-oil', 'Sesame oil', ['sesame oil'], P],
    ['rice-vinegar', 'Rice vinegar', ['rice vinegar'], P],
    ['gochujang', 'Gochujang', ['gochujang']],
    ['curry-paste', 'Curry paste', ['curry paste', 'yellow curry paste', 'red curry paste', 'green curry paste']],
    ['coconut-milk', 'Coconut milk', ['coconut milk']],
    ['coconut-cream', 'Coconut cream', ['coconut cream']],
    ['teriyaki', 'Teriyaki sauce', ['teriyaki sauce']],
    ['chili-garlic', 'Chili garlic sauce', ['chili garlic paste', 'chili garlic sauce', 'sambal oelek']],
    ['sriracha', 'Sriracha', ['sriracha'], P],
    ['eel-sauce', 'Eel sauce', ['eel sauce', 'unagi sauce']],
    ['salsa-verde', 'Salsa verde', ['salsa verde']],
    ['salsa', 'Salsa', ['salsa']],
    ['tortillas', 'Tortillas', ['tortillas', 'corn tortillas', 'flour tortillas', 'taco shells', 'wraps']],
    ['masa', 'Masa harina', ['maseca', 'masa harina', 'maseca corn flour']],
  ],
  pasta: [
    ['rice', 'Rice', ['rice', 'white rice', 'jasmine rice', 'basmati rice'], P],
    ['pasta', 'Pasta', ['pasta', 'spaghetti', 'rigatoni', 'penne', 'linguine', 'bucatini']],
  ],
  canned: [
    ['chicken-broth', 'Chicken broth', ['chicken broth', 'chicken stock', 'unsalted chicken stock']],
    ['beef-broth', 'Beef broth', ['beef broth', 'beef stock']],
    ['tomato-paste', 'Tomato paste', ['tomato paste']],
    ['diced-tomatoes', 'Diced tomatoes', ['diced tomatoes', 'cans diced tomatoes']],
    ['crushed-tomatoes', 'Crushed tomatoes', ['crushed tomatoes', 'san marzano tomatoes']],
    ['marinara', 'Marinara sauce', ['marinara', 'marinara sauce', 'pasta sauce']],
    ['kidney-beans', 'Kidney beans', ['kidney beans', 'dark red kidney beans', 'cans dark red kidney beans']],
    ['black-beans', 'Black beans', ['black beans']],
    ['tuna', 'Canned tuna', ['tuna', 'canned tuna']],
  ],
  condiments: [
    ['ketchup', 'Ketchup', ['ketchup'], P],
    ['yellow-mustard', 'Yellow mustard', ['mustard', 'yellow mustard', 'prepared yellow mustard'], P],
    ['dijon', 'Dijon mustard', ['dijon', 'dijon mustard'], P],
    ['mayo', 'Mayonnaise', ['mayo', 'mayonnaise', 'spicy mayo'], P],
    ['worcestershire', 'Worcestershire sauce', ['worcestershire', 'worcestershire sauce'], P],
    ['bbq-sauce', 'BBQ sauce', ['bbq sauce', 'barbecue sauce'], P],
    ['hot-sauce', 'Hot sauce', ['hot sauce'], P],
    ['liquid-smoke', 'Liquid smoke', ['liquid smoke'], P],
    ['cider-vinegar', 'Apple cider vinegar', ['apple cider vinegar', 'cider vinegar'], P],
    ['vinegar', 'White vinegar', ['vinegar', 'white vinegar'], P],
    ['balsamic', 'Balsamic vinegar', ['balsamic', 'balsamic vinegar'], P],
    ['pickles', 'Pickles', ['pickles', 'pickle']],
    ['ranch', 'Ranch', ['ranch', 'ranch dressing']],
    ['buffalo-sauce', 'Buffalo wing sauce', ['buffalo sauce', 'wing sauce']],
    ['pepperoncini', 'Pepperoncini', ['pepperoncini']],
  ],
  baking: [
    ['salt', 'Salt', ['salt', 'kosher salt', 'sea salt', 'fine salt'], P],
    ['black-pepper', 'Black pepper', ['pepper', 'black pepper', 'ground black pepper', 'peppercorns'], P],
    ['olive-oil', 'Olive oil', ['olive oil', 'extra virgin olive oil'], P],
    ['oil', 'Cooking oil', ['oil', 'vegetable oil', 'canola', 'canola oil', 'avocado oil', 'neutral oil'], P],
    ['cooking-spray', 'Cooking spray', ['cooking spray'], P],
    ['sugar', 'Sugar', ['sugar', 'granulated sugar', 'white sugar'], P],
    ['brown-sugar', 'Brown sugar', ['brown sugar', 'light brown sugar', 'dark brown sugar'], P],
    ['flour', 'Flour', ['flour', 'all purpose flour'], P],
    ['cornstarch', 'Cornstarch', ['cornstarch', 'corn starch'], P],
    ['baking-soda', 'Baking soda', ['baking soda'], P],
    ['baking-powder', 'Baking powder', ['baking powder'], P],
    ['vanilla', 'Vanilla extract', ['vanilla', 'vanilla extract'], P],
    ['cocoa', 'Cocoa powder', ['cocoa', 'cocoa powder', 'unsweetened cocoa powder'], P],
    ['breadcrumbs', 'Breadcrumbs', ['breadcrumbs', 'bread crumbs', 'dry breadcrumbs', 'panko'], P],
    ['chili-powder', 'Chili powder', ['chili powder'], P],
    ['cumin', 'Ground cumin', ['cumin', 'ground cumin'], P],
    ['cumin-seed', 'Cumin seed', ['cumin seed', 'cumin seeds'], P],
    ['paprika', 'Paprika', ['paprika', 'smoked paprika', 'sweet paprika'], P],
    ['garlic-powder', 'Garlic powder', ['garlic powder', 'granulated garlic'], P],
    ['onion-powder', 'Onion powder', ['onion powder'], P],
    ['minced-onion', 'Dried minced onion', ['dried minced onion', 'minced onion', 'onion flakes'], P],
    ['oregano', 'Dried oregano', ['oregano', 'dried oregano'], P],
    ['thyme', 'Dried thyme', ['thyme', 'dried thyme'], P],
    ['cayenne', 'Cayenne', ['cayenne', 'cayenne pepper', 'ground cayenne pepper'], P],
    ['red-pepper-flakes', 'Red pepper flakes', ['red pepper flakes', 'crushed red pepper', 'crushed red pepper flakes', 'chili flakes'], P],
    ['cinnamon', 'Cinnamon', ['cinnamon', 'ground cinnamon', 'cinnamon powder'], P],
    ['nutmeg', 'Nutmeg', ['nutmeg', 'ground nutmeg'], P],
    ['coriander', 'Ground coriander', ['coriander', 'ground coriander'], P],
    ['fennel-seed', 'Fennel seed', ['fennel seed', 'fennel seeds'], P],
    ['bay-leaves', 'Bay leaves', ['bay leaf', 'bay leaves'], P],
    ['seven-spice', 'Lebanese seven spice', ['seven spice', 'lebanese seven spice', '7 spice', 'baharat']],
    ['italian-seasoning', 'Italian seasoning', ['italian seasoning'], P],
  ],
  breakfast: [
    ['honey', 'Honey', ['honey'], P],
    ['maple-syrup', 'Maple syrup', ['maple syrup'], P],
    ['peanut-butter', 'Peanut butter', ['peanut butter'], P],
    ['cereal', 'Cereal', ['cereal', 'granola']],
    ['oatmeal', 'Oatmeal', ['oatmeal', 'oats', 'rolled oats']],
    ['jam', 'Jam', ['jam', 'jelly']],
  ],
  snacks: [
    ['chips', 'Chips', ['chips', 'potato chips', 'tortilla chips']],
    ['crackers', 'Crackers', ['crackers']],
    ['nuts', 'Nuts', ['nuts', 'almonds', 'cashews', 'peanuts']],
  ],
  beverages: [
    ['apple-juice', 'Apple juice', ['apple juice']],
    ['sparkling-water', 'Sparkling water', ['sparkling water', 'seltzer', 'la croix']],
    ['coffee', 'Coffee', ['coffee', 'coffee beans']],
    ['beer', 'Beer', ['beer']],
    ['wine', 'Wine', ['wine', 'red wine', 'white wine']],
  ],
  dairy: [
    ['butter', 'Butter', ['butter', 'unsalted butter', 'salted butter'], P],
    ['eggs', 'Eggs', ['egg', 'eggs', 'egg yolk', 'egg yolks', 'egg white', 'egg whites'], P],
    ['milk', 'Milk', ['milk', 'whole milk'], P],
    ['heavy-cream', 'Heavy cream', ['heavy cream', 'whipping cream']],
    ['sour-cream', 'Sour cream', ['sour cream']],
    ['greek-yogurt', 'Greek yogurt', ['greek yogurt', 'plain greek yogurt']],
    ['parmesan', 'Parmesan', ['parmesan', 'parmesan cheese', 'parmigiano', 'parmigiano reggiano'], P],
    ['pecorino', 'Pecorino Romano', ['pecorino', 'pecorino romano', 'grated pecorino romano']],
    ['cheddar', 'Shredded cheddar', ['cheddar', 'shredded cheddar', 'cheddar cheese']],
    ['mozzarella', 'Mozzarella', ['mozzarella']],
    ['cotija', 'Cotija', ['cotija']],
    ['yogurt', 'Yogurt', ['yogurt']],
    ['cream-cheese', 'Cream cheese', ['cream cheese']],
    ['shredded-cheese', 'Shredded cheese', ['shredded cheese', 'mexican cheese']],
  ],
  frozen: [
    ['hash-browns', 'Hash browns', ['hash browns', 'hashbrowns', 'frozen hash browns']],
    ['frozen-quiche', 'Frozen quiche', ['quiche', 'frozen quiche']],
    ['frozen-pizza', 'Frozen pizza', ['frozen pizza', 'pizza']],
    ['frozen-peas', 'Frozen peas', ['frozen peas', 'peas']],
    ['frozen-veg', 'Frozen vegetables', ['frozen vegetables', 'frozen corn', 'frozen broccoli', 'frozen mixed vegetables']],
    ['ice-cream', 'Ice cream', ['ice cream']],
    ['frozen-fruit', 'Frozen fruit', ['frozen fruit', 'frozen berries']],
  ],
  household: [
    ['paper-towels', 'Paper towels', ['paper towels', 'paper towel']],
    ['toilet-paper', 'Toilet paper', ['toilet paper', 'tp']],
    ['trash-bags', 'Trash bags', ['trash bags', 'garbage bags']],
    ['dish-soap', 'Dish soap', ['dish soap', 'dishwasher pods', 'dishwasher detergent']],
    ['foil', 'Foil', ['foil', 'aluminum foil', 'plastic wrap', 'parchment paper']],
    ['zip-bags', 'Zip-top bags', ['ziploc', 'ziploc bags', 'zip top bags', 'sandwich bags']],
  ],
  other: [['water', 'Water', ['water', 'ice water', 'warm water'], { skip: true }]],
};

export const CATALOG: CatalogEntry[] = Object.entries(BY_AISLE).flatMap(([aisle, rows]) =>
  rows.map(([key, name, match, flags]) => ({ key, name, aisle: aisle as AisleId, match, ...flags })),
);

export interface MealIdea {
  id: string;
  name: string;
  /** Catalog keys. A trailing "?" marks an item you only sometimes add. */
  items: string[];
  /** A site recipe this uses, added to the list too. */
  recipe?: string;
}

/** One-tap breakfast ideas: each adds its groceries to the list. */
export const BREAKFAST_IDEAS: MealIdea[] = [
  { id: 'breakfast-burritos', name: 'Breakfast burritos', items: ['eggs', 'shredded-cheese', 'hash-browns', 'bell-pepper', 'tortillas', 'bacon?'] },
  { id: 'avocado-toast', name: 'Avocado toast', items: ['avocado', 'sourdough', 'lemon?', 'eggs?'] },
  { id: 'frozen-quiche', name: 'Frozen quiche', items: ['frozen-quiche'] },
  { id: 'oatmeal', name: 'Oatmeal', items: ['oatmeal', 'berries', 'bananas?'] },
  { id: 'smoothies', name: 'Smoothies', items: ['frozen-fruit', 'bananas', 'greek-yogurt', 'milk', 'spinach?'] },
];

/** One-tap lunch ideas. Leftovers are planned on the dinners themselves. */
export const LUNCH_IDEAS: MealIdea[] = [
  { id: 'turkey-sandos', name: 'Turkey sandwiches', items: ['deli-turkey', 'bread', 'sliced-cheese', 'lettuce', 'tomato', 'mayo'] },
  { id: 'chicken-salad', name: 'Chicken salad sandwiches', items: ['rotisserie-chicken', 'mayo', 'celery', 'red-onion', 'grapes?', 'bread'] },
  { id: 'wings', name: 'Chicken wings', items: ['wings', 'buffalo-sauce', 'ranch', 'celery', 'carrot'] },
  { id: 'burgers', name: 'Burgers', items: ['ground-beef', 'buns', 'sliced-cheese', 'lettuce', 'tomato', 'red-onion', 'pickles?'] },
];

type QuickIngredient = { qty?: number | string; unit?: string; item: string; optional?: boolean; scale?: boolean };

/**
 * Everyday dinners and sides that aren't on the site. They go into the planner like recipes
 * (same random pool, same list merging) but have no page to link to.
 */
export interface QuickRecipe {
  slug: string;
  title: string;
  course: 'main' | 'side';
  rotation?: 'everyday' | 'occasional';
  protein?: string[];
  servings: number;
  minutes: number;
  ingredients: QuickIngredient[];
}

export const QUICK_RECIPES: QuickRecipe[] = [
  {
    slug: 'quick-burgers', title: 'Burgers', course: 'main', protein: ['beef'], servings: 4, minutes: 25,
    ingredients: [
      { qty: 1.5, unit: 'lb', item: 'ground beef' }, { qty: 4, item: 'hamburger buns' }, { qty: 4, item: 'sliced cheese' },
      { item: 'lettuce' }, { item: 'tomato' }, { item: 'red onion' }, { item: 'pickles', optional: true },
      { item: 'ketchup' }, { item: 'mustard' }, { item: 'salt' }, { item: 'pepper' },
    ],
  },
  {
    slug: 'quick-shepherds-pie', title: "Shepherd's pie", course: 'main', protein: ['beef'], servings: 6, minutes: 75,
    ingredients: [
      { qty: 1.5, unit: 'lb', item: 'ground beef', },
      { qty: 2.5, unit: 'lb', item: 'potatoes' }, { qty: 1, item: 'onion' }, { qty: 2, item: 'carrots' },
      { qty: 1, unit: 'cup', item: 'frozen peas' }, { qty: 1, unit: 'cup', item: 'beef broth' }, { qty: 2, unit: 'tbsp', item: 'tomato paste' },
      { qty: 1, unit: 'tbsp', item: 'worcestershire sauce' }, { qty: 4, unit: 'tbsp', item: 'butter' }, { qty: 0.5, unit: 'cup', item: 'milk' },
      { item: 'garlic' }, { item: 'thyme' }, { item: 'flour' }, { item: 'salt' }, { item: 'pepper' },
    ],
  },
  {
    slug: 'quick-frozen-pizza', title: 'Frozen pizza', course: 'main', rotation: 'occasional', protein: [], servings: 2, minutes: 20,
    ingredients: [{ qty: 1, item: 'frozen pizza' }, { item: 'salad mix', optional: true }],
  },
  { slug: 'side-roasted-broccoli', title: 'Roasted broccoli', course: 'side', servings: 2, minutes: 25, ingredients: [{ qty: 1, unit: 'lb', item: 'broccoli' }, { item: 'olive oil' }, { item: 'salt' }] },
  { slug: 'side-green-beans', title: 'Green beans', course: 'side', servings: 2, minutes: 15, ingredients: [{ qty: 0.75, unit: 'lb', item: 'green beans' }, { item: 'butter' }, { item: 'garlic' }] },
  { slug: 'side-asparagus', title: 'Roasted asparagus', course: 'side', servings: 2, minutes: 15, ingredients: [{ qty: 1, unit: 'lb', item: 'asparagus' }, { item: 'olive oil' }, { item: 'lemon', optional: true }] },
  { slug: 'side-brussels', title: 'Crispy brussels sprouts', course: 'side', servings: 2, minutes: 30, ingredients: [{ qty: 1, unit: 'lb', item: 'brussels sprouts' }, { item: 'olive oil' }, { item: 'balsamic vinegar', optional: true }] },
  { slug: 'side-salad', title: 'Side salad', course: 'side', servings: 2, minutes: 10, ingredients: [{ item: 'salad mix' }, { item: 'cucumber' }, { item: 'tomato' }, { item: 'olive oil' }] },
  {
    slug: 'side-israeli-salad', title: 'Israeli salad', course: 'side', servings: 2, minutes: 15,
    ingredients: [
      { qty: 3, item: 'persian cucumbers' }, { qty: 2, item: 'tomatoes' }, { item: 'parsley' }, { qty: 1, item: 'lemon' },
      { qty: 0.25, item: 'red onion' }, { item: 'olive oil' }, { item: 'salt' },
    ],
  },
  { slug: 'side-corn', title: 'Corn on the cob', course: 'side', servings: 2, minutes: 15, ingredients: [{ qty: 2, item: 'corn' }, { item: 'butter' }] },
];

/**
 * Sides you always make with a dinner, by slug (site recipe or quick recipe). They're added to the
 * dinner like a linked sauce, ticked by default.
 */
export const PAIRINGS: Record<string, string[]> = {
  'beef-kafta': ['side-israeli-salad'],
};
