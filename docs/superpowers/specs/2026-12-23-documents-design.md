# Module 4: proposals, agreements and kickoff (documents): design

Date: 2026-12-23. Status: started on Trevino's instruction ("check de volgende module en maak een begin").
Based on four independent views: legal, product, technical and a sceptic. Storyboards:
`docs/storyboards/documents.html`.

## Where the four views disagreed, and what was decided

| Question | Views | Decision |
| --- | --- | --- |
| Is this the right next module? | Sceptic: no. Without hosting, a fixed price and outreach, no document wins a client. Others: a client can't be served without a processing agreement. | Build a small slice only, and put hosting next. The sceptic's list is in "Before the first client". |
| What goes in the first version? | Product: proposal, agreement and processing agreement. Technical: proposal and invoice. Sceptic: none. | Proposal first, end to end. Agreements follow as locked templates. |
| Invoices? | Legal: strict fields, gapless numbers, kept 7 years. Sceptic: use an existing tool. | Not built now. Use an existing invoicing tool until there are three paying clients. |
| May AI write contract text? | All four: no. | AI fills in fields only. Prices come from the price book, clauses from templates. |
| What does the client see on a phone? | Product: a readable page. Technical: PDF bytes that never change. | Both, from the same frozen data. The page is for reading, the PDF is the record. |
| One signature or two? | Legal: one flow with separate ticks. Product: two steps, so the processing agreement isn't accepted unread. | Two steps: agree to the proposal, then sign the agreements with a separate tick each. |

## Goals of the first slice

1. **Price book.** Setup price and monthly price as amounts in cents, in one place. A proposal can't be sent
   with an amount that isn't in the price book, unless the owner types a reason.
2. **Clients.** Company, contact person, e-mail, address, KvK number (optional until signing).
3. **Proposal.** Drafted from client and price book, approved by the owner on the phone with the amount on
   screen, then frozen.
4. **Client page.** A secret link opens a readable page: what you get, the price, valid until. Buttons
   "Akkoord geven", "Vraag een wijziging" and "Download PDF".
5. **Kickoff.** After agreement the owner picks a time. Both sides get "Voeg toe aan agenda".

## Rules that can't be switched off

- **Sending is the legal moment.** Freeze, hash and store in one transaction; mail goes out only after the
  commit.
- **A frozen version never changes.** A change is a new version, and the old link says so.
- **The client agrees to exact content.** The server compares the hash the client saw. A repeat or double
  tap returns the first agreement and never makes a second.
- **Opening a link changes nothing.** Mail scanners open links, so only the button press counts.
- **The link holds no personal data.** 32 random bytes in the URL fragment, stored only as a hash, valid for
  30 days and revocable. Every failure looks the same from outside.
- **Evidence outlives the 90-day clean-up.** Documents, agreements and their log are outside the prune.
- **No legal claims.** The software never says "rechtsgeldig", "AVG-proof" or "gekwalificeerde
  handtekening". Agreement templates carry the watermark CONCEPT until a lawyer approved them.
- **Only director and owner send.** New ability `send-documents`.

## Data model

| Table | Columns |
| --- | --- |
| `price_items` | key (unique), name, unit (`once` \| `month`), cents, vat_bp, is_active |
| `clients` | company, contact_name, email, address, postcode, city, kvk (nullable), notes |
| `documents` | uuid, client_id, kind (`proposal`; later `agreement`, `dpa`), status (`draft` \| `sent` \| `agreed` \| `withdrawn` \| `expired`), current_version_id |
| `document_versions` | document_id, number, state (`draft` \| `frozen` \| `superseded`), content (json), sha256, valid_until, frozen_at |
| `document_links` | version_id, token_hash (unique), expires_at, revoked_at |
| `document_acceptances` | version_id (unique), sha256, name, company, accepted_at, ip, user_agent |
| `document_log` | document_id, type, summary, created_at; append-only |

Money is whole cents everywhere. VAT is computed once per rate, rounded half up.

## Found in the existing code while designing

1. Approving an e-mail reply sends the mail inside the database transaction. For replies that is on purpose: a
   failed mail puts the action back in the inbox (ApprovalTest). It stays. Documents must not copy it: they
   commit first and mail after, because a sent document may never roll back.
2. `blackdivision:prune` deletes decided actions after 90 days. That is right for chat data and wrong for
   documents, so documents keep their own log.
3. The chat did not say it is AI. That is required since 2 August 2026 (EU AI Act, art. 50). Done.

## Before the first client (from the sceptic; not solved by this module)

- Hosting with HTTPS, a domain, a mail provider, a real model key, and a backup that was restored once.
- A real price: the canvas amounts are still marked "to test".
- KvK registration and the VAT choice (KOR or not).
- An agreement, processing agreement and terms checked by a lawyer. Sub-processors listed, with notice
  periods that fit inside the model provider's 15 days.
- Outreach: 30 businesses contacted, 5 demos held.

## Build order

1. Done: money, price book, clients, proposals with freezing and hashing (API and portal).
2. Done: the client page behind a secret link, agreement, kickoff with calendar buttons.
3. Done: the PDF (dompdf, no remote files, no PHP, stored once), a renewable link, proposals in the app.
4. Next: e-mail to the client after the commit, and proposals drafted by the Proposer agent in the approval queue.
   Needs a mail provider, so it comes with hosting.
5. Waiting: agreement and processing agreement. The texts must come from a lawyer or a trusted template; the
   software only fills in the fields. No text is written by AI.

## Sources checked by the legal view (23 December 2026)

- Invoice requirements: belastingdienst.nl (factuureisen, kleineondernemersregeling); ondernemersplein.overheid.nl.
- E-invoicing between Dutch businesses becomes mandatory from 1 July 2030: rijksoverheid.nl, 11 September 2026.
- Processing agreement contents: GDPR art. 28(3). AI disclosure: AI Act art. 50.
- Electronic signature: BW 3:15a (read through a secondary source; have a lawyer confirm).
