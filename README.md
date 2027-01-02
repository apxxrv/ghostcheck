<h1 align="center">
  <img src="docs/images/ghost.svg" alt="" width="36" height="36" align="center">
  Will They Ghost You?
</h1>

<p align="center">
  <strong>Who’s <em>actually</em> hiring?</strong><br>
  See if a YC startup is still posting jobs before you spend an hour applying.
</p>

<p align="center">
  <a href="https://will-they-ghost-you.vercel.app"><strong>Open the site</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#what-the-data-means">Data</a> ·
  <a href="#how-rankings-work">Rankings</a> ·
  <a href="#contributing">Contributing</a>
</p>

<p align="center">
  <img src="docs/images/share.gif" alt="YC startup logos count the time since their last job post. The ones past 6 months turn into ghosts." width="420">
</p>

Many startups are marked as hiring on YC but haven't posted a job in months. This site checks their public job pages every day and shows how long it's been.

![The jobs board, showing open jobs with company logos, posting ages and an Active, Unclear or Stale label](docs/images/jobs.webp)

This is an independent project for job seekers. The live board uses the active YC directory and staggered checks of public job listings. The offline demo starts with Fall 2026 companies.

## What you can do

- **Browse jobs** with a read on each company: Active, Unclear or Stale, based on days since its last job post.
- **Get facts to post** about one company or several, as text or an image.
- **Browse YC companies**, with the ones we have checked first.
- **Rank companies** by days since their last job post or by the typical age of their open jobs.

| Companies | Rankings |
| :---: | :---: |
| ![Company cards with logos and days since the last job post](docs/images/companies.webp) | ![Companies ranked by days since their last job post](docs/images/rankings.webp) |

## Quick start

You need Node.js 22 or newer and Bash. `npm start` needs no npm packages and no API keys. Run `npm ci` once before the tests.

```bash
npm start
```

Then open <http://127.0.0.1:4173>. Set `PORT` to use a different port.

| Command | What it does |
| --- | --- |
| `npm start` | Assembles the page and serves it locally |
| `npm test` | Assembles the page and runs every test. Needs Node.js 24 |
| `node scripts/freshness.mjs` | Checks that the live site is still getting new job data |
| `npm run build` | Generates `static/index.html` and the Worker in `dist/` |
| `npm run share` | Redraws the link preview card and the animation from live data. Needs Google Chrome and ffmpeg |
| `npm run db` | Lists the local data reports. `npm run db "select ..."` runs any query. Data lives in `data/ghostcheck.db` and syncs on its own when it is over a day old. `npm run db sync` forces it |
| `npm run validate` | Confirms the built Worker is valid. Run it after a build |

### Hosting

- **Static host:** publish the contents of `static/`, or open `static/index.html` directly. Logos, fonts and the hero illustration are embedded in the page.
- **Worker host:** use the ES module `dist/server/index.js` and its default fetch handler. It serves the page and `GET /api/board/{slug}` for public Ashby boards.

The `static/` copy shows the bundled sample only. Insights and daily checks need the hosted version.

## What the data means

The table describes the original **Dec 23, 2026** sample. The hosted board uses the latest successful feed per source.

### Run your own copy on Vercel

1. Import the repo into Vercel and connect a **private** Vercel Blob store.
2. Add a long random `CRON_SECRET` environment variable. The daily checks refuse to run without it.
3. Deploy. The checks in `vercel.json` run every hour and cover every hiring company over the day.
4. Replace `will-they-ghost-you.vercel.app` in `src/` and `scripts/share.mjs` with your address, and set `SITE` in `.github/workflows/freshness.yml` to check your copy.

### Live collection on Vercel

