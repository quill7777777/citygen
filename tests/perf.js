import { chromium } from "playwright";
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--enable-unsafe-swiftshader"],
  });
  const page = await browser.newPage({
    viewport: {
      width: parseInt(process.env.W || 1280),
      height: parseInt(process.env.H || 720),
    },
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  page.on("pageerror", (e) => console.error(e));
  await page.goto("http://127.0.0.1:4173/" + (process.env.Q || ""));
  const t = Date.now();
  await page.waitForFunction(
    () => document.querySelector("#fps").textContent !== "–",
  );
  console.log(
    browser.version(),
    "first sample after",
    (Date.now() - t) / 1000,
    await page.evaluate(() => {
      let gl = city.getContext("webgl2");
      return [
        gl.getParameter(
          gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
        ),
        city.width,
        city.height,
        count.textContent,
        [...document.querySelectorAll("canvas")].map((c) => [
          c.width,
          c.height,
        ]),
      ];
    }),
  );
  async function run() {
    await page.waitForTimeout(2000);
    console.log(
      await page.evaluate(
        () =>
          new Promise((resolve) => {
            let start,
              times = [],
              last;
            function frame(now) {
              if (start === undefined) start = now;
              else times.push(now - last);
              last = now;
              if (now - start > 6000) {
                times.sort((a, b) => a - b);
                resolve({
                  frames: times.length,
                  seconds: (now - start) / 1000,
                  fps: (times.length * 1000) / (now - start),
                  median: times[times.length >> 1],
                  p95: times[Math.floor(times.length * 0.95)],
                });
              } else requestAnimationFrame(frame);
            }
            requestAnimationFrame(frame);
          }),
      ),
    );
  }
  await run();
  if (!process.env.STILL) {
    await page.evaluate(() =>
      document.querySelector("#modes button:last-child").click(),
    );
    await run();
  }
  await browser.close();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
