# Plan: webcam mode that fits a free Vercel plan

Status: an idea to consider, written 2026-12-26. Nothing here is built or approved. It is not needed while the app runs on the laptop, where webcam mode costs nothing. It should be done before webcam mode is used for long nights on Vercel (see `plan_cloud.md`).

## The problem

The picture and sound go from phone to phone, so they cost the server nothing. What costs is the introduction: each phone holds an event stream open (`app/api/webcam/stream/route.ts`) for as long as webcam mode is on, and the server polls Turso once a second for each one.

Vercel [bills an instance's memory until its last request finishes](https://vercel.com/docs/functions/usage-and-pricing), including time spent only waiting. On the free Hobby plan an instance is [always 2 GB](https://vercel.com/docs/functions/configuring-functions/memory), and 360 GB-hours a month are included, which appear to be shared by every app on the account. Going over can pause the whole account, not only this app.

For a 10-hour night with one camera and one watcher:

| Design                                 | GB-hours a night | Nights until the limit |
| -------------------------------------- | ---------------- | ---------------------- |
| Today, both streams on one instance    | 20               | 18                     |
| Today, each stream on its own instance | 40               | 9                      |
| This plan                              | about 0.1        | Not a practical limit  |

The last row is an estimate: 1,800 requests of about 100 ms each. It has not been measured.

## The idea

Use the server only to introduce the phones, then let go of it. Two phones that are connected can tell each other everything else directly, over a WebRTC data channel on the connection they already have.

### Short requests instead of a stream

One short request replaces the event stream. It says "I am still here", and returns the signals waiting for this phone and whether a camera is running, or that this camera has been replaced. How often a phone asks depends on what it is doing:

| Phone   | Situation                                                    | Asks every |
| ------- | ------------------------------------------------------------ | ---------- |
| Either  | Connecting, or lost the other phone in the last 2 minutes    | 2 seconds  |
| Camera  | Otherwise, whether or not anyone is watching                 | 20 seconds |
| Watcher | No camera is running, or still not connected after 2 minutes | 10 seconds |
| Watcher | Connected, with frames arriving                              | Never      |

The camera has to keep asking while connected, because that is how it learns of a second watcher. At 20 seconds that is 1,800 requests in a 10-hour night, or about 54,000 a month if used every night, out of the 1,000,000 included.

### A data channel between the phones

- The camera adds a data channel to each connection before making its offer.
- `bye` goes over it, so stopping on purpose still does not sound the alarm.
- `bye` also goes through the server, as it does now, because a message sent just before a connection closes may not arrive. A watcher that loses the picture starts asking every 2 seconds, which finds that `bye` before the alarm's 5 seconds are up.

## What must not change

- **The alarm stays on the watching phone, and trusts only `framesDecoded` and `packetsReceived`.** The data channel is never evidence that the picture is live.
- The camera starts only from its Start button, and neither role is remembered.
- One camera at a time, and a replaced camera stays replaced.
- An answer is still matched to its offer by `offerId`, and an attempt under way still gets its 30 seconds.
- STUN only, no TURN relay.

## Details to get right

- **Presence.** A phone counts as gone after 30 seconds of silence (`GONE_AFTER_MILLISECONDS`), which is too close to a 20-second interval. Raise it to about 60 seconds.
- **A connected watcher is silent**, so the server will think it has gone, and `relaySignal` drops signals for phones that have gone. A `bye` must be queued regardless, or the server copy of it is lost exactly when it is needed.
- **Leaving.** The server now notices a closed stream. Without one, the phone has to say it is leaving, and one that vanishes is noticed only by its silence.
- **A frozen watcher** (a locked iPhone) resumes with a dead connection. Its existing watchdog notices that no frames arrive, which puts it back to asking every 2 seconds.
- **The database.** The `webcam_*` tables can stay as they are. `stream_id` is required, so fill it with an id made once per session on the phone. No migration is expected.

## The cost

- A watcher joining a camera that has been idle or already has a watcher may wait up to 20 seconds longer than now. Reconnecting after a loss the camera did not notice may wait as long.
- Recovery depends on both phones noticing a loss, so it needs testing on real phones rather than only between two Chrome windows.

## Steps

1. Add the short request beside the event stream, with tests of presence, replacement, and a `bye` to a silent watcher.
2. Move the camera and the watcher onto it, with the intervals above, and extend `tests/webcam/`. Check that a connected watcher makes no requests.
3. Add the data channel and send `bye` both ways.
4. Remove the event stream route and the polling loop in `services/webcam/signaling.ts`, and update `AGENTS.md`.
5. Try it on the real phones, with the old iPad as the camera: connect, stop on purpose, switch a phone from wifi to cellular, lock and unlock the watcher, restart the camera, and add a second watcher. Then leave it running overnight with someone also using another monitor.
6. Once on Vercel, compare a night's usage in its dashboard with the estimate above.

## Alternatives set aside

- **Cloudflare Durable Objects**, whose sockets can sleep while idle, would remove the polling altogether, but add another platform to run.
- **Keeping the introductions on the laptop** costs nothing, but fails when the laptop is off, and nights away are when webcam mode matters most.
