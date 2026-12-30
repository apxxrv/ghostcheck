import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../", import.meta.url)));
const read = (p) => readFileSync(p, "utf8"),
  embed = (p) => readFileSync("assets/" + p).toString("base64");
const fonts = ["Inter-400", "Inter-700", "EBGaramond-400"]
  .map((f) => {
    const [family, weight] = f.split("-");
    return (
      "@font-face{font-family:" +
      family +
      ";font-weight:" +
      weight +
      ";font-style:normal;font-display:swap;src:url(data:font/woff2;base64," +
      embed(f + ".woff2") +
      ') format("woff2")}'
    );
  })
  .join("\n");
const notice = ["inter", "eb-garamond"]
  .map((f) => read("assets/OFL-" + f + ".txt"))
  .join("\n");
const css = fonts + "\n" + read("src/board.css") + "\n" + read("src/insights.css") + "\n" + read("src/companion.css") + "\n" + read("src/directory.css") + "\n" + read("src/top.css") + "\n/*\n" + notice + "*/";
const part = read("src/template.html")
  .replace("__STYLE__", () => css)
  .split("__SCRIPT__");
const marks = Object.fromEntries(
  readdirSync("assets/companies")
    .filter((f) => f.endsWith(".png"))
    .map((f) => [
      f.slice(0, -4),
      "data:image/png;base64," + embed("companies/" + f),
    ]),
);
const app =
  read("src/data.js") +
  "\n" +
  read("src/client.js")
    .replace("__DETECTIVE__", () => embed("detective.webp"))
    .replace("/* DIRECTORY */", () => read("src/directory.js"))
    .replace("/* INSIGHTS */", () => ["tracking","posts","insights"].map(name=>read("src/"+name+".js")).join("\n"))
    .replace("__MARKS__", () => JSON.stringify(marks))
    .replace("__CATALOG__", () =>
      JSON.stringify(JSON.parse(read("src/catalog.json"))),
    );
if (part.length !== 2 || /<\/script/i.test(app))
  throw Error("Bad page template");
const worker =
  app + "\n" + read("src/history.js") + "\nexport const daily=" + read("src/daily.json") + ";\nconst layout=" + JSON.stringify(part) + "\n" + read("src/server.js");
mkdirSync("worker", { recursive: true });
writeFileSync("worker/index.js", worker);
const { html, daily } = await import("../worker/index.js");
mkdirSync("static", { recursive: true });
writeFileSync("static/index.html", html(daily));
