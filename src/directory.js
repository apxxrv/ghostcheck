let directoryData,
  directoryError,
  loadingDirectory = false;
let companyScope = "hiring",
  directoryBatch = "",
  directoryIndustry = "";
const publicDirectory =
  typeof location !== "undefined" && /^https?:$/.test(location.protocol);
const number = (n) => n.toLocaleString("en-US");

async function loadDirectory() {
  if (loadingDirectory) return;
  loadingDirectory = true;
  try {
    const response = await fetch("/api/companies");
    if (!response.ok) throw Error("Directory unavailable");
    const data = await response.json();
    if (data.active !== data.companies.length)
      throw Error("Incomplete directory");
    directoryData = data;
  } catch {
    directoryError = true;
  } finally {
    loadingDirectory = false;
    if (mode === "Companies") render();
  }
}

function directoryTabs() {
  const choices = [
    ["hiring", "Hiring", directoryData?.hiring],
    ["active", "All", directoryData?.active],
  ];
  return `<div class="switches directory-tabs">${choices
    .map(
      ([key, label, total]) =>
        `<button data-act="directory:${key}" aria-pressed="${companyScope === key}">${label}${total == null ? "" : ` <span>${number(total)}</span>`}</button>`,
    )
    .join("")}</div>`;
}

function directoryView() {
  $(".hero h1").innerHTML = "YC <em>companies</em>";
  $(".hero p").textContent =
    "Every active YC company, and how recently the hiring ones posted.";
  $("#q").placeholder = "Search companies, industries or locations";
  const main = $("main");
  if (!directoryData) {
    main.innerHTML =
      directoryTabs() +
      (directoryError
        ? `<div class="empty"><h3>Couldn’t load the directory</h3>${button("directory:retry", "Try again")}</div>`
        : '<div class="empty" role="status">Loading active companies…</div>');
    if (!directoryError) loadDirectory();
    return;
  }
  const { companies: all, updated, logoPrefix } = directoryData;
  const tracked = new Set(companies.filter((c) => c.yc).map((c) => c.key));
  const batchOrder = { Winter: 1, Spring: 2, Summer: 3, Fall: 4 };
  const weight = (batch) => {
    const [season, year] = batch.split(" ");
    return Number(year) * 10 + batchOrder[season] || 0;
  };
  const batches = [...new Set(all.map((c) => c.batch))].sort(
    (a, b) => weight(b) - weight(a),
  );
  const industries = [...new Set(all.map((c) => c.industry))].sort();
  const words = query.split(/\s+/);
  const results = all.filter((c) => {
    if (companyScope === "hiring" && !c.hiring) return false;
    if (directoryBatch && directoryBatch !== c.batch) return false;
    if (directoryIndustry && directoryIndustry !== c.industry) return false;
    const value = [
      c.name,
      c.slug,
      c.description,
      c.industry,
      c.location,
      c.batch,
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) => value.includes(w));
  });
  results.sort(
    (a, b) =>
      Number(b.name.toLowerCase() === query) -
        Number(a.name.toLowerCase() === query) ||
      Number(tracked.has(b.slug)) - Number(tracked.has(a.slug)) ||
      weight(b.batch) - weight(a.batch) ||
      a.name.localeCompare(b.name),
  );
  const pages = Math.ceil(results.length / limit);
  page = Math.max(1, Math.min(page, pages));
  const filter = (id, label, icon, values, selected) =>
    select(id, label, icon, [["", label], ...values.map((v) => [v, v])], selected);
  function card(c) {
    const url =
      "https://www.ycombinator.com/companies/" + encodeURIComponent(c.slug);
    return `<article class="directory-card">
     <div class="job">${logo({ name: c.name, key: c.slug, logo: c.logo && logoPrefix + c.logo })}
       <div><h3>${tracked.has(c.slug) ? button("co:" + c.slug, esc(c.name), "company") : link(url, c.name)}</h3><span class="meta">${esc(c.batch)} · ${esc(c.industry)}</span></div></div>
     <p>${esc(c.description)}</p>
     <div class="tiny">${[c.location, c.team && (c.team === 1 ? "1 person" : number(c.team) + " people")].filter(Boolean).map(esc).join(" · ")}</div>
     <div class="under">${tracked.has(c.slug) ? readCell(c.slug) : c.hiring ? '<span class="hiring">Hiring on YC</span>' : link(url, "YC profile ↗")}
       ${tracked.has(c.slug) ? button("view:" + c.slug, "See jobs →", "link") : link(url + "/jobs", "Jobs on YC ↗")}</div></article>`;
  }
  const subset = results.slice((page - 1) * limit, page * limit);
  main.innerHTML = `<div class="line directory-tools">${directoryTabs()}<div class="directory-filters">
    ${filter("directory-batch", "All batches", "yc", batches, directoryBatch)}
    ${filter("directory-industry", "All industries", "layers", industries, directoryIndustry)}
  </div></div>
  ${results.length ? `<div class="grid">${subset.map(card).join("")}</div>` : `<div class="empty"><h3>No companies match</h3>${button("directory:clear", "Clear search and filters")}</div>`}
  ${pager(pages)}
  <footer><span>${number(results.length)} ${results.length === 1 ? "company" : "companies"} &nbsp; · &nbsp; YC directory, ${fmt(updated.slice(0, 10))}, via ${link("https://github.com/yc-oss/api", "YC-OSS")}</span></footer>`;
}
