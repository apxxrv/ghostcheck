// Decides if the live data is still fresh: at least 90% of hiring companies, and 90% of the
// original boards, need a good check today or yesterday, and the permanent record must keep up. Returns the counts and any problems.
const share = 0.9;

export function freshness(tracking, board, original, today, ledger) {
  const cutoff = new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10);
  const expected = tracking.companies.filter((c) => !original.has(c.slug));
  const fresh = expected.filter((c) => tracking.records[c.id]?.checked >= cutoff).length;
  const failing = new Set(board?.failures).size;
  const problems = [];
  if (!expected.length || fresh < expected.length * share)
    problems.push(`Only ${fresh} of ${expected.length} hiring companies were checked since ${cutoff}.`);
  if (!board?.insights) problems.push("The home page is showing the bundled sample, not live data.");
  else if (board.day < cutoff) problems.push(`The original boards were last checked on ${board.day}.`);
  else if (failing > original.size * (1 - share))
    problems.push(`${failing} of the ${original.size} original companies have a failing board.`);
  if (!ledger) problems.push("The permanent record could not be read.");
  else if (!(ledger.day >= cutoff)) problems.push(`The permanent record was last updated on ${ledger.day}.`);
  return { fresh, expected: expected.length, problems };
}

export function boardFrom(page) {
  const json = page.match(/\)\((\{"insights".*\})\);\s*<\/script>/s)?.[1];
  return json ? JSON.parse(json) : null;
}
