let postKind = "",
  shownPosts = [];
let pickedCompanies =
  typeof location === "undefined"
    ? []
    : (new URLSearchParams(location.search).get("companies") || "").split(",").filter(Boolean);
const postText = (p) => p.head + "\n\n" + p.line;

// The Insights page: pick companies on the left, get postable facts about them on the right.
// With nothing picked it shows the most striking facts across every company.
function insightView() {
  $(".hero h1").innerHTML = "Hiring insights";
  $(".hero p").textContent = "Pick a company and get facts you can post.";
  $("#q").placeholder = "Find a company";
  if (publicDirectory && !coverageData && !coverageError) {
    $("main").innerHTML =
      '<div class="empty" role="status">Loading the latest job checks…</div>';
    return;
  }
  const scroll = $(".picker-list")?.scrollTop || 0;
  const logs = { ...report.insights.logs, ...coverageData?.logs };
  const tracked = companies
    .filter((c) => c.checked)
    .sort((a, b) => a.name.localeCompare(b.name));
  pickedCompanies = pickedCompanies.filter((k) => tracked.some((c) => c.key === k));
  const chosen = pickedCompanies.length > 0;
  const feed = buildPosts(
    (chosen ? pickedCompanies.map(co) : tracked).filter((c) => companyRead(c.key).word !== unchecked).map((c) => ({
      c,
      jobs: list(c.key).filter((j) => !lapsed(j.checked)),
      gone: allJobs.filter((j) => j.co === c.key && j.archived),
      log: logs[c.key],
    })),
    chosen,
  );
  const kinds = Object.keys(postKinds).filter((k) => feed.some((p) => p.kind === k));
  if (chosen || !kinds.includes(postKind)) postKind = "";
  const rows = feed.filter((p) => !postKind || p.kind === postKind);
  const max = Math.ceil(rows.length / limit);
  page = Math.max(1, Math.min(page, max));
  shownPosts = rows.slice((page - 1) * limit, page * limit);
  const chip = (k, label) =>
    `<button data-act="insight:kind-${k}" aria-pressed="${postKind === k}">${label}</button>`;
  const card = (p, i) => {
    const at = p.head.indexOf(p.mark);
    return `<section class="post">
      <div class="line"><span class="flex">${p.c ? logo(p.c) + button("co:" + p.c.key, esc(p.c.name), "company") : ghost(30) + `<b>${chosen ? "Your picks" : "All companies"}</b>`}</span><span class="tiny">${postKinds[p.kind]}</span></div>
      <h3>${esc(p.head.slice(0, at))}<mark>${esc(p.mark)}</mark>${esc(p.head.slice(at + p.mark.length))}</h3>
      <p>${esc(p.line)}</p>
      <div class="line post-actions"><span class="flex">${button("insight:copy-" + i, "Copy post")}${button("insight:image-" + i, "Save image", "link")}</span>${p.url ? `<span class="tiny">${link(p.url, "Source ↗")}</span>` : ""}</div></section>`;
  };
  const found = tracked.filter((c) =>
    query.split(/\s+/).every((w) => (c.name + " " + c.key).toLowerCase().includes(w)),
  );
  const option = (c) => {
    const r = companyRead(c.key);
    return `<button class="pick" data-act="insight:pick-${esc(c.key)}" aria-pressed="${pickedCompanies.includes(c.key)}">${logo(c)}<span>${esc(c.name)}<small class="read ${r.tone}">${r.word}${r.age ? " · " + r.age : ""}</small></span>${I("check", 16)}</button>`;
  };
  // Pace needs weeks of checks, so say how far along the slowest picked company is.
  const last = [report.day, coverageData?.day || ""].sort().at(-1);
  const starts = (chosen ? pickedCompanies : tracked.map((c) => c.key))
    .map((k) => logs[k]?.since || last)
    .sort();
  const days = elapsed(chosen ? starts.at(-1) : starts[0], last) + 1;
  const waiting =
    days > paceDays
      ? ""
      : `<p class="tiny post-note">How often ${chosen && pickedCompanies.length === 1 ? esc(co(pickedCompanies[0]).name) : "each company"} opens a job, and how long its jobs stay up, needs ${paceDays} days of checks. This is day ${days}.</p>`;
  $("main").innerHTML = `<section class="posts">
    <aside class="picker" aria-label="Companies"><div class="line"><b>${chosen ? pickedCompanies.length + " picked" : number(tracked.length) + " companies"}</b>${chosen ? button("insight:none", "Clear", "link") : ""}</div>
      <div class="picker-list">${found.length ? found.map(option).join("") : `<p class="tiny">We don’t track a company with that name yet.</p>`}</div></aside>
    <div class="post-feed">
    ${chosen ? `<div class="tags">${pickedCompanies.map((k) => button("insight:pick-" + k, esc(co(k).name) + I("close", 13), "tag")).join("")}</div>` : `<div class="chips" aria-label="Kinds of facts">${chip("", "All")}${kinds.map((k) => chip(k, postKinds[k])).join("")}</div>`}
    ${rows.length ? `<div class="post-grid">${shownPosts.map(card).join("")}</div>` : `<div class="empty">${ghost(36)}<h3>Nothing to say yet</h3><p>We found no recent checks or posting dates for this pick.</p></div>`}
    ${waiting}
    ${pager(max)}
    </div>
    <footer><span>${trackingLabel()}${coverageError ? " · " + button("insight:retry", "Try again", "link") : ""} &nbsp; · &nbsp; A job that comes down may be filled, paused or dropped. We can’t tell which.</span></footer></section>`;
  const options = $(".picker-list");
  if (options) options.scrollTop = scroll;
}

