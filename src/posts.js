const postKinds = {
  compare: "Compared",
  last: "Last post",
  count: "Open jobs",
  quiet: "Gone quiet",
  open: "Still up",
  hiring: "Posting now",
  pace: "Pace",
  repost: "Reposted",
  down: "Taken down",
};
const paceDays = 28;
const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
function spanOf(days) {
  if (days < 14) return plural(days, "day");
  if (days < 70) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30.4), "month");
  return (days % 365 > 30 ? "over " : "") + plural(Math.floor(days / 365), "year");
}

// Turns job ages and the opened/closed record into short, postable facts.
// Every line must follow from what we saw. A missing job is "taken down", never "filled".
// Takes [{c, jobs, gone, log}] and returns [{kind, c, head, mark, line, url, score}].
// "picked" is for companies the visitor chose: it drops the "is this striking enough"
// cutoffs so every company says something, and compares them when there are several.
function buildPosts(rows, picked = false) {
  const posts = [];
  const age = (j) => (j.approx ? j.ageLabel : spanOf(j.days));
  const quote = (j) => "“" + j.title.trim() + "”";
  const dated = (jobs) =>
    jobs
      .filter((j) => !j.generic && !j.past && j.days != null && j.days >= 0)
      .sort((a, b) => b.on.localeCompare(a.on));
  const latest = [],
    oldest = [];
  for (const { c, jobs, gone, log } of rows) {
    const add = (kind, head, mark, line, score, job) =>
      posts.push({ kind, c, head, mark, line, score, url: job?.url || c.yc });
    const open = dated(jobs),
      n = jobs.filter((j) => !j.generic && !j.past).length;
    if (!n && c.extended && !c.left)
      add(
        "quiet",
        `${c.name} is marked as hiring on YC, with no jobs listed.`,
        "no jobs listed",
        "We found an empty jobs page at the last check.",
        0,
      );
    if (picked && n >= 2) {
      const mark = plural(n, "job"),
        people = Number(c.team) || 0,
        mid = open[Math.floor((open.length - 1) / 2)];
      add(
        "count",
        `${c.name} has ${mark} open right now.`,
        mark,
        people && n > people
          ? `That’s more open jobs than people. YC lists a team of ${people}.`
          : people >= n * 2
            ? `That’s one for every ${Math.round(people / n)} people on the team.`
            : people
              ? `YC lists a team of ${people}.`
              : "We don’t have a team size to compare it with.",
        n,
      );
      if (open.length >= 3 && open.length * 2 >= n && mid.days >= 60 && age(mid) !== age(open[0]))
        add(
          "open",
          `The typical open job at ${c.name} was posted ${age(mid)} ago.`,
          age(mid) + " ago",
          `The oldest is ${quote(open.at(-1))}, from ${age(open.at(-1))} ago.`,
          mid.days,
          open.at(-1),
        );
    }
    if (open.length) {
      const first = open[0],
        old = open.at(-1);
      oldest.push({ c, job: old });
      const closed = dated(gone)[0];
      // A newer job that already came down still counts as recent activity.
      const newer = closed && closed.on > first.on ? closed : null;
      const wait = newer
        ? Math.round((Date.parse(c.checked) - Date.parse(newer.on)) / day)
        : first.days;
      latest.push({ c, wait, span: newer ? spanOf(wait) : age(first) });
      const single = n === 1 && first.days >= 180 && !newer;
      const span = newer ? spanOf(wait) : age(first);
      const week = open.filter((j) => j.days <= 7),
        month = open.filter((j) => j.days < 30);
      const fresh = week.length >= 2 ? week : month.length >= 3 ? month : null;
      if (picked && wait < 14 && !fresh)
        add(
          "last",
          `${c.name} posted a job ${wait ? span + " ago" : "today"}.`,
          wait ? span + " ago" : "today",
          newer ? "It’s already gone." : `It’s for ${quote(first)}.`,
          wait,
          first,
        );
      if (wait >= (picked ? 14 : 42) && !single) {
        add(
          wait < 42 ? "last" : "quiet",
          `It’s been ${span} since ${c.name} posted a new job.`,
          span,
          newer
            ? `That one is already gone. ${plural(n, "older job")} still up.`
            : n === 1
              ? `Its only open job is ${quote(first)}.`
              : `It still has ${n} open. The newest is ${quote(first)}.`,
          wait,
          first,
        );
      }
      if (single || (n > 1 && old.days >= (picked ? 60 : 365) && old.days - first.days >= (picked ? 14 : 180)))
        add(
          "open",
          `${c.name} posted its ${quote(old)} job ${age(old)} ago.`,
          age(old) + " ago",
          old.reposted ? "It came down, then went up again as a new listing." : "It’s still up.",
          old.days,
          old,
        );
      if (fresh) {
        const mark = plural(fresh.length, "job");
        add(
          "hiring",
          `${c.name} posted ${mark} in the last ${fresh === week ? "week" : "month"}.`,
          mark,
          fresh.length === n
            ? "That’s every job it has open."
            : `${n} open right now. The newest is ${quote(first)}.`,
          fresh.length * (fresh === week ? 4 : 1),
          first,
        );
      }
    }
    if (!log) continue;
    const since = (d) => Math.round((Date.parse(c.checked) - Date.parse(d)) / day);
    const role = (e) => (e.title.trim() + "|" + e.where).toLowerCase();
    const again = log.opens.filter((o) =>
      log.closes.some((x) => role(x) === role(o) && x.key !== o.key && x.day <= o.day),
    );
    if (again.length) {
      const top = again.at(-1),
        times = again.filter((o) => role(o) === role(top)).length;
      const mark = times === 1 ? "posted it again" : `reposted it ${times} times`;
      add(
        "repost",
        `${c.name} took down its ${quote(top)} job, then ${mark}.`,
        mark,
        "Same title, same location, new listing.",
        times * 100 - since(top.day),
      );
    }
    const down = log.closes.filter(
      (x) => since(x.day) <= 7 && !again.some((o) => role(o) === role(x)),
    );
    if (down.length >= 2) {
      const mark = plural(down.length, "job");
      add(
        "down",
        `${c.name} took down ${mark} in the last week.`,
        mark,
        down.slice(0, 2).map(quote).join(", ") +
          (down.length > 2 ? ` and ${down.length - 2} more.` : "."),
        down.length,
      );
    }
    const window = since(log.since);
    if (window >= paceDays && log.opens.length >= 4) {
      const every = Math.max(1, Math.round(window / log.opens.length));
      const mark = every === 1 ? "every day" : `every ${every} days`;
      const ages = log.closes
        .map((x) => x.age)
        .filter((x) => x != null)
        .sort((a, b) => a - b);
      const at = (q) => spanOf(ages[Math.round((ages.length - 1) * q)]);
      add(
        "pace",
        `On average, ${c.name} opens a new job ${mark}.`,
        mark,
        ages.length < 5
          ? `${log.opens.length} new jobs in ${spanOf(window)}.`
          : at(0.25) === at(0.75)
            ? `Jobs usually come down after about ${at(0.5)}.`
            : `Jobs usually come down after ${at(0.25)} to ${at(0.75)}.`,
        log.opens.length,
      );
    }
  }
  const order = ["pace", "repost", "quiet", "last", "hiring", "open", "down", "count"];
  if (picked) {
    const feed = rows.flatMap(({ c }) =>
      posts
        .filter((p) => p.c === c)
        .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)),
    );
    if (latest.length >= 2)
      feed.unshift({
        kind: "compare",
        head: "Time since each company last posted a new job",
        mark: "last posted a new job",
        line: latest
          .sort((a, b) => a.wait - b.wait)
          .slice(0, 6)
          .map((r, i) => `${i + 1}. ${r.c.name}: ${r.span}`)
          .join("\n"),
      });
    return feed;
  }
  const kinds = order.map((k) =>
    posts.filter((p) => p.kind === k).sort((a, b) => b.score - a.score),
  );
  // Take turns between kinds so the feed doesn't open with twenty of the same line.
  const feed = [];
  for (let i = 0; kinds.some((k) => i < k.length); i++)
    for (const k of kinds) if (k[i]) feed.push(k[i]);
  const stale = latest.filter((r) => r.wait >= 180).length;
  if (stale && latest.length >= 20) {
    const mark = `${stale} of ${latest.length}`;
    feed.unshift({
      kind: "quiet",
      head: `${mark} hiring YC companies we checked haven’t posted a new job in 6 months.`,
      mark,
      line: `${latest.filter((r) => r.wait <= 31).length} posted one in the last month.`,
    });
  }
  const top = oldest.sort((a, b) => b.job.days - a.job.days).slice(0, 5);
  if (top.length === 5 && top[4].job.days >= 365)
    feed.unshift({
      kind: "open",
      head: "The oldest job posts still up at YC startups",
      mark: "still up",
      line: top.map((r, i) => `${i + 1}. ${r.c.name}: ${age(r.job)}`).join("\n"),
    });
  return feed;
}
