# Ghostcheck

Ghostcheck is an independent job board for applicants. It starts with Fall 2026 YC companies. Search for a company outside the batch, such as Crustdata, and choose the option to show matches across batches.

## Run and deploy

Run `npm run build` to generate the ready-to-serve page in `static/index.html`. Open it directly or publish the contents of `static` on a static host. All company logos, the hero illustration and fonts are embedded. Job applications and evidence links open on their original sites.

For development use Node.js 22 or newer and Bash. No npm packages or API keys are required.

    npm test
    npm run build
    npm run validate
    npm start

The local server listens on 127.0.0.1 at port 4173 by default. Set PORT to override. For a Worker host, use the built ES module `dist/server/index.js` with its default fetch handler. It serves the page and GET /api/board/{slug} for public Ashby boards. A static host or local file depends on browser access to Ashby. If that request fails, the board form provides a feed link and JSON import. A successful refresh replaces that company's current roles in this browser.

## What the data means

The Dec 23, 2026 snapshot includes 53 roles at 21 selected F26 companies, plus 43 comparison roles at five companies. It is a manual sample, with no automatic YC sync. The figures are tied to the last check. Of the F26 roles, 36 have a dated source and 17 have no verified posting date. A listing's age cannot establish continuous availability, intent to hire or the outcome of any particular application.

Job links, source dates and team counts are in `src/data.js`. Employer statements and their sources appear in `src/client.js`. The fact sheet in `src/catalog.json` uses public YC listings and the [Obby F26 index](https://obby.in/yc-jobs/fall-2026). Role summaries are short editorial descriptions based on the role and business. Role filters are derived from titles and may overlap. Verify current pay, eligibility and responsibilities with the original employer. An unconfirmed field means there was no reliable value in this snapshot. Annual pay filters compare published lower bounds and exclude CAD, rupee, monthly, hourly and ambiguous figures.

Company logos are sourced from the public YC profiles at https://www.ycombinator.com/companies/ followed by the company key. The logos and names belong to their respective companies. This project has no affiliation with YC. Inter and EB Garamond license notices are in assets and embedded in the page.

## Updating the board

Edit the source files and rerun the build. Keep job IDs stable across revisions. Append new records without reordering the current dataset because the snapshot uses positional IDs. Keep comparison summaries and F26 summaries in their respective listing order. Use a separate URL for each date source. Advance the check date only after confirming the posting. Update the snapshot labels, counts and regression tests with each release.

Bookmarks, team history, observations and applications use the browser's gc-v1 local storage. No shared database or cross-device sync is included. Export applications to CSV before moving devices or clearing browser data. An application enters the 14-day reply metric only after 14 days and only with a personal reply date or an explicit no-reply confirmation. Automated receipts are excluded. A late reply stays outside the 14-day numerator. A published reply policy is a separate signal.

## Verification

The Node tests run the compiled client with a simulated document, check the 96 listing views, test search and combined filters, and exercise application tracking and the Worker with a mocked feed. For a release, also open the served site on phone and desktop, test the dialogs with a keyboard, and verify current employer links and the live Ashby endpoint.

## Company rankings

Open Rankings from the main navigation. Listing age shows both ends of the board for the selected batch. A company needs at least two dated roles covering half or more of its eligible listings. The rank uses the median age at each listing’s last check, excluding archived jobs, expired summer roles, and general applications. Unknown and future dates do not enter the median. Listing age alone cannot establish a company's hiring intent.

My replies ranks companies using the applicant's private records across all batches by default. Least responsive shows the share without a personal reply by day 14. Most responsive shows the share with a personal reply by that deadline. Each company needs three completed checks. A reply arriving after day 14 counts as late. Pending and unchecked applications stay out. These small samples reflect one person's experience.

Equal scores share the same rank. The next rank skips the tied entries. Search filters the existing ranks, while changing the batch recalculates them. Select a company to see the individual listings or application outcomes behind its position. The tests use synthetic reply outcomes that are never shipped as applicant data.
