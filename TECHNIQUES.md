# Techniques

Tools and techniques used here, with a measured result where there is one. Add a line in the same change that adds one.

- **GitHub Actions, tests on every pull request:** runs the interface, crawler and history tests, then builds and validates the Worker.
- **GitHub Actions, daily live data check:** runs outside Vercel, so it still reports if Vercel's scheduled jobs stop. It fails when under 90% of about 1,440 hiring companies had a good check today or yesterday.
- **Date recovery from rounded ages:** saves the exact posting day while YC still shows it, so a 43-day-old job no longer reads as "about 1 month" and 30 days.
- **Repost matching:** links a new listing to one with the same title and location that came down in the last 31 days, and keeps the first posting date.
- **SQLite file on Vercel Blob as the permanent record:** no database server or extra account. A simulated year (534,852 checks, 17,256 jobs) is 20 MB, and adding a day's data takes about 0.4 seconds.
- **Repeatable saves:** each save reads finished results, so running it twice changes nothing and the next save picks up what a missed one left. An ETag check stops two saves from overwriting each other.
- **Same-day first check for new companies:** the last scan of the day downloads the YC directory again and checks any hiring company without a good check. Before this, a new company waited up to a day for its own hour.
