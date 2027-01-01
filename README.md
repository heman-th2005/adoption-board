# Project Adoption Board

Project Adoption Board helps developers find unfinished projects and take them forward. A repository link alone rarely tells a newcomer what works, where progress stopped or who to contact. The board collects that context and keeps a history of each handoff.

[Local setup](#local-setup) · [Adoption workflow](#adoption-workflow) · [API reference](#api-reference) · [Testing](#testing) · [Screenshots](#screenshots)

## Main features

- Browse public listings by keyword, technology and project status.
- Post a repository with a summary, difficulty, demo link and handoff notes.
- Use **My Projects** to manage listings and review adoption requests.
- Follow a project's **lineage**, the ordered history of its owners and chapters.

## MERN stack and architecture

| Layer | Technology | Role |
| --- | --- | --- |
| Database | MongoDB and Mongoose | Store users, projects and adoption requests |
| API | Express | Route HTTP requests, validate input and check permissions |
| Interface | React and React Router | Display pages and manage navigation |
| Runtime | Node.js | Run the API and server tests |

During development, Vite serves the React app and forwards requests starting with `/api` to Express.

```mermaid
flowchart LR
    B[Browser running React] -->|/api requests| V[Vite development proxy]
    V -->|HTTP on port 4000| E[Express on Node.js]
    E --> A[Authentication and validation]
    A --> P[Project and claim handlers]
    P --> M[Mongoose]
    M --> D[(MongoDB)]
```

## Project structure

```text
adoption-board/
├── client/
│   ├── public/             Static files
│   ├── src/
│   │   ├── components/    Shared UI
│   │   ├── pages/         Screens and forms
│   │   ├── App.jsx        Navigation and routes
│   │   └── api.js         HTTP client
│   └── vite.config.js     Development proxy
├── server/
│   ├── src/
│   │   ├── middleware/    Session checks
│   │   ├── models/        Database schemas
│   │   ├── routes/        API endpoints
│   │   ├── services/      Adoption logic
│   │   ├── validation/    Request schemas
│   │   ├── app.js         Express configuration
│   │   └── server.js      Database connection and startup
│   └── test/              Node.js tests
├── docs/screenshot/       UI and test images
└── README.md
```

## Local setup

Use Windows PowerShell. Start each command block in the repository root, the folder containing both `client` and `server`.

### 1. Prepare your tools

Install Node.js 24 LTS with npm. Use a MongoDB deployment that supports transactions, such as a MongoDB Atlas cluster or a local replica set. A standalone MongoDB instance can connect successfully but fail when you submit an adoption request.

For Atlas, allow access from your development machine, create a database user with read/write access to your development database and obtain the application's connection string.

### 2. Install dependencies

Each directory has its own package manifest. Install both sets of dependencies once.

```powershell
npm.cmd --prefix server install
npm.cmd --prefix client install
```

### 3. Configure environment variables

Create `server/.env` locally. Replace both placeholders before starting the server.

```dotenv
MONGODB_URI=<connection-string-including-database-name>
JWT_SECRET=<long-random-private-signing-key>
```

Keep this file private. Never commit it or put these values in the client. The server requires both values at startup.

| Optional variable | Behavior when omitted |
| --- | --- |
| `PORT` | The API listens on port 4000. Keep this default to match the Vite proxy. |
| `NODE_ENV` | Local HTTP cookies work. Setting this to `production` requires HTTPS for the session cookie. |

### 4. Start the backend

In the first terminal, run the development script. It loads `server/.env` and watches for changes.

```powershell
npm.cmd --prefix server run dev
```

Open [the health endpoint](http://localhost:4000/api/health). A connected API returns `{"status":"ok","mongodb":"connected"}`. If startup fails, check both required variables and database access.

### 5. Start the frontend

Leave the backend running. In a second terminal, run:

```powershell
npm.cmd --prefix client run dev
```

Open the local URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Browse works before sign-in. To try a handoff, use separate browser profiles for the owner and adopter.

## Adoption workflow

A **chapter** represents one owner's time with a project. A **claim** is the API's name for an adoption request.

1. **Post.** Sign in, choose **Post a project**, describe the blocker and confirm that someone else may continue the work. The first chapter is `open`.
2. **Request.** Another member sends a message explaining their plan. Each member can have one pending request per project. The requester can withdraw it, and the owner can decline it.
3. **Accept.** The owner chooses one requester. In one database transaction, the old chapter becomes `passed_on`, the adopter gets a new `active` chapter and the remaining pending requests are declined.
4. **Coordinate.** Both participants can now see each other's contact email in the accepted request. Arrange repository access separately. The board records the handoff.
5. **Continue.** The new owner can finish the work or publish updated notes for another adopter.

| Owner action | Current status | Result |
| --- | --- | --- |
| Unlist | `open` | Same chapter becomes `active`. Pending requests are declined. |
| Release | `active` | Same chapter reopens with updated blockers and next steps. |
| Complete | `active` | Chapter becomes `completed`. |

Only owners can edit open or active chapters. Deletion is limited to an editable first chapter. Passed-on and completed chapters remain locked.

## API reference

All paths below start with `/api`. For example, use `GET /api/projects?tech=React&page=1`. Send JSON bodies with `Content-Type: application/json`. Keep the session cookie returned by registration or login for protected calls. Replace `:id` with the project or claim ID indicated by the path.

### Health and accounts

| Method | Path | Access and purpose |
| --- | --- | --- |
| GET | `/health` | Public. Check database connectivity. |
| POST | `/auth/register` | Public. Send `name`, `email` and `password` to create an account and sign in. |
| POST | `/auth/login` | Public. Send `email` and `password` to sign in. |
| POST | `/auth/logout` | Clear the session cookie. |
| GET | `/auth/me` | Signed in. Read your profile. |

### Projects

| Method | Path | Access and purpose |
| --- | --- | --- |
| GET | `/projects` | Public. Filter by `q`, `tech`, `status` and `page`. Defaults to open projects on page 1. |
| GET | `/projects/:id` | Public. Read one chapter. |
| GET | `/projects/:id/lineage` | Public. List generations, owners and statuses. |
| GET | `/me/projects` | Signed in. View owned chapters and pending counts. |
| POST | `/projects` | Signed in. Create a listing using the required fields shown below. |
| PATCH | `/projects/:id` | Owner. Update one or more editable fields. |
| DELETE | `/projects/:id` | Owner. Delete an eligible first chapter. |
| POST | `/projects/:id/unlist` | Owner. Stop accepting requests. |
| POST | `/projects/:id/release` | Owner. Send nonempty `stuckAt` and `nextSteps` notes to reopen. |
| POST | `/projects/:id/complete` | Owner. Mark active work complete. |

Example project body

```json
{
  "title": "Campus book exchange",
  "summary": "Help students exchange used textbooks.",
  "repoUrl": "https://example.com/book-exchange",
  "stuckAt": "Search works by title but needs an author filter.",
  "agreeToContinue": true
}
```

### Adoption requests

All claim endpoints require sign-in.

| Method | Path | Who can use it and why |
| --- | --- | --- |
| POST | `/projects/:id/claims` | Non-owner. Send a `message` of 20–500 characters for an open project. |
| GET | `/projects/:id/claims` | Owner. Read incoming requests. |
| GET | `/me/claims` | Requester. Track outgoing requests. |
| POST | `/claims/:id/accept` | Owner. Accept a request and receive the new `chapterId`. |
| POST | `/claims/:id/decline` | Owner. Decline a pending request. |
| POST | `/claims/:id/withdraw` | Requester. Withdraw a pending request. |

For errors, check `error.message` and `error.fields`. A `400` indicates invalid input, `401` requires sign-in and `403` means the action is forbidden. For a `409` conflict, refresh the project or request before trying again.

## Authentication and security

- Passwords must contain at least eight characters and fit within 72 UTF-8 bytes. The server hashes them with bcrypt.
- A signed JSON Web Token (JWT) expires after seven days. The browser stores it in an HttpOnly, SameSite=Lax cookie with the Secure flag enabled in production.
- Registration and login have separate per-IP limits of five and ten attempts respectively per 15 minutes.
- Zod validates request data. Server-side ownership checks protect edits and adoption decisions.
- Helmet sets security headers. API responses use `Cache-Control: private, no-store`.

## Testing

After installing the server dependencies, run this from the repository root:

```powershell
npm.cmd --prefix server test
```

The server uses the Node.js test runner for authentication, project filters, permissions, adoption transactions, lifecycle changes and security headers.

**Recorded result: 22 passed, 0 failed, 0 skipped.** The [test summary](#test-summary) shows the captured run. Run the command above to check your checkout.

## Development workflow with Code0

1. Open the repository in Code0 and check your working branch and local changes.
2. Select **Planned** mode or begin a request with `/plan`. Describe the behavior you want and how to verify it.
3. Review the proposed files and checks. Approve the plan on a work branch and choose **Run all** to execute the approved tasks.
4. Inspect the diff, review test output and try the affected workflow locally before committing.

## AI Development Experience with Code0

### 1. Express backend creation

I needed a way to check the API independently of the React app. Code0 helped me set up Express, enable JSON request parsing and add `GET /api/health`.

I used `curl.exe http://localhost:4000/api/health` to check the first version. The response was `{"status":"ok"}`. That gave me a quick way to confirm the local server was responding before connecting the frontend.

### 2. MongoDB Atlas integration

I wanted the health check to show whether Express could reach MongoDB Atlas. Code0 helped me connect through Mongoose using `MONGODB_URI` and include the connection state in the response.

I repeated the curl check and verified that the response now included `{"status":"ok","mongodb":"connected"}`. The endpoint also returns HTTP 503 when Mongoose is disconnected, so I can distinguish a database problem from an unreachable server.

### 3. MongoDB-backed project posting and browsing

I wanted a project submitted through React to appear on the public board. Code0 helped me define the project model and connect the posting form and Browse page to `POST /api/projects` and `GET /api/projects`.

I checked the API with curl and verified in the browser that I could [post a project](#post-a-project) and find it on the board. Both views now use the same listings stored in MongoDB.

### 4. Adoption requests and transactional ownership transfer

I needed to transfer ownership while preserving the previous owner's work. Code0 helped me implement adoption requests and group the changes made on acceptance into one MongoDB transaction.

I checked the [request view](#review-adoption-requests) and [project lineage](#trace-project-lineage) in the browser to verify the handoff. The previous chapter remains visible as `passed_on`, the adopter owns a new `active` chapter and the transaction declines competing pending requests.

### 5. Search, security and automated testing

I wanted visitors to narrow down listings and owners to retain control over project changes. Code0 helped me add keyword search, filters and pagination, strengthen permission checks and write automated tests.

I checked the Browse controls in the browser and reviewed the [individual test results](#individual-test-results) for filters, permissions and handoff behavior. The [recorded server test run](#test-summary) finished with **22 passed, 0 failed and 0 skipped**.

## Known Limitations

- **Deployment.** I ran the app locally during development. I haven't verified a public deployment.
- **Rate limiting.** Each server process keeps its own counters in memory. They reset on restart and aren't shared across instances.
- **Transaction tests.** The automated tests use database mocks. They check the application's handoff logic but cannot confirm rollback or concurrency behavior on a live Atlas cluster.
- **Mobile browsers.** I haven't independently verified the app in a mobile browser.

## Screenshots

### Browse an empty board

The empty state shows what visitors see before any matching projects appear.

![Browse an empty board](docs/screenshot/browse-empty.png)

### Post a project

The posting form collects the details a potential adopter needs to evaluate a project.

![Post a project](docs/screenshot/post-project.png)

### Write handoff notes

The notes separate working features, current blockers and suggested next steps.

![Write handoff notes](docs/screenshot/project-notes.png)

### My Projects dashboard

Owners can find their chapters and check which projects need attention.

![My Projects dashboard](docs/screenshot/dashboard.png)

### Review adoption requests

The request view helps owners evaluate who wants to continue the work.

![Review adoption requests](docs/screenshot/adoption-requests.png)

### Trace project lineage

The history connects successive chapters so readers can follow a handoff.

![Trace project lineage](docs/screenshot/lineage.png)

### Individual test results

The detailed output lists checks for sessions, concurrent handoffs, rollback and lifecycle rules.

![Individual test results](docs/screenshot/tests-detail.png)

### Test summary

The final Node.js report shows all 22 tests passed with no failures or skips.

![Test summary](docs/screenshot/tests.png)

## Future enhancements

Possible next steps include email notifications for request decisions, saved searches for adopters and browser tests covering a complete two-account handoff.
