-- Optional seed data for Our Kitchen Notebook
-- Run after 001_init.sql. Replace the editor emails below with yours & your wife's.

-- insert into public.allowed_editors (email, label) values
--   ('you@gmail.com', 'Owner'),
--   ('wife@gmail.com', 'Partner')
-- on conflict (email) do nothing;

insert into public.recipes (
  slug,
  title,
  doc_title,
  source_url,
  source_label,
  source_type,
  flavor_profile,
  region,
  why_to_try,
  base_servings,
  prep_time,
  cook_time,
  ingredients,
  steps,
  doc_notes,
  custom_notes,
  is_manually_edited,
  last_synced_at
) values
(
  'spinach-dal-instant-pot-dal-palak',
  'Spinach Dal (Instant Pot Dal Palak)',
  'Spinach Dal (Instant Pot Dal Palak)',
  'https://profusioncurry.com/spinach-daal-spinach-lentil-curry-instantpot-gluten-free-vegan-one-pot-complete-meal/',
  'Recipe',
  'website',
  'Warm, comforting, moderately spiced, ginger, garlic, garam masala, lemon',
  'Indian',
  'High protein (lentils), iron-rich baby spinach with lemon for absorption, 25 mins total in Instant Pot, great with rice',
  4,
  '10 min',
  '15 min',
  '[
    {"qty": 1, "unit": "cup", "item": "red or yellow lentils (masoor / moong / toor dal), rinsed"},
    {"qty": 2, "unit": "cups", "item": "baby spinach, roughly chopped"},
    {"qty": 1, "unit": "tbsp", "item": "cooking oil or ghee"},
    {"qty": 0.5, "unit": "tsp", "item": "black mustard seeds"},
    {"qty": 0.5, "unit": "tsp", "item": "cumin seeds"},
    {"qty": 1, "unit": "leaf", "item": "bay leaf"},
    {"qty": 1.5, "unit": "tbsp", "item": "ginger garlic paste"},
    {"qty": 0.5, "unit": "tsp", "item": "turmeric powder"},
    {"qty": 0.5, "unit": "tsp", "item": "red chili powder"},
    {"qty": 1, "unit": "tsp", "item": "garam masala"},
    {"qty": 1, "unit": "tsp", "item": "cumin-coriander powder"},
    {"qty": 1, "unit": "tsp", "item": "salt (taste again after cooling)"},
    {"qty": 1, "unit": "tbsp", "item": "fresh lemon juice"},
    {"qty": 0.25, "unit": "cup", "item": "fresh cilantro, chopped"}
  ]'::jsonb,
  '[
    {"text": "Set Instant Pot to Sauté (Normal). Heat oil or ghee, then add mustard seeds, cumin seeds, and bay leaf until they splutter."},
    {"text": "Add ginger garlic paste and sauté for 30–60 seconds until fragrant."},
    {"text": "Stir in rinsed lentils, turmeric, red chili powder, cumin-coriander powder, salt, and 3 cups water. Deglaze the bottom well."},
    {"text": "Close lid and Pressure Cook on High for 6 minutes, followed by 5–10 minutes natural pressure release."},
    {"text": "Stir in baby spinach, garam masala, and lemon juice on Sauté (Low) until wilted and combined. If using masoor dal, thin with 1/2 to 3/4 cup hot water on Sauté (Low) for 1–2 mins (it thickens further in the fridge)."},
    {"text": "Wait until the dal cools slightly to taste and adjust salt, garnish with cilantro, and serve over basmati rice."}
  ]'::jsonb,
  '25 mins total; 1/2 tsp chili powder keeps heat moderate; ShopRite-friendly; Needed 2x salt; If using masoor dal, thin with 1/2 to 3/4 cup hot water on Sauté (Low) for 1-2 mins after pressure release (thickens further in the fridge)',
  '',
  false,
  now()
),
(
  'instant-pot-egg-curry',
  'Instant Pot Egg Curry',
  'Instant Pot Egg Curry',
  'https://profusioncurry.com/egg-curry-instantpot-glutenfree/',
  'Recipe',
  'website',
  'Rich, savory, moderately spiced onion-tomato gravy, cumin, turmeric, garam masala',
  'Indian',
  'High protein (6 eggs cooked Pot-in-Pot with the curry), 20 mins total, easy to stir in spinach or peas for extra iron and veggies, pairs great with rice',
  4,
  '5 min',
  '15 min',
  '[
    {"qty": 6, "unit": "large", "item": "eggs"},
    {"qty": 2, "unit": "cups", "item": "onions, finely chopped"},
    {"qty": 2, "unit": "cups", "item": "tomatoes, chopped or crushed"},
    {"qty": 3, "unit": "tbsp", "item": "ginger garlic paste"},
    {"qty": 2, "unit": "cups", "item": "water"},
    {"qty": 1.5, "unit": "tsp", "item": "cumin seeds"},
    {"qty": 0.75, "unit": "tsp", "item": "turmeric powder"},
    {"qty": 0.5, "unit": "tsp", "item": "red chili powder"},
    {"qty": 1.5, "unit": "tsp", "item": "garam masala"},
    {"qty": 1.5, "unit": "tsp", "item": "salt"}
  ]'::jsonb,
  '[
    {"text": "Heat oil in the Instant Pot on Sauté. Splutter cumin seeds, then sauté onions until lightly golden."},
    {"text": "Add ginger garlic paste and sauté 1 minute, then stir in tomatoes, turmeric, chili powder, garam masala, salt, and water."},
    {"text": "Place eggs on a trivet or steamer basket above the gravy for Pot-in-Pot cooking."},
    {"text": "Pressure Cook on High for 5 minutes, then Quick Release. Shock eggs in cold water, peel, and lightly prick or halve."},
    {"text": "Return eggs to the gravy (optionally stir in spinach or green peas) and simmer 2 minutes before serving with rice."}
  ]'::jsonb,
  '20 mins total; 1/2 tsp chili powder keeps spice moderate; ShopRite-friendly Not enough gravy. Double ginger, garlic, tomato, onions, water and 1.5x spices for sufficient gravy.',
  '',
  false,
  now()
),
(
  'instant-pot-raw-mango-rasam',
  'Instant Pot Raw Mango Rasam',
  'Instant Pot Raw Mango Rasam',
  'https://www.youtube.com/watch?v=zWB3oTcI8QM',
  'Video (2:32)',
  'video',
  'Tangy, bright, comforting Kerala-style lentil and raw mango soup',
  'South Indian (Kerala)',
  'High protein (toor dal) paired with Vitamin C-rich raw mango and tomatoes to boost iron absorption; light, soothing, moderate spice, ~30 mins total in Instant Pot, great over rice',
  4,
  '10 min',
  '20 min',
  '[
    {"qty": 0.5, "unit": "cup", "item": "toor dal, rinsed"},
    {"qty": 1, "unit": "cup", "item": "tomatoes, chopped"},
    {"qty": 0.5, "unit": "cup", "item": "raw mango, chopped"},
    {"qty": 2, "unit": "tbsp", "item": "rasam powder"},
    {"qty": 1, "unit": "tbsp", "item": "jaggery powder"},
    {"qty": 1, "unit": "tsp", "item": "hing (asafoetida)"},
    {"qty": 1, "unit": "tbsp", "item": "chopped ginger"},
    {"qty": 1, "unit": "whole", "item": "green chili, slit"},
    {"qty": 1.5, "unit": "tbsp", "item": "mustard seeds (split: 1 tsp sauté + 1/2 tbsp tadka)"},
    {"qty": 14, "unit": "leaves", "item": "curry leaves (split between sauté and tadka)"},
    {"qty": 2, "unit": "tbsp", "item": "cooking oil (split between sauté and tadka)"},
    {"qty": 3, "unit": "cups", "item": "water"}
  ]'::jsonb,
  '[
    {"text": "On Sauté, heat 1 tbsp oil and splutter 1 tsp mustard seeds, 1 slit green chili, 6–8 curry leaves, and 1 tbsp chopped ginger."},
    {"text": "Add chopped tomatoes, raw mango, hing, rasam powder, salt, rinsed toor dal, and 2.5–3 cups water."},
    {"text": "Pressure Cook on High for 8 minutes followed by 10 minutes natural pressure release."},
    {"text": "Whisk until smooth, stir in jaggery powder, and simmer 2 minutes on Sauté (skim any foam)."},
    {"text": "Top with hot tadka: 1 tbsp oil, 1/2 tbsp mustard seeds, and 6–8 curry leaves."}
  ]'::jsonb,
  '~30 mins total (IP adaptation of Chef Ajay Chopra''s recipe). Sauté 1 tbsp oil, 1 tsp mustard seeds, 1 slit green chili, 6-8 curry leaves, 1 tbsp chopped ginger; add 1 cup chopped tomatoes, 1/2 cup chopped raw mango, 1 tsp hing, 2 tbsp rasam powder, salt, 1/2 cup rinsed toor dal, and 2.5-3 cups water. Pressure Cook High 8 mins + 10 min NPR. Whisk smooth, stir in 1 tbsp jaggery powder (simmer 2 mins on Sauté and skim any foam), then top with hot tadka (1 tbsp oil, 1/2 tbsp mustard seeds, 6-8 curry leaves).',
  '',
  false,
  now()
)
on conflict (slug) do nothing;

insert into public.kitchen_tips (content, sort_order) values
  ('Taste the salt at the end after the dish cools down. I can’t taste the salt properly when the dish is hot, only spice level and consistency.', 0),
  ('If a recipe calls for both ginger and garlic, replace them with ginger garlic paste.', 1);
