@./CLAUDE.private.md

# baby_app

Next.js PWA to control the devices in Laydon's nursery from a phone. Ported
from `~/code/baby_app_poc`, which is the reference for anything that once
worked but does not here.

## The room has a sleeping baby in it

Treat every device call as something that can wake a child.

- Never run a command against the Nanit camera without asking first — a night
  light coming on is not recoverable.
- Never toggle a plug to "check" something. Read-only `system.get_sysinfo`
  passthrough is fine; `set_relay_state` is not, unless asked.
- A page load must never _write_ to the camera. It renders cached state and
  opens the shared connection, which only ever reads — keep it that way.
- Starting a stream is the only camera _write_ a person can trigger here
  (`PUT_STREAMING`), from the audio button or the monitor page's picture.
  Neither touches the light, and neither may fire from a page load.
- **A tap on the Monitor tab counts as that press, and arriving on `/monitor`
  does not.** The distinction is the whole point, because the bottom nav
  restores the last tab on launch: a phone left on the monitor would otherwise
  wake the camera every time the app was opened. Only a real tap is recorded,
  in `components/navigation-tap.ts`, and it is deliberately a module variable
  so that a reload forgets it — putting it in `sessionStorage` would recreate
  the exact bug. The restore goes through `router.replace` and records
  nothing. Keep it that way.

## Webcam mode: two phones instead of the Nanit

For nights away from the nursery, the Monitor tab switches between **Nanit**
and **Webcam**. In webcam mode one phone is the camera and another watches it,
over WebRTC. The picture and sound go phone to phone and never through this
process; `services/webcam/signaling.ts` only introduces them, over one event
stream per phone and `sendWebcamSignalAction`. The camera slot and the
messages between phones are in Turso (`webcam_*` tables), and each stream polls
them once a second, so phones on different serverless instances still meet.
A stream ends itself after 280 seconds, inside Vercel's limit, and the phone's
`EventSource` reconnects without losing its place.

- **STUN only, no TURN relay, by choice.** Phones on a network that keeps its
  devices apart (hotel or guest wifi, some carriers) will not connect, and the
  watch screen says so rather than retrying forever.
- Neither role is remembered, and the camera starts only from its Start button.
  A tap on the Monitor tab in webcam mode is consumed and thrown away, so it
  cannot start the Nanit later when someone switches back.
- The watching phone trusts only what `getStats` says has arrived:
  `framesDecoded` and `packetsReceived`. **Never `video.currentTime` or
  `connectionState`.** Measured in Chrome on 2026-10-31: with frames stopped and
  even with the sender closed, `currentTime` goes on advancing and the state
  goes on saying `connected`. A frozen last frame looks exactly like a sleeping
  baby, so a picture or sound that stops for 5 seconds is reported and, unless
  turned off, sounds an alarm. A camera that is stopped on purpose says `bye`
  first, so that does not alarm.
- A new offer closes the attempt in progress on both phones, so the watcher
  only asks for one when there is no attempt under way or the current one has
  had 30 seconds. An answer repeats its offer's `offerId`, so a late one is
  ignored rather than applied to the connection that replaced it.
- Chrome hides a page's local address behind a `.local` name until it has
  microphone or camera permission (measured 2026-10-31), and a watcher has
  neither. The watch screen's "Try a direct wifi connection", offered after a
  failure, gets the permission and lets go of the microphone at once.
- Offers and answers carry their candidates (no trickle ICE), which keeps the
  exchange to one message each way.
- The alarm sets `navigator.audioSession` to `playback`, because iOS otherwise
  mutes Web Audio on the silent switch, and it wakes its audio context before
  every beep. The watch screen has a Test alarm button and says when the alarm
  cannot sound.
- The Nanit picture's alarm (`hooks/use-picture-watchdog.ts`) forgets a loss
  when the page is hidden or wakes from being frozen, because iPhone pauses the
  picture of a hidden page and a loss carried through it sounded all night
  over a picture that was fine. The cover over a lost picture has a Silence
  button, which lasts until the picture comes back.
