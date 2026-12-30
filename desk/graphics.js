// The one template for every post: the headline on purple, then the companies' logos counting up,
// where a company with no new job in 6 months turns into a ghost. Only the words, numbers and logos change.
const graphic = { seconds: 6, still: 4.6 };
// LinkedIn gets a tall GIF. X gets a square video, the size its own media guide recommends:
// https://docs.x.com/x-api/media/quickstart/best-practices
const shapes = {
  linkedin: { w: 1080, h: 1350, out: 800, fps: 20, title: 96, label: 21, most: 25 },
  x: { w: 1080, h: 1080, out: 720, fps: 30, title: 78, label: 26, most: 18 },
};
const ghostShape = new Path2D("M3 16a13 13 0 1 1 26 0v10q0 6-5 3l-4-3q-4 6-8 0l-4 3q-5 3-5-3Z");
const ghostEyes = new Path2D("M11.5 13v4m9-4v4");
const pictures = new Map();

// Loads a logo once. A logo that can't load shows the company's first letter instead.
function picture(src) {
  if (!src) return null;
  if (!pictures.has(src))
    pictures.set(src, fetch(src, { cache: "reload" }).then((r) => (r.ok ? r.blob() : null)).then((b) => b && createImageBitmap(b)).catch(() => null));
  return pictures.get(src);
}
const clamp = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x));
const spring = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(9 * x));
const count = (n, unit) => `${n.toLocaleString("en-US")} ${n === 1 ? unit.replace(/s$/, "") : unit}`;
const spanText = (d) => (d < 60 ? count(d, "days") : d < 365 ? count(Math.floor(d / 30), "months") : count(Math.floor(d / 365), "years"));

// Keeps a crowded graphic readable. Ages are thinned out evenly, so the share of ghosts stays true. Counts keep the highest.
function thin(logos, most) {
  if (logos.length <= most) return logos;
  const sorted = [...logos].sort((a, b) => a.value - b.value);
  if (logos[0].unit !== "days") return sorted.reverse().slice(0, most);
  const even = Array.from({ length: most }, (_, i) => sorted[Math.floor(((i + 0.5) / most) * sorted.length)]);
  return even.map((_, i) => even[(i * 7 + 3) % most]);
}

