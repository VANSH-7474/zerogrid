# ZeroGrid

Peer-to-peer file sharing with a React/Vite client and a Node signaling server.

## Run locally

From the `zerogrid` directory, run `npm install` once. In one terminal run `npm run server`; in another run `npm run dev`. Open the printed Vite URL in two tabs. Vite proxies `/api` to the signaling server at 127.0.0.1:3001.

Choose files in Send, start the transfer and share the code or invite link. Keep the sender tab open. In Receive, enter the code or link and save each file after completion.

## Architecture

`server/index.cjs` exchanges WebRTC offers and answers in short-lived rooms; it does not receive file bytes. Rooms expire after ten minutes and are lost on restart. Role tokens protect signaling after creating or joining.

`src/transfer.js` sends metadata and 16 KiB chunks over a WebRTC data channel, with backpressure and a receiver acknowledgement.

## Limits and deployment

Transfers are limited to 100 files and 512 MiB total. Received data is buffered in browser memory. Both peers must remain online. Local development uses STUN only. Production requires a configured Metered TURN relay; preparation takes about two minutes. The free relay quota is shared and counts both ingress and egress, so quota or network restrictions can still prevent a transfer.

The local setup and localhost links are for one-machine testing. For cross-device use, serve HTTPS and proxy `/api` to the signaling server. The in-memory server and short codes are not hardened for public deployment; add access controls, rate limiting and monitoring first.

## Production TURN

Configure `METERED_DOMAIN` (the app's `*.metered.live` host) and `METERED_SECRET_KEY` as server-only Vercel environment variables, alongside `KV_REST_API_URL` and `KV_REST_API_TOKEN`. Never put the secret in client code or the repository.

The server creates room-scoped credentials expiring after four hours and caches them in the room. The client waits 130 seconds for propagation. Metered Free provides 500 MB/month of shared relay traffic counting both upload and download.

Run `node --test tests/turn-ice.test.mjs` for mocked handler tests. Verify a real TURN-only connection and a transfer across different networks before release.