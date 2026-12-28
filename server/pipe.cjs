const { WebSocketServer } = require("ws");
module.exports = function attach(server, ip, prefix, rooms) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  server.on("upgrade", (req, socket, head) => {
    const host = ip + ":" + server.address().port;
    if (
      req.headers.host !== host ||
      req.headers.origin !== "http://" + host ||
      req.url !== prefix + "pipe"
    )
      return socket.destroy();
    wss.handleUpgrade(req, socket, head, (ws) => {
      const timer = setTimeout(() => ws.terminate(), 10000);
      ws.once("message", (buf) => {
        clearTimeout(timer);
        let auth;
        try {
          auth = JSON.parse(buf.toString());
        } catch {
          return ws.terminate();
        }
        const room = rooms.get(auth?.code);
        if (!room || !auth.token || Date.now() - room.created > 600000)
          return ws.terminate();
        const role =
          auth.token === room.sender
            ? "send"
            : auth.token === room.receiver
              ? "receive"
              : null;
        if (!role || room[role]) return ws.terminate();
        room[role] = ws;
        const other = role === "send" ? "receive" : "send";
        const expire = setTimeout(() => ws.close(), 600000);
        ws.on("close", () => {
          clearTimeout(expire);
          room[other]?.close();
          if (rooms.get(auth.code) === room) rooms.delete(auth.code);
        });
        ws.on("message", (data, binary) => {
          const target = room[other];
          if (!target || target.readyState !== 1) return ws.close();
          ws.pause();
          target.send(data, { binary }, (err) =>
            err ? ws.close() : ws.resume(),
          );
        });
        if (room[other]) {
          ws.send("ready");
          room[other].send("ready");
        }
      });
      ws.on("error", () => ws.terminate());
    });
  });
};
