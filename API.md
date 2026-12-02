# API

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

The frontend (`src/api/client.ts`) calls these routes. The backend runs on **port 3001**. In development, Vite forwards every `/api/...` request to `http://localhost:3001`, so the frontend uses plain `/api/...` URLs.

All bodies are JSON. Errors have the body `{ "error": "<message>" }`, with one of these status codes:

- **400**: bad input.
- **401**: the route needs a login and there isn't a valid session.
- **404**: an unknown route.
- **409**: an email that already has an account.
- **413** `"Request body is too large"`: a body over 1 MB (1,048,576 bytes). The server doesn't read it.
- **500** `"Internal server error"`: a server error.

The API identifies courses by their `code` (for example `"CSCI 61"`), even though the database uses `course_id` as the key.

## `GET /api/courses`

Every offered course, with prerequisites as a list of groups: every group must be met, and a group is met by any one course in it.

```json
[
  {
    "code": "CSCI 61",
    "title": "Data Structures",
    "description": "…",
    "units": 4,
    "prerequisites": [["CSCI 60"]]
  }
]
```

A course with no prerequisites has `"prerequisites": []`. `[["CSCI 60"], ["CSCI 61", "CSEN 79"]]` means "CSCI 60, and CSCI 61 or CSEN 79".

## `GET /api/requirements`

Every degree requirement, for every program.

- `count` is how many of `courses` a student needs. When a student needs every listed course, `count` equals the number of courses.
- `programId` is the program it belongs to (see `GET /api/programs`), and `programKind` that program's kind: `"major"`, `"emphasis"` or `"core"`. Credit can count toward a requirement by its id only when `programKind` is `"core"`.
- `units` is the minimum units, for the requirements the bulletin also measures in units, and otherwise `null`.

```json
[
  {
    "requirementId": 7,
    "description": "Software emphasis: electives (two courses)",
    "count": 2,
    "programId": 2,
    "programKind": "emphasis",
    "units": null,
    "courses": ["CSCI 168", "CSCI 180", "CSCI 183"]
  },
  {
    "requirementId": 27,
    "description": "Core: Ethics",
    "count": 1,
    "programId": 6,
    "programKind": "core",
    "units": null,
    "courses": ["ENGR 19"]
  },
  {
    "requirementId": 33,
    "description": "Core: Pathway (four courses, at least 16 units)",
    "count": 4,
    "programId": 6,
    "programKind": "core",
    "units": 16,
    "courses": []
  }
]
```

Each University Core area lists a few real SCU classes that meet it, which are in `GET /api/courses` like any other course.

- Each Core area needs one course (a Pathway needs four). Either one of its classes in the plan or a credit toward it (see "Other credit" below, shown in the app as "Transfer credit") meets it.
- The Pathway lists no classes, since a pathway is a theme the student picks, so only credit meets it.
- Some major courses also meet a Core area, as the Core site lists them: MATH 11 and MATH 12 (Mathematics), PHYS 31, CHEM 11, ENVS 21 and ENVS 23 (Natural Science), and CSCI 10 (Science, Technology & Society).
- The frontend checks the major's requirements, the open plan's emphasis's, and the Core's.

The data follows the 2026-27 SCU Undergraduate Bulletin (College of Arts and Sciences, B.S. in Computer Science), with these simplifications:

- We count labs (such as CSEN 146L) in their course's units and don't list them separately.
- Electives list only the courses the bulletin names. Its "or any other upper-division CSCI course below 190 or CSEN course below 188" option isn't modeled yet.
- Prerequisites only name courses in our catalog. For example, CSCI 164's "CSCI 163 or CSEN 179" is just CSCI 163, and MATH 175 has none, because MATH 52 isn't in the catalog.
- The Core areas follow the bulletin's list for Arts and Sciences students, for students who start as first-years.
- Each Core area lists only a few of the classes that meet it, taken from the Core Curriculum site (scu.edu/provost/core), with titles and units from the bulletin. Any other Core class can be added as credit toward the area.
- A language class's prerequisite (SPAN 3, say, or a placement test) isn't modeled, since the lower language classes aren't in the catalog.

## Accounts and sessions

A student logs in with their email and password. Signing up or logging in sets an **HttpOnly** cookie called `session`.

