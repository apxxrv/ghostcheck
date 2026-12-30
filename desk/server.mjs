// The Boo app: a chat window on this Mac where Claude and Codex turn the live job data into posts.
// Only this Mac can reach it. It closes itself a minute after its window does.
import http from "node:http";
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { execFile, spawn } from "node:child_process";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { build } from "./data.mjs";
import { ask, check, logosOf, names } from "./agents.mjs";

const port = Number(process.env.PORT || 4280);
const root = join(import.meta.dirname, "..");
const folder = process.env.BOO_FOLDER || join(homedir(), "Library/Application Support/Boo");
const work = join(folder, "work"), saved = join(folder, "boo.json");
mkdirSync(work, { recursive: true });

// Everything that should survive closing the app.
// Posts: {id, maker, head, mark, line, company, sql, logos, sources, check, tiles, before, caption, day, posted}.
// tiles are the logos to draw. A post with a day is in the plan.
let state = { next: 1, messages: [], posts: [] };
if (existsSync(saved)) state = JSON.parse(readFileSync(saved, "utf8"));
let data = null, ready = null, db = "", fetched = 0, loading = null, dataError = "";
const running = {}, windows = new Set();
let idle;

const dateText = (d) => new Intl.DateTimeFormat("en-CA").format(d);
const today = () => dateText(new Date());
const isDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d || "") && !Number.isNaN(Date.parse(d));
const weekdays = () =>
  Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 864e5)).filter((d) => d.getDay() % 6).map(dateText);

const view = () => ({
  messages: state.messages,
  posts: state.posts,
  running: Object.fromEntries(Object.entries(running).map(([k, v]) => [k, v.step])),
  loading: !!loading,
  dataError,
  data,
  ready,
});
const send = () => {
  const text = `data: ${JSON.stringify(view())}\n\n`;
  for (const w of windows) w.write(text);
};
function save() {
  writeFileSync(saved + ".new", JSON.stringify(state));
  renameSync(saved + ".new", saved);
  send();
}
// Checks a post against the newest data and picks its logos. When the data has moved on, the graphic keeps
// the logos and date from the last time its numbers matched. Posts already published stay as they were.
async function inspect(p) {
  if (p.posted) return;
  p.check = { ...(await check(db, p, Object.values(data.companies).map((c) => c.name))), day: data.day };
  if (!p.check.ok && p.asOf) return;
  p.tiles = await logosOf(db, p);
  p.asOf = p.check.ok ? data.day : undefined;
}
// The post that is always there: the share of companies gone quiet, worked out from today's data.
async function evergreen() {
  const d = new DatabaseSync(db, { readOnly: true });
  const { all, quiet } = d.prepare("SELECT count(quiet_days) 'all', sum(quiet_days >= 180) quiet FROM companies").get();
  d.close();
  const ratio = `${Math.round((quiet / all) * 100)}%`;
  return { id: 0, head: `${ratio} of hiring YC startups haven’t posted a job on YC in 6 months`, mark: ratio, line: `That’s ${quiet} of the ${all} we’ve checked and could date.`, check: { day: data.day }, tiles: await logosOf(db, {}) };
}

// Gets the newest data, then runs every saved post's query again, so posts whose numbers moved stand out.
function refresh() {
  loading ||= (async () => {
    dataError = "";
    send();
    const file = join(work, `jobs-${Date.now()}.db`);
    try {
      data = await build(file);
      db = file;
      fetched = Date.now();
      if (!Object.keys(running).length) for (const f of readdirSync(work)) if (f.startsWith("jobs-") && join(work, f) !== db) rmSync(join(work, f));
      ready = await evergreen();
      await Promise.all(state.posts.map(inspect));
    } catch (e) {
      dataError = e.name === "TypeError" || e.name === "TimeoutError" ? "Can’t reach the live site. Check your connection." : e.message;
    } finally {
      loading = null;
      save();
    }
  })();
  return loading;
}

// What each of them sees: the recent chat, the posts on screen and the new request.
function brief(text, target) {
  const chat = state.messages.slice(-11, -1).map((m) => `${m.from === "you" ? "Person" : names[m.from]}: ${m.text}`);
  // Only the post being changed is sent in full, which keeps requests small.
  const posts = state.posts.slice(0, 20).map((p) => JSON.stringify(p.id === target ? { number: p.id, head: p.head, line: p.line, company: p.company, sql: p.sql, logos: p.logos } : { number: p.id, by: names[p.maker], head: p.head }));
  return [
    `TODAY\n${today()}, data from ${data.day}`,
    chat.length && `CHAT SO FAR\n${chat.join("\n")}`,
    posts.length && `POSTS ON SCREEN\n${posts.join("\n")}`,
    `REQUEST\n${target ? `Change post ${target}: ` : ""}${text}`,
  ].filter(Boolean).join("\n\n");
}