The public [Insights page](https://will-they-ghost-you.vercel.app/insights) turns the tracked jobs into short facts to post. Pick one or more companies to get facts about them, or pick none to see the most striking ones. Each fact can be copied as text or saved as an image. The wording is fixed in `src/posts.js` and every number comes from the data.

Each successful check also adds to a record of jobs opened and closed (`lib/log.js`), kept for a year. After 28 days of checks and at least four new jobs, a company gets a pace fact, such as how often it opens a job. Five closed jobs add how long its jobs stay up. A job that comes down is never described as filled.

Vercel runs one daily job per UTC hour. The 13 UTC job refreshes the directory, original 26 companies and linked Ashby boards. The other 23 slots partition the hiring profiles by YC ID, skipping the original companies. Checks start at least 3.15 seconds apart within each expanded batch. A rate limit stops the batch. Pending and older checks take priority on the next run. The last scan, at 23 UTC, also downloads the directory again and checks any hiring company that has no good check yet, so a new one gets its first check the same day instead of waiting for its own hour. The schedule specifies the hour, not the exact minute.

The production project uses a private Vercel Blob store and CRON_SECRET. Daily SQLite archives hold the original feeds and the directory. Compressed snapshots under snapshots/coverage-v1 hold the expanded board and a daily archive from slot 23. The bundled baseline comes from successful public job checks. A first check is never a new posting. Each daily move compares two successful checks of the same board. A hiring flag switching off triggers up to seven days of follow-up checks. A missing listing cannot confirm a hire.

Run `npm test`, `npm run build` and `npm run validate` with Node 24. GitHub runs all three on every pull request.

A second GitHub job reads the live site once a day. It fails when under 90% of hiring companies had a good check today or yesterday, and GitHub emails you if your Actions notifications are on. GitHub pauses scheduled jobs after 60 days without repo activity. The standalone build does not include the hosted collection services.

**Permanent record.** `lib/ledger.js` keeps every company, job and check in one SQLite file, `snapshots/ledger.sqlite`, in the same Blob store. No row is deleted, including jobs that come down and companies that stop hiring. It saves at 9, 13 and 23 UTC, keeps a backup for each day of the last week, and rebuilds itself from the daily archives if the file is missing. A rebuild can't recover days without an archive. `GET /api/ledger` returns its totals. Use `basis` when counting by date: `rough` means the date came from a rounded age.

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

## How rankings work

**Days since last post** uses each company's newest open job. *Active* means it was posted in the last 31 days, *Unclear* 32 to 179 days, and *Stale* 180 days or more. The same read appears on every job and company card. YC often gives a rough age such as "3 months" instead of a date. Those are converted to days (30 per month, 365 per year) and marked with ~. An exact date always wins.

YC gives an exact number of days for about the first month, so the daily check saves the posting date while it can. A job taken down and posted again within 31 days, with the same title and location, counts from its first date and is shown as reposted. This can sometimes be a real second opening. A company with no good check for more than 7 days shows *Not checked recently* and leaves the rankings.

**Typical job age** shows both ends of the board for the selected batch. A company needs at least two dated roles covering half or more of its eligible listings. The rank uses the median age at each listing's last check, excluding archived jobs, expired summer roles and general applications. Unknown and future dates do not enter the median.

Equal scores share a rank, and the next rank skips the tied entries. Search filters the existing ranks, while changing the batch recalculates them. Select a company to see its jobs.

## Project layout

| Path | Contents |
| --- | --- |
| `src/data.js` | Job links, source dates and team counts |
| `src/client.js` | Jobs, rankings, dialogs, plus employer statements and their sources |
| `src/insights.js`, `src/posts.js` | The Insights page and the wording of its facts |
| `src/directory.js` | The Companies page |
| `lib/` | Daily checks, history and storage |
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

The Node tests run the compiled client with a simulated document, check the 96 listing views, test search and combined filters, and exercise the rankings, the Insights company picker, the daily history and the Worker with a mocked feed.

Before a release, also:

- [ ] Open the served site on phone and desktop
- [ ] Test the dialogs with a keyboard
- [ ] Verify current employer links and the live Ashby endpoint

## Contributing

Issues and pull requests are welcome. If a company's data looks wrong, open an issue with a link to its job page. For code changes, run the tests under [Verification](#verification) first.

## License

The code is under the [MIT license](LICENSE). It doesn't cover company names, logos, job listings or the fonts, which belong to their owners.

## Credits

Company logos come from the public [YC company profiles](https://www.ycombinator.com/companies/). Logos and names belong to their respective companies. **This project has no affiliation with YC.**

Inter and EB Garamond license notices are in [`assets/`](assets) and embedded in the page.
