# ZeroGrid

Send files between two browsers using a room code, invite link, or QR code. Neither person needs an account or a desktop app.

**[Try ZeroGrid](https://zerogrid-sigma.vercel.app/)** · [Run locally](#run-locally) · [How it works](#how-it-works) · [Deploy](#deploy-on-vercel)

![ZeroGrid Send screen with the file drop area](docs/send.png)

## Offline in the installed web app

1. While online, open the HTTPS site on both devices. Install it from the browser menu (iOS uses Share → Add to Home Screen). Launch the installed app online once on each device and wait for **Ready offline**.
2. Join the same private Wi-Fi or hotspot. Select **Offline** on both devices.
3. Sender chooses files and starts sending. Receiver selects **Receive → Start offline receive → Scan sender QR** inside ZeroGrid.
4. Sender selects **Scan reply QR** and scans the receiver’s screen. Keep both apps open until complete, then choose **Download**. If a camera is unavailable, import a QR screenshot or exchange the full pairing text through a trusted local channel.

Only exchange codes with your intended peer. Pairing data includes temporary connection details. Camera frames are decoded locally. This mode uses direct WebRTC without cloud signaling or relay. It needs a recent browser with service workers and compression streams. Clearing site data or browser storage eviction requires another online visit. Some hotspots block device discovery. If this happens, try the laptop-hosted option below. The normal six-digit code and invite link only work in Online mode.

Test with Chrome installed using `npm run build` followed by `node tests/offline.mjs`. The test stops the page server, reloads two cached browsers, exchanges rendered QR images and checks downloaded bytes. It uses the same test-only Chrome mDNS flag as the LAN test.

## Share without internet

Prepare the host laptop once while online with Node.js 22.12+ and npm.

    npm ci
    npm run build:lan

Connect both devices to a trusted private Wi-Fi network or hotspot. Internet access is optional. On the laptop run:

    npm run lan

Choose the adapter shared with the other device. Open the printed private URL, select files and start sending. Scan the invite QR on the receiver or paste the full invite link. Choose **Start receive**, then **Download**. A room code alone on the public website will not work. Keep both pages open. Stop the host with Ctrl+C.

The local build uses no cloud signaling, STUN or TURN services. The laptop serves the UI and pairing over HTTP, so use a trusted network and keep the link private. WebRTC carries file data. Never expose port 4180 publicly. Guest network isolation, firewalls or browser restrictions can prevent direct connections. Rebuild after changing the frontend. The regular Vercel build remains separate.

If direct pairing stalls, stop the host, run **npm run lan:compat** and use the new URL. This optional mode forwards **unencrypted** file data through the laptop over local WebSockets. Use only non-sensitive files on a trusted private hotspot. Connections expire after ten minutes. There is no automatic fallback.

For browser smoke tests install Chrome and run `npm install --no-save --package-lock=false playwright-core` after building LAN. Run `node tests/lan-browser.cjs --compat` and `node tests/lan-browser.cjs`. The direct loopback test disables Chrome mDNS address masking for that test process only. Verify real devices separately.

## Share a file

1. **Sender** — Choose **Send** and drop files into the panel. Review the list, remove anything you don’t need, then start the transfer.
2. **Pair** — Share the six-digit code or invite link privately, or let the receiver scan the QR code. A new production room can take about two minutes to prepare.
3. **Receiver** — Open the link or enter the code under **Receive**. Keep both tabs open until the transfer finishes, then save each file.

<details>
<summary>See the Receive screen</summary>

![ZeroGrid Receive screen with room code entry](docs/receive.png)

</details>

## How it works

The signaling service introduces the browsers. File bytes travel over a WebRTC data channel, either directly or through a TURN relay. The signaling API does not store files.

```mermaid
flowchart TB
  A[Sender] <-->|Offer and answer| S[Room and signaling API]
  B[Receiver] <-->|Offer and answer| S
  S --> D[(Room state)]
  A <-->|Direct WebRTC| B
  A <-.->|If needed| T[TURN relay]
  T <-.-> B
```

The sender splits files into 16 KiB chunks and pauses when the outgoing buffer grows too large. The receiver assembles the chunks in browser memory and acknowledges receipt. A completed transfer means the browser received the data. Saving it to disk is a separate step.

| Current limit | What to expect |
| --- | --- |
| 100 files, 512 MiB total | Split larger selections into smaller batches. |
| Browser memory | Smaller transfers may work better on phones. |
| 10-minute room lifetime | Create a fresh room if pairing expires. |
| Relay availability | Quotas and network restrictions can prevent a connection. |

Keep the invite private. Anyone with the code may be able to join first. A successful cross-network transfer alone does not identify whether the connection used TURN.

## Run locally

Use Node.js 22.12+ or 24 with npm. From a terminal, run

```sh
git clone https://github.com/VANSH-7474/zerogrid.git
cd zerogrid
npm ci
npm run server
```

In a second terminal in the same folder, run

```sh
npm run dev
```

Open the Vite URL in two tabs. Send a small file in one tab and join from the other. Vite proxies `/api` to the local Node server on port 3001. Local development uses STUN only. Rooms disappear when the server restarts. A localhost invite won’t open the sender’s server on another device.

## Deploy on Vercel

Import the repository as a Vite project with the repository root as the project directory. Use `npm run build` and output directory `dist`. Configure these server-side variables before deploying.

| Variable | Value |
| --- | --- |
| `KV_REST_API_URL` | Redis-compatible REST endpoint for room state |
| `KV_REST_API_TOKEN` | REST access token |
| `METERED_DOMAIN` | Metered host such as `example.metered.live`, without a URL scheme |
| `METERED_SECRET_KEY` | Server credential for issuing temporary TURN credentials |

Keep secrets out of Git and avoid the client-exposed `VITE_` prefix. Production requests relay credentials before establishing the peer connection. New credentials can require a 130-second wait. The local in-memory server is intended for development.

## Verify changes

```sh
node --test tests/turn-ice.test.mjs
npm run build
```

The handler tests mock the relay provider and room store. For an end-to-end check, send a small file between Wi-Fi and mobile data, compare the original and received files, and inspect the selected ICE candidate pair to verify relay use.

## Code guide

| Path | Responsibility |
| --- | --- |
| `src/components/` | File queue, room screens, progress and downloads |
| `src/transfer.js` | WebRTC negotiation, chunking and acknowledgements |
| `server/index.cjs` | Local signaling |
| `api/` | Production rooms, signaling and TURN credentials |
| `tests/` | Mocked TURN handler tests |