- The cookie holds a random 64-character token.
- The browser sends it back on every request. The frontend and backend share an origin through the Vite proxy, so `fetch` sends it with no extra options.
- A session lasts 30 days.
- Page scripts can't read the cookie, so the frontend uses `GET /api/me` to find out who is logged in.

The server trims emails (like plan names) and lowercases them, so `Ana@SCU.edu` and `ana@scu.edu` are the same account. It hashes passwords with argon2id (libsodium) and never stores or returns them.

Sign-up, login and `PATCH /api/me` need `Content-Type: application/json`.

- **400** `"Content-Type must be application/json"`: any other content type.
- The server checks only the media type before any `;`, ignoring case and spaces. So `Application/JSON; charset=utf-8` is fine and `application/jsonp` isn't.
- A form on another site can only send form or plain-text bodies, so this stops it from logging a visitor into someone else's account.

### `POST /api/signup`

Creates an account and logs it in. The account starts with one empty plan, "Main plan", with no emphasis chosen.

```json
{ "email": "ana@scu.edu", "password": "correct horse", "startYear": 2025 }
```

Response **201**, with the session cookie set:

```json
{ "email": "ana@scu.edu", "startYear": 2025 }
```

Like logging in, signing up ends the session the browser already had, if any. Errors:

- **400** `"Enter a valid email address"`: the email isn't valid. A valid email has one `@`, a domain with a dot, at most 254 bytes, ASCII only, and no spaces or control characters.
- The server can lowercase only ASCII letters, so without the ASCII rule `ÉA@x.com` and `éa@x.com` would be two accounts.
- **400** `"Password must be at least 8 characters"` or `"Password must be at most 256 characters"`. The server counts bytes.
- **400** `"Body needs an integer \"startYear\""`: `startYear` is missing or not an integer.
- **400** `"\"startYear\" must be 2000 to 2100"`: `startYear` is outside that range.
- **409**: the email already has an account.

### `POST /api/login`

```json
{ "email": "ana@scu.edu", "password": "correct horse" }
```

Response **200**, with the session cookie set, and the same body as sign-up. Logging in ends the session the browser already had, if any.

- **401** `"Wrong email or password"`: an unknown email or a wrong password. The message is the same for both, so the response doesn't show which emails have accounts.
- **400**: the body has no string `email` or `password`.

### `POST /api/logout`

Ends the session and clears the cookie. Response **204** with no body, even when already logged out.

### `GET /api/me`

The logged-in student. `confirmedThrough` is the last quarter (0 to 11) whose results the student has confirmed, or `null` (see `PATCH /api/me`).

```json
{ "email": "ana@scu.edu", "startYear": 2025, "confirmedThrough": 2 }
```

**401** if not logged in or the session has expired. The frontend sends the student to the login page then.

### `PATCH /api/me`

Finished quarters: records that the student confirmed every quarter up to and including `confirmedThrough`, using plan `planId`'s courses and their passed or failed results.

```json
{ "confirmedThrough": 2, "planId": 3 }
```

The past is the same in every plan, so the server copies those quarters into the student's other plans.

- The copy has the courses and results, retakes included. It replaces what the other plans had in those quarters.
- The other plans keep their later quarters, and their `lastSaved` changes.
- The plan sent is unchanged.
- Response **200** with the same body as `GET /api/me`.

The server accepts a lower `confirmedThrough` than before: it confirms (and copies) only the quarters through it, which unlocks the later ones.

`{ "confirmedThrough": null }` unlocks every quarter, so the student can fix a forgotten or wrong course in a past quarter and then confirm again.

- The body doesn't need `planId`. The server ignores it if sent.
- The server copies nothing.
- Response **200** with `confirmedThrough: null`.
- After that a `PUT` can change any quarter.

All or nothing: on any error below, the server confirms and copies nothing.

