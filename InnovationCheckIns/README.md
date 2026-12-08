# Innovation Check-Ins

A lightweight internal web app for the innovation team. Each week, employees submit:

- a **status check-in**: name, team or department, weekly accomplishments, goals for next week, and challenges or blockers
- the **new AI tools or emerging technologies they evaluated**: tool name, short description, an optional link, and a 1–5 star rating

Every submission appears on a shared **dashboard**. The dashboard has summary stats, search and filters, expandable rows, and a tools leaderboard. It can **export** the data as CSV (opens in Excel or Google Sheets) or JSON, ready to feed a larger analytics dashboard later.

## How it works

| Part | File | What it does |
|---|---|---|
| Front end | `public/index.html`, `public/styles.css`, `public/app.js` | The check-in form, the dashboard, and the exports |
| API | `netlify/functions/entries.mjs` | `GET /api/entries` lists every check-in. `POST /api/entries` validates and saves one. |
| Database | Netlify Blobs (store `weekly-checkins`) | Netlify's built-in key-value store. Every check-in is saved as its own JSON record. |

Because the data lives on the server and not in the browser, every user sees the same entries. They stay after a page reload and after the site is redeployed.

## Deploy (free)

1. Create a new GitHub repository and push this folder to it.
2. In Netlify, choose **Add new project → Import an existing project → GitHub** and pick the repo.
3. Leave the build command empty. Netlify reads `netlify.toml` (publish folder `public`, functions folder `netlify/functions`) and installs `@netlify/blobs` from `package.json` automatically.
4. Deploy, then open the site URL. Netlify Blobs needs no setup or keys.

## Run locally (optional)

Install the Netlify CLI with `npm install -g netlify-cli`. Then, in this folder, run `npm install` and `netlify dev`. Local data goes into a local sandbox store.

## Built with AI

Built with Claude (Anthropic) in Cowork as the AI development partner. Claude planned the architecture, wrote the code, and tested it in a headless browser. Testing covered required-field validation, two different users submitting, reloading to confirm persistence, the CSV export, search filtering, and the phone layout. Every change was reviewed and tested before deployment.