// Draws one fact as a 1200 × 675 image, the size X shows without cropping.
// The company logo sits top right. A logo that fails to load is left out.
async function postImage(p) {
  await document.fonts.ready;
  const src = p.c && (marks[p.c.key] || p.c.logo);
  // Fetched fresh, because a copy cached by the page can't be drawn on an image we save.
  const picture =
    src &&
    (await fetch(src, { cache: "reload" })
      .then((r) => (r.ok ? r.blob() : null))
      .then((b) => b && createImageBitmap(b))
      .catch(() => null));
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext("2d");
  const ink = "#1b1730",
    purple = "#6337cc",
    muted = "#59546d";
  const font = (size, weight) => (ctx.font = `${weight} ${size}px Inter, sans-serif`);
  ctx.fillStyle = "#f5f3ff";
  ctx.fillRect(0, 0, 1200, 675);
  ctx.save();
  ctx.translate(60, 46);
  ctx.scale(1.5, 1.5);
  const body = new Path2D(
    "M1 29 V16 A15 15 0 0 1 31 16 V29 Q31 34 26 31 Q20 26 17 31 Q14 34 10 30 Q6 28 4 31 Q1 34 1 29",
  );
  ctx.fillStyle = "#bea7ff";
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.4;
  ctx.fill(body);
  ctx.stroke(body);
  ctx.fillStyle = ink;
  ctx.fillRect(10, 12, 3.8, 8);
  ctx.fillRect(19, 12, 3.8, 8);
  ctx.restore();
  if (picture) {
    const fit = 76 / Math.max(picture.width, picture.height),
      w = picture.width * fit,
      h = picture.height * fit;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(1064, 34, 76, 76, 18);
    ctx.fillStyle = "#fff";
    ctx.fill();
    ctx.clip();
    ctx.drawImage(picture, 1102 - w / 2, 72 - h / 2, w, h);
    ctx.restore();
  }
  ctx.fillStyle = ink;
  font(30, 700);
  ctx.fillText("Will They Ghost You?", 126, 83);
  const at = p.head.indexOf(p.mark),
    end = at + p.mark.length;
  let offset = 0;
  const words = p.head.split(" ").map((text) => {
    const start = offset;
    offset += text.length + 1;
    return { text, marked: start < end && start + text.length > at };
  });
  const lines = p.line.split("\n");
  const layout = (size) => {
    font(size, 700);
    const space = ctx.measureText(" ").width,
      out = [[]];
    let x = 0;
    for (const w of words) {
      const width = ctx.measureText(w.text).width;
      if (x && x + width > 1080) {
        out.push([]);
        x = 0;
      }
      out.at(-1).push({ ...w, x });
      x += width + space;
    }
    return out;
  };
  // Shrink long headlines until the whole post fits above the footer.
  let size = 78,
    head = layout(size);
  while (size > 40 && head.length * size * 1.18 + lines.length * 46 > 430) head = layout((size -= 4));
  let y = 150 + size;
  for (const row of head) {
    font(size, 700);
    for (const w of row) {
      ctx.fillStyle = w.marked ? purple : ink;
      ctx.fillText(w.text, 60 + w.x, y);
    }
    y += size * 1.18;
  }
  y += 8;
  font(33, 400);
  ctx.fillStyle = muted;
  for (const text of lines) {
    ctx.fillText(text, 60, y, 1080);
    y += 46;
  }
  font(25, 400);
  ctx.fillText("Checked " + fmt(p.c?.checked || report.day), 60, 632);
  ctx.textAlign = "right";
  ctx.fillText("will-they-ghost-you.vercel.app", 1140, 632);
  return canvas;
}

async function insightAction(k) {
  if (k === "retry") {
    loadCoverage();
    return;
  }
  if (k === "none" || k.startsWith("pick-")) {
    const key = k.slice(5);
    pickedCompanies =
      k === "none"
        ? []
        : pickedCompanies.includes(key)
          ? pickedCompanies.filter((v) => v !== key)
          : [...pickedCompanies, key];
    page = 1;
    if (publicDirectory)
      history.replaceState(
        null,
        "",
        "/insights" + (pickedCompanies.length ? "?companies=" + pickedCompanies.map(encodeURIComponent).join(",") : ""),
      );
    render();
    $(`[data-act="insight:${k}"]`)?.focus({ preventScroll: true });
    return;
  }
  if (k.startsWith("kind-")) {
    postKind = k.slice(5);
    page = 1;
    render();
    return;
  }
  const p = shownPosts[Number(k.split("-")[1])];
  if (k.startsWith("copy-")) {
    try {
      await navigator.clipboard.writeText(postText(p));
      msg("Post copied");
    } catch {
      show("Copy post", `<textarea readonly rows="6">${esc(postText(p))}</textarea>`);
    }
    return;
  }
  const canvas = await postImage(p);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = (p.c?.key || "yc") + "-" + p.kind + "-" + report.day + ".png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
