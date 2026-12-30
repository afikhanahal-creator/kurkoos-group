---
name: kurkoos-native-app-experience
description: How Kurkoos Academy (/academy) behaves as a phone application: shell, navigation, touch, safe areas, keyboard, installing, offline, notifications, sessions, performance and the road to the App Store and Google Play. Use before changing any academy screen on a phone, and for requests such as תשפר את האפליקציה במובייל, שירגיש כמו אפליקציה, התראות, עבודה בלי אינטרנט, התקנה, חנות אפליקציות.
---

# Kurkoos Academy as an application

Read `docs/academy/README.md` for the rules of the product. This skill is only about the application around it.

| When | Read |
|---|---|
| Before a structural change, or "should we use Capacitor / native?" | `references/architecture.md` |
| Changing offline, saving or notifications | `references/architecture.md`, the last two sections |
| Any phone screen | the rules below, and `references/platforms.md` for what differs on iPhone and Android |
| Before merging a phone change | `references/testing.md` |
| A request to publish in a store | `references/stores.md` |

For motion use `emil-design-eng`; for the small web tells use `mobile-native`. This skill wins where they differ.

## Rules

1. **Improve a screen before adding one.** The bottom bar has five places and stays that way: home, chapters, continue, practice, me.
2. **A screen answers three questions without scrolling**: where am I, what is next, how do I go back.
3. **Going back returns to the place that was left.** Links are `#/...`; `Portal.jsx` keeps the scroll of every place. Never navigate with `location.href`. A screen that replaces itself uses `cx.turn`.
4. **Targets are 44px or more, text 16px or more in fields** (iOS zooms into smaller ones). No action lives only in hover, swipe or long press.
5. **The main action sits at the same place, under the thumb**, above `env(safe-area-inset-bottom)`. With the keyboard open it must stay visible: `interactive-widget=resizes-content` is set, and sticky bars use `bottom: 0`, never `100vh`; use `100dvh`.
6. **RTL**: tools at the right, X at the left. Use logical properties. A direction is drawn by `flip` in the icon library, not by hand.
7. **Focus screens** (a lesson, a round, the simulator, the negotiation) hide the bottom bar and keep the X. Leaving always keeps what was done.
8. **Vibration** only through `feel()` in `sound.js`: an answer, a finish. Never on a tap.
9. **Nothing waits for the network without saying so**, and a failure says what was kept. Never an endless spinner.
10. **Never store** a session, a file, a test answer or another student's data in the browser. The session is an HttpOnly cookie.

## Workflow

1. Look at what exists before building: `references/architecture.md` lists it. Most requests are a flaw in a screen that is already there.
2. Build. Server rules go in `server/academy.js` with a test in the same change.
3. Walk it at 320, 390 and 1440 wide, in light and dark, and offline when saving is involved.
4. `node scripts/academy-tests.mjs`, the build (36 MB budget), `impeccable detect --json src/pages/academy` returns `[]`.
5. Say which things were checked in an emulator and which need a real phone. An emulator does not prove notifications, installing, the notch or the keyboard of an iPhone.

Report every item as one of: implemented and tested, implemented but not fully tested, needs outside configuration, needs developer accounts, planned. Never submit to a store, or change production settings, without the owner's explicit yes.

## The whole screen of a phone (owner, 2026-12-30)
- No page can hide the bars of a browser on an iPhone. The academy opened from its icon has none, so the offer to add it (`Full.jsx`) stands on the home page of a phone, says the true steps for Safari, Chrome on an iPhone and Android, and rests two weeks after "לא עכשיו". It is never shown inside the app and never opens by itself. On an iPhone the icon keeps a sign-in of its own, and that is said.
- A lesson on a phone has ONE line at its top (`PartsTop`): the note, the part and the step, the way out. The parts, the help and the settings are behind a press on it. Never add a second line there. A game stands on the page and not in a card inside a card (test S90).
- Judge a lesson at 393 by 695: that is what Chrome leaves of an iPhone.
