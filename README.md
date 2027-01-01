# MSN3898

Live demo: https://msn3898.challenger-hero.workers.dev/

A nostalgic MSN Messenger clone that runs in the browser. The contact list, the conversation windows, nudges, winks, stickers, emoticons, sounds and games, rebuilt as a static site that runs on its own in demo mode and can talk to Supabase when you give it a project.

<table>
  <tr>
    <td align="center" width="25%"><img src="docs/wink.png" width="200" alt="A wink landing in a conversation"></td>
    <td align="center" width="25%"><img src="docs/sign-in.png" width="200" alt="The sign-in screen"></td>
    <td align="center" width="25%"><img src="docs/contacts.png" width="200" alt="The contact list"></td>
    <td align="center" width="25%"><img src="docs/conversation.png" width="200" alt="A conversation window"></td>
  </tr>
</table>

## What it is

MSN3898 is the MSN Messenger window, rebuilt for the browser. HTML, CSS and JavaScript, no build step and no framework: serve the folder and it runs. Everything you do stays on the device, in localStorage for contacts, chats and settings, and in IndexedDB for photos, voice clips and stickers, so the app works with the network off. The winks, status icons, brand art and sounds are plain files under `assets/`.

## What is in it

- **Contact list.** Online and offline groups, statuses (online, away, busy, appear offline), personal messages, now-playing lines, unread counters and search.
- **Conversation windows.** One window per contact, with the message log, text formatting, emoticons, nudges, winks, stickers, photos, voice clips and the Actions menu.
- **Nudges.** The window shakes and plays the nudge sound.
- **Winks.** Eleven of them, each a full-window animation with its own sound: balloon, bow, dance, fist, frog, heart, ice cream, kiss, laugh, peek and rocker.
- **Stickers.** The picture panel in the conversation, with the built-in sticker set and the theme packs.
- **Emoticons.** The classic set with its text shortcuts, from the picker or typed straight into a message.
- **Sounds.** Message, nudge and sign-in sounds, generated in the browser unless a file named after the sound is dropped into `assets/sounds/`.
- **Games.** Tic-Tac-Toe, Rock Paper Scissors, Memory Match and Snake, played inside the conversation window, and the two-player ones over a live channel when both sides are signed in.
- **Chat rooms.** Group conversations, created from the contact list or joined with an invite code.
- **PWA install.** A manifest and a service worker, so the app installs to the home screen and opens offline after the first visit.

## Demo mode and online mode

Demo mode is the default. Sign in with any e-mail address and any password. Everything stays on the device: no account is created and nothing is sent anywhere. The bots in the contact list reply on their own so the window has something in it.

Online mode needs a Supabase project. Put its URL and publishable (anon) key in `config.js`:

```js
window.MSN_CONFIG = { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', supabaseAnonKey: 'YOUR-PUBLISHABLE-KEY' };
```

With both values set, e-mail and password sign-in goes through Supabase, friends and messages live in its tables, presence and the live games use its realtime channels, and push notifications go through its edge function. Leave either value empty and the app falls back to demo mode. Only the publishable key belongs in a browser; a secret or service_role key must never be put there.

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
config.js             Supabase URL and publishable key; empty means demo mode
sw.js                 service worker: offline cache and notifications
manifest.webmanifest  PWA manifest
privacy.html          privacy page
assets/               brand art, status icons, sounds and winks
docs/                 the screenshots in this README
```

Made by @engdrgad
