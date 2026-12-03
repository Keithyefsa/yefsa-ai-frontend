# Yefsa AI Frontend

This repository is the independent Yefsa AI frontend only. It contains no BMY pages, BMY tokens, BMY endpoints, or BMY database integration.

## Files

Keep these files at the repository root:
- `index.html`
- `script.js`
- `style.css`
- `manifest.json`
- `service-worker.js`
- `assets/`

## One required configuration

After the separate Yefsa AI backend has been deployed, open `script.js` and replace this line near the top:

```js
const API_BASE_URL = "https://YOUR-YEFSA-AI-BACKEND.onrender.com";
```

with the actual independent Yefsa AI backend URL, for example `https://your-new-yefsa-service.onrender.com` (use your real URL, not this example). Do not use the old combined BMY backend URL.

The app opens directly to sign in/create account. Once signed in, it opens the chat. Accounts, cloud conversations, and cloud memories require the independent backend and its separate PostgreSQL database to be deployed and configured. The frontend alone cannot create accounts or run AI responses.

## GitHub Pages

Upload the contents of this folder to the root of `Keithyefsa/yefsa-ai-frontend` on the `main` branch. In GitHub, enable Pages from `main` / root if it is not already enabled.
