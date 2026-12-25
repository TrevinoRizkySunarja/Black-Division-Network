import type { Role } from '../worlds'

/** What each role means, everywhere the same (docs: nine-worlds design, "Teams"). */
export const ROLE_TEXT: Record<Role, string> = {
  tracker: 'Verzamelt wat er al is: de opdracht, de kennisbank en eerder werk. Zegt erbij wat er ontbreekt.',
  predictor: 'Schat in wat gaat werken en wat er mis kan gaan, en hoe zeker dat is.',
  commander: 'Kiest het plan en trekt de grenzen waar het team binnen blijft.',
  maker: 'Maakt het resultaat, volgens het plan.',
  reflector: 'Legt het resultaat naast opdracht, plan en grenzen. Goed, of hooguit één keer terug naar de Maker.',
}
