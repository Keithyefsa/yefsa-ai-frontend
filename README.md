# Yefsa AI Frontend

This is the independent Yefsa AI frontend. Visitors can open the chat and send messages without creating an account.

## Guest and account behaviour
- Guest chats are stored in that browser's localStorage and are not saved to the cloud database.
- Sign-in/registration is optional.
- Signed-in chats and saved memories are stored in the separate Yefsa AI backend database.
- Guest chat history remains on that device. It is not automatically uploaded when a visitor later signs in.

## Backend
The frontend currently uses:
`https://yefsa-ai-backend-1.onrender.com`

The OpenRouter API key must be configured privately in the backend Render Environment as `OPENROUTER_API_KEY`. Never put that key in this repository or in `script.js`.

## Publish
Upload the contents of this folder to the root of `Keithyefsa/yefsa-ai-frontend` on the `main` branch. Keep GitHub Pages enabled from `main` / root.


Account signin is temporarily disabled and displays a Coming Soon message. Guest chat remains available without an account.
