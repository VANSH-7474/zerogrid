const { chromium } = require("playwright-core");
const start = require("../host.cjs");
const server = start("127.0.0.1", 0, async (url) => {
  let b;
  try {
    b = await chromium.launch({
      channel: "chrome",
      args: process.argv.includes("--compat")
        ? []
        : ["--disable-features=WebRtcHideLocalIpsWithMdns"],
    });
    const ctx = await b.newContext(),
      a = await ctx.newPage(),
      r = await ctx.newPage();
    await r.setViewportSize({ width: 360, height: 780 });
    const foreign = [];
    for (const p of [a, r]) {
      p.setDefaultTimeout(13000);
      p.on("pageerror", (e) => console.log(e.message));
      p.on("request", (q) => {
        if (!q.url().startsWith(url) && !q.url().startsWith("blob:"))
          foreign.push(q.url().split(":")[0]);
      });
    }
    await a.goto(url);
    const data = Buffer.alloc(180000, 76);
    await a.locator("input[type=file]").setInputFiles({
      name: "sample.txt",
      mimeType: "text/plain",
      buffer: data,
    });
    await a.getByText("Start send").click();
    const code = (await a.locator("section strong").last().innerText()).replace(
      / /g,
      "",
    );
    console.log("code length", code.length);
    await r.goto(url + "#receive=" + code);
    await r.getByText("Start receive").click();
    await r
      .getByText("Transfer complete", { exact: true })
      .waitFor({ timeout: 18000 })
      .catch(async (e) => {
        console.log(
          await a.locator("body").innerText(),
          await r.locator("body").innerText(),
        );
        throw e;
      });
    const [d] = await Promise.all([
      r.waitForEvent("download"),
      r.getByText("Download", { exact: true }).click(),
    ]);
    require("node:assert/strict").deepEqual(foreign, []);
    require("node:assert/strict").deepEqual(
      data,
      require("fs").readFileSync(await d.path()),
    );
    console.log("Download matched, no external requests");
  } catch (e) {
    console.log(e.message);
    process.exitCode = 1;
  } finally {
    await b?.close();
    server.close();
  }
});
