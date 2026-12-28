<p align="center">
  <img src="assets/hero.webp" alt="A glowing lavender ghost peering through a magnifying glass" width="100%">
</p>

<h1 align="center">
  <img src="docs/images/ghost.svg" alt="" width="36" height="36" align="center">
  Ghostcheck
</h1>

<p align="center">
  <strong>Who’s <em>actually</em> hiring?</strong><br>
  Explore YC startup jobs, review hiring signals and track which applications get a reply.
</p>

<p align="center">
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-the-data-means">Data</a> ·
  <a href="#how-rankings-work">Rankings</a> ·
  <a href="#updating-the-board">Updating</a> ·
  <a href="#verification">Verification</a>
</p>

![The jobs board, showing open roles with listing ages and hiring signals](docs/images/jobs.webp)

Ghostcheck is an independent job board for applicants. It starts with Fall 2026 YC companies and shows the evidence behind each listing: when it was posted, what the employer has said, and what is still unknown.

## What you can do

- **Browse roles** by function, location, pay and evidence. Search for a company outside the batch, such as Crustdata, and choose the option to show matches across batches.
- **Compare companies** by open roles, team size and published hiring statements.
- **Rank listing ages** to see the oldest and freshest listings in a batch.
- **Track your applications** and learn which companies and channels reply within 14 days.
- **Keep it private.** Bookmarks and applications stay in your browser, with CSV export for applications.

| Companies | Rankings |
| :---: | :---: |
| ![Company cards with listing counts, team sizes and hiring signals](docs/images/companies.webp) | ![Company rankings by oldest and freshest listings](docs/images/rankings.webp) |

## Quick start

You need Node.js 22 or newer and Bash. There are no npm packages to install and no API keys.

```bash
npm start
```

Then open <http://127.0.0.1:4173>. Set `PORT` to use a different port.

| Command | What it does |
| --- | --- |
| `npm start` | Assembles the page and serves it locally |
| `npm test` | Assembles the page and runs the checks |
| `npm run build` | Generates `static/index.html` and the Worker in `dist/` |
| `npm run validate` | Confirms the built Worker is valid. Run it after a build |

### Hosting

- **Static host:** publish the contents of `static/`, or open `static/index.html` directly. Logos, fonts and the hero illustration are embedded in the page.
- **Worker host:** use the ES module `dist/server/index.js` and its default fetch handler. It serves the page and `GET /api/board/{slug}` for public Ashby boards.

A static host or local file depends on browser access to Ashby. If that request fails, the board form provides a feed link and JSON import. A successful refresh replaces that company's current roles in this browser. Job applications and evidence links open on their original sites.

## What the data means

The table describes the original **Dec 23, 2026** sample. The hosted board uses the latest successful feed per source.

Run `node scripts/assemble.mjs` then `node scripts/collect.mjs` daily (UTC). Run `npm test`, `node scripts/history-test.mjs` (Node 24), `npm run build` and `npm run validate`. Publish to the same Site with D1 binding DB. Request `/api/history` after publishing to persist and verify that day's 30 sources. The landing page also records the snapshot. Use `/api/history?day=YYYY-MM-DD` to inspect each source. Null means a failed check and an empty array means no jobs. The original sample retains each listing's actual check date. Application data stays local.

YC takes precedence for exact title matches at the same company across feeds. Distinct titles can represent the same position. New roles without a published date remain undated.

| Snapshot | Count |
| --- | ---: |
| Roles at 21 selected F26 companies | 53 |
| F26 roles with a dated source | 36 |
| F26 roles with no verified posting date | 17 |
| Comparison roles at five other companies | 43 |

> [!IMPORTANT]
> A listing's age cannot establish continuous availability, intent to hire or the outcome of any particular application. Verify current pay, eligibility and responsibilities with the original employer.

- Figures are tied to the last check. An unconfirmed field means there was no reliable value in this snapshot.
- Role summaries are short editorial descriptions based on the role and business.
- Role filters are derived from titles and may overlap.
- Annual pay filters compare published lower bounds and exclude CAD, rupee, monthly, hourly and ambiguous figures.

### Your data

Bookmarks, team history, observations and applications use the browser's `gc-v1` local storage. There is no shared database or cross-device sync. Export applications to CSV before moving devices or clearing browser data.

## How rankings work

**Listing age** shows both ends of the board for the selected batch. A company needs at least two dated roles covering half or more of its eligible listings. The rank uses the median age at each listing's last check, excluding archived jobs, expired summer roles and general applications. Unknown and future dates do not enter the median.

**My replies** ranks companies using your private records, across all batches by default. Each company needs three completed checks.

- *Least responsive* shows the share without a personal reply by day 14. *Most responsive* shows the share with one.
- An application counts only after 14 days, and only with a personal reply date or an explicit no-reply confirmation. Pending and unchecked applications stay out.
- Automated receipts are excluded. A reply after day 14 counts as late and stays outside the 14-day numerator.
- A published reply policy is a separate signal.

These small samples reflect one person's experience. Equal scores share a rank, and the next rank skips the tied entries. Search filters the existing ranks, while changing the batch recalculates them. Select a company to see the listings or outcomes behind its position.

## Project layout

| Path | Contents |
| --- | --- |
| `src/data.js` | Job links, source dates and team counts |
| `src/client.js` | The interface, plus employer statements and their sources |
| `src/catalog.json` | Fact sheet from public YC listings and the [Obby F26 index](https://obby.in/yc-jobs/fall-2026) |
| `src/server.js` | Worker fetch handler |
| `src/board.css`, `src/template.html` | Styles and page shell |
| `assets/` | Hero illustration, fonts and company logos |
| `scripts/` | Assemble, build, serve, test and validate |

`dist/`, `static/` and `worker/` are generated, so edit the source files instead.

## Updating the board

1. Edit the source files. Append new records without reordering the current dataset, because the snapshot uses positional IDs. Job IDs must stay stable across revisions.
2. Keep comparison summaries and F26 summaries in their respective listing order.
3. Use a separate URL for each date source, and advance the check date only after confirming the posting.
4. Update the snapshot labels, counts and regression tests with each release.
5. Rerun the build.

## Verification

The Node tests run the compiled client with a simulated document, check the 96 listing views, test search and combined filters, and exercise application tracking and the Worker with a mocked feed. They use synthetic reply outcomes that are never shipped as applicant data.

Before a release, also:

- [ ] Open the served site on phone and desktop
- [ ] Test the dialogs with a keyboard
- [ ] Verify current employer links and the live Ashby endpoint

## Credits

Company logos come from the public [YC company profiles](https://www.ycombinator.com/companies/). Logos and names belong to their respective companies. **This project has no affiliation with YC.**

Inter and EB Garamond license notices are in [`assets/`](assets) and embedded in the page.
