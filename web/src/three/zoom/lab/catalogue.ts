import type { DeptKey } from '../../layout'
import type { ExplorerAgent } from '../DepartmentPanel'

/** The 41 agents from api/database/seeders/data/company.php, for the dev-only page /lab/zoom. */
const agent = (key: string, name: string, status: ExplorerAgent['status'], job: string, locked = false): ExplorerAgent =>
  ({ key, name, status, job, locked, enabled: true })

export const CATALOGUE: Record<DeptKey, ExplorerAgent[]> = {
  sales: [
    agent('sales.prospector', 'Prospector', 'needs_tool', 'Maakt uit openbare bronnen een lijst van lokale kleine bedrijven die passen bij AI-klantenservice.'),
    agent('sales.scorer', 'Scorer', 'ready', 'Geeft elke prospect een score op branche, een website zonder chat en reviews over slechte bereikbaarheid.'),
    agent('sales.opener', 'Opener', 'ready', 'Schrijft de eerste e-mail aan een prospect, met een link naar de demo, als concept voor Trevino.'),
    agent('sales.demo', 'Demo', 'ready', 'Bouwt uit de openbare website van een prospect een demo-kennisbank, zodat de chatbot in de demo over dat bedrijf praat.'),
    agent('sales.logger', 'Logger', 'ready', 'Legt elk contact met een prospect of klant vast in het CRM, met datum, kanaal en een korte samenvatting.'),
  ],
  deals: [
    agent('deals.scheduler', 'Scheduler', 'needs_tool', 'Plant de demo in de agenda op een tijd die past bij Trevino en de prospect.'),
    agent('deals.proposer', 'Proposer', 'ready', 'Schrijft na de demo het voorstel voor de prospect, met prijzen uitsluitend uit het prijsboek.'),
    agent('deals.follower', 'Follower', 'ready', 'Schrijft een opvolgmail na 3, 7 en 14 dagen zonder reactie van een prospect.'),
    agent('deals.contract', 'Contract', 'ready', 'Vult de overeenkomst en de verwerkersovereenkomst in vanuit de contractsjablonen zodra een prospect akkoord geeft.'),
    agent('deals.pipeline', 'Pipeline', 'ready', 'Signaleert deals die stilvallen, zoals een voorstel zonder reactie of een demo zonder vervolg.'),
  ],
  marketing: [
    agent('marketing.hook', 'Hook', 'ready', 'Schrijft korte openingszinnen voor posts op LinkedIn en Instagram.'),
    agent('marketing.caption', 'Caption', 'ready', 'Schrijft de volledige posttekst bij een gekozen hook, klaar voor goedkeuring door Trevino.'),
    agent('marketing.planner', 'Planner', 'ready', 'Plant welke post op welke dag op welk kanaal verschijnt.'),
    agent('marketing.case', 'Case', 'ready', 'Maakt van voor- en nacijfers van een klant een casepost, alleen met toestemming van die klant.'),
    agent('marketing.brandguard', 'Brand guard', 'ready', 'Controleert elke uitgaande tekst op de merkstem en op beloftes of cijfers zonder bron.'),
  ],
  customer: [
    agent('customer.tracker', 'Tracker', 'running', 'Registreert elke binnenkomende chat en elk formulier en telt vragen die herhaald onbeantwoord blijven.', true),
    agent('customer.predictor', 'Predictor', 'running', 'Beoordeelt elk chatbericht op risicovlaggen en zekerheid en zoekt de passende bronnen in de publieke kennisbank.', true),
    agent('customer.commander', 'Commander', 'running', 'Beslist per klantbericht of de chatbot zelf antwoordt of overdraagt aan een mens, en schrijft het ochtendrapport.', true),
    agent('customer.triage', 'Triage', 'ready', 'Sorteert nieuwe berichten in de formulierinbox op soort en spoed en wijst ze toe.'),
    agent('customer.pulse', 'Pulse', 'ready', 'Signaleert klantaccounts die stil worden, zoals een widget zonder gesprekken of goedkeuringen die blijven liggen.'),
  ],
  operations: [
    agent('operations.kickoff', 'Kickoff', 'ready', 'Doorloopt per nieuwe klant de onboardingchecklist, van getekende verwerkersovereenkomst tot geplaatste widget.'),
    agent('operations.loader', 'Loader', 'ready', 'Zet de aangeleverde FAQ, prijzen en openingstijden van een klant om in kennisbankitems, klaar voor goedkeuring.'),
    agent('operations.statusupdate', 'Status', 'ready', 'Schrijft de wekelijkse statusupdate voor een klant met de cijfers van die week en de open punten.'),
    agent('operations.upkeep', 'Upkeep', 'ready', 'Controleert dagelijks de wachtrij, mislukte jobs, schijfruimte en kwetsbare pakketten en meldt wat aandacht vraagt.'),
    agent('operations.mover', 'Mover', 'ready', 'Maakt op verzoek data-exports en verhuizingen van gegevens, met de bestaande Excel-export.'),
  ],
  backoffice: [
    agent('backoffice.invoicer', 'Invoicer', 'ready', 'Maakt een conceptfactuur zodra een deal gewonnen is, met bedragen uit het voorstel en het prijsboek.'),
    agent('backoffice.collector', 'Collector', 'ready', 'Schrijft een betalingsherinnering voor een factuur die over de vervaldatum is, als concept voor Trevino.'),
    agent('backoffice.budget', 'Budget', 'ready', 'Houdt de kosten bij, zoals modelgebruik en hosting, en meldt wanneer een post boven het budget komt.'),
    agent('backoffice.bookkeeper', 'Bookkeeper', 'needs_tool', 'Boekt transacties en facturen in de boekhouding zodra die gekoppeld is.'),
    agent('backoffice.archivist', 'Archivist', 'running', 'Verwijdert elke nacht persoonsgegevens die ouder zijn dan de bewaartermijn van 90 dagen, volgens de AVG.', true),
  ],
  intelligence: [
    agent('intelligence.analyst', 'Analyst', 'ready', "Schrijft elke week een korte analyse van de KPI's en van wat daarin opvalt."),
    agent('intelligence.profiler', 'Profiler', 'needs_tool', 'Zoekt voor een gesprek openbare zakelijke informatie op over het bedrijf en de rol van de contactpersoon.'),
    agent('intelligence.pricer', 'Pricer', 'needs_tool', 'Vergelijkt de gepubliceerde prijzen van concurrenten met het eigen prijsboek.'),
    agent('intelligence.watcher', 'Watcher', 'needs_tool', 'Volgt concurrenten en de markt voor AI-klantenservice en meldt nieuwe producten, prijzen en regels.'),
    agent('intelligence.vetter', 'Vetter', 'ready', 'Toetst elke nieuwe strategie of elk nieuw idee op legitimiteit voordat er iets voor gebouwd wordt.'),
  ],
  trading: [
    agent('trading.entry', 'Entry', 'running', 'Opent op 5-minutencandles een papieren positie als EMA20 en EMA50 kruisen en de RSI in de juiste band ligt.'),
    agent('trading.scalper', 'Scalper', 'running', 'Zoekt op 1-minutencandles korte terugvallen naar de Bollingerband en handelt alleen als de kosten het toelaten.'),
    agent('trading.hedge', 'Hedge', 'running', 'Opent een tegenpositie op het andere paar als de netto blootstelling van de papieren portefeuille boven 30% komt.'),
    agent('trading.risk', 'Risk', 'running', 'Bewaakt elke minuut de stops en limieten van het papieren handelsboek en heeft een veto over elke nieuwe positie.', true),
    agent('trading.exit', 'Exit', 'running', 'Neemt papieren winst als het momentum stokt vanaf +0,5R en sluit altijd bij +2R.'),
    agent('trading.news', 'News', 'running', 'Leest elke 5 minuten openbare nieuwsfeeds en meldt of de markt rustig of luid is, zonder iets te voorspellen.', true),
  ],
}