- A page frozen by a locked iPhone cannot alarm, and nothing here fixes that.
  The watcher holds a wake lock, warns when it cannot, and owns up afterwards to
  time it was not monitoring. A real answer would be server-side detection and
  push notifications.
- First real use, 2026-10-30 (old iPad as camera): a Pixel 6 could not connect
  and an iPhone 12 mini lost the stream silently. The fixes have been run only
  between two Chrome contexts with fake media, not yet on those phones. The
  line of diagnostics at the bottom of the watch screen is there for that.
- Something to consider sometime, not approved or started:
  `plan_webcam_efficiency.md` replaces the streams held open all night with
  short requests, because on Vercel's free plan those streams would use up the
  month's memory allowance in 9 to 18 nights. It only matters once webcam mode
  is served from Vercel.

## Design in the dark

The phone is used in an unlit room at night. Keep large surfaces dim — no
bright backgrounds, borders or text that flip on when a device is on. Small
amber accents for state are fine.

Dim is not the same as low contrast. Text keeps WCAG AA (4.5:1) in both
themes, so secondary text is `text-muted` or `text-faint` and the amber accent
is `text-accent`, solid colours chosen per theme in `app/globals.css`, rather
than `text-foreground/50` or `opacity-50`, which pass in one theme and fail in
the other. Text on the black camera picture uses fixed colours instead
(`text-white/60`, `text-amber-500`), since that box is black in both themes.

## Two protocols, one cloud account

`TAPO_DEVICES` mixes device families and they are **not** interchangeable. Which
cloud a device is on is decided by the `appServerUrl` in its `TAPO_DEVICES`
entry, and `services/tapo/client.ts` routes on it: a `tplinknbu.com` host means the
NBU cloud, anything else means the Kasa one.

- `IOT.SMARTPLUGSWITCH` (HS-series, "Kasa"): plaintext `alias`, driven by
  `system.get_sysinfo` / `system.set_relay_state` through the cloud's
  `passthrough` method at `use1-wap.tplinkcloud.com`. This is what
  `services/tapo/client.ts` implements directly.
- `SMART.TAPOSWITCH` (S-series, "Tapo"): **base64-encoded `alias`**, and
  reachable only through the **NBU** cloud — see below. Decode S-series aliases
  before putting them in `TAPO_DEVICES`.

### The S-series switches work, through the NBU cloud

Verified end to end against a real S505 on 2026-08-20: read, write, and the
state read back. Round trip is about **130ms**, faster than the Kasa cloud.

**`tplinkcloud.com` cannot reach these devices and never could.** It lists them,
reports `status: 0`, and answers `-20571 "Device is offline"` for every request
shape — through the legacy endpoint _and_ through the signed V2 cloud. None of
that means the hardware is offline: NBU reports the very same devices as
`status: 1` and commands them instantly. `tplinkcloud.com` is a legacy mirror
that neither tracks nor relays Tapo devices. Do not spend time there.

The NBU API is `https://use1-app-server.iot.i.tplinknbu.com`, and its root is
**`/v1/`, not `/api/v2/`** — probing `/api/v2/...` there 404s, which is what
made earlier attempts look like dead ends. It is implemented in
`services/tapo/cloud-nbu.ts`:

- No HMAC signing. Two headers carry the session:
  `Authorization: ut|{token}` and `app-cid: app:Tapo:{terminalUuid}`, alongside
  `x-app-name`, `x-app-version`, `x-locale`, `x-net-type`, `x-ospf`, `x-strict`
  and `x-term-id`. The `app:` and `ut|` formats and every header name were read
  out of the Tapo Android app's dex constants
  (`com.tplink.iot.aiassistant.bean.see.sseclient.SSESession`) — they are not
  guesses, and the server rejects near-misses with a bare
  `403 "missing appCid or invalid"`.
- The `terminalUuid` in `app-cid` must be the one the session token was issued
  for.
- Devices are AWS IoT **things**, addressed by the same device id the Kasa
  cloud uses. `GET /v1/things?pageSize=50` lists them.
