# Techniques

Tools and techniques used here, with a measured result where there is one. Add a line in the same change that adds one.

- **GitHub Actions, tests on every pull request:** runs the interface, crawler and history tests, then builds and validates the Worker.
- **GitHub Actions, daily live data check:** runs outside Vercel, so it still reports if Vercel's scheduled jobs stop. It fails when under 90% of about 1,440 hiring companies had a good check today or yesterday.
- **Date recovery from rounded ages:** saves the exact posting day while YC still shows it, so a 43-day-old job no longer reads as "about 1 month" and 30 days.
- **Repost matching:** links a new listing to one with the same title and location that came down in the last 31 days, and keeps the first posting date.
