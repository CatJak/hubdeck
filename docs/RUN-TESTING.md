# `run`: checking on a real machine

`run` lets a plugin or a script do what a control does without a press (`docs/PLUGINS.md`, "Running
an action"). It is the HubDeck half of a connector for other decks (OpenDeck, StreamController, a
Stream Deck).

## Where it stands (2026-12-16)

| Branch | What is on it |
|---|---|
| `feature/run-action` | `run` alone, on main 0.2.6 (one commit). Meant for an upstream pull request. |
| `personal/multi-hub-linux` | The same commit cherry-picked (no 0.2.6), `run` on every hub, the system monitor's press off the deck, and the log without the commit number. |

Checked so far, on a Linux machine without a deck:

- `cargo fmt --check`, `cargo clippy --keep-going -p hubdeck --all-targets -- -D warnings` and
  `cargo test -p mh-protocol -p mh-device -p hubdeck` pass on both branches.
- A test copy (`HUBDECK_AUTOMATION`, virtual modules, two hubs on this branch) answered real HTTP
  and WebSocket requests as the docs say, and a small Stream Deck plugin heard `keyDown`, `keyUp`
  and `dialRotate`.

On a real deck (the owner's, 2026-12-17: Linux, this branch built as an rpm, two hubs attached):
every step below passed, as the owner reported it. That includes the second hub with its lights (step 5)
and the KDE Connect plugin's action run by its name, on no control (step 6): a HubDeck plugin's
action does not need to be on a key to be run.

Not checked anywhere: Windows, macOS, and `feature/run-action` on a real deck (the build tested was
this branch). Home Assistant and Stream Deck plugins' actions other than the test one have not run
through `run`.

## 1. Before you start

Build and start this branch (`pnpm tauri dev` in `app/`), with the deck attached. Then, in a
terminal:

```bash
TOKEN=$(cat ~/.local/share/dev.hubdeck.app/api-token)
```

```bash
PORT=$(cat ~/.local/share/dev.hubdeck.app/api-http-port)
```

```bash
curl -s "http://127.0.0.1:$PORT/api/state" -H "Authorization: Bearer $TOKEN"
```

You should see JSON with your profiles. A `401` means the token file is another HubDeck's; `curl:
(7)` means the port is.

## 2. An action with its own settings

Play some music, then:

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"action": "core.media", "params": {"command": "playPause"}}'
```

You should see `{"ok":true}` and the music pauses. Nothing on the deck changes, and a blanked deck
or a screensaver stays as it is: a run is not a touch.

## 3. What a key of the profile on the deck does

Pick a key that does something you can see (`keys.0` is the first key, `keys.14` the last):

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"control": "keys.0"}'
```

It should do exactly what pressing that key does. Try also:

- a key on another page: `"control": "<page id>/keys.0"` (the page ids are in
  `GET /api/profiles/<id>`);
- a key's hold: `"control": "keys.0:hold"`;
- a toggle key: run it twice; the key on the deck should change sides both times, as at a press;
- a knob or the dial: `{"control": "dial", "kind": "turn", "value": 2}`;
- a fader: `{"control": "faders.0", "kind": "slide", "value": 40}`.

## 4. A key of a profile that is not on the deck

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"profile": "NAME OF ANOTHER PROFILE", "control": "keys.0"}'
```

That profile's key runs; the deck keeps showing the profile it had.

## 5. The second hub

With two hubs attached:

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"control": "h2/keys.0"}'
```

It should do what the first key of hub 2 does, from the profile hub 2 shows, and a page key there
should turn hub 2's pages only. Lights set this way on hub 2 were not read back in the test copy:
look at them.

## 6. A plugin's action

The least certain one: a plugin never heard `willAppear` for a run that is on no control, and a
plugin that keeps what it knows per control may do nothing. With the KDE Connect plugin installed:

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"action": "io.github.catjak.kdeconnect/ring"}'
```

The phone should ring. If it does not, put the action on a key and run that key as in step 3: that
way the plugin hears its own control. Note which of the two worked.

