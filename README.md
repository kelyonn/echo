<p align="center">
  <img src="docs/readme/banner.svg" width="100%" alt="Echo: users arranged around an MQTT broker, messages travelling in and out.">
</p>

<p align="center">
  <b>Real-time chat with no backend. The browser is the client; a broker is the wire.</b><br>
  <sub>Pick a username and talk. No account, no install, no database, and no backend beyond two small functions. Everything rides on MQTT over secure WebSockets.</sub>
</p>

<p align="center">
  <sub>
    <a href="#overview">OVERVIEW</a> &nbsp;·&nbsp;
    <a href="#quick-start">QUICK START</a> &nbsp;·&nbsp;
    <a href="#how-it-works-without-a-server">HOW IT WORKS</a> &nbsp;·&nbsp;
    <a href="#what-it-does">WHAT IT DOES</a> &nbsp;·&nbsp;
    <a href="#run-it">RUN IT</a> &nbsp;·&nbsp;
    <a href="#ship-it">SHIP IT</a>
  </sub>
</p>

<br>

<table>
  <tr>
    <td><sub>SERVER CODE</sub><br><b>Two small functions</b></td>
    <td><sub>DATABASE</sub><br><b>None</b></td>
    <td><sub>TRANSPORT</sub><br><b>MQTT over WSS</b></td>
    <td><sub>IDENTITY</sub><br><b>Your username</b></td>
    <td><sub>INSTALLABLE</sub><br><b>PWA</b></td>
  </tr>
</table>

<p align="center">
  <img src="docs/readme/demo.gif" width="100%" alt="Two browsers chatting through Echo in real time, each message appearing on the other screen.">
</p>

## Overview

Echo is a chat app with no backend of its own. Pick a username and start talking: a group room, direct messages, voice notes, files and reactions, with no account and no server of its own.

> [!NOTE]
> The broker only routes. Reactions, edits, deletes and presence are all messages, so every browser converges on the same conversation with nothing in the middle keeping state.

## Quick start

```bash
npm install
cp .env.example .env      # your MQTT broker's WebSocket URL
npm run dev               # http://localhost:5173
```

## Architecture

```mermaid
flowchart LR
    a["browser · ana"] <-- "WSS" --> broker[("MQTT broker")]
    b["browser · kai"] <-- "WSS" --> broker
    c["browser · mei"] <-- "WSS" --> broker
    broker --- t1["chat"]
    broker --- t2["oneToOne/ana_kai"]
    broker --- t3["users/+/status<br/>retained"]
```


## How it works without a server

Every client connects straight to a shared MQTT broker over TLS WebSockets and talks in topics. The broker routes; the browsers do everything else.

| Topic | Carries |
|---|---|
| `chat` | the general room |
| `oneToOne/<userA>_<userB>` | a direct conversation, one topic per pair |
| `users/<username>/status` | presence, as a **retained** message, so newcomers see who is already here |
| `<topic>/__typing` | ephemeral typing indicators |

Reactions, pins, replies, edits and deletes are messages too, broadcast to every peer, so every client converges on the same conversation without anything in the middle keeping state.

```
Browser ── React (Vite)
            ├─ MqttContext ───── WSS (TLS) ─────►  MQTT broker
            ├─ ChatPage    chat state, incoming messages, the composer
            │   ├─ chat/MessageItem   one message: bubble, toolbar, editor, receipts
            │   ├─ chat/Sidebar       chats, profile, sign-out
            │   └─ chat/ImageGallery  the lightbox
            ├─ utils/chat  parsing, local history, labels (unit-tested)
            └─ ToastContext
```

## What it does

<table>
  <tr>
    <td width="33%" valign="top"><b>Talk</b><br><sub>A general room and unlimited direct chats. Markdown, @mentions, slash commands, link preview cards, replies, edits, deletes, reactions and pins.</sub></td>
    <td width="33%" valign="top"><b>Share</b><br><sub>Voice notes, GIFs, an image lightbox, drag-and-drop files up to 10 MB, and a location on OpenStreetMap.</sub></td>
    <td width="33%" valign="top"><b>Disappear</b><br><sub>Disappearing messages and view-once images. Join and leave notices. Per-chat mute, sounds and OS notifications.</sub></td>
  </tr>
</table>

Dark and light themes, responsive down to a phone with iOS safe areas, and installable to the home screen.

## Run it

```bash
git clone https://github.com/kelyonn/echo.git && cd echo
npm install
cp .env.example .env.local   # local dev: your broker's WebSocket URL and credentials
npm run dev                  # http://localhost:5173
```

For local development only, `.env.local` can hold the broker settings:

```
VITE_MQTT_BROKER_URL=wss://your-broker:8884/mqtt
VITE_MQTT_USERNAME=...
VITE_MQTT_PASSWORD=...
```

Vite compiles every `VITE_*` value into the JavaScript it ships, so a deployed build never reads them. In production the browser asks [`api/broker.js`](api/broker.js) for the broker settings at runtime, and link previews go through [`api/preview.js`](api/preview.js), which keeps the linkpreview.net key on the server.

The HiveMQ Cloud free tier works as is: use its WebSocket endpoint, port 8884, path `/mqtt`.

## Ship it

Deploy to Vercel, which serves the static build and the two functions in `api/`. Set these as server-side environment variables, never with a `VITE_` prefix:

```
MQTT_BROKER_URL=wss://your-broker:8884/mqtt
MQTT_USERNAME=...
MQTT_PASSWORD=...
LINKPREVIEW_API_KEY=...          # optional, for link cards
ECHO_ALLOWED_ORIGINS=https://your-app.vercel.app
```

Anyone who can load the app can still connect to the broker, so give the broker account access to Echo's topics only. Serve it over HTTPS, which the PWA and browser notifications require.

| Command | |
|---|---|
| `npm test` | unit tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run format` | Prettier check |
