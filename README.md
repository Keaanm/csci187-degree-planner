# SCU CS Degree Planner

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen (Henry Packer was in the group until after the proposal)

Plan your 4-year schedule and track your progress toward the SCU Computer Science degree, with any one of its four emphases: (1) Software, (2) Algorithms and Complexity, (3) Data Science, (4) Security. The app replaces PDF requirement sheets and hand-made spreadsheets: it checks prerequisites and checks off requirements for you.

## What the app does

- The B.S. in Computer Science with one of its four emphases, chosen per plan. Our team preloads the courses and requirements, including the University Core's areas.
- Student accounts. A student signs up with their email, a password and the fall they started at SCU, and the backend saves their plans to their account in its SQLite database.
- Several plans per student: make, copy, rename, delete and switch between them, for example to try a "what if".
- Confirming which courses they passed once quarters end, which locks those quarters in every plan, and marking a course failed and retaking it later.
- University Core classes in the schedule, counted in their quarter's units and toward the Core area they meet. A few (like ENGL 1A or ENGR 19) are in the course list; any other class can be added to its quarter as an unlisted course, with its units and the Core area it meets.
- AP, transfer and study abroad credit that can stand in for a course, like AP Calculus for MATH 11, and counts toward the University Core and the 175 units. Credit and unlisted courses can be edited after they're added.
- When the plan finishes, and whether it meets everything to graduate.
- A course's chain of prerequisites as a graph.
- A read-only link to a plan, for example for an advisor, that needs no login.

## Documentation

Everything for the final project is in [`docs/`](docs):

