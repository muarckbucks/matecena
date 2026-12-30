export const profile = (o = {}) => ({
  full_name: 'Ana Prueba', locality: 'Alcoi', birth_year: 2004, course: '3', orientation: 'bi',
  gender: 'woman', status: 'single', consent: true, ...o,
})
export const test = (o = {}) => ({
  importance: { reading: 5, music: 5, friends: 5, sport: 9, party: 5, studies: 5, films: 5, family: 5, fashion: 5 },
  top_topic: 'sport', top_comment: 'Baloncesto',
  value_order: ['honesty', 'loyalty', 'humor', 'equality', 'future', 'communication', 'intimacy'],
  departments: ['analysis', 'algebra'],
  traits: {
    intro_extro: 'a', sensitive_cold: 'a', rational_emotional: 'a', open_reserved: 'a', jealous_calm: 'a',
    competitive_easygoing: 'a', impulsive_reflective: 'a', affectionate_distant: 'a', traditional_modern: 'a',
  },
  love_give: ['words', 'time', 'gifts', 'service', 'touch'],
  love_receive: ['words', 'time', 'gifts', 'service', 'touch'],
  partner: 'travel',
  dealbreaker: 'Mentir', ...o,
})
