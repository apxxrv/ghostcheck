# Techniques

Tools and techniques used here, with a measured result where there is one. Add a line in the same change that adds one.

- **GitHub Actions, tests on every pull request:** runs the interface, crawler and history tests, then builds and validates the Worker.
- **GitHub Actions, daily live data check:** runs outside Vercel, so it still reports if Vercel's scheduled jobs stop. It fails when under 90% of about 1,440 hiring companies had a good check today or yesterday.
