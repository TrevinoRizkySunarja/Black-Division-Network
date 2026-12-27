/** A little of every library, in the exact shapes of the design. Only for tests and the look of a page without content. */
import type { Libraries, LibraryName } from '../types'

const checked_at = '2026-12-26'
const source = { title: 'AFM', url: 'https://www.afm.nl/register' }
export const libraries: Libraries = {
  basics: { checked_at, lessons: [
    { key: 'what-is-trading', title: 'Wat is traden?', group: 'start', minutes: 4, body: [
      { p: 'Traden is kopen en verkopen met een plan.' }, { h: 'Het verschil met beleggen' }, { list: ['Korter', 'Meer kosten'] }, { example: { title: 'Eén trade', rows: [['Inleg', '€ 1.000'], ['Kosten', '€ 5']] } },
      { warn: 'De meeste daytraders verliezen geld.' }, { tool: 'size' }, { candle: 'hammer' }, { play: 'ema_trend' },
    ] },
    { key: 'stops', title: 'De stop', group: 'risk', minutes: 3, body: [{ tool: 'loss_recovery' }] },
  ] },
  candles: { checked_at, patterns: [
    { key: 'hammer', name: 'Hamer', english: 'Hammer', group: 'one', claims: 'up', needs_trend: 'down', rows: [[104, 105, 102, 103], [103, 103.5, 100, 101], [100, 100.6, 96, 100.5]], mark: [2, 2], look: 'Een klein lichaam met een lange lont omlaag.', story: 'Verkopers verloren het.', claim: 'Het boek zegt: de daling stopt.', trap: 'In een sterke daling zegt hij niets.' },
    { key: 'inside_bar', name: 'Binnencandle', english: 'Inside bar', group: 'two', claims: 'undecided', needs_trend: 'none', rows: [[100, 104, 99, 103], [102, 103, 101, 102]], mark: [0, 1], look: 'De tweede past in de eerste.', story: 'Rust.', claim: 'Het boek zegt: er komt een uitbraak.', trap: 'Hij komt heel vaak voor.' },
  ] },
  strategies: { checked_at, items: [
    { key: 'ema_trend', name: 'EMA-trend', kind: 'trend', styles: ['swing', 'position'], markets: ['crypto', 'stocks'], tested: true, idea: 'Meelopen met een beweging.', rules: { in: ['Snel boven traag'], out: ['Snel onder traag'], stop: 'Twee keer de gewone beweging.' }, fits: 'Lange bewegingen.', fails: 'Zijwaartse markten.', costs: 'Weinig trades.', warning: null },
    { key: 'martingale', name: 'Martingale', kind: 'other', styles: ['day'], markets: ['crypto'], tested: false, idea: 'Na elk verlies verdubbelen.', rules: { in: ['Altijd'], out: ['Bij winst'], stop: 'Geen.' }, fits: 'Niets.', fails: 'Een reeks verliezen.', costs: 'Hoog.', warning: 'Hiermee kun je alles verliezen.' },
  ] },
  prices: { checked_at, topics: [{ key: 'bid-ask', title: 'Bied en laat', body: [{ p: 'Er zijn altijd twee koersen.' }, { tool: 'costs' }] }], symbols: [{ symbol: 'BTC', name: 'Bitcoin', means: 'De munt van het Bitcoin-netwerk.' }, { symbol: 'ETH', name: 'Ether', means: 'De munt van Ethereum.' }] },
  rugpulls: { checked_at,
    types: [{ key: 'liquidity', name: 'De pot gaat leeg', how: 'De maker haalt het geld weg.', signs: ['De pot staat niet vast'] }],
    checks: [
      { key: 'locked', question: 'Staat de liquiditeit vast?', why: 'Anders kan de maker haar weghalen.', where: 'Een blokverkenner', weight: 3, bad: 'no' },
      { key: 'team', question: 'Is het team bekend?', why: 'Een naam is te controleren.', where: 'De website', weight: 1, bad: 'no' },
      { key: 'promise', question: 'Belooft het project winst?', why: 'Dat kan niemand beloven.', where: 'De website', weight: 2, bad: 'yes' },
    ],
    cases: [{ name: 'Squid', year: 2021, what: 'Kopers konden niet verkopen.', lesson: 'Test of verkopen kan.', source }], after: ['Doe aangifte.'] },
  brokers: { checked_at, note: 'Bestaan zegt niets over passen.', items: [
    { key: 'zeta', name: 'Zeta', type: 'broker', country: 'Nederland', supervision: 'AFM en DNB.', register_url: source.url, products: ['aandelen'], costs: 'Per order een vast bedrag.', demo: null, api_test: null, watch: 'Kosten in vreemde valuta.', sources: [source], checked_at },
    { key: 'alfa', name: 'Alfa', type: 'broker', country: 'Duitsland', supervision: 'BaFin.', register_url: 'javascript:alert(1)', products: ['aandelen', 'etf’s'], costs: 'Gratis, met spread.', demo: 'Ja', api_test: 'Ja', watch: 'Spread.', sources: [], checked_at },
  ], choose: ['Kijk in het register.'], fake: ['Ze bellen je zelf.'] },
  courses: { checked_at, items: [{ key: 'cfa', name: 'CFA', provider: 'CFA Institute', stands_for: 'Chartered Financial Analyst.', level: 'Zwaar', learn: ['Waarderen'], cost: 'Duizenden dollars.', time: 'Drie jaar', credential: 'Een titel', for: 'Analisten', url: 'https://www.cfainstitute.org', checked_at }], fake: ['Ze beloven winst.'] },
  videos: { checked_at, items: [
    { id: 'abcdefghijk', title: 'Candles explained', channel: 'Kanaal', topic: 'candles', language: 'en', why: 'Rustige uitleg.', watch_for: 'De voorbeelden zijn achteraf gekozen.' },
    { id: 'zyxwvutsrqp', title: 'Risico', channel: 'Kanaal 2', topic: 'risk', language: 'nl', why: 'Kort.', watch_for: 'Reclame aan het eind.' },
  ] },
  ai: { checked_at, helps: [{ title: 'Terugkijken', without: 'Zelf alles lezen.', with: 'Een samenvatting met cijfers.' }], cannot: ['De toekomst kennen.'], service: [{ step: 'Testen', ai: 'Schrijft het rapport.', human: 'Leest het na.' }] },
  services: { checked_at, items: [{ key: 'test', name: 'Strategie laten testen', for: 'Wie een eigen regel heeft.', get: ['Een rapport'], needs: ['De regel'], never: ['Een kooptip'], status: 'preparing', legal: 'Een jurist moet dit nakijken.' }] },
  assignments: { checked_at, items: [
    { key: 'break-even', title: 'Quitte spelen', level: 1, topic: 'Kosten', task: 'Je betaalt 0,25% per order.', kind: 'number', question: 'Hoeveel procent kosten twee orders samen?', answer: 0.5, tolerance: 0.01, explain: 'Twee keer 0,25% is 0,5%.', links: ['basics/what-is-trading', source] },
    { key: 'hammer', title: 'Herken de hamer', level: 2, topic: 'Candles', task: 'Kijk naar het patroon.', kind: 'choice', question: 'Waar zit de lange lont?', options: ['Boven', 'Onder'], answer: 1, explain: 'De lont wijst omlaag.', links: [] },
    { key: 'plan', title: 'Schrijf een plan', level: 3, topic: 'Risico', task: 'Bedenk een regel.', kind: 'open', question: 'Wanneer stap je uit?', explain: 'Een goed plan noemt een stop.', links: [] },
  ] },
}
export const libraryRoutes = (Object.keys(libraries) as LibraryName[]).map((name) => ({ path: `/api/trading/library/${name}`, body: libraries[name] }))
