function client(report) {
  const other = dataset(),
    f = fall(),
    $ = (sel) => document.querySelector(sel),
    esc = (v) =>
      String(v ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt()};`),
    day = 86400000,
    today = () => {
      let d = new Date();
      return new Date(+d - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 10);
    },
    fmt = (s) =>
      s
        ? new Date(s + "T12:00Z").toLocaleDateString("en-US", {
            timeZone: "UTC",
            month: "short",
            day: "numeric",
            year: "numeric",
          })
        : "Unknown";
  let state = {
    apps: [],
    observations: {},
    saved: [],
    boards: {},
    history: {},
    joins: [],
  };
  try {
    state = { ...state, ...JSON.parse(localStorage.getItem("gc-v1") || "{}") };
  } catch {}
  let mode = "Jobs",
    batch = "F26",
    company = "",
    risk = "",
    sort = "Evidence first",
    page = 1,
    query = "",
    limit = 21,
    toastTimer,
    companies,
    jobs,
    allJobs,
    events;
  const dialog = $("dialog"),
    msg = (s) => {
      clearTimeout(toastTimer);
      $(".toast").textContent = s;
      toastTimer = setTimeout(() => ($(".toast").textContent = ""), 3000);
    };
  function persist() {
    try {
      localStorage.setItem("gc-v1", JSON.stringify(state));
    } catch {
      msg("Storage unavailable. Changes will last for this session only.");
    }
  }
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
        reply: '<path d="m10 6-7 6 7 6v-4q8 0 11 5-1-10-11-10z"/>',
        file: '<path d="M14 2H5v20h14V7zm0 0v6h5M8 12h8m-8 4h6"/>',
        sliders:
          '<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9" cy="7" r="2.5"/><circle cx="15" cy="17" r="2.5"/>',
        Jobs: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V5q0-2 2-2h4q2 0 2 2v2M3 12q9 3 18 0M12 12v3"/>',
        Companies:
          '<rect x="4" y="3" width="12" height="18" rx="1.5"/><path d="M16 9h4v12h-4M8 7h1m3 0h.5M8 11h1m3 0h.5M8 15h1m3 0h.5M10 21v-3"/>',
        Saved: '<path d="M5 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-4-7 4z"/>',
        help: '<circle cx="12" cy="12" r="9.3"/><path d="M9.3 9a2.8 2.8 0 1 1 4.2 2.4q-1.5.8-1.5 2.3m0 3h.01"/>',
        search: '<circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5 5"/>',
        down: '<path d="m6 9 6 6 6-6"/>',
        sort: '<path d="M8 20V4m-4 4 4-4 4 4m4-4v16m4-4-4 4-4-4"/>',
        time: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
        close: '<path d="m6 6 12 12M18 6 6 18"/>',
        people:
          '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1m0-15a3.5 3.5 0 0 1 0 6.7m2 3a5 5 0 0 1 4 5"/>',
        plus: '<path d="M12 4v16M4 12h16"/>',
        check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
        ghost:
          '<path d="M4 20V10a8 8 0 0 1 16 0v10l-4-3-4 3-4-3z"/><path d="M9 10v1m6-1v1"/>',
        shield: '<path d="M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM12 8v4m0 3h.01"/>',
        reload: '<path d="M20 10a8.5 8.5 0 1 0 0 5m0-11v6h-6"/>',
      }[k]
    }</svg>`;
  const ghost = (size = 34) =>
    `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true"><path d="M3.5 18C3.5 8.9 9 3 18 3s14.5 6.2 14.5 15v10c0 4-2.4 5-5.5 3l-2.7-2c-1.6-1.2-2.2 3.8-6.3 3.8s-4.9-4.9-6.4-3.8L9 31c-3.5 2.2-5.5 1-5.5-3z" fill="#cfbcff"/><path stroke="#110f19" stroke-linecap="round" stroke-width="3.5" d="M13 14.7v4.4m9.5-4.4v4.4"/></svg>`;

  const marks = __MARKS__,
    catalog = __CATALOG__;
  function logo(c) {
    return marks[c.key]
      ? `<img class="logo" src="${marks[c.key]}" alt="" width="44" height="44">`
      : `<span class="logo">${esc(c.name[0])}</span>`;
  }
  const tagline = (c) => esc(catalog.taglines[c.key] || "Added from Ashby");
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
    return tabs.filter((k, i) => i && matches[i - 1].test(t));
  }
  function metadata(j) {
    let [pay, exp, equity, visa] = j.board ? [] : catalog.roles[j.id] || [];
    let type =
      j.type ||
      (/\bintern(ship)?\b/i.test(j.title)
        ? "Internship"
        : /part.time/i.test(j.title)
          ? "Part-time"
          : (j.id.startsWith("f") && j.id !== "f9") || j.co === "crustdata"
            ? "Full-time"
            : "");
    const skills = j.board ? [] : catalog.skills[j.id] || [];
    const description =
      j.summary ||
      (!j.board &&
        (j.id.startsWith("f")
          ? catalog.descriptions[+j.id.slice(1)]
          : catalog.comparison[j.ref])) ||
      "";
    return { type, pay, exp, equity, visa, skills, description };
  }
  function jobrow(j) {
    const c = co(j.co),
      marked = state.saved.includes(j.id),
      a = tracked(j.id),
      { type, pay } = metadata(j);
    const age =
      j.days == null || j.days < 0
        ? "Date unknown"
        : j.days === 0
          ? "New at check"
          : j.days + " day" + (j.days === 1 ? "" : "s") + " old";
    return `<div class="row" data-row="job:${esc(j.id)}">
 <div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta" title="${tagline(c)}">${tagline(c)}</div></div>
 <button class="save ${marked ? "on" : ""}" title="${marked ? "Remove bookmark" : "Save job"}" aria-pressed="${marked}" aria-label="${marked ? "Unsave" : "Save"} ${esc(j.title)}" data-act="save:${esc(j.id)}">${I("Saved", 20)}</button></div>
 ${button("job:" + j.id, esc(j.title.replace(" — Full-time", "")), "title")}
 <div class="facts">${[j.archived ? "Archived" : type, j.where, pay]
   .filter(Boolean)
   .map((s) => `<span>${esc(s)}</span>`)
   .join("")}</div>
 <div class="under"><span title="${j.date ? "Source date " + fmt(j.date) + " · Checked " + fmt(j.checked) : "No verified date"}">${I("time", 15)}${age}</span>${a && !a.reply && !a.interview ? button("log:" + j.id, I("check", 14) + " Logged", "tracked") : signalCell(j)}</div></div>`;
  }
  function corow(c) {
    const js = list(c.key),
      n = js.length,
      sz = team(c);
    return `<div class="row" data-row="co:${esc(c.key)}"><div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta">${c.batch === "Added" ? "Ashby" : "YC " + c.batch}</div></div></div>
 <div class="coDesc">${tagline(c)}</div>
 <div class="facts"><span>${n} ${n === 1 ? "listing" : "listings"}</span><span>${sz === "—" ? "Team size unknown" : sz + " people"}</span></div>
 <div class="under">${button("view:" + c.key, "View jobs →", "link")}${signalCell({ co: c.key, id: "company" })}</div></div>`;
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
      risk =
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
  function describeAge(j) {
    const days = j.date
      ? Math.floor((Date.parse(j.checked) - Date.parse(j.date)) / day)
      : null;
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
    return { ...j, days, level, past, generic };
  }
  function collect() {
    companies = [...f.companies, ...other.companies].map((c) =>
      c.key === "gatherhq"
        ? { ...c, board: "gather", careers: "https://www.gatherhq.com/jobs" }
        : c,
    );
    allJobs = report ? [...report.jobs] : [...f.jobs, ...other.jobs];
    if (report) for (const c of companies) {
      if (!report.failures.includes(c.key)) c.checked = report.day;
    }
    events = [...other.evidence, ...state.joins];
    for (const b of Object.values(state.boards)) {
      let c = companies.find((v) => v.key === b.key);
      if (!c) {
        c = { key: b.key, name: b.name, board: b.slug, batch: "Added" };
        companies.push(c);
      }
      Object.assign(c, { checked: b.checked, liveBoard: true });
      allJobs = allJobs
        .filter(
          (j) =>
            j.co !== b.key ||
            ((state.saved.includes(j.id) || tracked(j.id)) &&
              !b.jobs.some((k) => k.id === j.id)),
        )
        .map((j) => (j.co === b.key ? { ...j, archived: true } : j));
      allJobs.push(...b.jobs, ...(b.old || []));
    }
    allJobs = allJobs.map((j) => {
      const checks = state.observations[j.id] || [],
        last = checks.at(-1);
      if (!last || last.date < j.checked || j.board) return describeAge(j);
      const seen = checks.filter((h) => h.open).at(-1)?.date || j.checked;
      return describeAge({
        ...j,
        original: j.checked,
        checked: seen,
        archived: !last.open,
        closed: last.open ? null : last.date,
        observed: true,
      });
    });
    jobs = allJobs.filter((j) => !j.archived);
  }
  const co = (k) => companies.find((x) => x.key === k),
    list = (k) => jobs.filter((j) => j.co === k),
    proof = (k) => events.filter((e) => e.co === k),
    hist = (c) =>
      [
        ...(c.team ? [{ date: c.teamDate, size: c.team, source: c.yc }] : []),
        ...(state.history[c.key] || []),
      ].sort((a, b) => b.date.localeCompare(a.date)),
    team = (c) => hist(c)[0]?.size || "—";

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
        ["F26", "YC F26"],
        ["F24", "YC F24"],
        ["W25", "YC W25"],
        ["S24", "YC S24"],
        ["W23", "YC W23"],
        ["S22", "YC S22"],
        ...(companies.some((c) => c.batch === "Added")
          ? [["Added", "Added boards"]]
          : []),
      ],
      batch,
    );
  function init() {
    $("header").innerHTML =
      `<div class="wrap">${button("home", ghost() + "Ghostcheck", "brand")}<nav aria-label="Main"></nav><div class="utilities"><button class="info" title="How signals work" aria-label="How signals work" data-act="help">${I("help", 20)}</button>${button("log", I("plus", 17) + "<span>Log application</span>", "act dark headeradd")}</div></div>`;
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
  const hasHires = (k) => !!proof(k).length || intel[k]?.[4] === "filled";
  const tracked = (id) => state.apps.find((x) => x.id === id);
  const elapsed = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / day);
  const counts = (a, asof = today()) => {
    const mature = a.filter((x) => elapsed(x.applied, asof) >= 14);
    const observed = mature.filter((x) => x.reply || x.confirmed);
    const replied = observed.filter(
      (x) => x.reply && elapsed(x.applied, x.reply) <= 14,
    );
    const times = replied
      .map((x) => elapsed(x.applied, x.reply))
      .sort((a, b) => a - b);
    const mid = Math.floor(times.length / 2);
    return {
      total: a.length,
      n: observed.length,
      yes: replied.length,
      pending: a.length - mature.length,
      missing: mature.length - observed.length,
      interviews: a.filter((x) => x.interview).length,
      offers: a.filter((x) => x.offer).length,
      median: times.length
        ? (times[mid] + times[Math.floor((times.length - 1) / 2)]) / 2
        : null,
    };
  };
  function signalInfo(j) {
    const a = tracked(j.id);
    if (a?.reply)
      return [
        "Personal reply",
        "Your log · " + elapsed(a.applied, a.reply) + "d",
        "green",
      ];
    if (a?.interview) return ["Interview invite", "Your log", "green"];
    if (j.past) return ["Season ended", "Check next intake", "muted"];
    if (j.generic) return ["Open application", "General interest", "muted"];
    let i = intel[j.co];
    if (i)
      return [
        i[0],
        i[1],
        i[4] === "filled" ? "green" : i[4] === "context" ? "muted" : "violet",
      ];
    if (proof(j.co).length)
      return [
        proof(j.co).some((e) => e.related !== undefined && e.related === j.ref)
          ? "Similar hire"
          : "Company hire",
        proof(j.co).some((e) => e.user) ? "User report" : "Public report",
        "green",
      ];
    if (j.board) return ["On Ashby", "Board check", "violet"];
    return ["Listing only", "No other evidence", "muted"];
  }
  function evidenceBlock(k) {
    const i = intel[k];
    return i
      ? `<div class="box"><b>${esc(i[0])}</b><p>${esc(i[2])}</p><div class="tiny">${link(i[3], i[1])} · Reviewed Dec 23, 2026</div></div>`
      : "";
  }
  function signalCell(j) {
    const [label, by, tone] = signalInfo(j);
    let icon = tone === "green" ? "check" : tone === "muted" ? "file" : "pulse";
    let color = tone;
    if (label.includes("pledge") || label === "Personal reply") {
      icon = "reply";
      color = "blue";
    }
    if (label === "Paid trial" || label.includes("decision")) {
      icon = "time";
      color = "amber";
    }
    if (label === "Season ended") {
      icon = "time";
      color = "muted";
    }
    return `<div class="pulse ${color}"><span title="${esc(by)}">${I(icon, 15)}${esc(label)}</span></div>`;
  }

  function privateStats(k) {
    const a = state.apps.filter((x) => x.co === k);
    if (!a.length) return "";
    const s = counts(a);
    return `<h3>Your history</h3><p>${a.length} logged · ${s.n ? s.yes + " of " + s.n + " personal replies within 14 days" : "No complete 14-day checks"} · ${s.interviews} interview invites</p>${button("go:Applications", "Open applications", "link")}`;
  }

  function help() {
    show(
      "How to read the signals",
      `<p>Role categories are based on job titles. A role can appear under several categories. Open any role to see its sources and check date. Company-wide announcements can refer to other openings.</p>
 <h3>Employer statements</h3><p>A reply pledge is the company’s policy. A founder post or a second listing can confirm interest in hiring, but only applicants can report the replies they received.</p>
 <h3>Hiring activity</h3><p>“Filled” means the employer marked a role filled. A public announcement about a similar hire may refer to another opening. Team size can stay flat even when a company hires.</p>
 <h3>Personal replies</h3><p>Log a direct conversation or a personal decision from a recruiter or team member. Automated receipts, automated rejections and scheduling messages do not count. Interview invites and offers are tracked separately.</p>
 <p>After 14 days, a recorded reply or an explicit no-reply check enters your denominator. A reply after day 14 counts as late. Unchecked applications stay out. Your personal history cannot establish a company-wide reply rate. Small samples and missing outcomes can make comparisons misleading.</p>
 <h3>Dates and sources</h3><p>Evidence first shows one listing per company before repeats, prioritizing your own replies, hiring reports and employer statements. A missing signal means we have less information.</p><p>Age runs from the source date to the last check. Indexes may see a job late. Ashby reports the last publication date, which can change after reposting. Continuous availability is unverified.</p>
 <p>Ghostcheck checks 26 companies across YC and Ashby. Select All batches for all companies. A missing listing means it disappeared from the feed. Posting dates are shown only when known. Companies lets you refresh a public ${link("https://developers.ashbyhq.com/docs/public-job-posting-api", "Ashby board")} on demand.</p>
 <p>Your log and updates stay in this browser. Export your application history from Applications before moving the file or changing browsers.</p>${button("go:Applications", "Open applications", "act dark")}`,
    );
  }

  const routes = [
    "YC",
    "Company site",
    "Referral",
    "Direct outreach",
    "LinkedIn",
    "Other",
  ];
  function validate(x, asof = today()) {
    const dates = [x.applied, x.reply, x.interview, x.offer].filter(Boolean);
    if (
      (x.decision === "Offered" && !x.offer) ||
      (x.decision === "Accepted" && !x.offer)
    )
      return "Include the date you received the offer.";
    if (!x.title.trim() || !x.name.trim() || !x.applied)
      return "Add the role, company and application date.";
    if (
      dates.some(
        (d) =>
          !/^\d{4}-\d\d-\d\d$/.test(d) ||
          isNaN(Date.parse(d)) ||
          new Date(d).toISOString().slice(0, 10) !== d ||
          d < x.applied ||
          d > asof,
      )
    )
      return "Use dates between your application and today.";
    if (x.confirmed && (elapsed(x.applied, asof) < 14 || x.reply))
      return "Only confirm no reply once 14 days have passed, with no personal reply recorded.";
    return "";
  }
  function logForm(id) {
    const old = tracked(id),
      j = allJobs.find((v) => v.id === id),
      c = j && co(j.co),
      d = old || {
        applied: today(),
        route: j?.url.includes("ycombinator.com") ? "YC" : "Company site",
      };
    const dateField = (name, label) =>
      `<label>${label}<input type="date" name="${name}" ${name === "applied" ? "required" : ""} value="${esc(d[name])}" max="${today()}"></label>`;
    show(
      old ? "Edit application" : "Log application",
      `<form class="fields logform">${j ? `<div><b>${esc(j.title)}</b><p>${esc(c.name)} · ${esc(j.where)}</p></div>` : `<label>Company<input required maxlength="100" name="name" value="${esc(d.name)}" list="employers"><datalist id="employers">${companies.map((c) => `<option value="${esc(c.name)}">`).join("")}</datalist></label><label>Job title<input required name="title" maxlength="200" value="${esc(d.title)}"></label>`}
 <div class="pair">${dateField("applied", "Date applied")}<label>Applied through<select name="route">${routes.map((v) => `<option ${v === d.route ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
 <div class="pair">${dateField("reply", "First personal reply")}${dateField("interview", "First interview invite")}</div>
 <div class="pair">${dateField("offer", "Offer received")}<label>Decision<select name="decision">${["In progress", "Rejected", "Withdrew", "Offered", "Accepted"].map((v) => `<option ${v === d.decision ? "selected" : ""}>${v}</option>`).join("")}</select></label></div>
 <label class="confirm"><input type="checkbox" name="confirmed" ${d.confirmed ? "checked" : ""}>I checked after 14 days and received no personal reply.</label>
 <div class="tiny">Leave dates blank until they happen. Automated messages don’t count as personal replies. Stored only in this browser.</div><div role="alert" class="warn"></div>
 <div class="line"><button type="submit" class="act dark">Save application</button>${old ? '<button type="button" id="remove" class="link">Remove entry</button>' : ""}</div></form>`,
    );
    const form = dialog.querySelector("form");
    const check = form.elements.confirmed;
    function availability() {
      check.disabled =
        !!form.elements.reply.value ||
        !(elapsed(form.elements.applied.value, today()) >= 14);
      if (check.disabled) check.checked = false;
      check.parentElement.style.opacity = check.disabled ? ".58" : "1";
    }
    form.oninput = availability;
    availability();
    if (old)
      form.querySelector("#remove").onclick = () =>
        show(
          "Remove application?",
          `<p>Remove ${esc(old.title)} at ${esc(old.name)} from your private history?</p><div class="actions">${button("remove:" + old.id, "Remove", "act dark")}${button("log:" + old.id, "Cancel")}</div>`,
        );
    form.onsubmit = (e) => {
      e.preventDefault();
      const raw = Object.fromEntries(new FormData(form));
      const key =
        c ||
        companies.find(
          (v) => v.name.toLowerCase() === raw.name?.trim().toLowerCase(),
        );
      const x = {
        ...raw,
        name: key?.name || raw.name?.trim(),
        title: j?.title || raw.title?.trim(),
        co: key?.key || "",
        id: id || "personal-" + crypto.randomUUID(),
        confirmed: check.checked,
        date: j?.date || old?.date || null,
      };
      let error = validate(x);
      if (x.offer && x.decision === "In progress") x.decision = "Offered";
      if (
        !error &&
        state.apps.some(
          (v) =>
            v.id !== x.id &&
            v.name.toLowerCase() === x.name.toLowerCase() &&
            v.title.toLowerCase() === x.title.toLowerCase() &&
            v.applied === x.applied,
        )
      )
        error =
          "That application is already logged. Edit the existing entry in Applications.";
      if (error) return (form.querySelector(".warn").textContent = error);
      state.apps = [x, ...state.apps.filter((a) => a.id !== x.id)];
      persist();
      dialog.close();
      render();
      msg("Application saved in this browser");
    };
  }
  function downloadLog() {
    const fields = [
      "name",
      "title",
      "route",
      "applied",
      "reply",
      "interview",
      "offer",
      "decision",
      "confirmed",
      "date",
    ];
    const csv = [
      [
        "Company",
        "Role",
        "Channel",
        "Applied",
        "First personal reply",
        "Interview invite",
        "Offer",
        "Decision",
        "Confirmed no personal reply after 14 days",
        "Listing date",
      ],
      ...state.apps.map((a) => fields.map((f) => a[f])),
    ]
      .map((row) =>
        row
          .map(
            (v) =>
              '"' +
              String(v ?? "")
                .replace(/^(\s*[=+\-@])/, "'$1")
                .replaceAll('"', '""') +
              '"',
          )
          .join(","),
      )
      .join("\r\n");
    let anchor = document.createElement("a");
    anchor.download = "Ghostcheck-applications-" + today() + ".csv";
    anchor.href = URL.createObjectURL(
      new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
    );
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(anchor.href), 5000);
  }
  function appview() {
    let a = state.apps
      .filter((x) =>
        query
          .split(/\s+/)
          .every((w) =>
            (x.name + " " + x.title + " " + x.route).toLowerCase().includes(w),
          ),
      )
      .sort((a, b) => b.applied.localeCompare(a.applied));
    let s = counts(a),
      stat = (value, label) =>
        `<div><b>${esc(value)}</b><span>${label}</span></div>`;
    const group = (label, fn) => {
      let groups = [...new Set(a.map(fn))];
      return `<div><h3>${label}</h3><div class="tiny">Personal replies in 14 days</div>${groups
        .map((k) => {
          let g = counts(a.filter((x) => fn(x) === k));
          return `<div class="line hist"><span>${esc(k)}</span><b>${g.n ? g.yes + " of " + g.n : "Pending"}</b></div>`;
        })
        .join("")}</div>`;
    };
    const chart = a.length
      ? `<div class="metrics">${stat(s.n ? s.yes + " of " + s.n : "—", "Personal replies in 14 days")}${stat(s.median === null ? "—" : s.median + "d", "Median time for those replies")}${stat(s.interviews, "Interview invites")}${stat(s.offers, "Offers received")}</div><div class="line"><p class="tiny">${s.pending} under 14 days · ${s.missing} awaiting your check · ${s.n} complete observations</p>${button("help", "How we count", "link tiny")}</div>
 <div class="compare">${group("By application channel", (x) => x.route)}${group(
   "By listing age when you applied",
   (x) => {
     const age = elapsed(x.date, x.applied);
     return !x.date || age < 0
       ? "Unknown"
       : age < 30
         ? "Under 30 days"
         : age < 90
           ? "30–89 days"
           : "90+ days";
   },
 )}</div>`
      : "";
    $("main").innerHTML =
      `<div class="line toolbar"><div class="flex"><h2>My applications</h2><span class="count">${a.length}</span></div><div class="flex">${state.apps.length ? button("export", "Export CSV") : ""}${button("log", I("plus", 16) + "Add application", "act dark")}</div></div>${chart}
 <div class="table">${
   a.length
     ? a
         .map((x) => {
           const gap = elapsed(x.applied, today());
           return `<div class="row entry" data-row="log:${esc(x.id)}"><div>${button("log:" + x.id, esc(x.title), "title")}<div class="meta">${esc(x.name)} · ${esc(x.route)} · ${fmt(x.applied)}</div></div><div>${x.reply ? "Personal reply in " + elapsed(x.applied, x.reply) + "d" : x.confirmed ? "No personal reply by day 14" : gap >= 14 ? "Check for a reply" : "Day " + gap + " of 14"}</div><div>${x.decision && x.decision !== "In progress" ? esc(x.decision) : x.interview ? "Interview invite" : "In progress"}</div>${button("log:" + x.id, "Update", "link")}</div>`;
         })
         .join("")
     : `<div class="empty">${ghost(36, true)}<h3>${query ? "No matching applications" : "Which applications get a reply?"}</h3><p class="note">${query ? "Try a different company or clear your search." : "Log applications here or from any job. After 14 days, confirm the outcome to compare application channels and listing ages."}</p>${query ? button("clear", "Clear search") : button("go:Jobs", "Browse jobs")}</div>`
 }</div><footer>Private to this browser · No messages or inbox data are collected.</footer>`;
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
 ${field("age", "Listing age", ages, ageFilter)}
 ${field("signal", "Hiring signal", signals, risk)}
 <p class="tiny">Pay uses the lower end of annual dollar ranges, excluding CAD. Filters skip unconfirmed fields.</p><div class="line"><button type="button" class="link" data-act="resetfilters">Reset filters</button><button type="submit" class="act dark">Show results</button></div></form>`,
    );
    const form = dialog.querySelector("form");
    form.onsubmit = (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      company = data.company;
      ageFilter = data.age;
      risk = data.signal;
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
    ["", "Any age"],
    ["recent", "Under 30 days"],
    ["mid", "30–89 days"],
    ["older", "90+ days"],
    ["unknown", "Unknown date"],
  ];
  const signals = [
    ["", "All signals"],
    ["employer", "Employer source"],
    ["hires", "Company hire reported"],
    ["policy", "Reply pledge"],
    ["reply", "Replied to me"],
    ["logged", "Applications logged"],
  ];
  let ageFilter = "",
    locationFilter = "";

  let rankBy = "age",
    rankOrder = "high",
    previousRankingBatch = "F26";
  function ageSummary(c) {
    const open = list(c.key).filter((j) => !j.generic && !j.past);
    const dated = open
      .filter((j) => Number.isFinite(j.days) && j.days >= 0)
      .sort((a, b) => a.days - b.days);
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
      eligible: n >= 2 && n * 2 >= open.length,
      score: median,
    };
  }
  function replySummary(c) {
    const apps = state.apps.filter((x) =>
      x.co
        ? x.co === c.key
        : x.name.trim().toLowerCase() === c.name.toLowerCase(),
    );
    const stats = counts(apps);
    return {
      c,
      apps,
      ...stats,
      eligible: stats.n >= 3,
      score: stats.n ? (stats.n - stats.yes) / stats.n : null,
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
  const ageLabel = (x) =>
    x === null ? "No date" : `${x} ${x === 1 ? "day" : "days"}`;
  const percent = (x) => Math.round(x * 1000) / 10 + "%";
  function rankHow() {
    show(
      "How rankings work",
      `<h3>Listing age</h3>
    <p>For each company, we take the median age of dated listings at their last check. For an even count we average the two middle ages. This keeps a single long-running opening from dominating a larger group.</p>
    <p>At least two listings need dates, covering at least half the eligible roles. We skip archived roles, expired summer openings, and general applications. Missing or future dates stay out of the median.</p>
    <p>Reposts and late discovery can change the dates. An old role can still be hiring. Look at the company’s evidence before drawing conclusions.</p>
    <h3>Your replies</h3><p>Each company needs three completed 14-day checks in your private application log. A personal reply by day 14 counts as a reply. A later reply or a confirmed absence of a reply counts as no reply within 14 days. Pending or unchecked applications stay out.</p>
    <p>These are your results on this browser. They can vary by role and application channel. Reply promises and company hiring reports never count as responses.</p>
    <h3>Reading the board</h3><p>Equal scores share a rank. For ties we show the larger sample first, then alphabetical order. Search preserves the batch ranks. Change the batch to recalculate them.</p>`,
    );
  }
  function rankDirectory() {
    const dir = [...companies];
    if (rankBy === "reply") {
      for (const [i, x] of state.apps.entries()) {
        if (
          !x.co &&
          !dir.some((c) => c.name.toLowerCase() === x.name.trim().toLowerCase())
        )
          dir.push({
            name: x.name.trim(),
            key: "private-" + i,
            batch: "Private",
          });
      }
    }
    return dir;
  }
  function rankDetail(key) {
    const c = rankDirectory().find((c) => c.key === key);
    if (!c) return;
    const personal = rankBy === "reply",
      r = personal ? replySummary(c) : ageSummary(c);
    const head = `<div class="job">${logo(c)}<div><strong>${esc(c.name)}</strong><div class="meta">${personal ? "Your applications" : c.batch === "Added" ? "Ashby board" : "YC " + esc(c.batch)}</div></div></div>`;
    const actions = `<div class="actions">${co(key) ? button("co:" + key, "Company profile") + button("view:" + key, "View jobs", "act dark") : ""}${personal ? button("go:Applications", "All applications") : ""}</div>`;
    if (personal) {
      show(
        "Your 14-day outcomes",
        head +
          `<div class="box"><strong>${r.yes} of ${r.n} received a reply within 14 days</strong><p>${r.n - r.yes} without a reply by day 14 · ${r.pending} pending · ${r.missing} unchecked</p></div>
      ${r.apps.map((a) => `<div class="line hist">${button("log:" + a.id, esc(a.title), "link")}<b>${elapsed(a.applied, today()) < 14 ? "Pending" : a.reply ? `Reply on day ${elapsed(a.applied, a.reply)}` : a.confirmed ? "No reply by day 14" : "Check outcome"}</b></div>`).join("")}` +
          actions,
      );
      return;
    }
    show(
      "Listing age breakdown",
      head +
        `<div class="box"><strong>${r.n ? "Median age · " + ageLabel(r.median) : "No dated listings"}</strong><p>${r.n} of ${r.open.length} eligible roles dated · ${r.dated.filter((j) => j.days >= 90).length} aged 90+ days</p>${r.eligible ? "" : "<p>Unranked. At least two roles and half the eligible listings need dates.</p>"}</div>
    ${[...r.dated]
      .reverse()
      .concat(r.open.filter((j) => !r.dated.includes(j)))
      .map(
        (j) =>
          `<div class="line hist"><div>${button("job:" + j.id, esc(j.title), "link")}<div class="tiny">Checked ${fmt(j.checked)}</div></div><b>${r.dated.includes(j) ? ageLabel(j.days) : "Date unknown"}</b></div>`,
      )
      .join("")}
    ${actions}${evidenceHTML(c)}`,
    );
  }
  function rankView() {
    const personal = rankBy === "reply",
      high = rankOrder === "high";
    $("#q").placeholder = "Search companies";
    $(".hero h1").innerHTML = "Company <em>rankings</em>";
    $(".hero p").textContent = personal
      ? "Compare the replies you received within 14 days."
      : "Compare listing ages across YC companies.";
    const pool = rankDirectory()
      .map(personal ? replySummary : ageSummary)
      .filter((x) => (personal ? x.total : true));
    const matches = ({ c }) =>
      query
        .split(/\s+/)
        .every((w) =>
          [c.name, c.key, c.batch].join(" ").toLowerCase().includes(w),
        );
    const batchRows = pool.filter((r) => !batch || r.c.batch === batch);
    const rows = rankCompanies(batchRows, high).filter(matches);
    const total = batchRows.filter((x) => x.eligible).length;
    const otherMatches =
      batch && pool.some((x) => x.c.batch !== batch && matches(x));
    const metric = (r, desc) =>
      personal ? percent(desc ? r.score : 1 - r.score) : ageLabel(r.median);
    const descLabel = personal ? "Least responsive" : "Oldest listings";
    const ascLabel = personal ? "Most responsive" : "Freshest listings";
    const base = (r) =>
      personal
        ? `${r.yes} replies in ${r.n} checks`
        : `${r.n} of ${r.open.length} dated`;
    const panel = (desc) => {
      const top = rankCompanies(batchRows, desc).filter(
        (r) => r.eligible && r.rank <= 3,
      );
      return `<section class="podium ${desc ? "older" : "fresh"}"><h3>${I(desc ? "ghost" : "pulse", 21)}${desc ? descLabel : ascLabel}</h3>
      ${top.map((r) => `<button class="podiumrow" data-act="rankdetail:${esc(r.c.key)}"><span class="pos">${r.rank}</span>${logo(r.c)}<span class="rname">${esc(r.c.name)}<small>${base(r)}</small></span><b>${metric(r, desc)}<small>${personal ? (desc ? "no reply" : "reply rate") : "median"}</small></b></button>`).join("")}</section>`;
    };
    const summary = personal
      ? "Private to this browser. A company needs three completed 14-day checks to rank."
      : "Median age at the last check. Older listings can still be hiring.";
    const toggle = (act, key, label, pressed) =>
      `<button data-act="${act}:${key}" aria-pressed="${pressed}">${label}</button>`;
    const heading = `<div class="line rankbar"><div class="switches">${toggle("rankby", "age", I("time", 16) + "Listing age", !personal)}${toggle("rankby", "reply", I("reply", 16) + "My replies", personal)}</div><div class="flex">${button("rankhow", I("help", 16) + "How it works", "link")}${batches()}</div></div>
    <p class="ranknote">${summary}</p>`;
    const dual =
      !query &&
      total >= 6 &&
      new Set(batchRows.filter((r) => r.eligible).map((r) => r.score)).size >=
        6;
    const max = personal
      ? 1
      : Math.max(1, ...batchRows.filter((x) => x.eligible).map((x) => x.score));
    const line = (r) => {
      const c = r.c,
        dir = high || !personal ? r.score : 1 - r.score;
      const status = personal
        ? `${r.pending} pending · ${r.missing} unchecked`
        : r.eligible
          ? `${r.dated.filter((j) => j.days >= 90).length} of ${r.n} aged 90+ days`
          : "Insufficient dates";
      const context = personal
        ? `${r.yes} of ${r.n} replied by day 14`
        : base(r);
      return `<button class="rankline" data-act="rankdetail:${esc(c.key)}" data-position="${r.rank || "unranked"}">
      <span class="pos">${r.rank || "—"}</span>${logo(c)}
      <span class="rname">${esc(c.name)}<small>${context}</small></span>
      <span class="rankstat">${status}</span>
      <span class="rankmeter">${r.eligible ? `<i style="width:${Math.max(0, (dir / max) * 100)}%"></i>` : ""}</span>
      <b>${r.eligible ? metric(r, high) : "Unranked"}${personal && r.eligible ? (high ? "<small>no reply</small>" : "<small>replied</small>") : ""}</b>${I("down", 16)}</button>`;
    };
    const expand = otherMatches
      ? button("expand", "Show matches across all batches →", "link")
      : "";
    $("main").innerHTML = `<section class="rankings">${heading}
    ${dual ? `<div class="podiums">${panel(true)}${panel(false)}</div>` : ""}
    ${
      rows.length
        ? `<div class="line rankheader"><div><h2>${query ? "Matching companies" : "Leaderboard"}</h2><p class="tiny" aria-live="polite">${total} of ${batchRows.length} companies ranked ${personal ? "· 14-day outcomes" : "· " + (batchRows.some((r) => r.open.some((j) => j.observed || j.board)) ? "Includes local checks" : report ? "Checked " + fmt(report.day) : "Dec 23, 2026 snapshot")}</p></div>
    <div class="switches">${toggle("rankorder", "high", personal ? "Least responsive" : "Oldest first", high)}${toggle("rankorder", "low", personal ? "Most responsive" : "Freshest first", !high)}</div></div>
    <div class="ranktable ${high ? "older" : "fresh"}">${rows.map(line).join("")}</div>
    ${query && expand ? `<p class="ranknote">${expand}</p>` : ""}
    ${rows.some((r) => !r.eligible) ? `<p class="ranknote">${personal ? "Unranked companies need three completed 14-day outcomes." : "Unranked companies need dates for at least two roles covering half their eligible listings."}</p>` : ""}`
        : `<div class="empty">${ghost(36)}<h3>${query ? "No matching companies" : personal ? "Start a private reply ranking" : "No companies in this batch"}</h3><p>${personal && !query ? "Log your applications, then record a personal reply or confirm that 14 days passed without one." : "Try another company or batch."}</p>
    ${expand || (query ? button("clear", "Clear search") : button("log", "Log application", "act dark"))}</div>`
    }
    <footer><span>${personal ? "Only your applications in this browser count." : "Select a company to inspect the roles behind its median."}</span>${button(personal ? "go:Applications" : "rankhow", personal ? "Open applications" : "Ranking method", "link")}</footer></section>`;
  }

  function render() {
    collect();
    $("nav").innerHTML = [
      "Jobs",
      "Companies",
      "Rankings",
      "Saved",
      "Applications",
    ]
      .map(
        (m) =>
          `<button data-act="go:${m}" class="nav ${mode === m ? "active" : ""}" ${mode === m ? 'aria-current="page"' : ""}>${I(m === "Applications" ? "layers" : m, 17)}${m}${m === "Saved" && state.saved.length ? `<sup>${state.saved.length}</sup>` : ""}</button>`,
      )
      .join("");
    const cos = mode === "Companies",
      saved = mode === "Saved",
      apps = mode === "Applications",
      q = query.split(/\s+/);
    $("#q").placeholder = apps
      ? "Search applications"
      : cos
        ? "Search companies"
        : "Search roles, companies, or locations";
    $(".hero h1").innerHTML = apps
      ? "Your <em>applications</em>"
      : cos
        ? "Company <em>activity</em>"
        : saved
          ? "Your <em>shortlist</em>"
          : "Who’s <em>actually</em> hiring?";
    $(".hero p").textContent = apps
      ? "See which applications lead to conversations."
      : cos
        ? "Compare open roles, team sizes, and hiring reports."
        : saved
          ? "Revisit jobs and track your next steps."
          : "See how long YC jobs have been listed and who’s hiring.";
    if (mode === "Rankings") return rankView();
    if (apps) return appview();
    const hits = (v) => q.every((w) => v.toLowerCase().includes(w));

    const tests = {
      "": () => true,
      employer: (j) => !!intel[j.co] || j.board,
      hires: (j) => hasHires(j.co),
      reply: (j) => !!tracked(j.id)?.reply,
      policy: (j) => intel[j.co]?.[4] === "promise",
      logged: (j) => !!tracked(j.id),
      recent: (j) => j.days != null && j.days >= 0 && j.days < 30,
      mid: (j) => j.days >= 30 && j.days < 90,
      older: (j) => j.days >= 90,
      unknown: (j) => j.days === null,
    };

    const pool = cos
      ? companies
      : saved
        ? allJobs.filter((j) => state.saved.includes(j.id))
        : jobs;
    const matched = pool.filter((x) => {
      if (cos)
        return hits(
          [x.name, x.key, x.batch, catalog.taglines[x.key]].join(" "),
        );
      const c = co(x.co);
      return (
        (!company || company === x.co) &&
        tests[risk](x) &&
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
            catalog.taglines[x.co],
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
    const rank = (j) =>
      j.archived
        ? 10
        : j.past || j.generic
          ? 9
          : tracked(j.id)?.reply
            ? 0
            : hasHires(j.co)
              ? 1
              : intel[j.co]?.[4] === "promise"
                ? 2
                : intel[j.co] && intel[j.co][4] !== "context"
                  ? 3
                  : j.board
                    ? 4
                    : j.date
                      ? 5
                      : 6;
    const dateSort = (a, b) =>
      !a.date
        ? b.date
          ? 1
          : 0
        : !b.date
          ? -1
          : sort === "Oldest first"
            ? b.days - a.days
            : sort === "Newest first"
              ? a.days - b.days
              : b.date.localeCompare(a.date);
    if (!cos) {
      rows.sort((a, b) =>
        sort === "Evidence first"
          ? rank(a) - rank(b) || dateSort(a, b)
          : dateSort(a, b),
      );
      if (sort === "Evidence first") {
        const seen = new Set();
        rows = rows
          .map((j) => {
            const repeat = seen.has(j.co);
            seen.add(j.co);
            return { j, repeat };
          })
          .sort((a, b) => Number(a.repeat) - Number(b.repeat))
          .map((x) => x.j);
      }
    } else
      rows.sort(
        (a, b) =>
          Number(hasHires(b.key)) - Number(hasHires(a.key)) ||
          list(b.key).length - list(a.key).length,
      );
    const max = Math.ceil(rows.length / limit);
    page = Math.max(1, Math.min(page, max));
    const active = [
      company && ["company", co(company)?.name],
      risk && ["signal", signals.concat(ages).find(([k]) => k === risk)?.[1]],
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
      ? batches() +
        button("go:Rankings", I("chart", 16) + "Rankings") +
        button("add", I("plus") + "Track board", "act dark")
      : batches() +
        button(
          "filters",
          I("sliders", 16) +
            `Filters${active.length ? ` (${active.length})` : ""}`,
          "act " + (active.length ? "selected" : ""),
        ) +
        select(
          "sort",
          "Sort by",
          "sort",
          ["Evidence first", "Newest first", "Oldest first"].map((r) => [r, r]),
          sort,
        );

    const title = cos ? "Companies" : saved ? "Saved jobs" : "Open roles",
      filters = active.length || query || role !== "All";
    const chips = cos
      ? ""
      : `<div class="chips" aria-label="Role categories">${tabs.map((r) => `<button data-act="role:${r}" aria-pressed="${r === role}">${r}</button>`).join("")}</div>`;
    const tags =
      active.length && !cos
        ? `<div class="tags">${active.map(([k, v]) => button("unset:" + k, esc(v) + I("close", 13), "tag")).join("")}${button("resetfilters", "Clear filters", "link")}</div>`
        : "";
    const pageRows = rows.slice((page - 1) * limit, page * limit);
    $("main").innerHTML =
      `<div class="line toolbar"><div class="flex"><h2>${title}</h2><span class="count" aria-live="polite">${rows.length}</span><span class="asof">${report ? "Checked " + fmt(report.day) : "Dec 23, 2026 snapshot"}</span></div><div class="flex controls">${controls}</div></div>
 ${chips}${tags}${rows.length && expand ? '<div class="expand">' + expand + "</div>" : ""}
 ${rows.length ? `<div class="grid">${pageRows.map(cos ? corow : jobrow).join("")}</div>` : `<div class="empty">${ghost(38)}<h3>${saved && !state.saved.length ? "Save roles for later" : "No results here"}</h3><p>${saved && !state.saved.length ? "Use the bookmark on any job to keep it here." : "Try another search or broaden your filters."}</p>${saved && !state.saved.length ? button("go:Jobs", "Browse jobs", "act dark") : expand || button(filters ? "clear" : "all", filters ? "Clear search and filters" : "See all batches")}</div>`}
 ${max > 1 ? `<div class="pages"><button class="act" data-act="prev" ${page === 1 ? "disabled" : ""}>← Previous</button><span>Page ${page} of ${max}</span><button class="act" data-act="next" ${page === max ? "disabled" : ""}>Next →</button></div>` : ""}
 <footer><span>${report ? "Checked " + fmt(report.day) + (report.failures.length ? " · " + report.failures.length + " sources unavailable" : "") : "YC snapshot · Dec 23, 2026"} &nbsp; · &nbsp; Independent of Y Combinator</span>${button("help", I("help", 15) + "How signals work", "link")}</footer>`;
  }
  function show(title, html) {
    dialog.innerHTML = `<article class="${title === "Job details" ? "wide" : ""}"><div class="line"><h2 id="panelTitle">${esc(title)}</h2><button class="close" data-act="close" aria-label="Close">${I("close", 22)}</button></div>${html}</article>`;
    if (!dialog.open) dialog.showModal();
    else
      document.querySelector("dialog .close")?.focus({ preventScroll: true });
    dialog.scrollTop = 0;
  }

  function evidenceHTML(c, j) {
    const es = proof(c.key).sort(
      (a, b) =>
        Number(b.related === j?.ref && b.related !== undefined) -
        Number(a.related === j?.ref && a.related !== undefined),
    );
    return `${evidenceBlock(c.key)}${privateStats(c.key)}<h3>Hiring reports</h3>${es.length ? es.map((e) => `<p>${link(e.url, e.title)}${e.related !== undefined && e.related === j?.ref ? " · Similar role" : ""}<br>${esc(e.note)}</p>`).join("") : c.key === "helios-intelligence" ? "<p>The two filled roles have no published dates. We can’t estimate hiring frequency.</p>" : "<p>No hire reports on file. Hiring frequency is unknown.</p>"}`;
  }

  function recordCheck(k) {
    let j = allJobs.find((x) => x.id === k);
    show(
      "Check listing status",
      `<p>${link(j.url, j.title)} · ${esc(co(j.co).name)}</p><p>Open the listing, check whether applications are still available, then record what you saw. This saves an observation for ${fmt(today())} in this browser.</p><div class="actions">${button("present:" + j.id, "Still listed", "act dark")}${button("absent:" + j.id, "No longer listed")}</div><h3>Check history</h3>${(
        state.observations[k] || []
      )
        .slice()
        .reverse()
        .map(
          (h) =>
            `<div class="hist">${fmt(h.date)} · ${h.open ? "Listed" : "No longer listed"} · Your check</div>`,
        )
        .join(
          "",
        )}<div class="hist">${fmt(j.original || j.checked)} · Listed in source snapshot</div><div class="actions">${button("job:" + k, "Back to details")}${state.observations[k]?.length ? button("undo:" + k, "Undo last check") : ""}</div>`,
    );
  }
  function checkAction(a, k) {
    if (a === "observe") return recordCheck(k);
    if (a === "undo") state.observations[k].pop();
    else
      (state.observations[k] ??= []).push({
        date: today(),
        open: a === "present",
      });
    persist();
    render();
    recordCheck(k);
  }

  function detail(id) {
    let j = allJobs.find((j) => j.id === id);
    if (!j) return dialog.close();
    let c = co(j.co),
      source = j.source || c.dates;
    let reason = j.past
      ? "The advertised summer has passed. Ask about the next intake."
      : j.generic
        ? "This is an open invitation to pitch a role, with no specific vacancy to assess."
        : j.days == null
          ? "We could not verify a posting date."
          : j.days >= 90
            ? "This listing is at least 90 days old by the source date. Check with the team before investing time in an application."
            : j.days >= 30
              ? "This listing falls in the 30–89 day range. Ask whether interviews are still running."
              : "The source date is within 30 days of our check.";

    const { pay, exp, equity, visa, type, skills, description } = metadata(j);
    const blocks = [
      ["pin", "Location", j.where],
      ["Jobs", "Type", type],
      ["cash", "Salary", pay],
      ["chart", "Equity", equity],
      ["layers", "Experience", exp],
      ["globe", "Visa", visa],
    ];
    const saved = state.saved.includes(id);
    show(
      "Job details",
      `<section class="profile">
 <div class="job">${logo(c)}<div>${button("co:" + c.key, esc(c.name), "company")}<div class="meta">${c.batch === "Added" ? "Ashby" : "YC " + c.batch}</div></div></div>
 <h3>${esc(j.title)}</h3><p>${tagline(c)}</p>
 <div class="specifics">${blocks.map(([icon, name, value]) => `<div><span>${I(icon, 16)}${name}</span><b>${esc(value || "Unconfirmed")}</b></div>`).join("")}</div>
 ${skills.length ? `<div class="tags">${skills.map((s) => `<span class="tag">${esc(s)}</span>`).join("")}</div>` : ""}
 <div class="actions"><a target="_blank" rel="noopener noreferrer" class="act dark" href="${esc(j.url)}">${j.co === "mem0" && !j.board ? "View careers" : j.archived || j.past ? "View original listing" : j.url.includes("ycombinator.com") ? "Apply on YC" : "View and apply"} ${I("out", 16)}</a>${button("save:" + id, I("Saved", 16) + (saved ? "Saved" : "Save job"), "act " + (saved ? "selected" : ""))}${button("log:" + id, tracked(id) ? "Edit application" : "Log application")}</div>
 </section>
 <div class="columns"><div>
 <h3>About the role</h3>
 ${description ? `<p>${esc(description)}</p>` : ""}
 <p>${link(j.url, "Full description and requirements ↗")}</p>
 ${j.id.startsWith("f") && !j.board ? `<div class="tiny">Summary by Ghostcheck. Check terms against the original listing. Additional details from the ${link("https://obby.in/yc-jobs/fall-2026", "Obby F26 index")}.</div>` : ""}
 <h3>Hiring signals</h3>${evidenceHTML(c, j)}
 </div><aside>
<div class="box"><div class="line"><strong>${j.days == null ? "Listing age unknown" : j.days + (j.days === 1 ? " day" : " days") + " at last check"}</strong></div><p>${reason}</p>${j.archived ? "<p>Archived after a check found the role missing. Age reflects the last time it was listed.</p>" : ""}</div>
 <div class="line item"><span>${j.board ? "Last published" : "Reported listing date"}</span><b>${j.date ? link(j.board ? j.url : source, fmt(j.date)) : "Unknown"}</b></div><div class="line item"><span>Last checked</span><b>${fmt(j.closed || j.checked)}${j.observed ? " · You" : ""}</b></div><div class="line item"><span>Company</span>${button("co:" + c.key, esc(c.name) + " · " + list(c.key).length + " listings", "link")}</div>
 <div class="tiny">${j.date ? "Age uses the " + esc(new URL(j.board ? j.url : source).hostname.replace("www.", "")) + " date. Continuous availability is unverified." : "We do not infer a posting date from a missing date."}${j.first ? " First observed on this board " + fmt(j.first) + "." : ""}</div>
 ${j.co === "crustdata" && j.ref !== undefined ? `<p>The ${link(c.careers, "company careers page")} ${[6, 7].includes(j.ref) ? "also names this role." : "did not name this exact role on December 23. Its application link points to YC."}</p>` : ""}
 ${j.observed && !j.date ? "<p>First recorded " + fmt(j.original) + ". Listing dates remain unknown.</p>" : ""}
 ${j.board ? "" : button("observe:" + id, "Record a listing check", "link")}
 </aside></div>
 `,
    );
  }
  function companyView(k) {
    const closed = allJobs.filter((j) => j.archived && j.co === k),
      c = co(k),
      n = list(k).length,
      sz = team(c),
      log = hist(c),
      delta = log.length >= 2 ? sz - log.at(-1).size : null;
    show(
      c.name,
      `<p>${tagline(c)}</p><div class="job">${logo(c)}<div><strong>${n} listings · ${sz === "—" ? "Team size unknown" : sz + " people"}</strong><div class="meta">${c.batch === "Added" ? "Added board" : "YC " + c.batch} · Checked ${fmt(c.checked)}</div></div></div>
 <div class="box"><b>${sz > 0 ? (n / sz).toFixed(2) + " listings per person" : "Ratio unavailable"}</b><p>${list(k).filter((j) => j.days >= 90).length} listings dated 90+ days ago. ${sz > 0 && n > sz ? "There are more listings than reported team members. " : ""}A posting can represent multiple hires or an ongoing search.</p>${button("view:" + k, "View jobs", "link")}</div>
 <h3>Team size over time</h3>${log.map((h) => `<div class="line hist"><span>${fmt(h.date)} · ${link(h.source, h.source === c.yc ? "YC profile" : "Observation")}</span><b>${h.size} people</b></div>`).join("")}
 <p>${delta === null ? "Two dated counts are needed to measure change." : `Net change since ${fmt(log.at(-1).date)} is ${delta > 0 ? "+" : ""}${delta}. Hires and departures can offset each other.`}</p>
 ${button("track:" + k, "Add team count", "link")}${evidenceHTML(c)}${button("join:" + k, "Add hiring evidence", "link")}
 ${closed.length ? "<h3>Archived listings</h3>" + closed.map((j) => "<p>" + button("job:" + j.id, esc(j.title), "link") + "</p>").join("") : ""}
 <h3>Sources</h3><p>${[c.yc && link(c.yc, "YC jobs"), c.careers && link(c.careers, "Careers page"), c.board && link("https://jobs.ashbyhq.com/" + c.board, "Ashby")].filter(Boolean).join(" · ")}</p>
 ${c.board ? button("add:" + k, I("reload", 16) + "Check Ashby board") : ""}`,
    );
  }
  function form(action, key) {
    let c = co(key),
      board = action === "add",
      join = action === "join";
    show(
      board
        ? "Track an Ashby board"
        : join
          ? "Add hiring evidence"
          : "Record a team count",
      `<p>${board ? "Enter a public Ashby board URL or board name, such as resend. A successful check replaces this company’s current list with public Ashby postings. Saved snapshots are retained." : esc(c.name) + " · Use a dated public source."}</p><form class="fields">${
        board
          ? `<label>Ashby board<input required name="slug" value="${esc(c?.board)}" placeholder="https://jobs.ashbyhq.com/resend"></label>${c ? "" : '<label>Company name (optional)<input name="name" maxlength="65"></label>'}<label>Import board JSON (optional)<input type="file" name="upload" accept=".json,application/json"></label>`
          : `${join ? '<label>Role or team<input required name="title" maxlength="100"></label>' : '<label>Reported team size<input required name="size" type="number" min="1" max="10000000"></label>'}<label>Observation date<input required type="date" name="date" value="${today()}" max="${today()}"></label><label>Public source URL<input required type="url" name="url" placeholder="https://…" pattern="https://.*"></label>`
      }
 <div class="tiny">Changes are saved in this browser.</div><span role="alert" class="warn"></span><button class="act dark" type="submit">${board ? "Check board" : "Save observation"}</button></form>`,
    );
    const form = dialog.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      let fields = Object.fromEntries(new FormData(form)),
        b = form.querySelector("button"),
        err = form.querySelector(".warn");
      if (!board) {
        if (
          !URL.canParse(fields.url) ||
          new URL(fields.url).protocol !== "https:"
        )
          return (err.textContent = "Use an HTTPS source URL.");
        if (join)
          state.joins.push({
            user: true,
            co: key,
            url: fields.url,
            title: fields.title,
            note: "User-added hiring report · " + fmt(fields.date),
          });
        else {
          if (hist(c).some((h) => h.date === fields.date))
            return (err.textContent =
              "There is already a count for this date.");
          (state.history[key] ??= []).push({
            date: fields.date,
            size: Number(fields.size),
            source: fields.url,
          });
        }
        persist();
        render();
        companyView(key);
        return;
      }
      let slug = fields.slug
        .trim()
        .replace(/^https?:\/\/jobs\.ashbyhq\.com\//i, "")
        .split(/[/?#]/)[0];
      if (!/^[\w-]{1,70}$/.test(slug))
        return (err.textContent =
          "Use a board name or a jobs.ashbyhq.com link.");
      let match = companies.find(
        (v) => v.board?.toLowerCase() === slug.toLowerCase(),
      );
      let k = match?.key || "ash-" + slug.toLowerCase();
      b.disabled = true;
      b.textContent = "Checking…";
      try {
        let data;
        if (fields.upload?.size) {
          const bundle = JSON.parse(await fields.upload.text());
          if (
            !bundle.jobs?.length ||
            bundle.jobs.some(
              (j) =>
                !j.jobUrl
                  ?.toLowerCase()
                  .startsWith(
                    "https://jobs.ashbyhq.com/" + slug.toLowerCase() + "/",
                  ),
            )
          )
            throw Error("Use a nonempty Ashby feed for this board.");
          data = await (await feed(slug, bundle)).json();
        } else if (location.protocol === "file:") {
          const response = await feed(slug);
          data = await response.json();
        } else {
          let response = await fetch("/api/board/" + encodeURIComponent(slug));
          if (
            !response.headers.get("content-type")?.includes("application/json")
          )
            response = await feed(slug);
          data = await response.json();
        }

        if (!form.isConnected || !dialog.open) return;
        if (!data.jobs) throw Error(data.error || "No board data returned.");
        const prev = list(k);
        const fresh = data.jobs.map((j) => {
          let old = prev.find(
            (p) => p.url.split("/").at(-1) === j.url.split("/").at(-1),
          );
          return {
            ...j,
            id: old?.id || "b-" + k + "-" + encodeURIComponent(j.url),
            co: k,
            board: true,
            checked: data.checked,
            first: old?.first || data.checked,
          };
        });
        state.boards[k] = {
          key: k,
          slug,
          name: match?.name || fields.name?.trim() || slug,
          checked: data.checked,
          jobs: fresh,
          old: allJobs
            .filter(
              (p) =>
                p.board &&
                p.id.startsWith("b-") &&
                p.co === k &&
                (state.saved.includes(p.id) || tracked(p.id)) &&
                !fresh.some((j) => j.id === p.id),
            )
            .map((p) => ({ ...p, archived: true })),
        };
        persist();
        render();
        companyView(k);
      } catch (e) {
        err.textContent =
          (e.message || "Board unavailable.") +
          " If the board is blocked, open the feed link and import its JSON response.";
        let a = document.createElement("a");
        a.href = "https://api.ashbyhq.com/posting-api/job-board/" + slug;
        a.rel = "noopener noreferrer";
        a.target = "_blank";
        a.textContent = " Open feed";
        err.append(a);
        b.disabled = false;
        b.textContent = "Check board";
      }
    };
  }
  function reset() {
    clearFilters();
    role = "All";
    query = "";
    $("#q").value = "";
    company = "";
    risk = "";
    sort = "Evidence first";
    page = 1;
  }
  document.addEventListener("click", (e) => {
    let el = e.target.closest("[data-act],[data-row]");
    if (!el) return;
    let [a, k] = (el.dataset.act || el.dataset.row).split(":");
    if (a === "close") return dialog.close();

    if (a === "rankhow") return rankHow();
    if (a === "rankdetail") return rankDetail(k);
    if (a === "rankby" || a === "rankorder") {
      if (a === "rankby" && rankBy !== k) {
        rankBy = k;
        rankOrder = "high";
        if (rankBy === "reply") {
          previousRankingBatch = batch;
          batch = "";
        } else batch = previousRankingBatch;
      }
      if (a === "rankorder") rankOrder = k;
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
      if (k === "signal") risk = "";
      if (k === "location") locationFilter = "";
      if (k === "type") typeFilter = "";
      if (k === "experience") experience = "";
      if (k === "visa") visaFilter = "";
      if (k === "minimum") minimum = "";
      page = 1;
      return render();
    }
    if (a === "help") return help();
    if (a === "log") return logForm(k);
    if (a === "export") return downloadLog();
    if (a === "remove") {
      state.apps = state.apps.filter((x) => x.id !== k);
      persist();
      dialog.close();
      render();
      return;
    }
    if (a === "filter") {
      risk = k;
      page = 1;
      render();
      document.querySelector('[data-act="filter:' + k + '"]')?.focus();
      return;
    }
    if (["observe", "present", "absent", "undo"].includes(a))
      return checkAction(a, k);
    if (a === "job") return detail(k);
    if (a === "co") return companyView(k);
    if (["add", "track", "join"].includes(a)) return form(a, k);
    if (a === "save") {
      let saved = state.saved.includes(k);
      state.saved = saved
        ? state.saved.filter((x) => x !== k)
        : [...state.saved, k];
      persist();
      render();
      if (dialog.open) detail(k);
      else msg(saved ? "Removed from saved jobs" : "Job saved");
      return;
    }
    dialog.close();
    if (a === "home" || a === "go") {
      let prev = mode;
      if (prev === "Rankings" && rankBy === "reply")
        batch = previousRankingBatch;
      rankBy = "age";
      rankOrder = "high";
      mode = k || "Jobs";
      reset();
      batch =
        mode === "Saved"
          ? ""
          : a === "home" || prev === "Saved" || prev === "Applications"
            ? "F26"
            : batch;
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
      rankBy = "age";
      rankOrder = "high";
      mode = "Jobs";
      batch = co(k).batch;
      company = k;
    }
    if (a === "order") {
      sort = sort === "Oldest first" ? "Newest first" : "Oldest first";
      page = 1;
    }
    if (a === "next" || a === "prev") page += a === "next" ? 1 : -1;
    render();
    if (a === "next" || a === "prev" || a === "view")
      $("main").scrollIntoView();
  });
  document.onchange = (e) => {
    let v = e.target.value;
    switch (e.target.id) {
      case "batch":
        batch = v;
        company = "";
        break;
      case "company":
        company = v;
        break;
      case "risk":
        risk = v;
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