- Read: `GET /v1/things/shadows?thingNames={deviceId}` →
  `{shadows:[{state:{desired,reported},version}]}`. **`reported` is the truth**;
  `desired` is only what was last asked for.
- Write: `PATCH /v1/things/{deviceId}/shadows` with
  `{state:{desired:{on}},version}`. The version must be **exactly one past** the
  shadow's current one — anything else earns `11000 "Update version is smaller
than present version"`, which names `curVersion` so it can be retried.
  `GET`/`POST`/`PUT` on that path all answer `405`.
- NBU chains to the **same self-signed `tp-link-CA` root already pinned** for
  the app servers, so `pinnedRequest` in `cloud-v2-transport.ts` covers both
  clouds with no new certificate.

### Sign-in: the refresh token, not MFA

The NBU session token comes from the V2 cloud at `n-wap.i.tplinkcloud.com`, and
**`POST /api/v2/account/refreshToken` mints a fresh one with no second factor**,
from the `refreshToken` in the `tapo-v2-tokens` row of Turso's `stored_secrets`
table (moved there from `secrets/tapo-v2-tokens.json` on 2026-10-21; the file
is left in place as a copy). That is the normal
path and it needs nobody present; `services/tapo/cloud-nbu.ts` refreshes on a `401`
and retries once. Expired access tokens surface as `-20651 "Token expired"`.

Interactive login is therefore only needed if the refresh token itself is ever
lost, and **it is currently broken**: login answers `-20677 "MFA feature
enabled"` with an `MFAProcessId`, but **no code is ever sent** — confirmed
2026-08-20, nothing arrived by app notification or email, and the reply carries
`remainAttempts: 0`. There is no dispatch endpoint: `sendMFACode`,
`resendMFACode`, `getMFACode`, `sendVerificationCode` and `requestMFACode` all
answer `-20103`. So **guard the refresh token**. If it is lost, finding the real
MFA dispatch call means capturing the app's own traffic.

Other V2 details, still true: a successful login carries `result.errorCode: "0"`,
so treating any present `errorCode` as failure surfaces a bare "0" as the error;
requests are HMAC-SHA1 signed over `{contentMd5}\n{timestamp}\n{nonce}\n{path}`
with **path only, no query string**; app keys are access
`4d11b6b9d5ea4d19a829adbb9714b057`, secret `6ed7d97f3e73467f8a5bab90b577ba4c`,
fixed timestamp `9999999999`. `sendToTapoDevice` in `cloud-v2.ts` is the V2
passthrough — it is unused, and it cannot reach the S-series switches.

The session is written by the code, never by hand, and only by
compare-and-swap (`compareAndSwapStoredSecret`): two instances refreshing at
once cannot overwrite a newer session with an older one, and every value
replaced is kept in `stored_secret_history`, so a bad write can be undone by
hand. Backups of the old file are in `backups/`. An empty or malformed session
is treated as no session.

## State that is knowable, and state that is not

- A Kasa plug that answers **always** reports `relay_state`. Power is never
  unknown. Failure to reach a plug is a _reachability_ problem — model it as
  `isReachable: false`, never as an unknown power state.
- The Nanit night light cannot be _asked_ for its on/off state — `GET_CONTROL`
  is never answered (see README.md). It is knowable anyway, by holding the
  camera socket open: the camera announces every change, including ones made
  from the phone app, and an acknowledged write tells us what we just set.
  `services/nanit/connection.ts` keeps that connection and caches the result to
  `secrets/nanit-night-light.json`. Treat the cache as _last known_ rather than
  verified — a change made while the process was down is invisible until the
  next announcement.

Read every device independently and catch per device; one unreachable plug must
not take the whole page down.

## Do not reintroduce per-request Nanit connections

A socket per button press cost a token check, a REST call, a TLS handshake and a
3-second wait for announcements — seconds per press, and it closed before on/off
could ever be learned. Both the slowness and the old unknown state came from
that one decision. Everything goes through the shared connection.

## How this is deployed, and why it matters