// Gets a post ready and returns draw(canvas, t), which paints the moment t. The last moment matches the first, so it loops.
// post: {head, mark, line, logos: [{name, logo, value, unit}]}. date is the text at the bottom right.
async function prepare(post, date, shape = shapes.linkedin) {
  const logos = await Promise.all(thin(post.logos, shape.most).map(async (c, i) => ({ ...c, image: await picture(c.logo), wait: ((i * 7) % 11) / 11, days: c.unit === "days" })));
  await Promise.all([document.fonts.load("700 20px Inter"), document.fonts.load("400 20px Inter")]);
  const { w: W, h: H } = shape, pad = 64, room = W - pad * 2;
  const ctx = document.createElement("canvas").getContext("2d");
  const font = (c, px, weight) => {
    c.font = `${weight} ${px}px Inter`;
    c.letterSpacing = `${px * (weight === 700 ? -0.04 : -0.015)}px`;
  };
  const wrap = (text, mark) => {
    const at = mark ? text.indexOf(mark) : -1, end = at + (mark || "").length, gap = ctx.measureText(" ").width, rows = [[]];
    let x = 0, i = 0;
    for (const word of text.split(" ")) {
      const wide = ctx.measureText(word).width;
      if (x && x + wide > room) {
        rows.push([]);
        x = 0;
      }
      rows.at(-1).push({ word, x, marked: at >= 0 && i < end && i + word.length > at });
      x += wide + gap;
      i += word.length + 1;
    }
    return rows;
  };
  // The headline takes at most four lines, so there is always room for the logos.
  let px = shape.title, head;
  for (; ; px -= 2) {
    font(ctx, px, 700);
    head = wrap(post.head, post.mark);
    if (head.length <= (px > shape.title * 0.77 ? 3 : 4) || px <= 50) break;
  }
  font(ctx, 33, 400);
  const line = post.line ? wrap(post.line) : [];
  const headTop = 60, lineTop = headTop + head.length * px * 1.06 + 22;
  const top = lineTop + line.length * 45 + 34, bottom = H - 122;
  // Picks the number of columns that makes the logos biggest, favoring rows that come out even.
  let cols = 1, size = 0, best = 0;
  for (let c = 1; c <= logos.length; c++) {
    const each = (bottom - top) / Math.ceil(logos.length / c);
    const s = Math.min((room - (c - 1) * 34) / c, each / 1.28, each - 54, 470), score = logos.length % c ? s * 0.85 : s;
    if (score > best + 0.5) [cols, size, best] = [c, s, score];
  }
  const rows = Math.ceil(logos.length / cols);
  const gapX = cols > 1 ? Math.min((room - cols * size) / (cols - 1), size * 0.6) : 0;
  const label = Math.max(shape.label, Math.min(size * 0.17, 54)), tall = size + label * 1.4;
  const gapY = rows > 1 ? Math.min((bottom - top - rows * tall) / (rows - 1), 60) : 0;
  // Labels that would touch lose their first words, so "11 sponsored jobs" becomes "11 jobs", then "11".
  font(ctx, label, 700);
  const fits = (short) => logos.every((x) => x.days || ctx.measureText(short(x)).width <= (cols > 1 ? size + gapX - 14 : room));
  const labels = [(x, n) => count(n ?? x.value, x.unit), (x, n) => count(n ?? x.value, x.unit.split(" ").at(-1)), (x, n) => (n ?? x.value).toLocaleString("en-US")];
  const labelOf = labels.find(fits) || labels[2];
  const left = pad + (room - cols * size - (cols - 1) * gapX) / 2;
  const down = top + Math.max(0, (bottom - top - rows * tall - (rows - 1) * gapY) / 2);

  const ghost = (c, x, y, s, blink = 1) => {
    c.save();
    c.translate(x, y);
    c.scale(s / 32, s / 32);
    c.fillStyle = "#cdb8ff";
    c.fill(ghostShape);
    c.translate(0, 15 * (1 - blink));
    c.scale(1, blink);
    c.strokeStyle = "#25154f";
    c.lineWidth = 3.4;
    c.lineCap = "round";
    c.stroke(ghostEyes);
    c.restore();
  };

  return (canvas, t) => {
    const c = canvas.getContext("2d"), scale = canvas.width / W;
    c.setTransform(scale, 0, 0, scale, 0, 0);
    c.globalAlpha = 1;
    c.textAlign = "left";
    c.fillStyle = "#5a34c8";
    c.fillRect(0, 0, W, H);
    font(c, px, 700);
    head.forEach((row, i) => {
      for (const w of row) {
        c.fillStyle = w.marked ? "#d9c8ff" : "#fff";
        c.fillText(w.word, pad + w.x, headTop + px * 0.84 + i * px * 1.06);
      }
    });
    font(c, 33, 400);
    c.fillStyle = "#d3c5ff";
    line.forEach((row, i) => row.forEach((w) => c.fillText(w.word, pad + w.x, lineTop + 28 + i * 45)));
    ghost(c, pad - 3, H - 78, 38);
    font(c, 30, 700);
    c.fillStyle = "#fff";
    c.fillText("will-they-ghost-you.vercel.app", pad + 48, H - 48);
    font(c, 25, 400);
    c.fillStyle = "#d3c5ff";
    c.textAlign = "right";
    c.fillText(date, W - pad, H - 48);
    c.textAlign = "center";

    const back = smooth((t - 5.45) / 0.5);
    logos.forEach((x, i) => {
      const col = i % cols, row = Math.floor(i / cols), px0 = left + col * (size + gapX), py = down + row * (tall + gapY);
      const begin = 0.5 + x.wait * 0.5, run = clamp((t - begin) / 2.1);
      // Days pass slowly at first and then faster, so a week and six years both read well.
      const most = Math.log1p(Math.max(x.value, x.days ? 180 : 0));
      const now = x.days ? Math.min(x.value, Math.round(Math.expm1(run * most))) : Math.round(x.value * smooth(run));
      const gone = x.days && x.value >= 180, turn = begin + (Math.log1p(180) / most) * 2.1;
      const g = gone ? spring((t - turn) / 0.8) * (1 - back) : 0;
      if (g < 0.45) {
        const s = size * (1 - 0.45 * clamp(g)), o = (size - s) / 2;
        c.save();
        c.globalAlpha = clamp(1 - g * 2.2);
        c.beginPath();
        c.roundRect(px0 + o, py + o, s, s, s * 0.22);
        c.fillStyle = "#fff";
        c.fill();
        c.clip();
        if (x.image) {
          const fit = s / Math.max(x.image.width, x.image.height), iw = x.image.width * fit, ih = x.image.height * fit;
          c.drawImage(x.image, px0 + o + (s - iw) / 2, py + o + (s - ih) / 2, iw, ih);
        } else {
          font(c, s * 0.5, 700);
          c.fillStyle = "#5a34c8";
          c.fillText(x.name[0], px0 + size / 2, py + size / 2 + s * 0.18);
        }
        c.restore();
      }
      if (g > 0) {
        const float = Math.sin((t - turn) * 2.6 + i) * size * 0.035 * clamp(t - turn) * (1 - back), s = size * (0.55 + 0.5 * g);
        c.save();
        c.globalAlpha = clamp(g * 2.5);
        c.translate(px0 + size / 2, py + size / 2 + (1 - g) * size * 0.18 + float);
        c.rotate(float / size * 0.6);
        ghost(c, -s / 2, -s / 2, s, (t * 0.5 + i * 0.37) % 1 > 0.95 ? 0.15 : 1);
        c.restore();
      }
      c.globalAlpha = smooth((t - begin) / 0.3) * (1 - back);
      font(c, label, 700);
      c.fillStyle = gone && now >= 180 ? "#fff" : "#d3c5ff";
      c.fillText(x.days ? spanText(now) : labelOf(x, now), px0 + size / 2, py + size + label * 1.15);
      c.globalAlpha = 1;
    });
  };
}
