# MSN3898

A nostalgic MSN Messenger clone that runs in the browser: contact list, conversation windows, nudges, winks, stickers, emoticons, sounds, games and a PWA manifest, drawn in the old Windows Live Messenger style.

![A wink landing in a conversation](docs/wink.png)

![The sign-in screen](docs/sign-in.png)

![The contact list](docs/contacts.png)

![A conversation window](docs/conversation.png)

## Demo mode

Open the page and sign in with any e-mail address and any password. Everything stays on the device: contacts, chats, settings and unread counts live in localStorage, and nothing is sent anywhere.

## Online mode

Real accounts, shared messages and push notifications need a Supabase project. Put its URL and public anon key in `config.js`:

```js
window.MSN_CONFIG = { supabaseUrl: 'https://YOUR-PROJECT.supabase.co', supabaseAnonKey: 'YOUR-PUBLISHABLE-KEY' };
```

Leave both empty and the app stays in demo mode. Only the publishable/anon key belongs in a browser; never a secret or service_role key.

## Running it

It is a static site. Serve the folder with any static file server and open `index.html`.

Made by @engdrgad
