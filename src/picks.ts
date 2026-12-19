export const moods = ['Cosy', 'Romantic', 'Playful', 'Adventure'] as const
export type Mood = (typeof moods)[number]

export type Recipe = {
  name: string
  minutes: number
  recipe: string
}

export type PickSet = {
  id: string
  mood: Mood
  movie: { name: string; year: number; language: string; note: string }
  drink: Recipe
  food: Recipe
  vegan: boolean
  caffeineFree: boolean
  quick: boolean
}

// Both dietary flags cover the entire pairing, including cocoa in the caffeine check.
const sets: Omit<PickSet, 'quick'>[] = [
  {
    id: 'manali',
    mood: 'Romantic',
    movie: {
      name: 'Yeh Jawaani Hai Deewani',
      year: 2013,
      language: 'Hindi',
      note: 'The snow trek that brings Naina and Bunny together calls for a hill-station staple, a steaming bowl of noodles.',
    },
    drink: {
      name: 'Masala chai',
      minutes: 8,
      recipe:
        'Simmer ½ cup water with a slice of ginger and two crushed cardamom pods for 3 minutes. Add 1 tsp black tea, ½ cup milk and sugar to taste. Simmer for 2 minutes and strain.',
    },
    food: {
      name: 'Hill-style noodles',
      minutes: 12,
      recipe:
        'Soften a chopped tomato and a handful of peas in 1 tsp butter. Add a packet of vegetarian instant noodles with its seasoning and the suggested water. Cook until just soupy.',
    },
    vegan: false,
    caffeineFree: false,
  },
  {
    id: 'letters',
    mood: 'Cosy',
    movie: {
      name: 'Klaus',
      year: 2019,
      language: 'English',
      note: 'A postman and a toymaker thaw an old feud in a town so snowy that every delivery takes a sleigh.',
    },
    drink: {
      name: 'Cinnamon cocoa',
      minutes: 6,
      recipe:
        'Mix 2 tsp cocoa, 1 tsp sugar and a pinch of cinnamon with a splash of milk to make a paste. Whisk in the rest of a cup of milk and warm until steaming.',
    },
    food: {
      name: 'Chilli cheese toast',
      minutes: 10,
      recipe:
        'Mix grated cheese with finely chopped capsicum and a pinch of chilli flakes. Pile onto two toasted slices of bread. Cover in a pan over low heat until the cheese melts.',
    },
    vegan: false,
    caffeineFree: false,
  },
  {
    id: 'pizza',
    mood: 'Playful',
    movie: {
      name: 'Home Alone',
      year: 1990,
      language: 'English',
      note: 'Make a little cheese pizza of your own before Kevin turns his empty house into a Christmas obstacle course.',
    },
    drink: {
      name: 'Spiced apple punch',
      minutes: 8,
      recipe:
        'Warm a cup of apple juice with a strip of orange peel, a small cinnamon stick and one clove. Leave covered for 5 minutes, then strain.',
    },
    food: {
      name: 'Roti pizza',
      minutes: 10,
      recipe:
        'Spread 1 tbsp tomato sauce over a cooked roti. Add sweetcorn, grated mozzarella and oregano. Cover on a low tawa until the cheese melts and the base crisps.',
    },
    vegan: false,
    caffeineFree: true,
  },
  {
    id: 'ski-trip',
    mood: 'Adventure',
    movie: {
      name: 'Chhota Bheem Himalayan Adventure',
      year: 2016,
      language: 'Hindi',
      note: 'Bheem and his friends trade Dholakpur for the ski slopes of Manali, with plenty of room for a laddoo break.',
    },
    drink: {
      name: 'Saffron oat milk',
      minutes: 6,
      recipe:
        'Crush a few strands of saffron into 1 tbsp warm oat milk. Let it steep while you heat the rest of the cup with a pinch of cardamom. Stir together.',
    },
    food: {
      name: 'Date & sesame laddoos',
      minutes: 12,
      recipe:
        'Toast 2 tbsp sesame seeds until fragrant. Mash six soft pitted dates with a pinch of cardamom. Knead in half the seeds, roll into little balls and coat with the rest.',
    },
    vegan: true,
    caffeineFree: true,
  },
  {
    id: 'umbrella',
    mood: 'Cosy',
    movie: {
      name: 'The Blue Umbrella',
      year: 2005,
      language: 'Hindi',
      note: 'As Biniya searches for her missing umbrella, winter paints her Himachal village the very blue she misses.',
    },
    drink: {
      name: 'Tulsi ginger brew',
      minutes: 7,
      recipe:
        'Simmer five tulsi leaves and three thin slices of ginger in a cup of water for 5 minutes. Strain, then stir in a squeeze of lemon and a little jaggery.',
    },
    food: {
      name: 'Masala makhana',
      minutes: 10,
      recipe:
        'Pan-roast a cup of makhana with 1 tsp oil over low heat until crisp all the way through. Turn off the heat and toss with roasted cumin, salt and amchur.',
    },
    vegan: true,
    caffeineFree: true,
  },
  {
    id: 'cottage',
    mood: 'Romantic',
    movie: {
      name: 'The Holiday',
      year: 2006,
      language: 'English',
      note: 'A Christmas house swap lands Amanda in a snowy English cottage with a fireplace and an unexpected visitor.',
    },
    drink: {
      name: 'Orange ginger warmer',
      minutes: 8,
      recipe:
        'Simmer a few slices of ginger and a clove in ½ cup water for 5 minutes. Strain and add ½ cup fresh orange juice. Warm gently and sweeten to taste.',
    },
    food: {
      name: 'Cinnamon apples',
      minutes: 12,
      recipe:
        'Thinly slice an apple into a pan with 2 tbsp water, 1 tsp jaggery and a pinch of cinnamon. Cover for 6 minutes over low heat, then uncover and stir until glossy.',
    },
    vegan: true,
    caffeineFree: true,
  },
  {
    id: 'bobsleigh',
    mood: 'Playful',
    movie: {
      name: 'Cool Runnings',
      year: 1993,
      language: 'English',
      note: 'Four Jamaicans take on the icy bobsleigh track at the Winter Olympics, and even getting into the sled takes practice.',
    },
    drink: {
      name: 'Ginger lime brew',
      minutes: 8,
      recipe:
        'Simmer 1 tsp grated ginger and a pinch of black pepper in a cup of water for 5 minutes. Strain into a mug and add lime juice and jaggery to taste.',
    },
    food: {
      name: 'Lemon chilli corn',
      minutes: 10,
      recipe:
        'Boil a cup of sweetcorn until tender and drain well. Toss while hot with a squeeze of lemon, chilli powder, black salt and chopped coriander.',
    },
    vegan: true,
    caffeineFree: true,
  },
  {
    id: 'ice',
    mood: 'Adventure',
    movie: {
      name: 'Frozen',
      year: 2013,
      language: 'English',
      note: 'Anna sets off through an endless winter to find her sister, picking up a snowman who dreams of summer along the way.',
    },
    drink: {
      name: 'Badam milk',
      minutes: 8,
      recipe:
        'Whisk 1 tbsp ground almonds into a cup of milk. Add a pinch of cardamom and 1 tsp sugar. Simmer over low heat for 5 minutes, stirring often.',
    },
    food: {
      name: 'Gajar ka halwa',
      minutes: 30,
      recipe:
        'Cook two grated carrots in 1 tsp ghee for 4 minutes. Pour in ½ cup milk and simmer, stirring, until nearly absorbed. Add 1 tbsp sugar and cardamom and cook until thick.',
    },
    vegan: false,
    caffeineFree: true,
  },
  {
    id: 'sisters',
    mood: 'Cosy',
    movie: {
      name: 'Little Women',
      year: 2019,
      language: 'English',
      note: 'The March sisters carry their Christmas breakfast through the snow to share it with a family down the road.',
    },
    drink: {
      name: 'Kashmiri kahwa',
      minutes: 10,
      recipe:
        'Simmer a cup of water with cinnamon, a crushed cardamom pod and a few saffron strands for 5 minutes. Take off the heat, steep 1 tsp green tea for 2 minutes and strain over sliced almonds.',
    },
    food: {
      name: 'Sweet potato chaat',
      minutes: 25,
      recipe:
        'Peel and cube one sweet potato. Boil until tender, drain and crisp in a little oil on a hot tawa. Toss with lemon, black salt, roasted cumin and coriander.',
    },
    vegan: true,
    caffeineFree: false,
  },
  {
    id: 'platform',
    mood: 'Romantic',
    movie: {
      name: 'While You Were Sleeping',
      year: 1995,
      language: 'English',
      note: 'A Christmas Day rescue on a Chicago train platform brings a lonely ticket collector into a very talkative family.',
    },
    drink: {
      name: 'Beaten coffee',
      minutes: 8,
      recipe:
        'Beat 1 tsp instant coffee, 2 tsp sugar and 1 tsp hot water in a mug until pale and fluffy. Slowly pour in a cup of hot milk and stir.',
    },
    food: {
      name: 'Paneer bhurji rolls',
      minutes: 20,
      recipe:
        'Soften half a chopped onion and a tomato in oil with cumin. Stir in 100 g crumbled paneer, salt and garam masala. Cook for 3 minutes and roll into two warm rotis.',
    },
    vegan: false,
    caffeineFree: false,
  },
  {
    id: 'north-pole',
    mood: 'Playful',
    movie: {
      name: 'Elf',
      year: 2003,
      language: 'English',
      note: 'Buddy leaves the North Pole for New York at Christmas, bringing enough enthusiasm for an entire department store.',
    },
    drink: {
      name: 'Vanilla oat cocoa',
      minutes: 6,
      recipe:
        'Smooth 2 tsp cocoa and 1 tsp sugar into a splash of oat milk. Whisk in the rest of the cup over low heat. Add two drops of vanilla as it begins to steam.',
    },
    food: {
      name: 'Peanut jaggery bites',
      minutes: 10,
      recipe:
        'Pulse ½ cup roasted peanuts and ¼ cup grated soft jaggery in short bursts until the mixture starts to clump. Pinch off spoonfuls and press into small rounds.',
    },
    vegan: true,
    caffeineFree: false,
  },
  {
    id: 'express',
    mood: 'Adventure',
    movie: {
      name: 'The Polar Express',
      year: 2004,
      language: 'English',
      note: 'Get your mug ready for the hot chocolate service on a Christmas Eve train bound for the North Pole.',
    },
    drink: {
      name: 'Dark hot chocolate',
      minutes: 8,
      recipe:
        'Warm a cup of milk until steaming, then take it off the heat. Stir in 25 g finely chopped dark chocolate and a tiny pinch of salt. Whisk until smooth.',
    },
    food: {
      name: 'Garlic bread fingers',
      minutes: 12,
      recipe:
        'Mix 1 tbsp soft butter with a little grated garlic and chopped coriander. Spread on two bread slices and toast butter-side down in a pan over low heat until golden. Slice into fingers.',
    },
    vegan: false,
    caffeineFree: false,
  },
]

export const picks: PickSet[] = sets.map((set) => ({
  ...set,
  quick: Math.max(set.food.minutes, set.drink.minutes) <= 15,
}))
