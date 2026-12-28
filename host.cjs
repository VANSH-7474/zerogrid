const http = require("node:http");
const os = require("node:os");
const fs = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const signal = require("./server/index.cjs");
const privateIP = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/;
const choices = Object.entries(os.networkInterfaces()).flatMap(
  ([name, entries]) =>
    entries
      .filter((x) => x.family === "IPv4" && privateIP.test(x.address))
      .map((x) => ({ name, ip: x.address })),
);
function start(ip, port = 4180, ready = console.log) {
  const compat = process.argv.includes("--compat");
  const prefix =
    (compat ? "/local/" : "/direct/") + randomBytes(16).toString("hex") + "/";
  const mime = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".png": "image/png",
    ".woff2": "font/woff2",
    ".html": "text/html; charset=utf-8",
  };
  const server = http.createServer((req, res) => {
    const deny = () => {
      res.writeHead(404);
      res.end();
    };
    const host = ip + ":" + server.address().port;
    if (
      req.headers.host !== host ||
      !req.url.startsWith(prefix) ||
      (req.headers.origin && req.headers.origin !== "http://" + host)
    )
      return deny();
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
    );
    const file = req.url.slice(prefix.length) || "index.html";
    if (file.startsWith("api/")) {
      req.url = "/" + file;
      return signal(req, res);
    }
    if (
      req.method !== "GET" ||
      (file !== "index.html" &&
        !/^assets\/[\w.-]+\.(js|css|png|woff2)$/.test(file))
    )
      return deny();
    fs.readFile(path.join(__dirname, "dist-lan", file), (err, body) => {
      if (err) return deny();
      res.setHeader("Content-Type", mime[path.extname(file)]);
      res.end(body);
    });
  });
  if (compat) require("./server/pipe.cjs")(server, ip, prefix, signal.rooms);
  server.listen(port, ip, () =>
    ready("http://" + ip + ":" + server.address().port + prefix),
  );
  return server;
}
module.exports = start;
if (require.main === module) {
  if (!fs.existsSync(path.join(__dirname, "dist-lan", "index.html")))
    throw Error("Run npm run build:lan first");
  if (process.argv.includes("--compat"))
    console.warn(
      "Compatibility mode forwards unencrypted files via this laptop. Only use non-sensitive files.",
    );
  const launch = ({ ip }) =>
    start(ip, 4180, (url) => {
      console.log(
        "\nOpen this private link on the sender, then share the room QR with the receiver:\n\n" +
          url +
          "\n\nKeep this terminal open. Ctrl+C stops sharing.",
      );
    }).on("error", (e) => {
      console.error(
        "Cannot start on " +
          ip +
          " (" +
          e.code +
          "). Check your adapter or close the other host.",
      );
      process.exitCode = 1;
    });
  console.log(
    "ZeroGrid LAN | Use only on a trusted private hotspot. The local page uses HTTP.",
  );
  if (!choices.length) {
    console.error(
      "Connect to a private IPv4 Wi-Fi network or hotspot and try again.",
    );
    process.exitCode = 1;
  } else if (choices.length === 1) launch(choices[0]);
  else {
    choices.forEach(({ name, ip }, i) => console.log(i + 1, name, ip));
    const rl = require("node:readline").createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question("Choose the shared Wi-Fi or hotspot number: ", (v) => {
      rl.close();
      const adapter = choices[Number(v) - 1];
      if (adapter) launch(adapter);
      else console.error("Invalid selection. Restart to choose again.");
    });
  }
}
