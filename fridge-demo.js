// Offline Fridge-to-Feast demo: a sample fridge ledger plus a small local recipe
// library and planner. Used for "Try the sample fridge" and whenever ./api/scan.php
// is unreachable (static preview, paused credits). Zero network, zero secrets.

export const SAMPLE_FRIDGE = {
  photos: [
    { src: './assets/fridge/sample-1.jpg', label: 'Fridge' },
    { src: './assets/fridge/sample-2.jpg', label: 'Crisper drawer' },
    { src: './assets/fridge/sample-3.jpg', label: 'Counter' }
  ],
  summaryNote: 'Eggs, chicken thighs and leftover rice. Fried rice is basically already made.',
  ingredients: [
    'Eggs', 'Chicken thighs', 'Leftover rice', 'Bell peppers', 'Baby spinach',
    'Cherry tomatoes', 'Cheddar', 'Onion', 'Garlic', 'Ripe plantain', 'Limes',
    'Scallions', 'Carrots', 'Milk', 'Butter', 'Hot peppers'
  ]
};

// Each "need" is a lowercase keyword matched against the ingredient ledger.
const NEED_LABELS = {
  egg: 'Eggs', chicken: 'Chicken', rice: 'Rice', 'bell pepper': 'Bell peppers', spinach: 'Spinach',
  tomato: 'Tomatoes', cheddar: 'Cheddar', onion: 'Onion', garlic: 'Garlic', plantain: 'Plantain',
  lime: 'Limes', scallion: 'Scallions', carrot: 'Carrots', milk: 'Milk', butter: 'Butter',
  'hot pepper': 'Hot pepper'
};

