# ZeroGrid

**Share files across the internet or on a private hotspot with mobile data turned off.** No account required. For offline trips, open the app on both devices before you leave.

[![License MIT](https://img.shields.io/badge/license-MIT-98f5bc)](LICENSE)
[![WebRTC](https://img.shields.io/badge/transfer-WebRTC-252a2c)](#how-it-works)
[![Offline PWA](https://img.shields.io/badge/PWA-offline_ready-98f5bc)](#install-for-offline-use)

**[Open ZeroGrid](https://zerogrid-sigma.vercel.app/)** · [Install](#install-for-offline-use) · [Host on a laptop](#host-on-a-laptop) · [Run locally](#run-locally)

![ZeroGrid Send screen showing the mode switch and file drop area](docs/send.png)

## Choose a mode

| Mode | When to use it | Internet during transfer | Pairing |
| --- | --- | --- | --- |
| [Online](#share-online) | Devices are on different networks | Required | Six-digit code, invite link or one QR |
| [Offline](#share-offline) | Both devices have ZeroGrid cached and share Wi-Fi or a hotspot | No | Two QR scans inside ZeroGrid |
| [Laptop-hosted LAN](#host-on-a-laptop) | One device has no cached app and a laptop is prepared | No | Private local URL and invite QR |

**Limits** · Up to 100 files and 512 MiB total per transfer. Files are assembled in browser memory, so use smaller batches on phones. Keep both apps open and awake. Once the transfer completes, select **Download** for each file before closing the page.

## Install for offline use

While connected to the internet, open [ZeroGrid](https://zerogrid-sigma.vercel.app/) on **both devices**.

| Device | Installation steps |
| --- | --- |
| [Android · Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en) | Open the three-dot menu, choose **Install and create shortcut** or **Add to Home screen**, then **Install**. |
| [iPhone · Safari](https://support.apple.com/guide/iphone/iphea86e5236/ios) | Tap **Share**, choose **Add to Home Screen**, enable **Open as Web App** if shown, then tap **Add**. |
| [Desktop · Chrome](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DDesktop&hl=en) | Use the install icon in the address bar or open **More → Cast, save, and share → Install page as app**. |

Launch each installed app while still online and wait for **Ready offline**. This means the app is cached. It does not guarantee that the network allows direct connections. Before travelling, turn off mobile data and try a small file. Clearing site data or browser storage eviction may require another online visit.

## Share offline

Connect both devices to the same private Wi-Fi or hotspot and select **Offline** on both. Use the scanner **inside ZeroGrid**. The QR codes contain connection details and are only for the intended peer.

1. **Sender** — Select **Send**, choose files and press **Start send**. Leave the first QR visible.
2. **Receiver** — Select **Receive → Start offline receive → Scan sender QR**. Allow camera access and scan the first screen. A reply QR appears.
3. **Sender** — Select **Scan reply QR** and scan the receiver’s screen.
4. **Receiver** — When the transfer completes, select **Download**.

![Offline Receive screen showing Pair nearby and Start offline receive](docs/offline.png)

**No camera?** Use **Import QR image** with a screenshot, or expand **Use pairing text** and exchange the complete codes through a trusted local channel. Camera frames are decoded on the device.

**Stuck connecting?** Check both devices are on the same network. Guest networks and some hotspots isolate clients. Try another private network or the laptop-hosted option. Use a recent browser with service workers, WebRTC and compression streams.

## Share online

1. Choose **Online → Send**, select files and start sending. Preparing the relay can take about two minutes.
2. Share the invite link, QR or six-digit code privately. Someone else with the code could join first. Create a fresh room if the ten-minute pairing window expires.
3. The receiver opens the invite or enters the code under **Online → Receive**, selects **Start receive** and downloads each file after completion.

<details>
<summary>See the online Receive screen</summary>

![Online Receive screen showing the room code field](docs/receive.png)

</details>

## How it works

Pairing exchanges connection details. The file transfer uses a separate WebRTC data channel in the three standard modes.

```mermaid
flowchart TD
  A{Pairing mode} -->|Online| B[Cloud room and signaling API]
  A -->|Offline| C[Exchange offer and reply QR codes]
  A -->|Laptop LAN| D[Local signaling on the laptop]
  B --> E[Direct WebRTC]
  B --> F[WebRTC via TURN if needed]
  C --> E
  D --> E
  E --> G[Receiver assembles files in memory]
  F --> G
  G --> H[Download each file]
```

The sender splits files into 16 KiB chunks and pauses when the outgoing buffer grows too large. The receiver acknowledges completion. The signaling API does not store files. Only Online mode uses the cloud relay, subject to quota and network availability. The offline app caches its interface and QR decoder, excluding file data and API responses.

## Host on a laptop

Prepare once while online with Node.js 22.12+ or 24 and npm. From the repository root run

```sh
npm ci
npm run build:lan
```

On the shared private network, run `npm run lan`. Choose the matching adapter if prompted. Open the printed URL on the sender, choose files and start sending. Scan the invite QR on the receiver or paste the full link. Select **Start receive**, then **Download**. The public site cannot join a laptop room using its six-digit code.

The laptop serves the app and pairing over HTTP. Use a trusted network, keep the link private and never expose port 4180 publicly. Stop the host with Ctrl+C. Rebuild after frontend changes.

> [!WARNING]
> If direct pairing fails, stop the host and run `npm run lan:compat`. Use the new URL. This optional fallback forwards **unencrypted file data** through the laptop over local WebSockets. Use only non-sensitive files on a trusted private hotspot. Connections expire after ten minutes. ZeroGrid never switches to this mode automatically.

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

Keep secrets out of Git and avoid the client-exposed `VITE_` prefix. Online mode in production requests relay credentials before establishing the peer connection. New credentials can require a 130-second wait. The local in-memory server is intended for development.

## Verify changes

After `npm ci`, install Chrome for the browser checks and run

```sh
node --test tests/turn-ice.test.mjs
npm run build
node tests/offline.mjs
node tests/offline.mjs --camera
npm run build:lan
node tests/lan-browser.cjs
node tests/lan-browser.cjs --compat
```

The TURN tests mock the provider and room store. The offline tests stop the web server, reload two cached browsers, exchange QR images or simulated camera frames and compare downloaded bytes. The direct loopback tests disable Chrome mDNS address masking for the test process only.

Before a release, repeat the offline transfer on two physical devices with mobile data off. Separately test Online mode across networks and inspect the selected ICE candidate pair to confirm whether TURN was used.

## Code guide

| Path | Responsibility |
| --- | --- |
| `src/components/` | File queue, pairing screens, progress and downloads |
| `src/transfer.js` | WebRTC negotiation, chunking and acknowledgements |
| `src/signal.js` | Offline pairing data encoding and decoding |
| `sw.template.js`, `vite.config.js` | Production offline cache and build configuration |
| `host.cjs`, `server/` | Laptop hosting, local signaling and optional compatibility relay |
| `api/` | Online rooms, signaling and TURN credentials |
| `tests/` | TURN handler and browser transfer tests |

## License

[MIT](LICENSE) · Vansh (VANSH-7474)
