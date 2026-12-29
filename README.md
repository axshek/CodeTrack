# CodeTrack

A personal DSA practice tracker and a working full-stack revision project. Use one Node process for the site and JSON API, and MongoDB for persistence. 

## What you can do

- Register, sign in, view a private profile and sign out.
- Organize problems across 19 topics and six platforms. Save links, notes, descriptions, complexity estimates and bookmarks.
- Search titles, combine server-side filters, sort and page through results.
- Mark solves, schedule reviews, complete them or change the next review date.
- Inspect completion, current and longest streaks, difficulty distribution, topic progress, a daily line chart and a 52-week activity map.

## Run on Windows

Use Node.js 22.12+ or 24 LTS and a running MongoDB server. This workspace has a local `.env` and installed packages. In a new PowerShell window at the project root, run the following.

```powershell
Get-Service MongoDB
npm install
npm run dev
```

Open [localhost:3000](http://localhost:3000). Choose **Create account** or load the demo below. Stop a running terminal server with Ctrl+C before using another start command on the same port. If PowerShell blocks npm.ps1, substitute `npm.cmd` for `npm`. Use the Express URL for all pages. Live Server and file URLs won't share the API and cookies.

On a fresh checkout without `.env`, run this once before starting. The exclusive file flag protects existing settings.

```powershell
node --input-type=module -e "import fs from 'node:fs'; import {randomBytes} from 'node:crypto'; const template=fs.readFileSync('.env.example','utf8'); fs.writeFileSync('.env',template.replace('JWT_SECRET=', 'JWT_SECRET='+randomBytes(48).toString('hex')),{flag:'wx'})"
```

### Local MongoDB

1. Download the Windows x64 MSI from [MongoDB Community Server](https://www.mongodb.com/try/download/community). Follow the [Windows installation guide](https://www.mongodb.com/docs/manual/administration/install-community-windows/?win-method=wizard).
2. Choose **Complete** and **Install MongoD as a Service**. Keep the service name `MongoDB`. Compass is optional.
3. In an administrator PowerShell window, run `Start-Service MongoDB` if it is stopped. Run `Get-Service MongoDB` and `Test-NetConnection 127.0.0.1 -Port 27017` to verify connectivity.
4. Keep `MONGO_URI=mongodb://127.0.0.1:27017/codetrack`. Mongoose initializes collections and indexes during startup. No manual table creation is needed.
5. After startup, run `Invoke-RestMethod http://localhost:3000/api/health`. Look for `ready=true` in the returned data.

### Atlas alternative

1. In an [Atlas project](https://www.mongodb.com/docs/atlas/connect-to-database-deployment/?interface=atlas-ui), create a cluster. In **Database Access**, create a database user with read/write access to `codetrack`.
2. Under **Network Access**, add your current public IP. Keep the list restricted.
3. Choose **Connect → Drivers → Node.js**. Copy the connection string. Substitute the database username and URL-encoded password. Insert `codetrack` after the hostname and before the query string.
4. Set `MONGO_URI=mongodb+srv://USER:PASSWORD@CLUSTER.mongodb.net/codetrack?retryWrites=true&w=majority` in `.env` with the actual host and credentials. Restart the server.
5. Tests still use local MongoDB by default. For Atlas-only testing use a **separate test cluster** and set `TEST_MONGO_URI` to its connection string. Its user needs permission to create and drop randomly named test databases. Keep the demo account off public deployments.

### Configuration

| Variable           | Purpose                                                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PORT`           | Defaults to 3000                                                                                                                                       |
| `MONGO_URI`      | Application and seed database                                                                                                                          |
| `JWT_SECRET`     | Private signing secret, minimum 32 characters. The local generator uses 48 random bytes. Rotating it expires existing sessions.                        |
| `NODE_ENV`       | Use `development` locally. `production` enables Secure cookies and HSTS and disables sample insertion.                                             |
| `APP_ORIGIN`     | Optional exact public origin without a trailing slash, e.g. `https://tracker.example.com` behind a TLS proxy. Defaults to request protocol and host. |
| `TEST_MONGO_URI` | Optional test server URI, defaults to `mongodb://127.0.0.1:27017/`. Tests override the database name.                                                |

Keep `.env` private. Only `.env.example` belongs in source control.

### Commands and demo

| Command                  | Effect                                                                       |
| ------------------------ | ---------------------------------------------------------------------------- |
| `npm install`          | Install runtime and development packages                                     |
| `npm run dev`          | Start Express with nodemon reloads                                           |
| `npm start`            | Start Express with Node                                                      |
| `npm run seed`         | Add 25 examples in a dedicated demo account to the configured database       |
| `npm test`             | Run HTTP integration, calendar and collection replay tests                   |
| `npm run test:browser` | Run a headless Edge walkthrough and save screenshots under `test-results/` |

For optional local sample data run `npm run seed` and sign in as **demo@codetrack.test** with password **DemoTrack!25**. These credentials are public. Keep personal data in another account. The seed refuses an existing regular account at this email. A unique per-user seed key and `$setOnInsert` preserve edits and dates on reruns. Rerunning recreates any deleted sample rows.

Both suites create fresh `codetrack_test_<uuid>` databases, open temporary ports and clean up their own databases. The browser suite uses installed Microsoft Edge through Playwright Core. For installed Chrome, run `$env:BROWSER_CHANNEL = 'chrome'` before the browser command.

## Stack and layout

Vanilla HTML, CSS and ES modules use Fetch, Chart.js, Lucide and Inter. Node.js runs Express 5 with Mongoose, dotenv, bcrypt, jsonwebtoken, cookie-parser, express-validator, Helmet and express-rate-limit. Express serves selected npm assets locally.

```text
CodeTrack/
├── config/db.js
├── controllers/{auth,problem,dashboard}Controller.js
├── middleware/{auth,error,validation}Middleware.js
├── models/{User,Problem}.js
├── routes/{auth,problem,dashboard}Routes.js
├── utils/{dates,generateToken}.js
├── public/
│   ├── index.html, login.html, register.html, mark.svg, stack.svg
│   ├── css/{style,auth,responsive}.css
│   └── js/{api,auth,main,problems,dashboard,ui,options}.js
├── scripts/seed.js
├── tests/{fixture,api.test,browser}.js
├── .env, .env.example, .gitignore
├── package.json, package-lock.json, server.js
├── CodeTrack.postman_collection.json
└── README.md, LEARNING_GUIDE.md
```

## REST API

Base URL `http://localhost:3000/api`. Responses use `{"data": ...}` or `{"error":"message"}`. Every POST, PATCH and DELETE requires `X-CodeTrack: 1`. Send JSON bodies with `Content-Type: application/json`. If supplied, Origin must match the app. Keep the cookie jar enabled. Registration and login set a seven-day HttpOnly, SameSite=Strict JWT cookie. Logout clears this browser cookie. An independently copied JWT remains valid until expiry or secret rotation.

| Method | Path                     | Result                                                           |
| ------ | ------------------------ | ---------------------------------------------------------------- |
| GET    | `/health`              | MongoDB readiness, 200 or 503                                    |
| POST   | `/auth/register`       | 201 and signed-in public profile                                 |
| POST   | `/auth/login`          | 200 and signed-in public profile                                 |
| POST   | `/auth/logout`         | 200, clear cookie                                                |
| GET    | `/auth/profile`        | Current user                                                     |
| GET    | `/problems`            | Private list and `pagination` with page, limit, total, pages   |
| POST   | `/problems`            | 201 and created document                                         |
| GET    | `/problems/:id`        | One owned problem                                                |
| PATCH  | `/problems/:id`        | Updated document                                                 |
| DELETE | `/problems/:id`        | 200 with null data                                               |
| GET    | `/dashboard/stats`     | Status, difficulty, solved by difficulty, percentage and streaks |
| GET    | `/dashboard/activity`  | Indian calendar date and counts for active days                  |
| GET    | `/dashboard/topics`    | Total and solved counts by topic                                 |
| GET    | `/dashboard/revisions` | Overdue, today, upcoming and unscheduled lists                   |

Profile, problem and dashboard requests need a session. Common errors include 400 invalid input, 401 absent or expired session or bad credentials, 403 write protection, 404 missing or unowned record, 409 duplicate email or concurrent edit, 413 oversized body, 429 repeated failures and 500 unexpected error.

For registration use the following JSON. Omit `name` on login. Passwords require at least eight characters and at most 72 UTF-8 bytes.

```json
{ "name": "Ada", "email": "ada@example.com", "password": "ExampleOnly!42" }
```

For `POST /problems` only title, topic and difficulty are required. See [available choices](public/js/options.js).

```json
{
  "title": "Two Sum",
  "topic": "Arrays",
  "difficulty": "Easy",
  "platform": "LeetCode",
  "status": "Solved",
  "problemLink": "https://leetcode.com/problems/two-sum/",
  "notes": "Store previously seen values.",
  "timeComplexity": "O(n)",
  "spaceComplexity": "O(n)",
  "bookmarked": true
}
```

Use `PATCH /problems/:id` with `{"status":"Revision","revisionDate":"2027-01-05"}` to schedule or `{"status":"Solved","revisionDate":null}` to complete. A date can also be attached independently in the editor. Use null to clear the date. Server-owned fields such as user and solveHistory are rejected.

Combine `GET /problems?topic=Arrays&difficulty=Easy&status=Solved&platform=LeetCode&search=Two&bookmarked=true&sort=difficulty&page=1&limit=10`. Title search is a literal case-insensitive substring. Sort is `newest` (default), `oldest` or `difficulty` (Easy first). Page begins at 1 and limit defaults to 10 with a maximum of 100.

### Postman

Import [CodeTrack.postman_collection.json](CodeTrack.postman_collection.json) into Postman. Keep the default collection variable `baseUrl` or change it to your server's API base. Run the collection in order with cookies enabled. Register generates a unique email and sample password. Create saves `problemId` for the later requests. Schedule computes today's date in IST. The runner checks HTTP codes and the JSON envelope. The final steps delete the example problem and log out. Each run leaves one test account in the targeted database.

### How analytics count work

Completion counts currently Solved problems out of all problems. Revision status is separate. The scheduled list also includes dated records in other statuses. Entering Solved records at most one event per problem per Indian calendar day. Later status changes preserve those events. A streak can end today or yesterday. Deleting a problem removes its own events. The charts refresh on navigation and saves.

## Troubleshooting and further work

- **Database startup fails** — Verify the Windows service and port or Atlas IP list and credentials. Restart after changing `.env`.
- **Port already used** — Check `Get-NetTCPConnection -LocalPort 3000`. Stop your existing CodeTrack terminal or set another PORT.
- **401 or login loop** — Use one hostname consistently. Ensure cookies are allowed. Use development mode over local HTTP.
- **Empty charts** — New accounts start empty. Mark a problem as solved or use the optional demo.
- **Future exercises** — Add CSV export, password recovery, per-device session revocation, cursor pagination or separate event retention after deletion. For multi-instance deployment, configure trusted proxies deliberately and use a shared rate-limit store.
