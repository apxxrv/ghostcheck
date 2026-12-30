export const jobsUrl = (slug) =>
  "https://www.ycombinator.com/companies/" + slug + "/jobs";

export function parseJobs(text, url) {
  const page = text.match(/data-page="([^"]+)"/)?.[1];
  if (!page) throw Error("No jobs page");
  const { jobPostings } = JSON.parse(
    page
      .replaceAll("&quot;", '"')
      .replaceAll("&#39;", "'")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&"),
  ).props;
  if (!Array.isArray(jobPostings)) throw Error("Missing postings");
  return jobPostings.map((j) => {
    const href = new URL(j.url, url).href;
    if (!j.title || !href.startsWith(url + "/"))
      throw Error("Unexpected listing");
    return {
      title: j.title,
      where: j.location || "",
      url: href,
      salary: j.salaryRange || undefined,
      type: j.type,
      role: j.prettyRole,
      experience: j.minExperience,
      visa: j.visa,
      equity: j.equityRange || undefined,
      skills: j.skills?.length ? j.skills : undefined,
      ageLabel: j.createdAt,
    };
  });
}

// Pace requests even when the upstream server responds instantly.
export async function checkBoards(
  companies,
  receive,
  { pace = 3150, deadline = Infinity, fetcher = fetch } = {},
) {
  const queue = [...companies];
  let next = 0,
    stopped = false;
  async function worker() {
    while (queue.length && !stopped) {
      const c = queue.shift(),
        url = jobsUrl(c.slug);
      const start = Math.max(Date.now(), next);
      if (start + 9000 > deadline) return;
      next = start + pace;
      await new Promise((resolve) => setTimeout(resolve, start - Date.now()));
      if (stopped) return;
      let result;
      try {
        const response = await fetcher(url, {
          signal: AbortSignal.timeout(8500),
          redirect: "error",
        });
        if (response.status === 429 || response.status === 403) stopped = true;
        if (!response.ok) throw Error("HTTP " + response.status);
        result = { jobs: parseJobs(await response.text(), url) };
      } catch (error) {
        result = { error: error.message.slice(0, 60) };
      }
      await receive(c, result);
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return { stopped };
}
