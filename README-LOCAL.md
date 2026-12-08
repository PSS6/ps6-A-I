# PS6 AI — Local Network & Offline Bundle

Everything you need to run **PS6 AI** locally on your PC, Mac, or Linux machine and share it over your Wi-Fi / LAN network.

## Requirements
- **Node.js 20 or newer** (https://nodejs.org)

## Quick Start (3 Steps)
1. **Configure API Keys (optional before launch)**
   Copy `.env.example` to `.env` and paste your `XKIRO_API_KEY` (and optionally `XKIRO_IMAGE_API_KEY`).
   *(You can also skip this file and enter your key directly inside the **Settings** page after launch.)*

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build & Run (Speed-Optimized for LAN)**
   ```bash
   npm run local:prod
   ```
   *(Or on Windows, double-click **start-local.bat**. On Mac/Linux, run `./start-local.sh`.)*

## Access on Local Network (Phones / Other PCs on same Wi-Fi)
When the server starts, it prints both:
- `http://localhost:3000` (this machine)
- `http://<YOUR-LAN-IP>:3000` (any device on the same Wi-Fi / LAN)

## Included History Backup
- `public/local-seed.json` automatically imports your exported chat & creator history (6 conversations) and model preferences the first time you open the app locally.
- `local-history-backup.json` is a standalone readable backup copy in the root folder.

## Security Note
Private server API keys are intentionally excluded from this ZIP export. All API routes (`/api/chat/completions`, `/api/images/generations`, `/api/images/fetch`, `/api/config`) and Firebase client configs are already wired and ready.