| Document | Contents |
| --- | --- |
| [Proposal and interviews](docs/proposal-and-interviews.md) | The proposal, what we built against it, the two interviews we ran before building, and the personas and scenarios that came from them |
| [User requirements](docs/REQUIREMENTS.md) | What a student can do, as built, and what we left for later |
| [Specifications](docs/SPECIFICATIONS.md) | Exactly how each feature behaves, including its error messages |
| [CRC diagram](docs/crc-diagram-v6.png) | The domain classes ([open in draw.io](https://viewer.diagrams.net/?highlight=0000ff&nav=1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FKeaanm%2Fcsci187-degree-planner%2Fmain%2Fdocs%2Fcrc-diagram-v6.drawio)) |
| [ER diagram](docs/er-diagram-v4.png) | The database ([open in draw.io](https://viewer.diagrams.net/?highlight=0000ff&nav=1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FKeaanm%2Fcsci187-degree-planner%2Fmain%2Fdocs%2Fer-diagram-v4.drawio)) |
| [Usability tests](docs/usability-tests.md) | Our two usability tests: questions, notes, consent and what we learned |
| [Demo video](docs/demo-video.md) | A walkthrough of under 5 minutes |
| [API.md](API.md) | Every backend route, its errors, and the database tables |

## Quick start

1. Install the prerequisites (see [Prerequisites](#prerequisites)).
2. Clone the repo and install the dependencies:

   ```sh
   git clone https://github.com/Keaanm/csci187-degree-planner.git
   cd csci187-degree-planner
   npm install
   ```

3. Start the backend and the frontend:

   ```sh
   npm run dev
   ```

4. Open http://localhost:5173 and create an account. Each account has its own plans.

The first run takes about a minute while CMake downloads and builds the C++ dependencies. If the page says "Couldn't load this page", wait for the API to start, then click **Try again**.

## Prerequisites

- [Node.js](https://nodejs.org/) 22.12 or newer
- git
- [CMake](https://cmake.org/download/) 3.20 or newer
- A C++17 compiler:
  - macOS: run `xcode-select --install`
  - Windows: Visual Studio 2022
  - Linux: `g++`

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Build and start the API (port 3001) and the frontend (port 5173) |
| `npm run server` | Start only the API |
| `npm run dev:web` | Start only the frontend |
| `npm test` | Run the frontend unit tests (Vitest) |
| `npm run server:test` | Build the backend and run its API tests |
| `npm run build` | Type-check and build for production |
| `npm run lint` | Lint with oxlint |
| `npm run demo` | Make a demo student with a realistic plan (see [Demo account](#demo-account)) |

To start over with no accounts or plans, stop the server and delete `server/degree_planner.db`.

### Demo account

With the app running, `npm run demo` makes `demo.student@scu.edu` (password `planner-demo-2026`), a Computer Science student in the Software emphasis who started in Fall 2024. Their main plan has:

- two years of results, including MATH 13 failed and retaken; every quarter but the last one that ended (Year 2 Spring) is confirmed, so "Confirm results" has something to confirm
- AP Calculus credit standing in for MATH 11
- University Core classes in their quarters, most of them unlisted courses (like "PHIL 6: Ethics in the Digital Age")
- the rest of the major and the Core planned through Year 4 Winter, so the plan meets everything to graduate

A second plan, "Study abroad, Fall 2026", leaves that quarter free for a quarter abroad in Barcelona, with the program's Spanish credit meeting Second Language. The script only uses the API, so it works on any database; run it once per database.

### Windows

`npm run dev` can't start the API on Windows. Instead:

1. Run `npm run server:build`.
2. Start the API: `server\build\Release\degree_planner_server.exe --db server\degree_planner.db` (or `server\build\Debug\...`).
3. In a second terminal, run `npm run dev:web`.

## How we built it

We built the app in three stages, adding features only once the ones before them worked.

- **Walking skeleton (M1).** One path through every layer: add a course to a quarter, warn about a missing prerequisite, check which requirements the plan covers, and save it in the browser's storage. These are requirements 5, 7, 8 and 23 today.
- **MVP (M2).** What a student needs first: record completed courses, look up a course and its prerequisites and requirements, build a 4-year plan, and see which requirements and units remain (requirements 5, 7, 8, 10–12, 14, 22–24). We chose these because both interviewees checked requirements by hand and redid their plans when something changed. From the MVP on, our C++ backend saves the plan in a SQLite database, since the professor asked for a SQL database instead of the browser's storage.
- **Final project.** Accounts, the CS emphases, failed courses and retakes, confirming finished quarters, AP and transfer credit, the University Core and unlisted courses, several "what if" plans, the prerequisite graph, and sharing a plan with an advisor. The table below lists the feedback that shaped this stage.

Beyond the proposal, we added failed courses and retakes, confirming finished quarters, the University Core, and turning off a shared link. We dropped the CS minor when Henry left the group (see [the proposal doc](docs/proposal-and-interviews.md)).

## Team

| Member | Role |
| --- | --- |
| Keaan Mirchandani | Frontend, integration of the frontend and backend, and quality (tests, reviews, docs) |
| Darren Hu | Backend: the C++ server and its routes |
| William Tran-Nguyen | Database: the SQLite schema and the queries behind it |

## Feedback we acted on

| Feedback | What we changed |
| --- | --- |
| README: long, dense paragraphs; key details hard to find | Short sections, tables and lists, with every deliverable linked from [Documentation](#documentation) |
| Units "out of 175" assumed University Core credit that wasn't built yet | The Core (with unlisted courses for its classes) and AP and transfer credit are built now, so 175 is the real total (specs F44b, F137, F155, F178) |
| The unit-limit error stayed after removing a course | Removing a course clears it (tested in `tests/ui/planPage.test.tsx`) |
| "Save plan" sat in the top bar and looked like it applied to every page | The plan saves itself; its status sits next to the plan's name (specs F53, F60) |
| Requirements weren't visible while filling in the plan | The requirements panel sits beside the plan and stays in view while the plan scrolls |
| Students don't always pass, so don't mark a year completed by date alone | Once a quarter ends, the student confirms what they passed; they can retake a failed course (specs F102, F114) |
| CRC: add looking up courses, which requirements a course satisfies, saving the plan, and a class for course data | `Catalog` holds the course data and does the lookups; `DegreePlan` saves and loads the plan |
| Peer review: keep "what if" plans clearly separate | Several named plans, made, copied, renamed and switched from one plan menu (specs F183, F188) |
| Peer review: progress was on one page and adding courses on another, so it was hard to see what still needed to change | One My Plan page: the summary on top, the 4-year plan, and the requirements panel beside it, where each missing course has a button that adds it to a quarter |
| Peer review: how does the plan handle graduating early? | The summary says which quarter the plan finishes, and the quarters after it say "After graduation" (specs F172, F181) |
| Walking skeleton: use a SQL database, not the browser's storage | From the MVP on, the C++ backend saves everything in SQLite |

## Design

![CRC diagram](docs/crc-diagram-v6.png)

The CRC diagram ([open in draw.io](https://viewer.diagrams.net/?highlight=0000ff&nav=1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FKeaanm%2Fcsci187-degree-planner%2Fmain%2Fdocs%2Fcrc-diagram-v6.drawio)) shows the domain classes, their responsibilities and what each one knows. In the code, `DegreePlan`, `Catalog`, `DegreeRequirement`, `Course` and `UnlistedCourse` are classes in `src/domain/`. PlannedCourse and OtherCredit are `Attempt` and `Credit` in `src/domain/DegreePlan.ts`, and Student and Program come from the backend (`src/api/client.ts`).

![ER diagram](docs/er-diagram-v4.png)

The ER diagram ([open in draw.io](https://viewer.diagrams.net/?highlight=0000ff&nav=1#Uhttps%3A%2F%2Fraw.githubusercontent.com%2FKeaanm%2Fcsci187-degree-planner%2Fmain%2Fdocs%2Fer-diagram-v4.drawio)) matches the SQLite tables in `server/src/DatabaseSchema.cpp`. [API.md](API.md) lists every table and column.

The `.drawio` files in `docs/` are the sources; we export the PNGs from them. Earlier versions are in the git history.

## Project layout

| Path | Contents |
| --- | --- |
| `src/domain/` | Domain logic in plain TypeScript, kept apart from React so we can unit test it: the CRC diagram's classes (`DegreePlan`, `Catalog`, `DegreeRequirement`, `Course`, and `UnlistedCourse`, a kind of `Course` the student adds that isn't in the course list), a course's chain of prerequisites (`prerequisiteChain`), and graduation and plan-name rules. `Catalog` holds the courses and requirements and does the course lookups |
| `src/api/` | `client.ts` is the only file that calls the backend; `queries.ts` wraps it in TanStack Query hooks |
| `src/state/` | React contexts for the open plan (`PlanProvider`, which autosaves) and the student's list of plans (`PlansProvider`) |
| `src/pages/` | One file per route; its default export is the page's component, named after the file (`PlanPage.tsx` exports `PlanPage`) |
| `src/components/` | UI components in a folder per feature (see [Components](#components)) |
| `src/hooks/`, `src/lib/` | Shared React hooks and small helpers |
| `src/App.tsx` | Routes: `/login` and `/signup` (the only pages when logged out), `/` (the plan and progress), `/courses` (course lookup), `/courses/:code` (one course), and `/shared/:token` (a shared plan, read-only, with no login) |
| `src/data/` | Preloaded course and requirement data (see [Course data](#course-data)) |
| `server/src/` | C++ backend (see [Backend files](#backend-files)) |
| `server/tests/api_test.cpp` | One named test per route or feature, each with its own server and in-memory database; also the migrations. `ctest` runs each test on its own, or `api_test <testName>` runs one |
| `tests/` | Frontend unit tests. Files ending in `.test.ts` or `.test.tsx` run automatically, and `npm run build` type-checks them along with `src/`. Tests are grouped into `domain/` (the plain TypeScript classes), `api/` (the backend client) and `ui/` (pages and components rendered with Testing Library); `helpers/fakeBackend.ts` stands in for the API |
| `scripts/demo-account.mjs` | Makes the demo student (`npm run demo`) |
| `docs/` | The final project's documents and diagrams (see [Documentation](#documentation)) |
| `.github/workflows/ci.yml` | CI: builds and tests the frontend and the backend on every push and pull request |

### Components

- One folder per feature: `plan/` (quarters and courses), `plans/` (making, switching, sharing plans), `requirements/`, `credits/`, `courses/`, `auth/` and `layout/` (header, menus, error states, and `skeletons/` for loading).
- Each file's default export is one component named after the file. Small parts used only by it stay in the same file.
- A few files also export a close variant, such as `SharedGraduationStatus`.
- The one exception is `plan/PlanGrid.tsx`, which has no main component: it holds the year and quarter grid pieces that the plan page and the shared page both use.
- `courses/prerequisiteLayout.ts` isn't a component either: it places the prerequisite chain in pixels for `PrerequisiteGraph` to draw.
- `ui/` holds the shadcn/ui components.

### Backend files

- `Database.cpp` seeds the SQLite tables, loads and saves rows, and calls the plan rules before saving. It throws `RuleViolation` and `PlanNotFound`, not HTTP errors.
- `PlanRules.cpp` has the plan rules as pure functions: listed courses, unlisted courses, the 25-unit quarter limit, retakes, credit, confirmed quarters and plan limits.
- `DatabaseSchema.cpp` creates the tables and migrates older databases.
- `Dates.cpp` has the quarter and Santa Clara date maths.
- `Routes.cpp` has the HTTP routes. Its `withErrors` maps the database's errors and the request errors to status codes.
- `Validation.cpp` checks request input (emails, names, credits).
- `Auth.cpp` hashes passwords and makes random tokens for sessions and share links.
- `main.cpp` starts the server.

## Course data

- Source: the [2026-27 SCU Undergraduate Bulletin](https://www.scu.edu/appdata/pub/bulletin/undergraduate/2026-27/chapter-3-college-of-arts-and-sciences/mathematics-and-computer-science.html).
- We fold required 1-unit labs (for example, CSEN 20L) into their course's units.
- Every prerequisite is a course in the list. The list includes the engineering courses that appear as either/or prerequisites (CSEN 10, 11, 12, 79 and ECEN 120, from the [engineering bulletin](https://www.scu.edu/bulletin/undergraduate/chapter-5-school-of-engineering/computer-science-and-engineering.html)).
- CSEN 19 is cross-listed as MATH 51, so prerequisites use MATH 51.
- CSCI 187 also names CSEN 70 (formerly COEN 70). It is no longer in the bulletin, so the list leaves it out.
- The backend seeds its database from these files on every start.

## Tech stack

- Frontend: TypeScript, React, Vite, React Router, TanStack Query, Tailwind CSS, shadcn/ui, Vitest
- Backend: C++17, [cpp-httplib](https://github.com/yhirose/cpp-httplib), [nlohmann/json](https://github.com/nlohmann/json), SQLite, [libsodium](https://doc.libsodium.org/) (password hashing), CMake
- CI: GitHub Actions
