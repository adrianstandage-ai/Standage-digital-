// node demo/share.mjs <folder>     Writes public/forecast.js as a plain script (var Forecast, or module.exports) for our other apps.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs"; import { join } from "node:path";
const src = readFileSync(new URL("../public/forecast.js", import.meta.url), "utf8"), out = process.argv[2]; mkdirSync(out, { recursive: true });
writeFileSync(join(out, "forecast.js"), `/* Made from owner-app/public/forecast.js in the website repo. Change it there, not here. */\nvar Forecast = (function () {\n"use strict";\n${src.replace(/^export /gm, "")}\nreturn { forecast, plus, addMonths, gap, nextDay, GUESS, ENOUGH, STALE };\n})();\nif (typeof module !== "undefined") module.exports = Forecast;\n`);