**Since 2027-01-01 the app is split in two.** `baby.ryancwalsh.com` is served by
Vercel (`APP_ROLE=cloud`), which deploys every push to `main` by itself and
works with the laptop off. The laptop is the worker, at
`baby-worker.ryancwalsh.com` through the Cloudflare tunnel, and holds only what
Vercel cannot: the Nanit and the ecobee loop. It is still deployed by hand with
pm2, as below, so a change to the worker needs both. Lullabies are served from
Blob, and the laptop's `lullabies/` folder is a separate copy. See
`plan_cloud.md`.

The worker is one **long-lived Node process at home**. Not
serverless, and the difference is structural rather than cosmetic:

- The token and state files under `secrets/` are read and rewritten at runtime.
  A read-only or ephemeral filesystem breaks Nanit auth and the night light
  cache. (The Tapo V2 session has moved to Turso.) `secrets/` is gitignored, so it would not even be
  present in a git-based deploy.
- `services/nanit/connection.ts` holds a websocket open, sends keepalives and listens
  for announcements. Nothing about that survives a per-request runtime, and
  losing it costs both the quick presses and the knowable on/off state.
- The pending Tapo MFA `terminalUUID` lives in process memory, which is only
  sound because there is one process. Login rate limiting and the Kasa cloud
  token have already moved to Turso (`login_failures`, `stored_secrets`), as
  the first steps of `plan_cloud.md`.
- The night light's two-minute fade is a loop in this process, not in the
  browser — a phone freezes a backgrounded page's timers, so a fade driven from
  the page stalled the moment the screen locked. Pages only start and stop it
  and watch the steps arrive over the night light stream.

The move to serverless is planned in `plan_cloud.md`, whose "Next steps — start here" section says exactly where it stands and what to do next: the files and the
`terminalUUID` go to Turso, and the socket and the fade stay on the laptop as a
worker, reached at `/api/worker/*`. Follow its phases rather than porting
piecemeal. The tracking log
below is already on Turso and needs no rehoming.

The app is on the public internet through the tunnel, so `LOGIN_SECRET` is the
only thing in front of the nursery. Serve a production build rather than
`next dev`, which is slower and ships dev tooling.

That gate is the app's own login and it lives in `auth/`: `login.ts`, with the
rate limiting and password hashing that exist only to serve it. It is a
different concern from `services/nanit/auth.ts`, which is the device cloud's
own sign-in and belongs with its client.

Logging in also means choosing a user (Ryan, Katie, or Babysitter, from the
`users` table), stored on the phone beside the hash. A phone with a hash and no
user is signed out (`components/sign-out-without-user.tsx`). The user is
self-declared: the shared password is the only thing actually checked, so
`requireUser` says who is asking, not who is proven. Messages (`/messages`,
the `messages` table) go between the two parents only. Unread ones drop down
over every page in a drawer that takes every tap until each is checked off
(marked read one at a time) or the messages page is opened, which marks them
all read. A parent can edit or delete the messages they sent, and an edited one becomes unread again. A message is
deleted 48 hours after it was read, and never while unread, by whichever phone next asks for
messages (`storage/messages.ts`), so there is no cron job. The drawer sits under the `z-50` full-screen modes, so a phone left
as the webcam camera stays black. The settings tab is always last in the bottom
navigation, labelled with the user's nickname; the other tabs can be reordered
and hidden per phone in Settings.

### pm2 owns that process — never start one by hand

The process is a **pm2 app named `baby`**, running `bash -c 'cd
/home/rcwalsh/code/baby_app && yarn start'` on port **2026**. pm2 is what
restarts it after a crash or a reboot, so deploying is two steps:

```bash
yarn build && pm2 restart baby
```

**Only ever deploy from `main`.** Check out `main` and merge the work into it
first; never build and restart while a feature branch is checked out. The
working tree on this machine _is_ the deployment, so whatever is checked out
when `yarn build` runs is what the nursery gets — a branch left checked out
overnight is the app until someone notices. `/version.json` stamps the branch
alongside the commit, so a deploy that reports anything but `main` was done
from the wrong place.

Always delete local and remote branches after they're merged to `main`.

Do not deploy with a bare `yarn start`, `nohup` or `setsid`. Any of those puts a
**second** copy of the app on port 2026, and the failure is quiet rather than
loud:

- Whichever copy binds 2026 first wins, so pm2 can report `baby` **online**
  while the port is actually served by a stray — a deploy then appears to do
  nothing, because pm2 restarted a process that was not the one answering.
- `next-server` **releases the port on `SIGTERM` without exiting**. A killed
  stray disappears from `ss` but stays in `ps`, so "the port is free" is not
  evidence that anything was cleaned up. Check with `pgrep -af next-server` and
  follow up with `kill -KILL`.
- `yarn build` rewrites `.next` underneath whatever is already running, which
  leaves the live app serving a mix of old process and new chunks until it is
  restarted. That is fine as the first half of the deploy above, but it means a
  build is never a read-only "just checking it compiles" step while the nursery
  is being used.

`pm2 logs baby` for output; the files are `~/.pm2/logs/baby-{out,error}.log`.
`pm2 restart baby --update-env` if `.env` changed. Confirm a deploy landed by
reading `/version.json`, which the build stamps with the commit:

```bash
curl -s http://localhost:2026/version.json
```

## The tracking log lives on Turso

Sleeps, bottles, diapers, medicines, and the shared sleep-prediction settings replace the
Huckleberry app. They are the one part of the app whose data is not on this
machine: they live in the Turso database **`baby-app`** (Turso refuses
underscores in names), reached with `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`
in `.env.production.local`.

- `next dev` gets a local SQLite file instead, `database/tracking.db`, through
  envalid's `devDefault`, so trying the tracking pages out never writes to the
  real log. A production build has no default and refuses to start without the
  two variables.
- Migrations live in `MIGRATIONS` in `storage/migrations.ts`. On the laptop
  they run lazily, on the first query after the process starts, so a deploy
  needs no extra step. With `APP_ROLE=cloud` the running app never migrates; it
  refuses to start if one is pending, and `yarn migrate` (`scripts/migrate.ts`)
  runs them in the Vercel production build instead, uploading the dump to the
  Blob store under `backups/` and failing the build if that fails.
  Before any pending migration runs, the whole database is dumped as SQL to the
  gitignored `backups/`, the dump is replayed into an in-memory database, and
  the row counts are compared table by table; a mismatch aborts the migration.
- Keep migrations **additive** — new tables and new nullable columns, never a
  rename or a drop — so the build being replaced keeps working against the new
  schema, and a rollback is only a matter of deploying the old build. Add a new
  migration with a new name; never edit one that has already run.
- Times are stored as UTC ISO strings from `toISOString`, so comparing them as
  text orders them in time; the indexes and `ORDER BY`s rely on it.
- `storage/tracking-types.ts` is imported by the pages, so it must stay free of
  anything Node-only; the libsql client stays in `storage/database.ts`.
- The theme, the 12/24-hour clock, the date format, the order of the Track
  tiles (dragged in Settings), the text size on the
  tiles, on the add and edit pages, in the tracking list, and in the day calendar, which view the notepad button opens (whichever was last open), and whether a
  bottle is placed in the log at "touched lips" (the default) or "prepared" are per
  phone, in local storage (`components/phone-settings.tsx`), and so are the minutes after touched lips (or prepared, when touched lips is empty, which Resume then fills in with the prepared time) before the bottle tile offers Resume, which `TAPO_DEVICES` switches the Switches tab shows (all of them unless turned off), and any extra space under the tabs. The tabs sit above the iPhone home indicator through `env(safe-area-inset-bottom)`, which iOS reports as zero unless the viewport is `viewport-fit=cover`. The text sizes are
  a CSS `zoom` on the whole area, so everything in it grows together. The prediction method and wake windows are
  shared, in the `settings` table.
- The notes page at `/notes`, linked from the footer, is one shared markdown document in the same database, edited in Milkdown. It saves itself, refuses a save when someone else saved in between, and keeps earlier versions as reverse patches (`storage/notes-history.ts`).
- The log has three views: the day calendar at `/tracking/day` (the default),
  the tracking list at `/tracking/list`, and the reports at `/tracking/reports`.
  An entry opened from the calendar carries `?from=day&date=` so its form
  returns to that day.
