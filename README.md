# MSN3898

Live demo: https://msn3898.challenger-hero.workers.dev/

A nostalgic MSN Messenger clone that runs in the browser, with one rule behind it: nothing is stored on a server. There is no database to pay for and nothing to run. Contacts, chats, settings, photos and winks live in the visitor's own browser storage, so there is no account, no sign-up, and nothing you write is kept anywhere but your own device.

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/wink.png" width="200" alt="A wink landing in a conversation"></td>
    <td align="center" width="25%"><img src="docs/sign-in.png" width="200" alt="The sign-in screen"></td>
    <td align="center" width="25%"><img src="docs/contacts.png" width="200" alt="The contact list"></td>
    <td align="center" width="25%"><img src="docs/conversation.png" width="200" alt="A conversation window"></td>
  </tr>
</table>

## What it is

MSN3898 is the MSN Messenger window, rebuilt for the browser. HTML, CSS and JavaScript, no build step and no framework: serve the folder and it runs. The winks, status icons, brand art and sounds are plain files under `assets/`.

## Privacy: what stays on the device

There is no backend behind this app. No server, no database, no account, and nothing about how you use it is stored on anyone else's machine. Contacts, conversations, settings and unread counts live in localStorage; photos, voice clips and stickers live in IndexedDB. The e-mail address and password on the sign-in screen are not checked and not stored either: the app takes the part before the @ as a display name, clears the password box, and keeps the address only as a label for the profile on that device. Clearing the site data removes everything, and the "Reset demo data" button does the same thing.

Two things the app sends out, and only when you ask for them:

- **A search in Games.** The text you search for goes to Wikipedia (en.wikipedia.org) as a query, because that is where the results come from.
- **The browser inside Games.** A web address you type there is loaded in a frame, and the quick links open Wikipedia, OpenStreetMap, Archive.org or Google.

Online mode is the only other part that talks to a network. It needs someone to put their own Supabase project in `config.js`, and it is off in the copy that ships.

## What is in it

- **Contact list.** Online and offline groups, statuses (online, away, busy, appear offline), personal messages, now-playing lines, unread counters and search.
- **Conversation windows.** One window per contact, with the message log, text formatting, emoticons, nudges, winks, stickers, photos, voice clips and the Actions menu.
- **Nudges.** The window shakes and plays the nudge sound.
- **Winks.** Eleven of them, each a full-window animation with its own sound: balloon, bow, dance, fist, frog, heart, ice cream, kiss, laugh, peek and rocker.
- **Stickers.** The picture panel in the conversation, with the built-in sticker set and the theme packs.
- **Emoticons.** The classic set with its text shortcuts, from the picker or typed straight into a message.
- **Sounds.** Message, nudge and sign-in sounds, generated in the browser unless a file named after the sound is dropped into `assets/sounds/`.
- **Games.** Tic-Tac-Toe, Rock Paper Scissors, Memory Match and Snake, played inside the conversation window.
- **Chat rooms.** Group conversations, created from the contact list or joined with an invite code.
- **PWA install.** A manifest and a service worker, so it installs to the home screen and opens offline after the first visit.

## Online mode, optional and off by default

Online mode is the only part that ever talks to a network, and it stays off unless someone fills in their own Supabase project. There is no backend run for visitors.

Put a Supabase URL and publishable (anon) key in `config.js`:

```js
window.MSN_CONFIG = { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', supabaseAnonKey: 'YOUR-PUBLISHABLE-KEY' };
```

With both values set, e-mail and password sign-in goes through that project, friends and messages live in its tables, presence and the live games use its realtime channels, and push notifications go through its edge function. Leave either value empty, which is how it ships, and the app stays local. Only the publishable key belongs in a browser; a secret or service_role key must never be put there.

## Install it on your phone

It installs like any other web app, but you have to use the browser's own menu, not a link on the page.

- **iPhone and iPad, in Safari:** tap the Share button, then **Add to Home Screen**, then **Add**. It only works from Safari; Chrome on iOS cannot install it.
- **Android, in Chrome:** open the three-dot menu, then **Install app** (on some versions **Add to Home screen**), then **Install**.

## Running it locally

It is a static site, so any file server will do:

```
python3 -m http.server 8080
```

then open http://localhost:8080/. Opening `index.html` straight from disk is enough for a look, but the service worker and the install prompt need a real origin, localhost or https.

## File layout

```
index.html            the window and all the screens
styles.css            the look
app.js                contact list, conversation, sign-in, menus
features.js           stickers, photos, voice clips, IndexedDB
more.js               groups, message actions, options, account dialogs, Supabase client
games.js              the four games
online.js             online mode: friends, messages, presence, notifications
multiplayer.js        live two-player games over Supabase realtime
newyear.js            the seasonal banner
art.js                the drawn art: buddies, logo, stock display pictures
emoticons.js          the emoticon set
config.js             Supabase URL and publishable key; empty means local only
sw.js                 service worker: offline cache and notifications
manifest.webmanifest  PWA manifest
privacy.html          privacy page
assets/               brand art, status icons, sounds and winks
docs/                 the screenshots in this README
```

Made by @engdrgad