- **400**: `confirmedThrough` isn't `null` or an integer from 0 to 11, or (for an integer) `planId` isn't an integer.
- **400** `"Year 3 Fall hasn't ended yet"`: a quarter that hasn't ended.
  - A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year. Year 1 is the school year starting in Fall of `startYear`.
  - The student can confirm a quarter from that day on.
  - "Today" is the date in Santa Clara (time zone `America/Los_Angeles`, SCU's), whatever the server's own time zone. The frontend uses the same zone.
- **400** `"CSCI 61 in Year 2 Winter needs a result: completed or failed"`: a course in a confirmed quarter is still `"planned"`.
- **400** `"In \"Abroad\": CSCI 62 is in the plan more than once; only a failed attempt can be retaken"`: after the copy, another plan would break the retake rule (for example, it plans a course again that the student has now passed). The student changes that plan first.
- **400** `"In \"Abroad\": MATH 11 is already in the plan, so a credit can't also stand in for it"`: after the copy, another plan would have both a course and a credit standing in for it (see "Other credit" below).
- **400** `"In \"Abroad\": phil 26 is already in your plan as PHIL 26"`: after the copy, another plan would have one unlisted course under two names that differ only in case (see "Unlisted courses" below).
- **404**: `planId` isn't one of the student's plans.
- **401**: not logged in.

## Several plans

A student can have several plans, for example a copy to try a "what if".

- **401**: no login. Every route here needs one.
- **404**: a plan id that isn't one of the logged-in student's plans, the same as one that doesn't exist. So a student can't find out which plan ids exist.
- `:planId` in a URL is the id in digits. The server ignores leading zeros, so `/api/me/plans/007` is plan 7.
- `POST`, `PATCH` and `PUT` need `Content-Type: application/json`, except `POST .../share`, which has no body.

### `GET /api/me/plans`

The student's plans, oldest first.

- `programId` is the emphasis the plan follows, or `null` until the student chooses one.
- `lastSaved` is `null` until the student first saves the plan (a copy made with `copyFrom` counts as saved).
- `shared` is `true` while the plan has a share link (see "Share link" below).

```json
[{ "planId": 3, "name": "Main plan", "programId": 2, "lastSaved": "2026-11-12T18:00:00.000Z", "shared": false }]
```

A plan saved before several plans existed gets the name "Main plan", with `programId: null`.

### `POST /api/me/plans`

Creates a plan. `programId` and `copyFrom` are optional.

- With `copyFrom`, the new plan starts with a copy of that plan's courses and other credit.
- Without it, the new plan starts with the quarters the student has confirmed (see `PATCH /api/me`), copied from their oldest plan, and nothing after them.

```json
{ "name": "What if I study abroad", "programId": 2, "copyFrom": 3 }
```

Response **201** with the new plan, in the same shape as the list.

The server trims the name the way JavaScript's `trim()` does it. So Unicode spaces such as a no-break space (U+00A0) or an ideographic space (U+3000) count as spaces, and a name of only those is empty. Errors:

- **400**: a missing or empty name.
- **400**: a name over 60 characters. Each UTF-8 character counts once.
- **400** `"Plan name can't contain control characters"`: a name with a control character. That's a byte below 0x20 (such as a tab, newline or NUL) or 0x7F.
- **400**: a `programId` that isn't an emphasis. `null` is fine.
- **400** `"You can have at most 20 plans"`: the student already has 20. Copies count too.
- **404**: `copyFrom` isn't one of the student's plans.

### `PATCH /api/me/plans/:planId`

Renames a plan or changes its emphasis. Body: `{ "name": "...", "programId": 2 }`, either field optional; `"programId": null` clears the emphasis. Response **200** with the plan. **400** for the same bad values as `POST`; nothing changes then.

### `DELETE /api/me/plans/:planId`

Deletes a plan, its courses and credits, and its share link. Response **204**. **400** `"You need at least one plan"` for the student's only plan. The frontend asks before deleting.

### `GET /api/me/plans/:planId`

One plan.

- Quarters are numbered 0 to 11 (0 = Year 1 Fall, 11 = Year 4 Spring).
- `status` is `"planned"`, `"completed"` or `"failed"` (didn't pass or withdrew).
- A failed course counts toward nothing. The student can then plan the same course again in a later quarter.
- So a course is in a plan more than once when every earlier attempt is `"failed"`.
- Within each quarter, courses come back in the order the student added them.
- A course that isn't in our catalog (an *unlisted course*, like most University Core classes) has a `name` instead of a `code`, with its `units` and the University Core `requirementId` it meets, or `null`. See "Unlisted courses" below.
- `lastSaved` is `null` until the student first saves the plan.

```json
{
  "planId": 3,
  "lastSaved": "2026-10-30T20:00:00.000Z",
  "courses": [
    { "code": "CSCI 10", "quarter": 0, "status": "completed" },
    { "code": "CSCI 60", "quarter": 1, "status": "planned" },
    { "name": "PHIL 26: Ethics", "units": 4, "requirementId": 27, "quarter": 1, "status": "planned" }
  ],
  "credits": [
    { "kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": null, "courseCode": "MATH 11" },
    { "kind": "transfer", "description": "English 1A at De Anza", "units": 4, "requirementId": 14, "courseCode": null }
  ]
}
```

`credits` is the plan's other credit: units that aren't courses in our catalog, in the order the student saved them (see "Other credit" below). It's `[]` until the student saves some.

### `PUT /api/me/plans/:planId`

Saves the whole plan, replacing every course saved before. `credits` is optional: with it, the server replaces the plan's other credit too (`[]` removes it all); without it, the saved credits stay as they are. The app always sends them.

```json
{
  "courses": [
    { "code": "CSCI 10", "quarter": 0, "status": "completed" }
  ],
  "credits": [
    { "kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": null, "courseCode": "MATH 11" }
  ]
}
```

Response: the plan id and the new last-saved time (ISO 8601).

```json
{ "planId": 3, "lastSaved": "2026-10-30T21:00:00.000Z" }
```

Rows can be in any order. The frontend shows an error for any non-2xx response.

- **400**: the body isn't in this shape.
- **400** `"FAKE 1 is not an offered course"`: a course that isn't offered.
- **400** `"Year 1 Fall can't have more than 25 units"`: a quarter over 25 units (SCU's usual limit is 19; more is an overload a student can get approved). A failed course, and an unlisted course, still count toward them.
- **400**: a course listed twice in the same quarter.
- **400**: a course listed more than once where an earlier attempt isn't `"failed"`.

Confirmed quarters (0 through the student's `confirmedThrough`, see `PATCH /api/me`) are the same in every plan, so a `PUT` can change only their results.

- For each confirmed quarter, the `PUT` must send exactly the courses already saved there, each `"completed"` or `"failed"`, in any order.
- The "Change results" dialog sends new results this way, then calls `PATCH /api/me`.
- Quarters after `confirmedThrough` change freely.
- **400** `"Year 1 Fall is confirmed: only its results can change"`: a confirmed quarter gains, loses or moves a course, or an unlisted course there changes its name, units or `requirementId`.
- **400** `"CSCI 10 in Year 1 Fall needs a result: completed or failed"`: a course in a confirmed quarter is `"planned"`.

A rejected `PUT` saves nothing, neither courses nor credits.

#### Unlisted courses

A course row with `name` instead of `code` is a course that isn't in our catalog, in its quarter like any other. It counts toward the quarter's units, follows the retake rule by its name, and is copied when quarters are confirmed or a plan is copied.

- `name`: what the student calls it, like "PHIL 26: Ethics". Trimmed like a plan name, 1 to 100 characters, with no control characters. It can't be a catalog course's code, in any case. Names match ignoring case, so a retake must use the same name, letter for letter.
- `units`: an integer from 1 to 18.
- `requirementId`: the University Core requirement it meets, as for a credit, or `null`. It can be left out, which means `null`.

A `PUT` with a bad unlisted course gets one of these:

- **400**: a row with both `code` and `name`, or not in this shape.
- **400** `"CSCI 61 is in the course list, so search for it instead"`: the name is a catalog course's code, in any case.
- **400** `"phil 26 is already in your plan as PHIL 26"`: two unlisted courses' names differ only in case.
- **400** `"Requirement 99 doesn't exist"` or `"\"requirementId\" must be a University Core requirement"`: as for a credit.

#### Other credit

The app calls this "AP and transfer credit"; the API keeps the name `credits`. The app offers `"ap"`, `"transfer"` and `"abroad"` for new credit. `"core"` and `"elective"` are from before unlisted courses, and the server still accepts them.

Each credit is:

- `kind`: `"core"`, `"elective"`, `"ap"`, `"transfer"` or `"abroad"`.
- `description`: what it is, like "AP Calculus BC". Trimmed like a plan name (Unicode spaces included), 1 to 100 characters, with no control characters (the same as a plan name).
- `units`: an integer from 1 to 60.
- `requirementId`: the University Core requirement it counts toward (an id from `GET /api/requirements` whose program has `kind` `"core"`), or `null`. It can be left out, which means `null`. A credit toward a major or emphasis requirement names the course it stands in for instead.
- `courseCode`: the course in `GET /api/courses` it stands in for (AP Calculus for `"MATH 11"`, say), or `null`. It can be left out, which means `null`, so clients from before it keep working. The frontend counts it as that course completed. `GET` always includes it.

A `PUT` with bad credits gets one of these:

- **400**: any credit not in this shape.
- **400** `"Requirement 99 doesn't exist"`: a `requirementId` that isn't a requirement.
- **400** `"\"requirementId\" must be a University Core requirement"`: a `requirementId` that isn't a University Core requirement.
- **400**: more than 100 credits.
- **400** `"\"courseCode\" must be a course code or null"`: `courseCode` isn't a string or `null`.
- **400** `"FAKE 1 is not an offered course"`: `courseCode` isn't a course in our catalog (codes are case-sensitive).
- **400** `"Two credits can't both stand in for MATH 11"`: two credits in the plan name the same course.
- **400** `"MATH 11 is already in the plan, so a credit can't also stand in for it"`: the course is also one of the plan's courses, with any status.
- A `PUT` without `credits` checks its courses against the saved credits.

Each credit, like each unlisted course, counts as one course toward its requirement, so one credit meets a Core area. A Pathway also needs its credits to add up to its `units`. Counting credits toward requirements and the 175 units is up to the frontend.

We removed `GET` and `PUT /api/me/plan` (a student's first plan, with no id in the URL) once the frontend moved to these routes.

### Share link

A student can share a read-only link to one plan, for example with their advisor. The link holds a random 64-character token; anyone who has it can see the plan, and nobody can change it through the link.

#### `POST /api/me/plans/:planId/share`

Turns on the plan's link. No body.

- **404**: the plan isn't one of the student's plans. The route also needs a login.
- Unlike the other `POST`s, it doesn't need `Content-Type: application/json`, since there's no body.
- The `SameSite=Lax` session cookie already keeps other sites from calling it.

Response **200**:

```json
{ "shareToken": "9f3a…c21" }
```

Calling it again returns the same token. The frontend builds the link as `/shared/<shareToken>`. A copy of a shared plan (`copyFrom`) isn't shared.

#### `DELETE /api/me/plans/:planId/share`

Turns the link off, and the old link stops working. Response **204**, also when the plan wasn't shared. Sharing again afterwards makes a new token, so an old link never comes back. Deleting the plan also turns its link off.

#### `GET /api/shared/:shareToken`

Needs no login. The shared page also loads `GET /api/courses`, `GET /api/requirements` and `GET /api/programs`, which need none either. The shared plan as it is now, with `programId` (so the right emphasis's requirements show) and the owner's `startYear`, but not their email or the plan id:

```json
{
  "name": "Main plan",
  "programId": 2,
  "startYear": 2025,
  "lastSaved": "2026-10-30T20:00:00.000Z",
  "courses": [{ "code": "CSCI 10", "quarter": 0, "status": "completed" }],
  "credits": []
}
```

`lastSaved` is `null` if the student never saved the plan.

- **404** `"This link was turned off or doesn't exist"`: a token the server never gave out, or one the student turned off.
- The response has `Cache-Control: no-store`, so a browser doesn't keep a copy after the student turns off the link.

## `GET /api/programs`

Every program: the major, its emphases and the University Core. `kind` is `"major"`, `"emphasis"` or `"core"`. A plan's requirements are the major's, its emphasis's, and the Core's. Needs no login, so a shared plan's page can show its emphasis.

```json
[
  { "programId": 1, "name": "Computer Science (B.S.)", "kind": "major" },
  { "programId": 2, "name": "Software", "kind": "emphasis" },
  { "programId": 3, "name": "Algorithms and Complexity", "kind": "emphasis" },
  { "programId": 4, "name": "Data Science", "kind": "emphasis" },
  { "programId": 5, "name": "Security", "kind": "emphasis" },
  { "programId": 6, "name": "University Core", "kind": "core" }
]
```

Program ids are the program's position in `src/data/programs.json`, starting at 1, and stay the same when the server reseeds.

## Tables

Every column of every table, as `server/src/DatabaseSchema.cpp` creates them (FK is a foreign key, and the comment is the ER diagram's relationship):

```sql
student             (student_id PK, email UNIQUE, password_hash, start_year, confirmed_through)
session             (token PK, student_id FK, expires_at)                              -- has
course              (course_id PK, code UNIQUE, title, units, description)
course_prerequisite (course_id FK, prerequisite_id FK, prereq_group)                   -- requires; PK (all three)
program             (program_id PK, name, kind)
degree_requirement  (requirement_id PK, description, count, program_id FK, units)               -- belongs to (program_id)
course_requirement  (course_id FK, requirement_id FK, position)                       -- satisfies; PK (course_id, requirement_id)
degree_plan         (plan_id PK, student_id FK, last_saved, name, program_id FK, share_token UNIQUE) -- owns; follows (program_id)
plan_course         (plan_id FK, course_id FK, quarter, status, position)             -- contains; PK (plan_id, course_id, quarter)
plan_unlisted_course (plan_id FK, name, units, requirement_id, quarter, status, position) -- includes; counts toward (requirement_id); PK (plan_id, name, quarter)
plan_credit         (credit_id PK, plan_id FK, kind, description, units, requirement_id, position, course_id FK) -- includes; counts toward (requirement_id); stands in for (course_id)
```

Schema changes must keep existing students and plans: add columns with `ALTER TABLE ... ADD COLUMN`, or copy into a new table and rename it. Don't drop a table that holds student data.

Implementation notes:

- `position` keeps the order of courses within a requirement, of courses within a plan's quarter, and of a plan's credits. `plan_course` and `plan_unlisted_course` share one count per plan, so a quarter's listed and unlisted courses keep the order they were added in.
- Program and requirement ids are their position in `programs.json` and `requirements.json`, starting at 1, so they only stay the same if we add new entries at the end. Course ids survive a reseed, because the server upserts courses by `code`.
- `degree_plan.plan_id` and `plan_credit.credit_id` are `AUTOINCREMENT`, so the database never reuses a deleted plan's id, and a browser that still has a deleted plan open can't save over a newer one.
- `session.expires_at` is Unix time in seconds. The server deletes expired sessions the next time anyone logs in or signs up.
- `degree_plan.last_saved` is `""` until the student first saves the plan (the API sends `null`). `share_token` is NULL while the plan isn't shared; a unique index keeps two plans from having the same token.
- `plan_credit.requirement_id` and `plan_unlisted_course.requirement_id` have no foreign key, because the server reloads `degree_requirement` on every start. `PUT` checks it instead.
- `plan_credit.course_id` is the course the credit stands in for, or NULL. If we drop a course from `courses.json`, its credits stay and stand in for nothing (`ON DELETE SET NULL`).
- Deleting a student deletes their sessions and plans, and deleting a plan deletes its courses, unlisted courses and credits (`ON DELETE CASCADE`).
- Migrations run on every start and keep every saved row:
  - They use `ALTER TABLE` to add the columns added since the first version: `student.confirmed_through`, `degree_plan.name`, `program_id` and `share_token`, `degree_requirement.program_id` and `units`, `plan_credit.course_id`.
  - They copy `plan_course` from before retakes (keyed by `plan_id, course_id`, no `"failed"`) into a new table.
  - They copy `degree_plan` from before `AUTOINCREMENT` into a new table.
  - Plans from before accounts had no owner, so the migrations drop them.
- The server does checks that need other tables (an offered course, the 25-unit limit, the retake rule, confirmed quarters, a Core `requirement_id`, a credit's course) before it writes, not with constraints.

The backend seeds the database from `src/data/courses.json`, `src/data/requirements.json` and `src/data/programs.json` on every start. Every prerequisite and requirement course must be a course in `courses.json`, or the server won't start.