- The reports (`components/tracking-reports.ts`) group night sleeps into
  nights by the evening they began on (a sleep before noon belongs to the
  evening before). Each gap between night sleeps is a waking, and it counts as
  fed when a bottle falls in it or up to 15 minutes before it. A day or night
  still going on is charted but left out of the averages.
- The service worker caches CSS by URL, and `next dev` keeps the same CSS URL
  when the content changes, so a browser that has opened the dev server before
  can show stale styles. Unregister the worker in that browser rather than
  hunting for a Tailwind bug.
- Next-sleep predictions, for a 2-nap day only (the `three_nap_wake_window_minutes` column is left over and unused), are in `components/sleep-predictions.ts`: last wake +
  the wake window for however many naps there have been today. A nap is a sleep
  that starts between 07:00 and 19:00 and lasts under 4 hours; everything else
  is night, which is broken up by feeds and logged as several sleeps.
- None of this touches a device, so the sleeping-baby rules do not apply to the
  tracking pages — but a dev server still opens its own Nanit socket from the
  bottom nav, so they apply to running one.
- `next.config.ts` sets `agentRules: false`, because otherwise `next dev`
  writes its own block into this file whenever it sees a coding agent.

## Working here

- Each top-level folder is named for what it holds: `services/{nanit,tapo}/`
  are the clients for the two external services, `services/webcam/` the
  signaling for webcam mode, `constants/` the app-wide values, `auth/` the
  app's own login, `audio/` the browser audio behind the noise page,
  `storage/` the files and the database the app keeps besides `secrets/`.
- Lullabies live in the private Vercel Blob store `baby-app-lullabies`, under
  `lullabies/`, reached with `BLOB_READ_WRITE_TOKEN` in `.env.production.local`.
  Private blobs cannot be fetched by URL, so they are served by
  `app/api/lullabies/`, behind the login. A phone uploads a recording straight
  to Blob (a Vercel function refuses bodies over 4.5 MB), and the server then
  turns the WebM or MP4 into an mp3 with ffmpeg. The old `lullabies/` folder is
  kept on the laptop only as a backup. `next dev` reads `.env`, which has no
  Blob token, so the lullabies do not load there unless one is added. They are
  named for when they were made, in UTC like every stored time here, and the
  pages show that name in the phone's own time zone (`storage/timestamps.ts`).
  Database backups are named in UTC the same way. Their order, dragged by
  the handle on each row, is shared by every phone in `settings.lullaby_order`
  (`storage/lullaby-order.ts`), and it is the order they play in.
  A track hands over to the next 0.4 seconds before it ends, while it is
  still playing, from a copy of the next file fetched into memory
  (`hooks/use-prefetched-track.ts`). On a Pixel 6 with the screen off, a
  track that was left to end and then load the next over the network went
  silent (reported 2026-12-15), so keep that gap closed.
- The thermostat page is reached by holding the Switches tab, or tapping it
  again while it is already the page on screen.
- `yarn typecheck`, `yarn lint`, `yarn test`, `yarn prettier --write <files>`.
  All offline and safe to run. Yarn, not npm; `--exact` when adding. Tests are
  in `tests/`, on Vitest and jsdom. The fakes in `tests/webcam/fakes.ts` copy
  what real Chrome was measured doing, so keep them honest rather than
  convenient.
- `yarn dev` is safe to run beside the live app, and is the way to look at a
  change without touching the nursery: `next.config.ts` gives the dev server
  its own `distDir` of `.next-dev`, so it cannot rewrite the `.next` the pm2
  process is serving, and it binds 3000 rather than 2026. What it does still
  share is the camera: a dev process opens its own Nanit websocket beside the
  live one, and the camera counts both against its connection limit — so do not
  leave one running, and remember the sleeping-baby rules apply to it exactly
  as they do to the deployed app.