## 7. Push to talk

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"action": "core.mic", "params": {"mode": "pushToTalk"}, "kind": "down"}'
```

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"action": "core.mic", "params": {"mode": "pushToTalk"}, "kind": "up"}'
```

The microphone is open between the two.

## 8. What is refused

```bash
curl -s -X POST "http://127.0.0.1:$PORT/api/run" -H "Authorization: Bearer $TOKEN" -d '{"action": "core.timer"}'
```

You should see `400` with "core.timer shows on its own control". `{"control": "keys.99"}` should
answer `404` with "runs nothing in profile".

## 9. The log without the commit number

- The first line of a start in the log is `HubDeck <version> starting`, with no commit after it.
- After your next commit, `cargo build -p hubdeck` should finish without compiling `hubdeck` again
  when no source file changed.

## If something does not work

`hubdeck cli doctor` says where the log is. Send the lines around the time of the request:

```bash
grep -n "run\.\|not run\|failed\|plugin" ~/.local/share/dev.hubdeck.app/logs/*.log | tail -40
```

and the request with its answer (add `-i` to `curl` to see the status).

## Known limits

- The answer covers the message only. An action that fails shows in HubDeck (the log, the window),
  not to the caller.
- A plugin that is installed but not connected does not hear a run of its action.
- `{action, params}` has no hub: page and lighting actions run that way act on hub 1.
- A toggle run off the deck keeps a side of its own, forgotten when its hub shows another profile.
- A timer, clock or pomodoro runs only as a control of a profile the deck shows; so do a system
  monitor's turn and its "next value" press.
- Gestures are not detected: run `keys.3:hold` to run the hold.
- `feature/run-action` still refuses the system monitor off the deck as a whole; the press that
  opens the system's monitor is allowed on this branch only. The two branches are not kept one for
  one: that stays so.

## What is next

1. Done 2026-12-17: these steps on the real deck (above); they found nothing to fix.
2. When it is wanted, the pull request upstream from `feature/run-action` as it is (proposed
   changelog line: "Other decks can run HubDeck's actions: a plugin or a script on the
   local API can now run what any control of any profile does, or an action with settings of its
   own, without a press: `run`, also `POST /api/run`").
3. The connector, in its own repository, in plain Node like the KDE Connect plugin (Node 22: its
   own `WebSocket` and `fetch`, no packages to run): `github.com/CatJak/deck-link`. Milestone 1 is
   written there (2026-12-17) and waits for a try on a real Stream Deck; its `HANDOFF.md` has the state.
   - **Milestone 1, a Stream Deck key runs a HubDeck action.** An OpenDeck plugin (`manifest.json`
     with `CodePath` a `.js` file, which OpenDeck starts with `node`; `PropertyInspectorPath` for
     the key's settings page). The plugin reads `api-token` and `api-http-port`, and gives the
     settings page two lists: the bindings already set in every profile (`GET /api/profiles`,
     `GET /api/profiles/<id>`) and every action (`GET /api/catalog`). The key keeps what was picked
     (`{profile, control}` or `{action, params}`), shows HubDeck's own picture of it
     (`POST /api/preview`) and sends `POST /api/run` at a press. A HubDeck without `run` answers
     `POST /api/run {}` with 202 instead of 400: the key then says so. Tests against a fake HubDeck
     and a fake OpenDeck, as the KDE Connect plugin's are.
   - **Milestone 2, a HubDeck control runs an OpenDeck action.** The plugin registers a device of
     its own in OpenDeck (`DeviceNamespace` in the manifest, `registerDevice`, `keyDown`, `keyUp`,
     encoder events); OpenDeck actions are put on its keys. It hears HubDeck's controls as an API
     client (`input` events) and presses the key a route names; the picture OpenDeck sends for that
     key goes to the HubDeck control (`setImage`).
   - **Milestone 3, StreamController.** Its D-Bus `EmulateInput` one way, a small Python plugin the
     other (`nekename/streamcontroller-opendeck` is the model).
   - Open: an action's settings form built from the catalog's params (milestone 1 starts with the
     bindings already set, and an action with its defaults); a key that follows HubDeck's live
     state, which `preview` does not give.
