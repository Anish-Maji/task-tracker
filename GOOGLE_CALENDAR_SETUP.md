# Connect Google Calendar (one-time, ~10 minutes)

Studio Tracker reads your Google Calendar (read-only) and shows your meetings on the
Timeline and Week views, with a **Join** button for Google Meet links. To do that, Google
needs to know about your app, so you create a free **Client ID** once.

## 1. Create a Google Cloud project
1. Go to <https://console.cloud.google.com/> and sign in with the Google account whose calendar you want.
2. Top bar → project picker → **New project** → name it `Studio Tracker` → **Create**, then select it.

## 2. Turn on the Calendar API
1. Menu → **APIs & Services → Library**.
2. Search **Google Calendar API** → **Enable**.

## 3. Set up the consent screen
1. **APIs & Services → OAuth consent screen** (may be called **Google Auth Platform → Branding**).
2. App name `Studio Tracker`, your email as support and developer contact. Audience: **External**.
3. Under **Audience / Test users**, add your own Gmail address.
   (While the app is in "Testing", only test users can sign in. That's fine for personal use.)
4. Under **Data access / Scopes**, add `.../auth/calendar.readonly`.

## 4. Create the Client ID
1. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
2. Application type: **Web application**.
3. **Authorized JavaScript origins**, add:
   - `http://localhost:5173` (for running it on your computer)
   - later, your hosted address too, e.g. `https://studio-tracker.web.app`
4. **Create**, then copy the **Client ID** (ends in `.apps.googleusercontent.com`).

## 5. Paste it into the app
Open `config.js` and paste it:

```js
window.TRACKER_CONFIG = {
  googleClientId: '1234567890-abc123.apps.googleusercontent.com',
};
```

## 6. Run it and connect
Google sign-in does not work when you double-click `index.html`; the page has to be served
from the address you allowed above. In this folder, run:

```
npx http-server -p 5173 -c-1
```

Open <http://localhost:5173>, click **Connect** in the Google Calendar box (bottom left), and allow access.
Google will warn that the app is unverified. That's expected for your own app: click **Continue**.

## How syncing behaves
- Pulls the last 7 days and the next 60 days from your main calendar.
- Re-syncs every 5 minutes and when you come back to the tab. **Sync now** forces it.
- Title, date and time come from Google. Change them in Google Calendar.
- You can file a meeting into a folder (e.g. Business › Website › Homepage) and add priority or notes. Those stay through syncs.
- Meetings that have ended tick themselves off (hidden, not deleted, like your tasks).
- Meetings you decline or delete in Google disappear here.
- Google sign-ins last about an hour. After that the box says **Reconnect**: one click, no password if you're still signed in to Google.
