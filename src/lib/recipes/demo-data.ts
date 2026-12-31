import type { KitchenTip, Recipe } from '@/types/recipe';

/**
 * Local preview dataset used ONLY when Supabase environment variables are not
 * yet configured. Derived directly from the user's real Automation tab recipes,
 * with all adjustments folded directly into the canonical recipe.
 */
export const DEMO_RECIPES: Recipe[] = [
  {
    id: '11111111-1111-4111-8111-111111111101',
    slug: 'spinach-dal-instant-pot-dal-palak',
    title: 'Spinach Dal (Instant Pot Dal Palak)',
    doc_title: 'Spinach Dal (Instant Pot Dal Palak)',
    source_url:
      'https://profusioncurry.com/spinach-daal-spinach-lentil-curry-instantpot-gluten-free-vegan-one-pot-complete-meal/',
    source_label: 'Recipe',
    source_type: 'website',
    flavor_profile: 'Warm, comforting, moderately spiced, ginger, garlic, garam masala, lemon',
    region: 'Indian',
    why_to_try:
      'High protein (lentils), iron-rich baby spinach with lemon for absorption, 25 mins total in Instant Pot, great with rice',
    base_servings: 4,
    prep_time: '10 min',
    cook_time: '15 min',
    ingredients: [
      { qty: 1, unit: 'cup', item: 'red or yellow lentils (masoor / moong / toor dal), rinsed' },
      { qty: 2, unit: 'cups', item: 'baby spinach, roughly chopped' },
      { qty: 1, unit: 'tbsp', item: 'cooking oil or ghee' },
      { qty: 0.5, unit: 'tsp', item: 'black mustard seeds' },
      { qty: 0.5, unit: 'tsp', item: 'cumin seeds' },
      { qty: 1, unit: 'leaf', item: 'bay leaf' },
      { qty: 1.5, unit: 'tbsp', item: 'ginger garlic paste' },
      { qty: 0.5, unit: 'tsp', item: 'turmeric powder' },
      { qty: 0.5, unit: 'tsp', item: 'red chili powder' },
      { qty: 1, unit: 'tsp', item: 'garam masala' },
      { qty: 1, unit: 'tsp', item: 'cumin-coriander powder' },
      { qty: 1, unit: 'tsp', item: 'salt (taste again after cooling)' },
      { qty: 1, unit: 'tbsp', item: 'fresh lemon juice' },
      { qty: 0.25, unit: 'cup', item: 'fresh cilantro, chopped' },
    ],
    steps: [
      {
        text: 'Set Instant Pot to Sauté (Normal). Heat oil or ghee, then add mustard seeds, cumin seeds, and bay leaf until they splutter.',
      },
      {
        text: 'Add ginger garlic paste and sauté for 30–60 seconds until fragrant.',
      },
      {
        text: 'Stir in rinsed lentils, turmeric, red chili powder, cumin-coriander powder, salt, and 3 cups water. Deglaze the bottom well.',
      },
      {
        text: 'Close lid and Pressure Cook on High for 6 minutes, followed by 5–10 minutes natural pressure release.',
      },
      {
        text: 'Stir in baby spinach, garam masala, and lemon juice on Sauté (Low) until wilted and combined. If using masoor dal, thin with ½ to ¾ cup hot water on Sauté (Low) for 1–2 mins (it thickens further in the fridge).',
      },
      {
        text: 'Wait until the dal cools slightly to taste and adjust salt, garnish with cilantro, and serve over basmati rice.',
      },
    ],
    doc_notes:
      '25 mins total; 1/2 tsp chili powder keeps heat moderate; ShopRite-friendly; Needed 2x salt; If using masoor dal, thin with 1/2 to 3/4 cup hot water on Sauté (Low) for 1-2 mins after pressure release (thickens further in the fridge)',
    custom_notes: '',
    doc_sync_hash: null,
    is_manually_edited: false,
    last_synced_at: '2026-12-27T19:00:00.000Z',
    created_at: '2026-12-20T19:00:00.000Z',
    updated_at: '2026-12-27T19:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111102',
    slug: 'instant-pot-egg-curry',
    title: 'Instant Pot Egg Curry',
    doc_title: 'Instant Pot Egg Curry',
    source_url: 'https://profusioncurry.com/egg-curry-instantpot-glutenfree/',
    source_label: 'Recipe',
    source_type: 'website',
    flavor_profile: 'Rich, savory, moderately spiced, onion-tomato gravy, cumin, turmeric',
    region: 'Indian',
    why_to_try:
      'High protein (6 eggs cooked Pot-in-Pot with the curry), 20 mins total, easy to stir in spinach or peas for extra iron and veggies, pairs great with rice',
    base_servings: 4,
    prep_time: '5 min',
    cook_time: '15 min',
    ingredients: [
      { qty: 6, unit: 'large', item: 'eggs' },
      { qty: 2, unit: 'cups', item: 'onions, finely chopped' },
      { qty: 2, unit: 'cups', item: 'tomatoes, chopped or crushed' },
      { qty: 3, unit: 'tbsp', item: 'ginger garlic paste' },
      { qty: 2, unit: 'cups', item: 'water' },
      { qty: 1.5, unit: 'tsp', item: 'cumin seeds' },
      { qty: 0.75, unit: 'tsp', item: 'turmeric powder' },
      { qty: 0.5, unit: 'tsp', item: 'red chili powder' },
      { qty: 1.5, unit: 'tsp', item: 'garam masala' },
      { qty: 1.5, unit: 'tsp', item: 'salt' },
    ],
    steps: [
      {
        text: 'Heat oil in the Instant Pot on Sauté. Splutter cumin seeds, then sauté onions until lightly golden.',
      },
      {
        text: 'Add ginger garlic paste and sauté 1 minute, then stir in tomatoes, turmeric, chili powder, garam masala, salt, and water.',
      },
      {
        text: 'Place eggs on a trivet or steamer basket above the gravy for Pot-in-Pot cooking.',
      },
      {
        text: 'Pressure Cook on High for 5 minutes, then Quick Release. Shock eggs in cold water, peel, and lightly prick or halve.',
      },
      {
        text: 'Return eggs to the gravy (optionally stir in spinach or green peas) and simmer 2 minutes before serving with rice.',
      },
    ],
    doc_notes:
      '20 mins total; 1/2 tsp chili powder keeps spice moderate; ShopRite-friendly Not enough gravy. Double ginger, garlic, tomato, onions, water and 1.5x spices for sufficient gravy.',
    custom_notes: '',
    doc_sync_hash: null,
    is_manually_edited: false,
    last_synced_at: '2026-12-27T19:00:00.000Z',
    created_at: '2026-12-20T19:00:00.000Z',
    updated_at: '2026-12-27T19:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111103',
    slug: 'instant-pot-raw-mango-rasam',
    title: 'Instant Pot Raw Mango Rasam',
    doc_title: 'Instant Pot Raw Mango Rasam',
    source_url: 'https://www.youtube.com/watch?v=zWB3oTcI8QM',
    source_label: 'Video (2:32)',
    source_type: 'video',
    flavor_profile: 'Tangy, bright, comforting, mustard seeds, ginger, curry leaves, jaggery',
    region: 'South Indian (Kerala)',
    why_to_try:
      'High protein (toor dal) paired with Vitamin C-rich raw mango and tomatoes to boost iron absorption; light, soothing, moderate spice, ~30 mins total in Instant Pot, great over rice',
    base_servings: 4,
    prep_time: '10 min',
    cook_time: '20 min',
    ingredients: [
      { qty: 0.5, unit: 'cup', item: 'toor dal, rinsed' },
      { qty: 1, unit: 'cup', item: 'tomatoes, chopped' },
      { qty: 0.5, unit: 'cup', item: 'raw mango, chopped' },
      { qty: 2, unit: 'tbsp', item: 'rasam powder' },
      { qty: 1, unit: 'tbsp', item: 'jaggery powder' },
      { qty: 1, unit: 'tsp', item: 'hing (asafoetida)' },
      { qty: 1, unit: 'tbsp', item: 'chopped ginger' },
      { qty: 1, unit: 'whole', item: 'green chili, slit' },
      { qty: 1.5, unit: 'tbsp', item: 'mustard seeds (1 tsp sauté + ½ tbsp tadka)' },
      { qty: 14, unit: 'leaves', item: 'curry leaves (split sauté + tadka)' },
      { qty: 2, unit: 'tbsp', item: 'cooking oil (split sauté + tadka)' },
      { qty: 3, unit: 'cups', item: 'water' },
    ],
    steps: [
      {
        text: 'On Sauté, heat 1 tbsp oil and splutter 1 tsp mustard seeds, 1 slit green chili, 6–8 curry leaves, and 1 tbsp chopped ginger.',
      },
      {
        text: 'Add 1 cup chopped tomatoes, ½ cup chopped raw mango, 1 tsp hing, 2 tbsp rasam powder, salt, ½ cup rinsed toor dal, and 2.5–3 cups water.',
      },
      {
        text: 'Pressure Cook on High for 8 minutes followed by 10 minutes natural pressure release.',
      },
      {
        text: 'Whisk smooth, stir in 1 tbsp jaggery powder, simmer 2 minutes on Sauté, and skim any foam.',
      },
      {
        text: 'Top with hot tadka: 1 tbsp oil, ½ tbsp mustard seeds, and 6–8 curry leaves.',
      },
    ],
    doc_notes:
      "~30 mins total (IP adaptation of Chef Ajay Chopra's recipe). Sauté 1 tbsp oil, 1 tsp mustard seeds, 1 slit green chili, 6-8 curry leaves, 1 tbsp chopped ginger; add 1 cup chopped tomatoes, 1/2 cup chopped raw mango, 1 tsp hing, 2 tbsp rasam powder, salt, 1/2 cup rinsed toor dal, and 2.5-3 cups water. Pressure Cook High 8 mins + 10 min NPR. Whisk smooth, stir in 1 tbsp jaggery powder (simmer 2 mins on Sauté and skim any foam), then top with hot tadka (1 tbsp oil, 1/2 tbsp mustard seeds, 6-8 curry leaves).",
    custom_notes: '',
    doc_sync_hash: null,
    is_manually_edited: false,
    last_synced_at: '2026-12-27T19:00:00.000Z',
    created_at: '2026-12-27T19:00:00.000Z',
    updated_at: '2026-12-27T19:00:00.000Z',
  },
  {
    id: '11111111-1111-4111-8111-111111111104',
    slug: 'instant-pot-kerala-egg-curry-with-coconut-milk',
    title: 'Instant Pot Kerala Egg Curry with Coconut Milk',
    doc_title: 'Instant Pot Kerala Egg Curry with Coconut Milk',
    source_url: 'https://www.paintthekitchenred.com/kerala-egg-curry-instant-pot-and-stovetop/',
    source_label: 'Recipe',
    source_type: 'website',
    flavor_profile: 'Creamy, fragrant, moderately spiced, coconut milk, mustard seeds, curry leaves',
    region: 'South Indian (Kerala)',
    why_to_try:
      'High protein (6 eggs cooked Pot-in-Pot on a trivet over the curry), rich comforting gravy for rice, 40 mins total, easy to wilt in 2 handfuls of baby spinach at the end for extra iron and greens',
    base_servings: 4,
    prep_time: '15 min',
    cook_time: '25 min',
    ingredients: [
      { qty: 6, unit: 'large', item: 'eggs' },
      { qty: 2, unit: 'cups', item: 'yellow potatoes, cubed' },
      { qty: 2, unit: 'cups', item: 'onions, chopped' },
      { qty: 0.75, unit: 'cup', item: 'coconut milk' },
      { qty: 1, unit: 'tbsp', item: 'cooking oil' },
      { qty: 0.5, unit: 'tsp', item: 'black mustard seeds' },
      { qty: 12, unit: 'leaves', item: 'curry leaves' },
      { qty: 4, unit: 'tsp', item: 'ginger garlic paste' },
      { qty: 1, unit: 'whole', item: 'jalapeno, deseeded' },
      { qty: 1, unit: 'tbsp', item: 'coriander powder' },
      { qty: 0.5, unit: 'tsp', item: 'black pepper' },
      { qty: 0.5, unit: 'tsp', item: 'red chili powder' },
      { qty: 0.25, unit: 'tsp', item: 'turmeric powder' },
      { qty: 0.5, unit: 'tsp', item: 'fennel seeds or powder' },
      { qty: 2, unit: 'handfuls', item: 'baby spinach' },
      { qty: 1.25, unit: 'tsp', item: 'salt' },
      { qty: 0.25, unit: 'cup', item: 'cilantro, chopped' },
    ],
    steps: [
      {
        text: 'Heat oil on Sauté. Splutter mustard seeds and curry leaves, then sauté onions, ginger garlic paste, and deseeded jalapeno until softened.',
      },
      {
        text: 'Stir in coriander, black pepper, chili powder, turmeric, fennel, salt, potatoes, and water. Set trivet with eggs on top.',
      },
      {
        text: 'Pressure Cook on High for 5 minutes followed by Quick Release.',
      },
      {
        text: 'Remove eggs, cool, peel, and halve. Switch Instant Pot to Sauté (Low) and stir in coconut milk and baby spinach until wilted.',
      },
      {
        text: 'Gently nestle eggs back in, garnish with cilantro, and serve over basmati rice.',
      },
    ],
    doc_notes:
      '40 mins total (5 min pressure + QR); deseed or reduce jalapeno for moderate heat; mostly ShopRite-friendly ingredients',
    custom_notes: '',
    doc_sync_hash: null,
    is_manually_edited: false,
    last_synced_at: '2026-12-27T19:00:00.000Z',
    created_at: '2026-12-27T19:00:00.000Z',
    updated_at: '2026-12-27T19:00:00.000Z',
  },
];

export const DEMO_TIPS: KitchenTip[] = [
  {
    id: 'tip-1',
    content:
      'Taste the salt at the end after the dish cools down. I can’t taste the salt properly when the dish is hot, only spice level and consistency.',
    sort_order: 0,
    updated_at: '2026-12-27T19:00:00.000Z',
  },
  {
    id: 'tip-2',
    content: 'If a recipe calls for both ginger and garlic, replace them with ginger garlic paste.',
    sort_order: 1,
    updated_at: '2026-12-27T19:00:00.000Z',
  },
];
