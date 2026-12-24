# Business model canvas: Black Division

AI customer service for small Dutch businesses, sold and run by one person through an eenmanszaak.
Prices and numbers marked *(to test)* are assumptions to check with the first five clients.

## Customer segments

- Small service businesses with 1 to 20 people that get the same questions every day: bike shops, salons,
  installers, garages, cleaning companies, small web shops.
- The owner answers chat and email in the evening and wants that time back, without a bot that makes
  promises on their behalf.

## Value propositions

- The website chat answers day and night from the business's own prices, hours and rules.
- The bot never invents a price or a deadline: if a number is not in the knowledge base, a person answers.
- No email reaches a customer without the owner's approval, done in seconds on the phone.
- A one-page report at 07:00: what came in overnight and what waits for approval.
- AVG basics included: consent on every form, deletion after 90 days, a processing agreement.
- Running in one day: the owner hands over FAQ, prices and hours; the widget goes on the site with one line.

## Channels

- Black Division's own website, where the chat and contact form run on the agents themselves: prospects try the product before the first call.
- Direct outreach to local businesses: email with a link to the demo, visits in person.
- LinkedIn and Instagram posts with before/after examples.
- Freelance platforms for one-off setup jobs.

## Customer relationships

- Done for you: Trevino fills the knowledge base and installs the widget.
- Monthly check: which questions went to a person, and which FAQ entries to add.
- The owner keeps the final say over every email that goes out.

## Revenue streams

- One-time setup: €250 to €500 including VAT *(to test)*.
- Monthly subscription: €49 to €99 including VAT, including hosting, updates and the monthly check *(to test)*.
- Extra modules later (form inbox, Excel exports, more departments) as add-ons.

## Key resources

- This codebase: agents, API, portal, app.
- Each client's knowledge base.
- The Claude API (or the free offline mode for demos).
- Trevino's time and the eenmanszaak (invoicing, KvK).

## Key activities

- Onboarding: collect FAQ, prices and opening hours; set up the widget.
- Watch the handoffs and turn repeat questions into FAQ entries.
- Sales and demos.
- Maintenance: updates, security audits, backups.

## Key partners

- Anthropic (Claude API) as model provider and sub-processor.
- A hosting provider for the API and agents, an email provider for outgoing mail.
- An accountant for the eenmanszaak.
- Optional: web designers who build sites for the same small businesses and can resell the chatbot.

## Cost structure

- Model usage per chat, capped at 500 calls a day per client by default *(cost per client to measure)*.
- Hosting: one small server per client or a shared server *(€10 to €25 a month, to test)*.
- Domain, email sending, Apple/Google developer accounts once the app goes to the stores.
- Time: setup per client, the monthly check, sales.
