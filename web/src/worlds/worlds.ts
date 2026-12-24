/** The nine worlds, in site order. Same keys as the departments in the API (docs: nine-worlds design). */
export type WorldKey = 'chatbots' | 'software' | 'growth' | 'admin' | 'ads' | 'faceless' | 'data' | 'books' | 'trading'
export type Role = 'tracker' | 'predictor' | 'commander' | 'maker' | 'reflector'
export type World = { key: WorldKey; name: string; word: string; accent: string; light: string; forSale: boolean }

export const ROLES: { key: Role; name: string }[] = [
  { key: 'tracker', name: 'Tracker' },
  { key: 'predictor', name: 'Predictor' },
  { key: 'commander', name: 'Commander' },
  { key: 'maker', name: 'Maker' },
  { key: 'reflector', name: 'Reflector' },
]

export const WORLDS: World[] = [
  { key: 'chatbots', name: 'AI-chatbots', word: 'ANTWOORD', accent: '#A6CF6A', light: '#E9F5D2', forSale: true },
  { key: 'software', name: 'Software en apps', word: 'BOUWEN', accent: '#5B9DFF', light: '#C9DEFF', forSale: true },
  { key: 'growth', name: 'Research, marketing en sales', word: 'VINDEN', accent: '#FF8A4C', light: '#FFD9BF', forSale: true },
  { key: 'admin', name: 'Administratie', word: 'OP ORDE', accent: '#E3D6B4', light: '#FFFFFF', forSale: true },
  { key: 'ads', name: 'Advertising', word: 'GEZIEN', accent: '#FF4D6D', light: '#FFC2CC', forSale: true },
  { key: 'faceless', name: 'Faceless media', word: 'ZONDER GEZICHT', accent: '#9B7BFF', light: '#DDD2FF', forSale: true },
  { key: 'data', name: 'Data-analyse en data science', word: 'INZICHT', accent: '#63D8E6', light: '#E2FBFF', forSale: true },
  { key: 'books', name: 'Boekverkoop', word: 'UITGEVEN', accent: '#F2B04A', light: '#FFE7BD', forSale: true },
  { key: 'trading', name: 'Trading (papier)', word: 'BEWIJS', accent: '#3DDC97', light: '#FF6B5E', forSale: false },
]

export const isWorldKey = (key: string | undefined): key is WorldKey => WORLDS.some((w) => w.key === key)
