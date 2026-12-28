# iPhone and Android: what differs

| Subject | iPhone | Android |
|---|---|---|
| Installing | Only from the share menu in Safari. Show the steps | `beforeinstallprompt`: show a button |
| Notifications | iOS 16.4 and later, only from the home screen app, and only after a tap | In the browser and in the app |
| After installing | The app has storage of its own: sign in once more, chapters are saved again | Shares with Chrome |
| Back | A swipe from the edge. Never put a horizontal drag within 24px of it | The system button: `history` must hold every step, and an open sheet closes first |
| Status bar | `black-translucent`: the page runs under it, so pad with `env(safe-area-inset-top)` | `theme_color` of the manifest |
| Bottom | Home indicator: `env(safe-area-inset-bottom)` | Gesture bar: the same value |
| Keyboard | Covers the page: check every field near the bottom on a phone | Resizes the page (`interactive-widget`) |
| Fields | Under 16px it zooms in. `type=time` and `date` ignore width: `appearance: none` | Follows the page |
| Vibration | Not available on the web: never the only sign | `navigator.vibrate` |
| Full screen | Not for a page on iPhone, only for a film | Works |

Sources: [WebKit on web push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), [Apple on sending web push](https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers).