- `constants/environment.ts` validates lazily via envalid. That once meant `next
build` ran without secrets present, but no longer: `APP_TITLE` is read by
  `app/layout.tsx` and `app/manifest.ts`, both of which prerender, so a build
  now touches `getEnvironment()` and needs a full `.env` beside it. Envalid
  validates the whole object at once, so a missing `NANIT_PASSWORD` fails the
  build just as a missing `APP_TITLE` would.
- Pages reach the Nanit only through the worker's `/api/worker/*` routes, via
  `components/worker-client.ts`, never through server actions, so that pages
  served from Vercel can still reach the laptop. `NEXT_PUBLIC_WORKER_ORIGIN`
  says where the worker is (empty means the page's own origin, as on the laptop
  today). `hooks/use-worker-status.ts` tells every page whether this phone can
  reach it; while it cannot, the night light and temperature show the last
  known state from Turso, dimmed, and the Monitor tab offers Webcam mode. A tab
  tap while the worker is offline is thrown away, never replayed.
- Client components must not import `services/nanit/night-light.ts` (drags in `ws`
  and protobuf). Shared constants live in `services/nanit/brightness.ts`.
- Live room audio and video need **ffmpeg on the machine**, which is a system
  dependency rather than a yarn one. `services/nanit/media.ts` holds one ffmpeg
  for the whole server and is demand-driven: playing a playlist starts it and
  segment requests keep it alive — see README.md. One MOBILE stream carries
  both, so it writes an audio-only and a video-only playlist off a single pull.
- The relay restarts its ffmpeg about once an hour, when the token in the RTMP
  URL ages out, and the phone must not see that as a frozen picture. Three
  things cover it, and each was a real failure before it existed: a playlist
  ffmpeg has stopped rewriting is refused rather than served
  (`services/nanit/media-files.ts`); segments are numbered from the clock
  (`-hls_start_number_source epoch`), because hls.js stalls for the length of
  the previous run when the numbers restart from zero; and the monitor page
  covers a picture that stops moving and attaches again
  (`hooks/use-picture-watchdog.ts`).
- Stopping the picture or the sound is held for 20 seconds on the server
  before the relay is dropped, so that flipping to another tab and back does
  not start the camera from cold.
- The camera refuses new app websockets past a limit, with
  `403 Forbidden: Number of Mobile App connections above limit`. It counts
  sockets it has not yet timed out, so a run of quick `pm2 restart`s — or a
  script that opens its own socket alongside the running app — locks streaming
  out for several minutes. Scripts should reuse the app rather than connect
  beside it, and must close their socket in a `finally`.
- **That 403 is not a reason to give up.** Because `PUT_STREAMING STOPPED` is
  acked but never honoured, the camera goes on publishing long after it is
  told to stop, and then counts that phantom viewer against the next request.
  Measured 2026-09-10: with the start refused, the same RTMP URL was still
  serving 1080p H.264 and AAC. So `askCameraToStream` asks and shrugs, and
  ffmpeg pulls regardless — a camera that genuinely is not publishing shows up
  as ffmpeg exiting with nothing.

### Playing HLS in a browser: two traps

Both cost a whole debugging session, and both look like "the camera is broken".

- **Never trust `canPlayType('application/vnd.apple.mpegurl')`.** Chrome
  answers `"maybe"` and then plays nothing at all — no error, no frames, a
  black rectangle. hls.js is tried first wherever Media Source Extensions
  exist, and native playback is the fallback, not the preference; that still
  leaves iOS on its own player, which is where native belongs. One helper,
  `components/hls-playback.ts`, so there are not two copies of the mistake.
- **`attachMedia` is asynchronous, and a rejected `play()` is not fatal.**
  Calling `play()` on the line after `attachMedia` races the Media Source and
  is rejected outright, so the attach waits for `MANIFEST_PARSED`. Separately,
  Chrome pauses muted video-only media whenever the page is in the background
  and rejects with `AbortError`; that is a playback policy, not a camera
  failure, and reporting it as one throws away a stream that is attached and
  buffering.
- A `ResizeObserver` does not report until the browser next lays out, and a
  page that is not being painted may never do so. Measure once on mount as
  well, or a box reads as zero — which is what made a rotated picture render
  unshrunk and clipped.
