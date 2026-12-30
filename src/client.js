function client(report) {
  const other = dataset(),
    f = fall(),
    $ = (sel) => document.querySelector(sel),
    esc = (v) =>
      String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`),
    day = 86400000,
    fmt = (s) =>
      s
        ? new Date(s + "T12:00Z").toLocaleDateString("en-US", {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "Unknown";
  let mode = report?.openInsights ? "Insights" :
    typeof location !== "undefined" && location.pathname === "/companies" ? "Companies" :
    typeof location !== "undefined" && location.pathname === "/rankings" ? "Rankings" : "Jobs",
    batch = report?.insights ? "" : "F26",
    company = "",
    activity = "",
    sort = "Newest first",
    page = 1,
    query = "",
    limit = 21,
    toastTimer,
    companies,
    jobs,
    allJobs;
  const dialog = $("dialog"),
    msg = (s) => {
      clearTimeout(toastTimer);
      $(".toast").textContent = s;
      toastTimer = setTimeout(() => ($(".toast").textContent = ""), 3000);
    };
  const I = (k, n = 18) =>
    `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
      {
        Rankings: '<path d="M3 20h18M5 16v-5h3v5m3 0V4h3v12m3 0V8h3v8"/>',
        layers:
          '<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
        pin: '<path d="M20 10q0 5-8 12-8-7-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
        globe:
          '<circle cx="12" cy="12" r="10"/><ellipse cx="12" cy="12" rx="4" ry="10"/><path d="M2 12h20"/>',
        cash: '<rect x="2" y="5" width="20" height="14" rx="2"/><circle cx="12" cy="12" r="3"/>',
        chart: '<path d="M3 21V12m6 9V4m6 17V8m6 13V2"/>',
        out: '<path d="M5 19 19 5M6 5h13v13"/>',
        pulse: '<path d="M2 12h5l3-9 4 18 3-9h5"/>',
        file: '<path d="M14 2H5v20h14V7zm0 0v6h5M8 12h8m-8 4h6"/>',
        sliders:
          '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
        Jobs: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5q0-2 2-2h4q2 0 2 2v2M3 12q9 3 18 0M12 12v3"/>',
        Companies:
          '<rect x="4" y="3" width="12" height="18" rx="1.5"/><path d="M16 9h4v12h-4M8 7h1m3 0h.5M8 11h1m3 0h.5M8 15h1m3 0h.5M10 21v-3"/>',
        help: '<circle cx="12" cy="12" r="9.3"/><path d="M9.3 9a2.8 2.8 0 1 1 4.2 2.4q-1.5.8-1.5 2.3m0 3h.01"/>',
        search: '<circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5 5"/>',
        down: '<path d="m6 9 6 6 6-6"/>',
        sort: '<path d="M8 20V4m-4 4 4-4 4 4m4-4v16m4-4-4 4-4-4"/>',
        time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        close: '<path d="m6 6 12 12M18 6 6 18"/>',
        check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
        ghost:
          '<path d="M4 20V10a8 8 0 0 1 16 0v10l-4-3-4 3-4-3z"/><path d="M9 10v1m6-1v1"/>',
        reload: '<path d="M20 10a8.5 8.5 0 1 0 0 5m0-11v6h-6"/>',
      }[k] || ""
    }</svg>`;
  const ghost = (size = 34) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true"><path d="M3.5 18C3.5 8.9 9 3 18 3s14.5 6.2 14.5 15v10c0 4-2.4 5-5.5 3l-2.7-2c-1.6-1.2-2.2 3.8-6.3 3.8s-4.9-4.9-6.4-3.8L9 31c-3.5 2.2-5.5 1-5.5-3z" fill="#c5afff" stroke="#211638" stroke-width="2.2"/><path stroke="#110f19" stroke-linecap="round" stroke-width="3.5" d="M13 14.7v4.4m9.5-4.4v4.4"/></svg>`;

  const marks = __MARKS__,
    catalog = __CATALOG__;
  // The letter shows until the logo loads, and stays if it never does.
  function logo(c) {
    const src = marks[c.key] || c.logo;
    return `<span class="logo">${esc(c.name[0])}${src ? `<img src="${esc(src)}" alt="" loading="lazy" ${marks[c.key] ? "" : 'referrerpolicy="no-referrer"'}>` : ""}</span>`;
  }
  const tagline = (c) => esc(catalog.taglines[c.key] || c.description || c.industry || "");
  const tabs = [
    "All",
    "Engineering",
    "Design",
    "Recruiting",
    "Science",
    "Product",
    "Operations",
    "Sales",
    "Marketing",
    "Legal",
    "Finance",
  ];
  function categories(j) {
    const t = j.title;
    const matches = [
      /engineer|technical staff|developer|infra god|head of (hardware|sensing|ml)|robotics/i,
      /designer|design\b/i,
      /recruit/i,
      /research|scientist|biosignal|expert/i,
      /product/i,
      /operation|chief|manufacturing|project|broker|field engineer/i,
      /business development|bdr|account executive|customer|partnership|gtm|broker/i,
      /growth|marketer|videographer|creator|gtm/i,
      /legal|counsel/i,
      /financ/i,
    ];
    return tabs.filter((k, i) => i && (j.role===k || matches[i - 1].test(t)));
  }
  function metadata(j) {
    let [pay, exp, equity, visa] = catalog.roles[j.id] || [];
    pay = j.salary || pay;
    exp = /new grads ok/i.test(j.experience) ? "New grads OK" : j.experience || exp;
    equity = j.equity || equity;
    visa = j.visa || visa;
    let type =
      j.type ||
      (/\bintern(ship)?\b/i.test(j.title)
        ? "Internship"
        : /part.time/i.test(j.title)
          ? "Part-time"
          : (j.id.startsWith("f") && j.id !== "f9") || j.co === "crustdata"
            ? "Full-time"
            : "");
    const skills = j.skills || catalog.skills[j.id] || [];
    const description =
      j.summary ||
      (j.id.startsWith("f")
        ? catalog.descriptions[+j.id.slice(1)]
        : catalog.comparison[j.ref]) ||
      "";
    return { type, pay, exp, equity, visa, skills, description };
  }
  function posted(j) {
    if (j.days == null || j.days < 0) return "Posting date unknown";
    if (j.reposted) return "First posted " + since(j) + " ago, then reposted";
    if (j.approx) return "Posted " + since(j) + " ago";
    if (j.days === 0) return "Posted on " + fmt(j.checked);
    return "Posted " + ageLabel(j.days) + " ago";
  }
  // Time since a job was posted. Keeps YC's own words when the age is rough.
  const since = (j) => (j.approx ? esc(j.ageLabel) : ageLabel(j.days));
  // After a week without a good check we no longer know, so an old "Active" can't linger.
  const unchecked = "Not checked recently";
  const lapsed = (checked) => !!report?.today && !!checked && elapsed(checked, report.today) > 7;
  // One read per company from the days since its newest open job.
  // Changing the 31 or 180 day cutoffs changes every label on the site.
  function companyRead(key) {
    if (reads.has(key)) return reads.get(key);
    const old = lapsed(co(key)?.checked) || (list(key).length && !list(key).some((j) => !lapsed(j.checked)));
    const open = old ? [] : list(key).filter((j) => !j.generic && !j.past && !lapsed(j.checked));
    const newest = open
      .filter((j) => j.days != null && j.days >= 0)
      .sort((a, b) => b.on.localeCompare(a.on))[0];
    const [word, tone, icon] = old
      ? [unchecked, "muted", "time"]
      : !newest
      ? [open.length ? "No dates" : "No open jobs", "muted", "file"]
      : newest.days <= 31
        ? ["Active", "green", "pulse"]
        : newest.days < 180
          ? ["Unclear", "amber", "time"]
          : ["Stale", "red", "ghost"];
    const age = newest ? (newest.days === 0 ? "today" : since(newest)) : "";
    const read = {
      word,
      tone,
      icon,
      age,
      why: old
        ? "We haven’t been able to check this company in over a week."
        : newest
        ? `Its newest open job was ${newest.reposted ? "first " : ""}posted ${age}${newest.days === 0 ? "" : " ago"}${newest.reposted ? ", then reposted" : ""}.`
        : open.length
          ? "None of its open jobs has a posting date."
          : "We found no open jobs at the last check.",
    };
    reads.set(key, read);
    return read;
  }
  function readCell(key) {
    const r = companyRead(key);
    return `<div class="pulse ${r.tone}"><span title="${r.why}">${I(r.icon, 15)}${r.word}${r.age ? " · " + r.age : ""}</span></div>`;
  }
  const factList = (items) =>
    `<div class="facts">${items.filter(Boolean).map((s) => `<span>${esc(s)}</span>`).join("")}</div>`;
  const people = (c) => (c.team ? c.team.toLocaleString("en-US") + (c.team === 1 ? " person" : " people") : "");
  function jobrow(j) {
    const c = co(j.co),
      { type, pay } = metadata(j);
    const ageClass = j.days >= 180 ? "long" : j.days >= 90 ? "aging" : "regular";
    return `<div class="row" data-row="job:${esc(j.id)}">
 <div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta" title="${tagline(c)}">${tagline(c)}</div></div></div>
 ${button("job:" + j.id, esc(j.title.replace(" — Full-time", "")), "title")}
 ${factList([j.generic ? "Open application" : type, j.where, pay])}
 <div class="under"><span class="posted ${ageClass}">${I("time", 15)}${posted(j)}</span>${j.past ? '<div class="pulse muted"><span>Season ended</span></div>' : readCell(j.co)}</div></div>`;
  }
  function corow(c) {
    const n = list(c.key).length;
    return `<div class="row" data-row="co:${esc(c.key)}"><div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta">YC ${c.batch}</div></div></div>
 <div class="coDesc">${tagline(c)}</div>
 ${factList([n + (n === 1 ? " open job" : " open jobs"), people(c)])}
 <div class="under">${readCell(c.key)}${button("view:" + c.key, "View jobs →", "link")}</div></div>`;
  }
  const types = [
    ["", "Any type"],
    ["Full-time", "Full-time"],
    ["Part-time", "Part-time"],
    ["Internship", "Internship"],
    ["Contract", "Contract"],
  ];
  const locations = [
    ["", "Anywhere"],
    ["remote", "Remote options"],
    ["San Francisco", "San Francisco"],
    ["New York", "New York"],
    ["Toronto", "Toronto"],
    ["Boston", "Boston"],
    ["Austin", "Austin"],
    ["Munich", "Munich"],
    ["Paris", "Paris"],
    ["Bengaluru", "Bengaluru"],
  ];
  const levels = [
    ["", "Any experience"],
    ["grad", "New grads OK"],
    ["1", "Up to 1 year required"],
    ["3", "Up to 3 years required"],
  ];
  const visas = [
    ["", "Any visa policy"],
    ["Will sponsor", "Will sponsor"],
    ["US citizenship/visa not required", "US citizenship/visa not required"],
    ["US citizen/visa only", "US citizen/visa only"],
  ];
  let role = "All",
    typeFilter = "",
    experience = "",
    visaFilter = "",
    minimum = "";
  function matchesFilters(j) {
    const { type, pay, exp, visa } = metadata(j);
    const years = exp === "New grads OK" ? 0 : parseInt(exp);
    const salary = pay?.match(/^\$(\d+)K/);
    return (
      (role === "All" || categories(j).includes(role)) &&
      (!locationFilter ||
        j.where.toLowerCase().includes(locationFilter.toLowerCase())) &&
      (!typeFilter || typeFilter === type) &&
      (!experience ||
        (experience === "grad" ? years === 0 : years <= +experience)) &&
      (!visaFilter || visaFilter === visa) &&
      (!minimum || (salary && !pay.includes("CAD") && +salary[1] >= +minimum))
    );
  }
  function clearFilters() {
    company =
      ageFilter =
      locationFilter =
      typeFilter =
      experience =
      visaFilter =
      minimum =
        "";
    page = 1;
  }

  const link = (url, label) =>
    `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
  // Adds age fields to a job. An exact date wins over YC's rough age.
  // A rough age kept from before a repost has no YC wording, so it gets its own.
  // "approx" marks a rough age and "on" is the date used only for sorting.
  function describeAge(j) {
    const days = j.date
      ? Math.floor((Date.parse(j.checked) - Date.parse(j.date)) / day)
      : roughDays(j.ageLabel);
    const approx = days != null && (!j.date || j.basis === "rough");
    const label = j.basis === "rough" ? (days < 365 ? "about " : "") + spanOf(days) : j.ageLabel;
    const on = approx
      ? new Date(Date.parse(j.checked) - days * day).toISOString().slice(0, 10)
      : j.date;
    const past = /Summer 2026/.test(j.title) && j.checked > "2026-09-30";
    const generic = /pitch your own|general application|open application/i.test(
      j.title,
    );
    const level =
      days == null || days < 0
        ? "Undated"
        : days >= 90
          ? "90+ days"
          : days >= 30
            ? "30–89 days"
            : "Under 30 days";
    return { ...j, ageLabel: label, days, approx, on, level, past, generic };
  }
  function collect() {
    companies = [...f.companies, ...other.companies, ...expandedCompanies];
    if (report) for (const c of companies)
      if (!c.extended && report.seen[c.key]) c.checked = report.seen[c.key];
    allJobs = (report ? [...report.jobs, ...expandedJobs] : [...f.jobs, ...other.jobs]).map(describeAge);
    jobs = allJobs.filter((j) => !j.archived);
    reads.clear();
    companyByKey = new Map(companies.map((c) => [c.key, c]));
    rolesByCompany = new Map();
    for (const j of jobs) {
      if (!rolesByCompany.has(j.co)) rolesByCompany.set(j.co, []);
      rolesByCompany.get(j.co).push(j);
    }
  }
  let companyByKey, rolesByCompany;
  const reads = new Map(),
    co = (k) => companyByKey.get(k),
    list = (k) => rolesByCompany.get(k) || [],
    proof = (k) => other.evidence.filter((e) => e.co === k);

  const button = (act, label, cls = "act") =>
    `<button class="${cls}" data-act="${esc(act)}">${label}</button>`;
  const select = (name, label, icon, options, val) =>
    `<label class="select ${val && name !== "sort" ? "selected" : ""}">${icon === "yc" ? '<span class="yc">Y</span>' : I(icon, 16)}<span>${esc(options.find((x) => x[0] === val)?.[1] || label)}</span>${I("down", 15)}<select aria-label="${label}" id="${name}">${options.map(([v, n]) => `<option ${val === v ? "selected" : ""} value="${esc(v)}">${esc(n)}</option>`).join("")}</select></label>`;
  const batches = () =>
    select(
      "batch",
      "YC batch",
      "yc",
      [
        ["", "All batches"],
        ...[...new Set(companies.map(c=>c.batch))]
          .sort((a,b)=>Number(b.slice(-2))-Number(a.slice(-2)) || ["F","S","P","W"].indexOf(a[0])-["F","S","P","W"].indexOf(b[0]))
          .map(b=>[b,"YC "+b]),
      ],
      batch,
    );
  function setupCompanion() {
    const boo = $(".boo"), note = $("#boo-note"), container = $(".companion");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const tips = {
      Jobs: "Active means the company posted a job in the last 31 days. Stale means nothing new in 180 days or more.",
      Rankings: "The longer it’s been since a company posted, the higher it ranks. Open one to see its jobs.",
      Insights: "Pick one company or several. Copy a fact as text or save it as an image.",
      Companies: "These are the companies YC marks as hiring. Ones we’ve checked come first, with days since their last post."
    };
    const hide = () => {
      note.hidden = true;
      boo.setAttribute("aria-expanded","false");
    };
    boo.onclick = () => {
      if (!note.hidden) return hide();
      note.textContent = tips[mode];
      note.hidden = false;
      boo.setAttribute("aria-expanded","true");
    };
    document.addEventListener("click", e => { if (!container.contains(e.target)) hide(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") hide(); });
    const face = $(".face");
    document.addEventListener("pointermove", e => {
      if (reduced.matches || e.pointerType === "touch") return;
      const bounds = boo.getBoundingClientRect();
      const dx = (e.clientX - bounds.left - bounds.width / 2) / window.innerWidth;
      const dy = (e.clientY - bounds.top - bounds.height / 2) / window.innerHeight;
      face.style.transform = `translate(${dx * 29}%,${dy * 24}%)`;
    });
    new IntersectionObserver(([entry]) => {
      container.classList.toggle("docked", !entry.isIntersecting);
      hide();
    }).observe($(".hero"));
  }
  function init() {
    if (typeof window !== "undefined") setupCompanion();
    $("header").innerHTML =
      `<div class="wrap">${button("home", ghost() + "Will They Ghost You?", "brand")}<nav aria-label="Main"></nav><div class="utilities"><button class="info" title="How this works" aria-label="How this works" data-act="help">${I("help", 20)}</button></div></div>`;
    document.addEventListener(
      "error",
      (e) => {
        if (e.target.matches?.(".logo img")) e.target.remove();
      },
      true,
    );
    $(".search").insertAdjacentHTML("afterbegin", I("search", 21));
    $("#q").oninput = (e) => {
      query = e.target.value.trim().toLowerCase();
      page = 1;
      render();
    };
    document.onkeydown = (e) => {
      if (dialog.open) return;
      if (
        e.key === "/" &&
        document.activeElement !== $("#q") &&
        !e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        $("#q").focus();
      }
      if (e.key === "Escape" && document.activeElement === $("#q")) {
        $("#q").value = "";
        query = "";
        page = 1;
        render();
        $("#q").blur();
      }
    };
    render();
    if(publicDirectory && report?.insights) loadCoverage();
  }

  const intel = {
    "helios-intelligence": [
      "Other roles filled",
      "Employer report",
      "Helios marks Brand Designer and Founding Growth Strategist as filled. Its own careers page also lists both current YC roles. Fill dates are unavailable.",
      "https://www.heliosinc.ai/careers",
      "filled",
    ],
    "kairox-systems": [
      "7-day reply pledge",
      "Company policy",
      "Kairox says the founders manually review applications and aim to reply within one week. Its own careers page only showed internships at our check. Confirm that this full-time opening is current.",
      "https://www.kairoxsys.com/careers",
      "promise",
    ],
    horizontal: [
      "Similar role listed",
      "Careers page",
      "The company lists forward deployed and core platform engineering roles in Munich or San Francisco. The titles differ slightly from YC.",
      "https://horizontal-tech.com/careers",
      "employer",
    ],
    preload: [
      "Hiring announced",
      "Founder post",
      "Preload invited applications across engineering, hardware, field operations and the 2027 internship program. Its own careers page directs applicants back to YC.",
      "https://www.ycombinator.com/companies/preload",
      "employer",
    ],
    reason: [
      "Paid trial",
      "Company policy",
      "Reason describes a paid on-site trial in San Francisco for full-time hires, including travel and lodging. The company does not give an application reply time here.",
      "https://reason.bot/careers",
      "process",
    ],
    "epsilab-com": [
      "Hiring announced",
      "Founder post",
      "Epsilab invites applicants to contact the founders directly in its YC announcement. The post does not confirm which roles are still interviewing.",
      "https://www.ycombinator.com/companies/epsilab-com",
      "employer",
    ],
    covera: [
      "1-week decision",
      "Role description",
      "Covera says it makes a decision within a week. This is a stated decision timeline, separate from time to first reply.",
      "https://www.ycombinator.com/companies/covera/jobs/Lubn84g-founding-business-development-representative-us",
      "process",
    ],
    verdun: [
      "Different openings",
      "Careers page",
      "Verdun’s careers page showed senior machine learning and computer vision positions. Verify the exact YC role before doing project work.",
      "https://verdun.ai/careers",
      "context",
    ],
    gatherhq: [
      "Company board",
      "Careers page",
      "Gather links to its Ashby board. Use the company profile to check that board for current roles.",
      "https://www.gatherhq.com/jobs",
      "context",
    ],
  };
  const elapsed = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / day);
  function help() {
    show(
      "How this works",
      `<p>We check YC job pages every day and look at one thing: how long it’s been since a company posted a job.</p>
 <div class="legend"><div class="pulse green"><span>${I("pulse", 15)}Active</span></div><p>Posted a job in the last 31 days.</p>
 <div class="pulse amber"><span>${I("time", 15)}Unclear</span></div><p>Newest open job is 32 to 179 days old.</p>
 <div class="pulse red"><span>${I("ghost", 15)}Stale</span></div><p>Nothing new in 180 days or more.</p></div>
 <p>If a company takes a job down and posts it again within a month, we count from the first post. If we can’t check a company for over a week, we say so and drop its label.</p>
 <h3>What this can’t tell you</h3><p>Posting often doesn’t prove a company replies, and an old post can still be open. When a job comes down, it may be filled, paused or dropped. We can’t see which.</p>
 <h3>Where the dates come from</h3><p>YC often gives a rough age, like “3 months”, so those days are approximate and marked with ~. Exact dates come from company job boards and public sources linked on each job.</p>`,
    );
  }

  function filterPanel() {
    const cs = companies
      .filter((c) => !batch || c.batch === batch)
      .sort((a, b) => a.name.localeCompare(b.name));
    const field = (k, label, values, value) =>
      `<label>${label}<select name="${k}">${values.map(([id, name]) => `<option value="${esc(id)}"${value === id ? " selected" : ""}>${esc(name)}</option>`).join("")}</select></label>`;
    show(
      "Filter jobs",
      `<form class="fields filtergrid">
 ${field("company", "Company", [["", "All companies"], ...cs.map((c) => [c.key, c.name])], company)}
 ${field("location", "Location", locations, locationFilter)}
 ${field("type", "Job type", types, typeFilter)}
 ${field("experience", "Experience", levels, experience)}
 ${field("minimum", "Minimum base pay", [["", "Any salary"], ...["80", "100", "125", "150", "175", "200"].map((n) => [n, "$" + n + "K and up"])], minimum)}
 ${field("visa", "Visa policy", visas, visaFilter)}
 ${field("age", "When was it posted?", ages, ageFilter)}
 <p class="tiny">Pay uses the lower end of annual dollar ranges, excluding CAD. Filters skip unconfirmed fields.</p><div class="line"><button type="button" class="link" data-act="resetfilters">Reset filters</button><button type="submit" class="act dark">Show results</button></div></form>`,
    );
    const form = dialog.querySelector("form");
    form.onsubmit = (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      company = data.company;
      ageFilter = data.age;
      locationFilter = data.location;
      experience = data.experience;
      typeFilter = data.type;
      visaFilter = data.visa;
      minimum = data.minimum;
      page = 1;
      dialog.close();
      render();
    };
  }

  const ages = [
    ["", "Any time"],
    ["recent", "In the last 30 days"],
    ["mid", "30–89 days ago"],
    ["older", "90+ days ago"],
    ["oldest", "180+ days ago"],
    ["unknown", "Unknown date"],
  ];
  const activities = [
    ["", "Any activity"],
    ["Active", "Active companies"],
    ["Unclear", "Unclear"],
    ["Stale", "Stale"],
  ];
  let ageFilter = "",
    locationFilter = "";

  let rankBy = "latest",
    rankOrder = "high";
  function ageSummary(c) {
    const old = companyRead(c.key).word === unchecked;
    const open = old ? [] : list(c.key).filter((j) => !j.generic && !j.past && !lapsed(j.checked));
    const dated = open
      .filter((j) => Number.isFinite(j.days) && j.days >= 0)
      .sort((a, b) => a.days - b.days);
    if (rankBy === "latest") dated.sort((a,b) => b.on.localeCompare(a.on));
    const n = dated.length,
      mid = Math.floor(n / 2);
    const median = n
      ? (dated[mid].days + dated[Math.floor((n - 1) / 2)].days) / 2
      : null;
    return {
      c,
      open,
      dated,
      n,
      median,
      rough: rankBy === "latest" ? !!dated[0]?.approx : n > 0 && (dated[mid].approx || dated[Math.floor((n - 1) / 2)].approx),
      eligible: rankBy === "latest" ? n > 0 : n >= 2 && n * 2 >= open.length,
      score: rankBy === "latest"
        ? n ? elapsed(dated[0].on, report?.day && report.day > dated[0].checked ? report.day : dated[0].checked) : null
        : median,
    };
  }
  function rankCompanies(rows, high) {
    let rank = 0;
    return [...rows]
      .sort(
        (a, b) =>
          Number(b.eligible) - Number(a.eligible) ||
          (a.eligible ? (high ? b.score - a.score : a.score - b.score) : 0) ||
          b.n - a.n ||
          a.c.name.localeCompare(b.c.name),
      )
      .map((row, i, all) => {
        if (!i || row.score !== all[i - 1].score) rank = i + 1;
        return { ...row, rank: row.eligible ? rank : null };
      });
  }
  const ageLabel = (x) => {
    const n = Math.round(x);
    return n.toLocaleString("en-US") + (n === 1 ? " day" : " days");
  };
  function rankHow() {
    show(
      "How rankings work",
      `<h3>Days since last post</h3><p>We take each company’s newest open job. Active means it was posted in the last 31 days. Unclear means 32 to 179 days. Stale means 180 days or more. We may miss newer posts that came down before we saw them.</p>
    <h3>Typical job age</h3><p>We sort a company’s open jobs by age and take the middle one, so a single old post doesn’t skew it. A company needs dates for at least two jobs and half its list.</p>
    <h3>Dates</h3><p>YC often gives a rough age, such as “3 months”. We turn those into days and mark them with ~. Expired summer jobs and general applications don’t count. Companies with the same number share a rank.</p>`,
    );
  }
  function postingSummary(r) {
    const old = r.dated.filter((j) => j.days >= 180).length;
    return old
      ? `${old} of ${r.open.length} posted 180+ days ago`
      : "None older than 180 days";
  }
  function rankView() {
    const latest = rankBy === "latest",
      high = rankOrder === "high";
    $("#q").placeholder = "Search companies";
    $(".hero h1").innerHTML = "Company rankings";
    $(".hero p").textContent = "Who’s still posting jobs, and who stopped.";
    const pool = companies.map(ageSummary);
    const matches = ({ c }) =>
      query
        .split(/\s+/)
        .every((w) => [c.name, c.key, c.batch].join(" ").toLowerCase().includes(w));
    const batchRows = pool.filter((r) => !batch || r.c.batch === batch);
    const rows = rankCompanies(batchRows, high).filter(matches);
    const ranked = batchRows.filter((x) => x.eligible);
    const otherMatches = batch && pool.some((x) => x.c.batch !== batch && matches(x));
    const metric = (r) => (r.rough ? "~" : "") + ageLabel(r.score);
    const openCount = (r) => r.open.length + (r.open.length === 1 ? " open job" : " open jobs");
    const panel = (desc) => {
      const top = rankCompanies(batchRows, desc)
        .filter((r) => r.eligible)
        .slice(0, 3);
      const title = latest
        ? desc ? "Longest since a job post" : "Most recent job posts"
        : desc ? "Oldest job posts" : "Newest job posts";
      return `<section class="podium ${desc ? "older" : "fresh"}"><h3>${I(desc ? "ghost" : "pulse", 21)}${title}</h3>
      ${top.map((r) => `<button class="podiumrow" data-act="co:${esc(r.c.key)}"><span class="pos">${r.rank}</span>${logo(r.c)}<span class="rname">${esc(r.c.name)}<small>${openCount(r)}</small></span><b>${metric(r)}</b></button>`).join("")}</section>`;
    };
    const words = batchRows.map((r) => companyRead(r.c.key));
    const totals = ["Active", "Unclear", "Stale"]
      .map((w) => {
        const hits = words.filter((x) => x.word === w);
        return hits.length ? `<span class="read ${hits[0].tone}"><b>${hits.length}</b> ${w.toLowerCase()}</span>` : "";
      })
      .join("");
    const toggle = (act, key, label, pressed) =>
      `<button data-act="${act}:${key}" aria-pressed="${pressed}">${label}</button>`;
    const dual = !query && new Set(ranked.map((r) => r.score)).size >= 6;
    const max = Math.max(1, ...ranked.map((x) => x.score));
    const line = (r) => {
      const c = r.c,
        read = companyRead(c.key);
      return `<button class="rankline" data-act="co:${esc(c.key)}" data-position="${r.rank || "unranked"}">
      <span class="pos">${r.rank || "—"}</span>${logo(c)}
      <span class="rname">${esc(c.name)}<small>${latest && r.n ? esc(r.dated[0].title) : openCount(r)}</small></span>
      <span class="rankstat">${latest ? openCount(r) : r.n ? postingSummary(r) : ""}</span>
      <span class="rankmeter">${r.eligible ? `<i style="width:${Math.max(1, (r.score / max) * 100)}%"></i>` : ""}</span>
      <b>${r.eligible ? metric(r) : read.word === unchecked ? unchecked : r.open.length ? "No dates" : "No open jobs"}${r.eligible ? `<small class="read ${read.tone}">${read.word}</small>` : ""}</b>${I("down", 16)}</button>`;
    };
    const expand = otherMatches ? button("expand", "Show matches across all batches →", "link") : "";
    $("main").innerHTML = `<section class="rankings">
    <div class="line rankbar"><div class="switches">${toggle("rankby", "latest", "Days since last post", latest)}${toggle("rankby", "age", "Typical job age", !latest)}</div><div class="flex">${button("rankhow", I("help", 16) + "How it works", "link")}${batches()}</div></div>
    ${dual ? `<div class="podiums">${panel(true)}${panel(false)}</div>` : ""}
    ${
      rows.length
        ? `<div class="line rankheader"><div><h2>${query ? "Matching companies" : "All companies"}</h2><p class="totals" aria-live="polite">${totals}</p></div>
    <div class="switches">${toggle("rankorder", "high", "Oldest first", high)}${toggle("rankorder", "low", "Newest first", !high)}</div></div>
    <div class="ranktable ${high ? "older" : "fresh"}">${rows.map(line).join("")}</div>
    ${query && expand ? `<p class="ranknote">${expand}</p>` : ""}`
        : `<div class="empty">${ghost(36)}<h3>No matching companies</h3><p>Try another name or batch.</p>${expand || button("clear", "Clear search")}</div>`
    }
    <footer><span>${trackingLabel()}</span></footer></section>`;
  }

  /* DIRECTORY */
  /* INSIGHTS */
  // The ring of logos around Boo. It mirrors the share of companies that have gone quiet, and those turn into ghosts.
  let wallDrawn = false;
  function drawWall() {
    if (wallDrawn || (publicDirectory && report?.insights && !coverageData && !coverageError)) return;
    const seen = (word) => companies.filter((c) => companyRead(c.key).word === word);
    const bySize = (rows) => rows.filter((c) => marks[c.key] || c.logo).sort((a, b) => (b.team || 0) - (a.team || 0));
    const stale = seen("Stale"),
      dated = stale.length + seen("Active").length + seen("Unclear").length;
    const quiet = bySize(stale).slice(0, Math.round((12 * stale.length) / (dated || 1))),
      active = bySize(seen("Active")).slice(0, 12 - quiet.length);
    if (quiet.length + active.length < 12) return;
    wallDrawn = true;
    let turned = 0;
    $(".wall ul").innerHTML = Array.from({ length: 12 }, (_, i) => {
      const gone = Math.floor(((i + 1) * quiet.length) / 12) > turned;
      const c = gone ? quiet[turned++] : active[i - turned];
      const { age } = companyRead(c.key);
      const when = age === "today" ? "posted today" : `last posted ${age} ago`;
      return `<li style="--i:${i}"><button class="tile${gone ? " quiet" : ""}" data-act="co:${esc(c.key)}" aria-label="${esc(c.name)}, ${when}"><span class="coin">${logo(c)}${gone ? '<svg class="spook" viewBox="0 0 32 32" aria-hidden="true"><path fill="#c7afff" d="M3 16a13 13 0 1 1 26 0v10q0 6-5 3l-4-3q-4 6-8 0l-4 3q-5 3-5-3Z"/><path d="M12 13v4m8-4v4" stroke="#211638" stroke-width="3.4" stroke-linecap="round"/></svg>' : ""}</span><span class="tip"><b>${esc(c.name)}</b>${when}</span></button></li>`;
    }).join("");
    $(".wall p").textContent = `${stale.length} of the ${dated} companies we checked haven’t posted a new job on YC in 6 months.`;
    const wall = $(".wall");
    wall.classList.add("in");
    setTimeout(() => wall.classList.add("turn"), 1000);
    // After the opening, pointing at a ghost turns it back into its logo without a wait.
    setTimeout(() => wall.classList.add("ready"), 3200);
  }
  // Slides the highlight from the last page's tab to the new one.
  let lastMode = mode;
  function slideTab(from) {
    const tab = $(".nav.active");
    if (!from || !tab || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const to = tab.getBoundingClientRect();
    tab.animate(
      [{ transform: `translateX(${from.left - to.left}px) scaleX(${from.width / to.width})` }, { transform: "none" }],
      { duration: 320, easing: "cubic-bezier(.3,1,.4,1)", pseudoElement: "::before" },
    );
  }

  function render() {
    collect();
    const live = typeof window !== "undefined";
    const from = live && mode !== lastMode && $(".nav.active")?.getBoundingClientRect();
    lastMode = mode;
    $(".hero").className = mode === "Jobs" ? "hero home" : "hero";
    if (live && mode === "Jobs") drawWall();
    $("nav").innerHTML = [
      "Jobs",
      ...(report?.insights ? ["Insights"] : []),
      "Companies",
      "Rankings",
    ]
      .map(
        (m) =>
          `<button data-act="go:${m}" class="nav ${mode === m ? "active" : ""}" ${mode === m ? 'aria-current="page"' : ""}>${I(m, 17)}${m}</button>`,
      )
      .join("");
    if (live) slideTab(from);
    if (mode === "Companies" && publicDirectory) return directoryView();
    if (mode === "Insights") return insightView();
    if (mode === "Rankings") return rankView();
    const cos = mode === "Companies",
      q = query.split(/\s+/);
    $("#q").placeholder = cos ? "Search companies" : "Search jobs, companies or locations";
    $(".hero h1").innerHTML = cos ? "YC companies" : "Who’s actually hiring?";
    $(".hero p").textContent = cos
      ? "See who’s hiring and how recently they posted."
      : "See if a YC startup is still posting jobs before you spend an hour applying.";
    const hits = (v) => q.every((w) => v.toLowerCase().includes(w));

    const tests = {
      "": () => true,
      recent: (j) => j.days != null && j.days >= 0 && j.days < 30,
      mid: (j) => j.days >= 30 && j.days < 90,
      older: (j) => j.days >= 90,
      oldest: (j) => j.days >= 180,
      unknown: (j) => j.days === null,
    };

    const pool = cos ? companies : jobs;
    const matched = pool.filter((x) => {
      if (cos)
        return hits(
          [x.name, x.key, x.batch, catalog.taglines[x.key],x.description].join(" "),
        );
      const c = co(x.co);
      return (
        (!company || company === x.co) &&
        (!activity || companyRead(x.co).word === activity) &&
        tests[ageFilter](x) &&
        matchesFilters(x) &&
        hits(
          [
            x.title,
            c.name,
            c.key,
            c.batch,
            x.where,
            x.url,
            catalog.taglines[x.co],c.description,
            ...metadata(x).skills,
          ].join(" "),
        )
      );
    });
    let rows = matched.filter(
      (x) => !batch || (cos ? x : co(x.co)).batch === batch,
    );
    const outside = matched.length - rows.length;
    const expand =
      outside > 0 && batch && (query || !rows.length)
        ? button(
            "expand",
            "Show " +
              outside +
              " more " +
              (cos ? "companies" : outside === 1 ? "job" : "jobs") +
              " across all batches →",
            "link",
          )
        : "";
    const dateSort = (a, b) =>
      !a.on
        ? b.on
          ? 1
          : 0
        : !b.on
          ? -1
          : sort === "Oldest first"
            ? b.days - a.days
            : a.days - b.days;
    rows.sort(cos ? (a, b) => list(b.key).length - list(a.key).length : dateSort);
    const max = Math.ceil(rows.length / limit);
    page = Math.max(1, Math.min(page, max));
    const active = [
      company && ["company", co(company)?.name],
      ageFilter && ["age", ages.find(([k]) => k === ageFilter)?.[1]],
      locationFilter && [
        "location",
        locationFilter === "remote" ? "Remote options" : locationFilter,
      ],
      experience && [
        "experience",
        levels.find((v) => v[0] === experience)?.[1],
      ],
      typeFilter && ["type", typeFilter],
      visaFilter && ["visa", visaFilter],
      minimum && ["minimum", "$" + minimum + "K+"],
    ].filter(Boolean);
    const controls = cos
      ? batches()
      : batches() +
        select("activity", "Company activity", "pulse", activities, activity) +
        button(
          "filters",
          I("sliders", 16) + `Filters${active.length ? ` (${active.length})` : ""}`,
          "act " + (active.length ? "selected" : ""),
        ) +
        select("sort", "Sort by", "sort", ["Newest first", "Oldest first"].map((r) => [r, r]), sort);

    const title = cos ? "Companies" : "Open jobs",
      filters = active.length || activity || query || role !== "All";
    const chips = cos
      ? ""
      : `<div class="chips" aria-label="Role categories">${tabs.map((r) => `<button data-act="role:${r}" aria-pressed="${r === role}">${r}</button>`).join("")}</div>`;
    const tags =
      active.length && !cos
        ? `<div class="tags">${active.map(([k, v]) => button("unset:" + k, esc(v) + I("close", 13), "tag")).join("")}${button("resetfilters", "Clear filters", "link")}</div>`
        : "";
    const pageRows = rows.slice((page - 1) * limit, page * limit);
    $("main").innerHTML =
      `<div class="line toolbar"><div class="flex"><h2>${title}</h2><span class="count" aria-live="polite">${rows.length.toLocaleString("en-US")}</span></div><div class="flex controls">${controls}</div></div>
 ${chips}${tags}${rows.length && expand ? '<div class="expand">' + expand + "</div>" : ""}
 ${rows.length ? `<div class="grid">${pageRows.map(cos ? corow : jobrow).join("")}</div>` : `<div class="empty"><img class="detective" alt="" src="data:image/webp;base64,__DETECTIVE__"><h3>No results here</h3><p>Try another search or fewer filters.</p>${expand || button(filters ? "clear" : "all", filters ? "Clear search and filters" : "See all batches")}</div>`}
 ${pager(max)}
 <footer><span>${trackingLabel()} &nbsp; · &nbsp; Not affiliated with Y Combinator</span>${button("help", I("help", 15) + "How this works", "link")}</footer>`;
  }
  const pager = (max) =>
    max > 1
      ? `<div class="pages"><button class="act" data-act="prev" ${page === 1 ? "disabled" : ""}>← Previous</button><span>Page ${page} of ${max}</span><button class="act" data-act="next" ${page === max ? "disabled" : ""}>Next →</button></div>`
      : "";
  function show(title, html) {
    dialog.innerHTML = `<article class="${title === "Job details" ? "wide" : ""}"><div class="line"><h2 id="panelTitle">${esc(title)}</h2><button class="close" data-act="close" aria-label="Close">${I("close", 22)}</button></div>${html}</article>`;
    if (!dialog.open) dialog.showModal();
    else
      document.querySelector("dialog .close")?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  // Hand-checked notes and hire reports. Most companies have none, so it can be empty.
  function evidenceHTML(c, j) {
    const note = intel[c.key];
    const reports = proof(c.key).sort(
      (a, b) =>
        Number(b.related === j?.ref && b.related !== undefined) -
        Number(a.related === j?.ref && a.related !== undefined),
    );
    if (!note && !reports.length) return "";
    return `<h3>What else we found</h3>${note ? `<p><b>${esc(note[0])}.</b> ${esc(note[2])} ${link(note[3], note[1] + " ↗")}</p>` : ""}${reports.map((e) => `<p>${link(e.url, e.title + " ↗")}<br>${esc(e.note)}</p>`).join("")}`;
  }
  // What to do about this job, from how old it is and whether the company still posts.
  function advice(j) {
    const { word } = companyRead(j.co);
    if (j.archived) return "This job is no longer listed.";
    if (word === unchecked) return "We haven’t been able to check this in over a week. See if it’s still listed before you apply.";
    if (j.past) return "The summer in the title has passed. Ask about the next one.";
    if (j.generic) return "This is an open invitation, with no specific job behind it.";
    if (j.days == null) return "We couldn’t find when this was posted. Ask if it’s still open before you apply.";
    if (word === "Stale") return "Nobody has posted here in a long time. Ask if it’s still open before you apply.";
    if (j.reposted) return "The company took this job down and posted it again. Ask if it’s really open before you apply.";
    if (j.days >= 180) return "The company still posts jobs, but this one is old. Ask if it’s still open.";
    if (j.days <= 31) return "This one is recent.";
    return "It’s been up for a while. A quick email first could save you time.";
  }
  const companyHead = (c) =>
    `<div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta">${["YC " + c.batch, people(c)].filter(Boolean).join(" · ")}</div></div></div>`;

  function detail(id) {
    const j = allJobs.find((j) => j.id === id);
    if (!j) return dialog.close();
    const c = co(j.co),
      source = j.basis ? "" : j.source || c.dates;
    const { pay, exp, equity, visa, type, skills, description } = metadata(j);
    const blocks = [
      ["pin", "Location", j.where],
      ["Jobs", "Type", type],
      ["cash", "Salary", pay],
      ["chart", "Equity", equity],
      ["layers", "Experience", exp],
      ["globe", "Visa", visa],
    ].filter(([, , value]) => value);
    const others = list(c.key).length - 1;
    show(
      "Job details",
      `<section class="profile">${companyHead(c)}
 <h3>${esc(j.title)}</h3>
 <div class="box verdict"><div class="line"><strong>${posted(j)}</strong>${j.past || j.archived ? "" : readCell(c.key)}</div><p>${advice(j)}</p></div>
 <div class="actions"><a target="_blank" rel="noopener noreferrer" class="act dark" href="${esc(j.url)}">${j.archived || j.past ? "View listing" : j.url.includes("ycombinator.com") ? "Apply on YC" : "View and apply"} ${I("out", 16)}</a>${others > 0 ? button("view:" + c.key, `${others} more at ${esc(c.name)}`) : ""}</div>
 ${blocks.length ? `<div class="specifics">${blocks.map(([icon, name, value]) => `<div><span>${I(icon, 16)}${name}</span><b>${esc(value)}</b></div>`).join("")}</div>` : ""}
 ${description || tagline(c) ? `<p>${esc(description) || tagline(c)}</p>` : ""}
 ${skills.length ? `<div class="tags">${skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>` : ""}
 </section>
 ${evidenceHTML(c, j)}
 <p class="tiny">${j.date && source ? `Posted ${fmt(j.date)}, from ${link(source, new URL(source).hostname.replace("www.", ""))}. ` : j.reposted ? "The age counts from the first time it was posted. " : j.basis ? `Posted ${fmt(j.date)}, worked out from the age YC showed. ` : j.approx ? "YC gives a rough age for this job, not a date. " : ""}Checked ${fmt(j.checked)}.</p>`,
    );
  }
  function companyView(k) {
    const c = co(k),
      open = [...list(k)].sort((a, b) => (b.on || "").localeCompare(a.on || "")),
      n = open.length,
      shown = open.slice(0, 8);
    show(
      c.name,
      `<div class="job">${logo(c)}<div><strong>${tagline(c)}</strong><div class="meta">${["YC " + c.batch, people(c)].filter(Boolean).join(" · ")}</div></div></div>
 <div class="box verdict"><div class="line"><strong>${n} open ${n === 1 ? "job" : "jobs"}</strong>${readCell(k)}</div><p>${companyRead(k).why}</p></div>
 <div class="actions">${n ? button("view:" + k, "See its jobs", "act dark") : ""}${report?.insights ? button("facts:" + k, "Get facts to post") : ""}</div>
 ${n ? `<h3>Open jobs</h3>${shown.map((j) => `<div class="line hist">${button("job:" + j.id, esc(j.title), "link")}<span>${j.past ? "Season ended" : j.days == null ? "No date" : posted(j).replace("Posted ", "")}</span></div>`).join("")}${n > shown.length ? `<p class="tiny">And ${n - shown.length} more.</p>` : ""}` : ""}
 ${evidenceHTML(c)}
 <p class="tiny">${[c.yc && link(c.yc, "YC page ↗"), c.careers && link(c.careers, "Careers page ↗")].filter(Boolean).join(" · ")} · Checked ${fmt(c.checked)}</p>`,
    );
  }
  function reset() {
    clearFilters();
    role = "All";
    query = "";
    $("#q").value = "";
    company = "";
    activity = "";
    sort = "Newest first";
    page = 1;
  }
  document.addEventListener("click", (e) => {
    let el = e.target.closest("[data-act],[data-row]");
    if (!el) return;
    let [a, k] = (el.dataset.act || el.dataset.row).split(":");
    if (a === "close") return dialog.close();
    if (a === "insight") return insightAction(k);
    if (a === "directory") {
      if (k === "retry") directoryError = false;
      else if (k === "clear") {
        directoryBatch = directoryIndustry = "";
        reset();
      } else {
        companyScope = k;
      }
      page = 1;
      render();
      return;
    }

    if (a === "rankhow") return rankHow();
    if (a === "rankby" || a === "rankorder") {
      if (a === "rankby") {
        rankBy = k;
        rankOrder = "high";
      } else rankOrder = k;
      render();
      document
        .querySelector('[data-act="' + a + ":" + k + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
    if (a === "role") {
      role = k;
      page = 1;
      const scroll = $(".chips").scrollLeft;
      render();
      $(".chips").scrollLeft = scroll;
      document
        .querySelector('[data-act="role:' + k + '"]')
        ?.focus({ preventScroll: true });
      return;
    }
    if (a === "filters") return filterPanel();
    if (a === "resetfilters") {
      clearFilters();
      if (dialog.open) dialog.close();
      return render();
    }
    if (a === "unset") {
      if (k === "company") company = "";
      if (k === "age") ageFilter = "";
      if (k === "location") locationFilter = "";
      if (k === "type") typeFilter = "";
      if (k === "experience") experience = "";
      if (k === "visa") visaFilter = "";
      if (k === "minimum") minimum = "";
      page = 1;
      return render();
    }
    if (a === "help") return help();
    if (a === "job") return detail(k);
    if (a === "co") return companyView(k);
    dialog.close();
    if (a === "home" || a === "go") {
      rankBy = "latest";
      rankOrder = "high";
      mode = k || "Jobs";
      pickedCompanies = [];
      companyScope = "hiring";
      directoryBatch = directoryIndustry = "";
      reset();
      if (a === "home") batch = report?.insights ? "" : "F26";
    }
    if (a === "facts") {
      reset();
      mode = "Insights";
      pickedCompanies = [k];
    }
    if (a === "clear") reset();
    if (a === "expand") {
      batch = "";
      page = 1;
    }
    if (a === "all") {
      reset();
      batch = "";
    }
    if (a === "view") {
      reset();
      rankBy = "latest";
      rankOrder = "high";
      mode = "Jobs";
      batch = co(k).batch;
      company = k;
    }
    if (["go", "home", "view", "facts"].includes(a) && publicDirectory) {
      const routes = {Insights:"/insights",Rankings:"/rankings",Companies:"/companies"};
      history.replaceState(null,"",(routes[mode] || "/") + (a === "facts" ? "?companies=" + encodeURIComponent(k) : ""));
    }
    if (a === "next" || a === "prev") page += a === "next" ? 1 : -1;
    render();
    if (["next", "prev", "view", "facts"].includes(a))
      $("main").scrollIntoView();
  });
  document.onchange = (e) => {
    let v = e.target.value;
    switch (e.target.id) {
      case "directory-batch":
        directoryBatch = v;
        break;
      case "directory-industry":
        directoryIndustry = v;
        break;
      case "batch":
        batch = v;
        company = "";
        break;
      case "company":
        company = v;
        break;
      case "activity":
        activity = v;
        break;
      case "sort":
        sort = v;
        break;
      default:
        return;
    }
    page = 1;
    render();
    document.getElementById(e.target.id)?.focus({ preventScroll: true });
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  init();
}