export const RECIPES = [
  {
    id: 'r_friedrice', name: 'Chicken & pepper fried rice', tag: '15-min wok', minutes: 15, difficulty: 'Easy',
    vibe: 'Day-old rice fries best. Crispy edges, soft egg, sweet peppers.',
    needs: ['chicken', 'rice', 'bell pepper', 'egg', 'scallion', 'garlic'], pantry: ['Soy sauce', 'Oil'],
    flavorTags: ['quick', 'savory', 'guyanese', 'heavy'],
    steps: [
      'Dice the chicken thighs small and season with salt, black pepper and a splash of soy sauce.',
      'Fry the chicken in a hot oiled pan for 6 minutes until golden, then push it to one side.',
      'Scramble two eggs in the empty side, then add garlic and sliced bell peppers for 2 minutes.',
      'Tip in the cold rice, press it flat and let it fry untouched for 3 minutes.',
      'Toss everything with soy sauce and scallions. Taste, add pepper sauce and serve hot.'
    ]
  },
  {
    id: 'r_omelette', name: 'Spinach & cheddar omelette', tag: 'Breakfast for dinner', minutes: 10, difficulty: 'Easy',
    vibe: 'Three eggs, a fistful of spinach and sharp cheddar folded in.',
    needs: ['egg', 'spinach', 'cheddar', 'tomato', 'butter'], pantry: ['Salt', 'Black pepper'],
    flavorTags: ['light', 'quick', 'comfort'],
    steps: [
      'Beat three eggs with a pinch of salt and pepper until no streaks remain.',
      'Melt butter in a non-stick pan over medium heat and wilt the spinach for 1 minute.',
      'Pour in the eggs, pull the edges to the centre and cook for 2 minutes until just set.',
      'Scatter cheddar and halved tomatoes over one side, fold, and slide onto a plate.'
    ]
  },
  {
    id: 'r_shak', name: 'Pepper & tomato baked eggs', tag: 'One-pan supper', minutes: 25, difficulty: 'Easy',
    vibe: 'Eggs poached in a smoky, garlicky pepper and tomato sauce.',
    needs: ['egg', 'tomato', 'bell pepper', 'onion', 'garlic'], pantry: ['Cumin', 'Paprika', 'Oil'],
    flavorTags: ['saucy', 'spicy', 'light'],
    steps: [
      'Soften sliced onion and bell peppers in oil for 8 minutes.',
      'Add garlic, cumin and paprika, then the tomatoes. Simmer for 10 minutes until jammy.',
      'Make four wells, crack in the eggs, cover and cook for 5 minutes until the whites set.',
      'Finish with black pepper and serve straight from the pan with bread or rice.'
    ]
  },
  {
    id: 'r_thighs', name: 'Garlic-lime chicken & sweet plantain', tag: 'Guyanese comfort', minutes: 35, difficulty: 'Medium',
    vibe: 'Crackly lime-garlic chicken with caramelised ripe plantain.',
    needs: ['chicken', 'lime', 'garlic', 'plantain', 'hot pepper'], pantry: ['Green seasoning', 'Oil', 'Salt'],
    flavorTags: ['guyanese', 'crispy', 'sweet', 'heavy'],
    steps: [
      'Rub the chicken with crushed garlic, lime juice, green seasoning, salt and chopped hot pepper.',
      'Sear skin-side down in a hot pan for 8 minutes until deeply golden.',
      'Flip, lower the heat, cover and cook for 15 minutes until cooked through.',
      'Fry thick slices of ripe plantain for 3 minutes a side until caramelised.',
      'Squeeze over more lime and serve the chicken with the plantain and pan juices.'
    ]
  },
  {
    id: 'r_pasta', name: 'Creamy tomato & spinach pasta', tag: '20-min comfort', minutes: 20, difficulty: 'Easy',
    vibe: 'Blistered tomatoes melted into a buttery, cheesy sauce.',
    needs: ['tomato', 'spinach', 'garlic', 'milk', 'butter', 'cheddar'], pantry: ['Pasta', 'Salt'],
    flavorTags: ['saucy', 'comfort'],
    steps: [
      'Boil the pasta in well-salted water for 10 minutes.',
      'Meanwhile melt butter and blister the tomatoes with garlic for 5 minutes.',
      'Stir in a splash of milk and the grated cheddar until glossy.',
      'Toss in the drained pasta and spinach until it wilts. Loosen with pasta water.'
    ]
  },
  {
    id: 'r_curry', name: 'Quick chicken curry & rice', tag: 'Guyanese comfort', minutes: 40, difficulty: 'Medium',
    vibe: 'Geera-forward curry with soft carrots, hot pepper and plenty of gravy.',
    needs: ['chicken', 'onion', 'garlic', 'carrot', 'rice', 'hot pepper'], pantry: ['Curry powder', 'Geera', 'Oil'],
    flavorTags: ['saucy', 'spicy', 'guyanese', 'heavy', 'comfort'],
    steps: [
      'Mix curry powder and geera with a little water into a paste.',
      'Fry the paste in oil with onion and garlic for 3 minutes until dark and fragrant.',
      'Add the chicken and stir to coat, then cook for 5 minutes.',
      'Add carrots, hot pepper and a cup of water. Cover and simmer for 20 minutes.',
      'Reheat the rice and serve with the curry spooned over.'
    ]
  },
  {
    id: 'r_stirfry', name: 'Chicken & pepper stir-fry', tag: 'Weeknight skillet', minutes: 18, difficulty: 'Easy',
    vibe: 'Sticky soy-honey glaze over crunchy peppers and carrots.',
    needs: ['chicken', 'bell pepper', 'carrot', 'onion', 'garlic', 'scallion'], pantry: ['Soy sauce', 'Honey'],
    flavorTags: ['quick', 'saucy', 'sweet', 'light'],
    steps: [
      'Slice the chicken thin and toss with a spoon of soy sauce.',
      'Stir-fry the chicken in a very hot pan for 5 minutes, then set aside.',
      'Stir-fry peppers, carrots and onion for 3 minutes so they stay crunchy.',
      'Return the chicken with garlic, soy sauce and honey. Toss for 1 minute, top with scallions.'
    ]
  },
  {
    id: 'r_plantain', name: 'Fried plantain & soft eggs', tag: 'Under 15 min', minutes: 12, difficulty: 'Easy',
    vibe: 'Sweet, sticky plantain next to buttery scallion eggs.',
    needs: ['plantain', 'egg', 'scallion', 'butter'], pantry: ['Oil', 'Salt'],
    flavorTags: ['sweet', 'quick', 'guyanese', 'comfort'],
    steps: [
      'Slice the ripe plantain on the diagonal and fry in oil for 3 minutes a side.',
      'Beat the eggs with chopped scallions and a pinch of salt.',
      'Scramble slowly in butter over low heat for 2 minutes, keeping them soft.',
      'Plate the plantain beside the eggs. Pepper sauce optional, encouraged.'
    ]
  },
  {
    id: 'r_eggrice', name: 'Veggie egg fried rice', tag: 'No-meat night', minutes: 15, difficulty: 'Easy',
    vibe: 'Carrots, scallions and egg through crispy day-old rice.',
    needs: ['rice', 'egg', 'carrot', 'scallion', 'garlic'], pantry: ['Soy sauce', 'Oil'],
    flavorTags: ['quick', 'light'],
    steps: [
      'Fry diced carrots in oil for 3 minutes.',
      'Push aside, scramble the eggs, then add garlic.',
      'Add the cold rice and fry undisturbed for 3 minutes.',
      'Season with soy sauce, toss with scallions and serve.'
    ]
  },
  {
    id: 'r_soup', name: 'Roasted tomato & carrot soup', tag: 'Light & cosy', minutes: 30, difficulty: 'Easy',
    vibe: 'Silky, sweet and bright. Cheddar toast on the side.',
    needs: ['tomato', 'carrot', 'onion', 'garlic', 'butter'], pantry: ['Stock cube', 'Salt'],
    flavorTags: ['light', 'comfort'],
    steps: [
      'Soften onion and carrots in butter for 8 minutes.',
      'Add garlic, tomatoes and stock. Simmer for 15 minutes.',
      'Blend until smooth and season to taste.',
      'Serve hot with buttered toast or a cheddar melt.'
    ]
  },
  {
    id: 'r_frittata', name: 'Cheddar & pepper frittata', tag: 'Feeds four', minutes: 25, difficulty: 'Easy',
    vibe: 'Thick, golden wedges packed with peppers and spinach.',
    needs: ['egg', 'cheddar', 'bell pepper', 'onion', 'spinach'], pantry: ['Oil', 'Salt'],
    flavorTags: ['comfort', 'light'],
    steps: [
      'Soften onion and peppers in an oven-safe pan for 5 minutes, then wilt in the spinach.',
      'Pour in six beaten eggs and scatter over the cheddar.',
      'Cook on low for 8 minutes until the edges set.',
      'Finish under a hot grill for 3 minutes until puffed and golden. Cut into wedges.'
    ]
  },
  {
    id: 'r_salad', name: 'Charred chicken & lime salad', tag: 'Light & fresh', minutes: 20, difficulty: 'Easy',
    vibe: 'Smoky chicken over spinach and tomatoes with a sharp lime dressing.',
    needs: ['chicken', 'lime', 'tomato', 'spinach', 'scallion'], pantry: ['Olive oil', 'Salt'],
    flavorTags: ['light', 'quick'],
    steps: [
      'Season the chicken with salt, pepper and half the lime juice.',
      'Char in a hot dry pan for 6 minutes a side, then rest for 3 minutes and slice.',
      'Whisk the rest of the lime juice with oil and a pinch of salt.',
      'Toss spinach, tomatoes and scallions with the dressing and top with the chicken.'
    ]
  }
];

