// Draws the link preview card and the animation for posts from the live data.
// Needs Google Chrome and ffmpeg. Set CHROME if Chrome is somewhere else.
// Run `npm run share`. Add a folder to also save still frames there for a quick look.
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { roughDays } from "../worker/index.js";

process.chdir(join(import.meta.dirname, ".."));
const site = "will-they-ghost-you.vercel.app";
const chromePath = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const stillsOnly = process.argv[2];
const temp = mkdtempSync(join(tmpdir(), "share-"));

// Days since each company's newest open job, by the same rule the site uses.
const data = await (await fetch(`https://${site}/api/tracking`)).json();
const companies = data.companies
  .flatMap((c) => {
    const ages = (data.records[c.id]?.jobs || [])
      .map((j) => (j.date ? Math.round((Date.parse(data.day) - Date.parse(j.date)) / 864e5) : roughDays(j.ageLabel)))
      .filter((n) => Number.isFinite(n));
    return ages.length && c.logo ? [{ name: c.name, logo: c.logo, days: Math.max(0, Math.min(...ages)) }] : [];
  })
  .sort((a, b) => a.days - b.days);
const quiet = companies.filter((c) => c.days >= 180).length;

// Evenly spaced through the sorted list, so the share of ghosts matches the real share.
function sample(count) {
  const even = Array.from({ length: count }, (_, i) => companies[Math.floor(((i + 0.5) / count) * companies.length)]);
  return even.map((_, i) => even[(i * 7 + 3) % count]);
}
const ratio = `${Math.round((quiet / companies.length) * 100)}%`;
console.log(`${quiet} of ${companies.length} companies: ${ratio}. Checked ${data.day}.`);
const words = {
  headline: "Which YC startups are <em>actually</em> hiring?",
  result: `${ratio} haven’t posted a job on YC in 6 months.`,
  site,
};

const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", "--hide-scrollbars", "--allow-file-access-from-files", "--user-data-dir=" + temp, "about:blank"]);
try {
  const port = await new Promise((resolve, reject) => {
    chrome.on("error", reject);
    chrome.stderr.on("data", (d) => {
      const found = String(d).match(/127\.0\.0\.1:(\d+)/);
      if (found) resolve(found[1]);
    });
  });
  const [page] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((p) => p.type === "page");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve) => (socket.onopen = resolve));
  const waiting = new Map();
  let id = 0;
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      waiting.set(++id, (m) => (m.error ? reject(Error(m.error.message)) : resolve(m.result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  const run = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  };
  const shoot = async (file) => writeFileSync(file, Buffer.from((await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true })).data, "base64"));
  const open = async (kind, width, height, count, scale = 1) => {
    await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
    await run(`build(${JSON.stringify({ kind, companies: sample(count), ...words })})`);
  };
  await send("Page.navigate", { url: "file://" + join(import.meta.dirname, "share.html") });
  await new Promise((r) => setTimeout(r, 500));

  await open("card", 1200, 630, 16);
  await run("seek(4.2); document.querySelector('#answer').remove()");
  mkdirSync("public", { recursive: true });
  await shoot("public/card.png");

  await open("post", 1080, 1350, 25);
  if (stillsOnly) {
    mkdirSync(stillsOnly, { recursive: true });
    for (const t of [0, 1.8, 3, 6]) {
      await run(`seek(${t})`);
      await shoot(join(stillsOnly, `post-${t}.png`));
    }
  } else {
    const fps = 30, frames = 8 * fps;
    for (let i = 0; i < frames; i++) {
      await run(`seek(${i / fps})`);
      await shoot(join(temp, `f${String(i).padStart(3, "0")}.png`));
    }
    const input = ["-v", "error", "-y", "-framerate", String(fps), "-i", join(temp, "f%03d.png")];
    execFileSync("ffmpeg", [...input, "-c:v", "libx264", "-crf", "16", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "docs/images/share.mp4"]);
    execFileSync("ffmpeg", [...input, "-filter_complex", "fps=20,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160[p];[b][p]paletteuse=dither=none", "docs/images/share.gif"]);
  }
} finally {
  chrome.kill();
}