// asks is [{maker, text}]. Each one gets its own request, at the same time.
async function turn(asks, target) {
  if (!data || Date.now() - fetched > 15 * 60_000) await refresh();
  if (!data) {
    state.messages.push({ from: "app", text: dataError });
    return save();
  }
  const file = db;
  await Promise.all(
    asks.map(async ({ maker, text }) => {
      const stop = new AbortController();
      running[maker] = { step: "Thinking", stop };
      send();
      try {
        const answer = await ask(maker, {
          db: file,
          folder: work,
          text: brief(text, target),
          signal: stop.signal,
          step(s) {
            if (running[maker].step === s) return;
            running[maker].step = s;
            send();
          },
        });
        const added = [], fresh = [];
        for (const { replaces, day, ...post } of answer.posts) {
          if (!post.head.includes(post.mark)) post.mark = "";
          if (!data.companies[post.company]) post.company = null;
          post.sources = post.sources.filter((s) => /^https?:\/\//.test(s.url));
          await inspect(post);
          if (isDay(day) && day >= today()) post.day = day;
          // Each one only rewrites its own posts. A rewrite of the other's post is added as a new one.
          const old = state.posts.find((p) => p.id === (target ?? replaces) && p.maker === maker);
          if (old && !added.includes(old.id)) {
            const { before, ...was } = old;
            Object.assign(old, post, { before: was, caption: undefined });
            added.push(old.id);
          } else {
            const id = state.next++;
            fresh.push({ id, maker, ...post });
            added.push(id);
          }
        }
        state.posts.unshift(...fresh);
        state.messages.push({ from: maker, text: answer.reply });
      } catch (e) {
        const signedOut = /401|authenticat|not logged in|log ?in/i.test(e.message);
        state.messages.push({ from: maker, failed: true, signedOut, text: stop.signal.aborted ? "Stopped." : signedOut ? `${names[maker]} is signed out on this Mac.` : e.message.slice(0, 300) });
      } finally {
        delete running[maker];
        save();
      }
    }),
  );
}

const actions = {
  ask({ text, who, target }) {
    text = String(text || "").trim().slice(0, 4000);
    who = Object.keys(names).filter((n) => who?.includes(n));
    const post = target && state.posts.find((p) => p.id === target);
    if (post) who = [post.maker];
    if (!text || !who.length || Object.keys(running).length) return;
    state.messages.push({ from: "you", text, target: post?.id });
    save();
    turn(who.map((maker) => ({ maker, text })), post?.id);
  },
  stop() {
    for (const r of Object.values(running)) r.stop.abort();
  },
  refresh: () => void refresh(),
  // Shares the empty weekdays of the next seven days between the ones that are switched on.
  week({ who }) {
    who = Object.keys(names).filter((n) => who?.includes(n));
    const days = weekdays().filter((d) => !state.posts.some((p) => p.day === d && !p.posted));
    if (!who.length || !days.length || Object.keys(running).length) return;
    state.messages.push({ from: "you", text: "Fill my week" });
    save();
    const asks = who.map((maker, i) => ({ maker, days: days.filter((_, n) => n % who.length === i) })).filter((a) => a.days.length);
    turn(asks.map(({ maker, days }) => ({ maker, text: `Write one post for each of these days, and set its day: ${days.join(", ")}. Give each a different angle, and don't repeat a post on screen.` })));
  },
  // Opens Finder on the last copied file, for sites where dragging works and pasting doesn't.
  show() {
    if (made) spawn("open", ["-R", made]);
  },
  plan({ id, day, posted }) {
    const p = state.posts.find((x) => x.id === id);
    if (!p) return;
    if (day !== undefined) p.day = isDay(day) ? day : undefined;
    if (posted !== undefined) p.posted = posted ? today() : undefined;
    save();
  },
  async caption({ id, caption }) {
    const p = state.posts.find((x) => x.id === id);
    if (!p || !data) return;
    p.caption = String(caption).trim() || undefined;
    p.asOf = undefined;
    await inspect(p);
    save();
  },
  async edit({ id, head, line }) {
    const p = state.posts.find((x) => x.id === id);
    if (!p || !data || !String(head).trim()) return;
    const { before, ...was } = p;
    Object.assign(p, { head: String(head).trim(), line: String(line).trim(), before: was, caption: undefined, asOf: undefined });
    if (!p.head.includes(p.mark)) p.mark = "";
    await inspect(p);
    save();
  },
  undo({ id }) {
    const i = state.posts.findIndex((x) => x.id === id);
    if (state.posts[i]?.before) state.posts[i] = state.posts[i].before;
    save();
  },
  remove({ id }) {
    state.posts = state.posts.filter((p) => p.id !== id);
    save();
  },
  restore({ post, at }) {
    if (post?.id && !state.posts.some((p) => p.id === post.id)) state.posts.splice(at, 0, post);
    save();
  },
  // Opens Terminal on the tool's own sign-in. The person finishes it there.
  signin({ who }) {
    if (!names[who]) return;
    const file = join(work, `sign-in-${who}.command`);
    writeFileSync(file, `#!/bin/zsh -f\nexport PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:${join(process.execPath, "..")}:$PATH"\n${who === "claude" ? "claude auth login" : "codex login"}\n`, { mode: 0o700 });
    spawn("open", ["-a", "Terminal", file]);
  },
};

// Turns the frames the window drew (JPEGs, one after another) into a video for X or a GIF for LinkedIn,
// then puts that file on the Mac's clipboard the way Finder does, so it still moves when pasted.
const makers = {
  x: ["mp4", "30", ["-vf", "scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709,format=yuv420p", "-c:v", "libx264", "-profile:v", "high", "-crf", "12", "-preset", "slow", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "-movflags", "+faststart"]],
  linkedin: ["gif", "20", ["-filter_complex", "split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=none"]],
};
let made = "";
async function animation(req, res, site, name) {
  if (!Object.hasOwn(makers, site)) return res.writeHead(404).end();
  const [kind, fps, options] = makers[site];
  made = join(work, `${name.replace(/[^a-z0-9-]/g, "").slice(0, 60) || "post"}.${kind}`);
  const path = { env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH}` } };
  const ffmpeg = spawn("ffmpeg", ["-v", "error", "-y", "-f", "mjpeg", "-framerate", fps, "-i", "pipe:0", ...options, made], path);
  let error = "";
  ffmpeg.stderr.on("data", (d) => (error += d));
  ffmpeg.stdin.on("error", () => {});
  const finished = new Promise((resolve) => ffmpeg.on("error", () => resolve("Install ffmpeg to copy animations: brew install ffmpeg")).on("close", (code) => resolve(code ? error.slice(-200) || "The animation failed." : "")));
  req.pipe(ffmpeg.stdin);
  const problem = await finished;
  if (problem) return res.writeHead(500, { "Content-Type": "text/plain" }).end(problem);
  await promisify(execFile)("osascript", ["-e", "on run a", "-e", "set the clipboard to (POSIX file (item 1 of a))", "-e", "end run", made]);
  res.writeHead(204).end();
}

const types = { ".html": "text/html;charset=utf-8", ".js": "text/javascript", ".woff2": "font/woff2", ".png": "image/png" };
const files = { "/": "desk/index.html", "/graphics.js": "desk/graphics.js" };

http
  .createServer(async (req, res) => {
    // Stops other websites from reaching the app through the browser.
    const here = [`127.0.0.1:${port}`, `localhost:${port}`];
    if (!here.includes(req.headers.host) || (req.headers.origin && !here.includes(req.headers.origin.replace("http://", "")))) return res.writeHead(403).end();
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname === "/events") {
      res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
      res.write(`data: ${JSON.stringify(view())}\n\n`);
      windows.add(res);
      clearTimeout(idle);
      return req.on("close", () => {
        windows.delete(res);
        if (!windows.size) idle = setTimeout(() => process.exit(), 60_000);
      });
    }
    if (req.method === "POST" && pathname === "/animation" && req.headers["content-type"] === "image/jpeg")
      return animation(req, res, new URL(req.url, "http://localhost").searchParams.get("for"), new URL(req.url, "http://localhost").searchParams.get("name") || "").catch((e) => res.writeHead(500).end(e.message));
    if (req.method === "POST" && Object.hasOwn(actions, pathname.slice(1))) {
      if (req.headers["content-type"] !== "application/json") return res.writeHead(415).end();
      let body = "";
      for await (const part of req) if ((body += part).length > 1e5) return res.writeHead(413).end();
      try {
        await actions[pathname.slice(1)](JSON.parse(body));
        return res.writeHead(204).end();
      } catch (e) {
        console.error(e);
        return res.writeHead(500).end();
      }
    }
    const file = files[pathname] || (pathname.startsWith("/assets/") && normalize(pathname).slice(1));
    if (req.method !== "GET" || !file || !(files[pathname] || file.startsWith("assets/")) || !existsSync(join(root, file))) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": types[extname(file)] || "application/octet-stream", "Cache-Control": "no-cache" }).end(readFileSync(join(root, file)));
  })
  .listen(port, "127.0.0.1", () => {
    console.log(`Boo is at http://127.0.0.1:${port}`);
    refresh();
  });