const MOOD_FILTERS = {
  anything: () => 0,
  'under-20': (r) => (r.minutes <= 20 ? 6 : -8),
  guyanese: (r) => (r.flavorTags.includes('guyanese') ? 6 : -2),
  comfort: (r) => (r.flavorTags.includes('comfort') || r.flavorTags.includes('heavy') ? 5 : -2),
  light: (r) => (r.flavorTags.includes('light') ? 6 : -3)
};

function has(ledger, need) {
  return ledger.some((item) => item.includes(need) || (need === 'cheddar' && item.includes('cheese')));
}

/**
 * Plan up to six meals from an ingredient ledger, entirely offline.
 * @param {string[]} ingredients
 * @param {string} mood
 * @param {string[]} dislikedTags
 */
export function planLocalMeals(ingredients, mood = 'anything', dislikedTags = []) {
  const ledger = ingredients.map((s) => String(s).toLowerCase());
  const moodFn = MOOD_FILTERS[mood] || MOOD_FILTERS.anything;
  const scored = RECIPES.map((r) => {
    const matched = r.needs.filter((n) => has(ledger, n));
    const missing = r.needs.filter((n) => !has(ledger, n));
    const coverage = matched.length / r.needs.length;
    const dislike = r.flavorTags.filter((t) => dislikedTags.includes(t)).length;
    const score = coverage * 10 + matched.length * 0.5 + moodFn(r) - dislike * 1.5;
    return { r, matched, missing, coverage, score };
  })
    .filter((x) => x.coverage >= 0.4)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  return scored.map(({ r, matched, missing }) => ({
    id: r.id,
    name: r.name,
    tag: r.tag,
    cookTime: `${r.minutes} min`,
    difficulty: r.difficulty,
    vibe: r.vibe,
    matchedIngredients: matched.map((n) => NEED_LABELS[n] || n),
    pantryExtras: r.pantry,
    missing: missing.map((n) => NEED_LABELS[n] || n),
    flavorTags: r.flavorTags,
    steps: r.steps,
    photoUrl: `./assets/dishes/${r.id}.jpg?v=3.1`,
    maps: `${r.name} recipe`
  }));
}
