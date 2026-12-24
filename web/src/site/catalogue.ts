import type { DeptKey } from '../three/layout'
import type { ExplorerAgent } from '../three/zoom/DepartmentPanel'

/**
 * The agents as the site shows them: same slugs, names, jobs and statuses as
 * api/database/seeders/data/company.php. catalogue.test.ts reads that file and fails when the two differ.
 */
type Row = [slug: string, name: string, status: ExplorerAgent['status'], job: string, locked?: 'locked']

const ROWS: Record<DeptKey, Row[]> = {
  sales: [
    ['prospector', 'Prospector', 'needs_tool', 'Maakt uit openbare bronnen een lijst van lokale kleine bedrijven die passen bij AI-klantenservice.'],
    ['scorer', 'Scorer', 'ready', 'Geeft elke prospect een score op branche, een website zonder chat en reviews over slechte bereikbaarheid.'],
    ['opener', 'Opener', 'ready', 'Schrijft de eerste e-mail aan een prospect, met een link naar de demo, als concept voor de eigenaar.'],
    ['demo', 'Demo', 'ready', 'Bouwt uit de openbare website van een prospect een demo-kennisbank, zodat de chatbot in de demo over dat bedrijf praat.'],
    ['logger', 'Logger', 'ready', 'Legt elk contact met een prospect of klant vast in het CRM, met datum, kanaal en een korte samenvatting.'],
  ],
  deals: [
    ['scheduler', 'Scheduler', 'needs_tool', 'Plant de demo in de agenda op een tijd die past bij de eigenaar en de prospect.'],
    ['proposer', 'Proposer', 'ready', 'Schrijft na de demo het voorstel voor de prospect, met prijzen uitsluitend uit het prijsboek.'],
    ['follower', 'Follower', 'ready', 'Schrijft een opvolgmail na 3, 7 en 14 dagen zonder reactie van een prospect.'],
    ['contract', 'Contract', 'ready', 'Vult de overeenkomst en de verwerkersovereenkomst in vanuit de contractsjablonen zodra een prospect akkoord geeft.'],
    ['pipeline', 'Pipeline', 'ready', 'Signaleert deals die stilvallen, zoals een voorstel zonder reactie of een demo zonder vervolg.'],
  ],
  marketing: [
    ['hook', 'Hook', 'ready', 'Schrijft korte openingszinnen voor posts op LinkedIn en Instagram.'],
    ['caption', 'Caption', 'ready', 'Schrijft de volledige posttekst bij een gekozen hook, klaar voor goedkeuring door de eigenaar.'],
    ['planner', 'Planner', 'ready', 'Plant welke post op welke dag op welk kanaal verschijnt.'],
    ['case', 'Case', 'ready', 'Maakt van voor- en nacijfers van een klant een casepost, alleen met toestemming van die klant.'],
    ['brandguard', 'Brand guard', 'ready', 'Controleert elke uitgaande tekst op de merkstem en op beloftes of cijfers zonder bron.'],
  ],
  customer: [
    ['tracker', 'Tracker', 'running', 'Registreert elke binnenkomende chat en elk formulier en telt vragen die herhaald onbeantwoord blijven.', 'locked'],
    ['predictor', 'Predictor', 'running', 'Beoordeelt elk chatbericht op risicovlaggen en zekerheid en zoekt de passende bronnen in de publieke kennisbank.', 'locked'],
    ['commander', 'Commander', 'running', 'Beslist per klantbericht of de chatbot zelf antwoordt of overdraagt aan een mens, en schrijft het ochtendrapport.', 'locked'],
    ['triage', 'Triage', 'ready', 'Sorteert nieuwe berichten in de formulierinbox op soort en spoed en wijst ze toe.'],
    ['pulse', 'Pulse', 'ready', 'Signaleert klantaccounts die stil worden, zoals een widget zonder gesprekken of goedkeuringen die blijven liggen.'],
  ],
  operations: [
    ['kickoff', 'Kickoff', 'ready', 'Doorloopt per nieuwe klant de onboardingchecklist, van getekende verwerkersovereenkomst tot geplaatste widget.'],
    ['loader', 'Loader', 'ready', 'Zet de aangeleverde FAQ, prijzen en openingstijden van een klant om in kennisbankitems, klaar voor goedkeuring.'],
    ['statusupdate', 'Status', 'ready', 'Schrijft de wekelijkse statusupdate voor een klant met de cijfers van die week en de open punten.'],
    ['upkeep', 'Upkeep', 'ready', 'Controleert dagelijks de wachtrij, mislukte jobs, schijfruimte en kwetsbare pakketten en meldt wat aandacht vraagt.'],
    ['mover', 'Mover', 'ready', 'Maakt op verzoek data-exports en verhuizingen van gegevens, met de bestaande Excel-export.'],
  ],
  backoffice: [
    ['invoicer', 'Invoicer', 'ready', 'Maakt een conceptfactuur zodra een deal gewonnen is, met bedragen uit het voorstel en het prijsboek.'],
    ['collector', 'Collector', 'ready', 'Schrijft een betalingsherinnering voor een factuur die over de vervaldatum is, als concept voor de eigenaar.'],
    ['budget', 'Budget', 'ready', 'Houdt de kosten bij, zoals modelgebruik en hosting, en meldt wanneer een post boven het budget komt.'],
    ['bookkeeper', 'Bookkeeper', 'needs_tool', 'Boekt transacties en facturen in de boekhouding zodra die gekoppeld is.'],
    ['archivist', 'Archivist', 'running', 'Verwijdert elke nacht persoonsgegevens die ouder zijn dan de bewaartermijn van 90 dagen, volgens de AVG.', 'locked'],
  ],
  intelligence: [
    ['analyst', 'Analyst', 'ready', "Schrijft elke week een korte analyse van de KPI's en van wat daarin opvalt."],
    ['profiler', 'Profiler', 'needs_tool', 'Zoekt voor een gesprek openbare zakelijke informatie op over het bedrijf en de rol van de contactpersoon.'],
    ['pricer', 'Pricer', 'needs_tool', 'Vergelijkt de gepubliceerde prijzen van concurrenten met het eigen prijsboek.'],
    ['watcher', 'Watcher', 'needs_tool', 'Volgt concurrenten en de markt voor AI-klantenservice en meldt nieuwe producten, prijzen en regels.'],
    ['vetter', 'Vetter', 'ready', 'Toetst elke nieuwe strategie of elk nieuw idee op legitimiteit voordat er iets voor gebouwd wordt.'],
  ],
  trading: [
    ['entry', 'Entry', 'running', 'Opent op 5-minutencandles een papieren positie als EMA20 en EMA50 kruisen en de RSI in de juiste band ligt.'],
    ['scalper', 'Scalper', 'running', 'Zoekt op 1-minutencandles korte terugvallen naar de Bollingerband en handelt alleen als de kosten het toelaten.'],
    ['hedge', 'Hedge', 'running', 'Opent een tegenpositie op het andere paar als de netto blootstelling van de papieren portefeuille boven 30% komt.'],
    ['risk', 'Risk', 'running', 'Bewaakt elke minuut de stops en limieten van het papieren handelsboek en heeft een veto over elke nieuwe positie.', 'locked'],
    ['exit', 'Exit', 'running', 'Neemt papieren winst als het momentum stokt vanaf +0,5R en sluit altijd bij +2R.'],
    ['news', 'News', 'running', 'Leest elke 5 minuten openbare nieuwsfeeds en meldt of de markt rustig of luid is, zonder iets te voorspellen.', 'locked'],
  ],
}

export const CATALOGUE = Object.fromEntries(
  Object.entries(ROWS).map(([dept, rows]) => [
    dept,
    rows.map(([slug, name, status, job, locked]): ExplorerAgent => ({ key: `${dept}.${slug}`, name, status, job, locked: !!locked, enabled: true })),
  ]),
) as Record<DeptKey, ExplorerAgent[]>

const all = Object.values(CATALOGUE).flat()
const having = (status: ExplorerAgent['status']) => all.filter((agent) => agent.status === status).length

/** The only figures on the site, and they are counted, not typed. */
export const COUNTS = {
  total: all.length,
  running: having('running'),
  ready: having('ready'),
  needsTool: having('needs_tool'),
  runningTrading: CATALOGUE.trading.filter((agent) => agent.status === 'running').length,
}
