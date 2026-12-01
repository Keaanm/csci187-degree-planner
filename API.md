# API

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

The frontend (`src/api.ts`) calls these routes. The backend runs on **port 3001**. In development, Vite forwards every `/api/...` request to `http://localhost:3001`, so the frontend uses plain `/api/...` URLs.

All bodies are JSON. Errors have the body `{ "error": "<message>" }`: **400** for bad input, **401** when the route needs a login and there isn't a valid session, **404** for an unknown route, **409** for an email that already has an account, **413** `"Request body is too large"` for a body over 1 MB (1,048,576 bytes; the server doesn't read it), and **500** `"Internal server error"` for a server error. Courses are identified by their `code` (for example `"CSCI 61"`) in the API, even though the database uses `course_id` as the key.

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

Every degree requirement, for every program. `count` is how many of `courses` are needed. When every listed course is needed, `count` equals the number of courses. `programId` is the program it belongs to (see `GET /api/programs`). `units` is the minimum units, for the requirements the bulletin also measures in units, and otherwise `null`.

```json
[
  {
    "requirementId": 7,
    "description": "Software emphasis: electives (two courses)",
    "count": 2,
    "programId": 2,
    "units": null,
    "courses": ["CSCI 168", "CSCI 180", "CSCI 183"]
  },
  {
    "requirementId": 33,
    "description": "Core: Pathway (four courses, at least 16 units)",
    "count": 4,
    "programId": 6,
    "units": 16,
    "courses": []
  }
]
```

University Core requirements list no courses, because Core courses aren't in our catalog. Each Core area needs one course (a Pathway needs four), which comes from other credit (see "Other credit" below). The frontend checks the major's requirements, the open plan's emphasis's, and the Core's, which only other credit can meet.

The data follows the 2026-27 SCU Undergraduate Bulletin (College of Arts and Sciences, B.S. in Computer Science), with these simplifications:

- Labs (such as CSEN 146L) are counted in their course's units, not listed separately.
- Electives list only the courses the bulletin names. Its "or any other upper-division CSCI course below 190 or CSEN course below 188" option isn't modeled yet.
- Prerequisites only name courses in our catalog. For example, CSCI 164's "CSCI 163 or CSEN 179" is just CSCI 163, and MATH 175 has none, because MATH 52 isn't in the catalog.
- The Core areas follow the bulletin's list for Arts and Sciences students, for students who start as first-years.

## Accounts and sessions

A student logs in with their email and password. Signing up or logging in sets an **HttpOnly** cookie called `session`, which holds a random 64-character token. The browser sends it back on every request (the frontend and backend share an origin through the Vite proxy, so `fetch` sends it with no extra options). A session lasts 30 days. Page scripts can't read the cookie, so the frontend uses `GET /api/me` to find out who is logged in.

Emails are trimmed (like plan names) and lowercased, so `Ana@SCU.edu` and `ana@scu.edu` are the same account. Passwords are hashed with argon2id (libsodium) and never stored or returned.

Sign-up, login and `PATCH /api/me` need `Content-Type: application/json` (**400** `"Content-Type must be application/json"` otherwise). Only the media type before any `;` is checked, ignoring case and spaces, so `Application/JSON; charset=utf-8` is fine and `application/jsonp` isn't. A form on another site can only send form or plain-text bodies, so this stops it from logging a visitor into someone else's account.

### `POST /api/signup`

Creates an account and logs it in. The account starts with one empty plan, "Main plan", with no emphasis chosen.

```json
{ "email": "ana@scu.edu", "password": "correct horse", "startYear": 2025 }
```

Response **201**, with the session cookie set:

```json
{ "email": "ana@scu.edu", "startYear": 2025 }
```

**400** `"Enter a valid email address"` if the email isn't valid (one `@`, a domain with a dot, at most 254 bytes, ASCII only, no spaces or control characters; only ASCII letters can be lowercased, so `ÉA@x.com` and `éa@x.com` would otherwise be two accounts). **400** `"Password must be at least 8 characters"` or `"Password must be at most 256 characters"` (counted in bytes). **400** `"Body needs an integer \"startYear\""` if `startYear` is missing or not an integer, and `"\"startYear\" must be 2000 to 2100"` if it's outside that range. **409** if the email already has an account. Like logging in, signing up ends the session the browser already had, if any.

### `POST /api/login`

```json
{ "email": "ana@scu.edu", "password": "correct horse" }
```

Response **200**, with the session cookie set, and the same body as sign-up. **401** `"Wrong email or password"` for an unknown email or a wrong password (the same message for both, so the response doesn't show which emails have accounts). **400** if the body has no string `email` or `password`. Logging in ends the session the browser already had, if any.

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

The past is the same in every plan, so the server copies those quarters (courses and results, retakes included) into the student's other plans, replacing what they had there. Their later quarters are kept, and their `lastSaved` changes. The plan sent is unchanged. Response **200** with the same body as `GET /api/me`.

A lower `confirmedThrough` than before is allowed: it confirms (and copies) only the quarters through it, which unlocks the later ones.

`{ "confirmedThrough": null }` unlocks every quarter, so the student can fix a forgotten or wrong course in a past quarter and then confirm again. `planId` isn't needed (it's ignored if sent), nothing is copied, and the response is **200** with `confirmedThrough: null`. After that a `PUT` can change any quarter.

All or nothing: on any error below, nothing is confirmed or copied.

- **400** if `confirmedThrough` isn't `null` or an integer from 0 to 11, or (for an integer) `planId` isn't an integer.
- **400** `"Year 3 Fall hasn't ended yet"` for a quarter that hasn't ended. A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year (Year 1 is the school year starting in Fall of `startYear`), and can be confirmed from that day on. "Today" is the date in Santa Clara (time zone `America/Los_Angeles`, SCU's), whatever the server's own time zone; the frontend uses the same zone.
- **400** `"CSCI 61 in Year 2 Winter needs a result: completed or failed"` if a course in a confirmed quarter is still `"planned"`.
- **400** `"In \"Abroad\": CSCI 62 is in the plan more than once; only a failed attempt can be retaken"` if, after the copy, another plan would break the retake rule (for example, it plans a course again that the student has now passed). The student changes that plan first.
- **400** `"In \"Abroad\": MATH 11 is already in the plan, so a credit can't also stand in for it"` if, after the copy, another plan would have both a course and a credit standing in for it (see "Other credit" below).
- **404** if `planId` isn't one of the student's plans. **401** if not logged in.

## Several plans

A student can have several plans, for example a copy to try a "what if". Every route here needs a login (**401** without one). A plan id that isn't one of the logged-in student's plans is a **404**, the same as one that doesn't exist, so a student can't find out which plan ids exist. `:planId` in a URL is the id in digits; leading zeros are ignored, so `/api/me/plans/007` is plan 7. `POST`, `PATCH` and `PUT` need `Content-Type: application/json`, except `POST .../share`, which has no body.

### `GET /api/me/plans`

The student's plans, oldest first. `programId` is the emphasis the plan follows, or `null` until one is chosen. `lastSaved` is `null` until the plan is first saved (a copy made with `copyFrom` counts as saved). `shared` is `true` while the plan has a share link (see "Share link" below).

```json
[{ "planId": 3, "name": "Main plan", "programId": 2, "lastSaved": "2026-11-12T18:00:00.000Z", "shared": false }]
```

A plan saved before several plans existed is named "Main plan", with `programId: null`.

### `POST /api/me/plans`

Creates a plan. `programId` and `copyFrom` are optional. With `copyFrom`, the new plan starts with a copy of that plan's courses and other credit. Without it, the new plan starts with the quarters the student has confirmed (see `PATCH /api/me`), copied from their oldest plan, and nothing after them.

```json
{ "name": "What if I study abroad", "programId": 2, "copyFrom": 3 }
```

Response **201** with the new plan, in the same shape as the list. The name is trimmed the way JavaScript's `trim()` does it, so Unicode spaces such as a no-break space (U+00A0) or an ideographic space (U+3000) count as spaces, and a name of only those is empty. **400** for a missing or empty name, one over 60 characters (each UTF-8 character counts once), one with a control character (`"Plan name can't contain control characters"`: a byte below 0x20, such as a tab, newline or NUL, or 0x7F), or a `programId` that isn't an emphasis (`null` is fine). **400** `"You can have at most 20 plans"` if the student already has 20 (copies count too). **404** if `copyFrom` isn't one of the student's plans.

### `PATCH /api/me/plans/:planId`

Renames a plan or changes its emphasis. Body: `{ "name": "...", "programId": 2 }`, either field optional; `"programId": null` clears the emphasis. Response **200** with the plan. **400** for the same bad values as `POST`; nothing changes then.

### `DELETE /api/me/plans/:planId`

Deletes a plan, its courses and credits, and its share link. Response **204**. **400** `"You need at least one plan"` for the student's only plan. The frontend asks before deleting.

### `GET /api/me/plans/:planId`

One plan. Quarters are numbered 0 to 11 (0 = Year 1 Fall, 11 = Year 4 Spring). `status` is `"planned"`, `"completed"` or `"failed"` (didn't pass or withdrew). A failed course counts toward nothing, and the same course can then be planned again in a later quarter, so a course is in a plan more than once when every earlier attempt is `"failed"`. Courses come back in the order they were added within each quarter. `lastSaved` is `null` until the plan is first saved.

```json
{
  "planId": 3,
  "lastSaved": "2026-10-30T20:00:00.000Z",
  "courses": [
    { "code": "CSCI 10", "quarter": 0, "status": "completed" },
    { "code": "CSCI 60", "quarter": 1, "status": "planned" }
  ],
  "credits": [
    { "kind": "ap", "description": "AP Calculus BC", "units": 8, "requirementId": null, "courseCode": "MATH 11" },
    { "kind": "transfer", "description": "English 1A at De Anza", "units": 4, "requirementId": 14, "courseCode": null }
  ]
}
```

`credits` is the plan's other credit: units that aren't courses in our catalog, in the order they were saved (see "Other credit" below). It's `[]` until some are saved.

### `PUT /api/me/plans/:planId`

Saves the whole plan, replacing every course saved before. `credits` is optional: with it, the plan's other credit is replaced too (`[]` removes it all); without it, the saved credits stay as they are. The app always sends them.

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

**400** if the body isn't in this shape. Also **400** for a course that isn't offered (`"FAKE 1 is not an offered course"`), a quarter over 18 units (`"Year 1 Fall can't have more than 18 units"`; a failed course still counts toward them), a course listed twice in the same quarter, or a course listed more than once where an earlier attempt isn't `"failed"`. Rows can be in any order. The frontend shows an error for any non-2xx response.

Confirmed quarters (0 through the student's `confirmedThrough`, see `PATCH /api/me`) are the same in every plan, so a `PUT` can change only their results. For each confirmed quarter it must send exactly the courses already saved there, each `"completed"` or `"failed"`, in any order. The "Change results" dialog sends new results this way, then calls `PATCH /api/me`. Quarters after `confirmedThrough` change freely.

- **400** `"Year 1 Fall is confirmed: only its results can change"` if a confirmed quarter gains, loses or moves a course.
- **400** `"CSCI 10 in Year 1 Fall needs a result: completed or failed"` if a course in a confirmed quarter is `"planned"`.

A rejected `PUT` saves nothing, neither courses nor credits.

#### Other credit

Each credit is:

- `kind`: `"core"`, `"elective"`, `"ap"`, `"transfer"` or `"abroad"`.
- `description`: what it is, like "AP Calculus BC". Trimmed like a plan name (Unicode spaces included), 1 to 100 characters, with no control characters (the same as a plan name).
- `units`: an integer from 1 to 60.
- `requirementId`: the University Core requirement it counts toward (an id from `GET /api/requirements` whose program has `kind` `"core"`), or `null`. It can be left out, which means `null`. A credit toward a major or emphasis requirement names the course it stands in for instead.
- `courseCode`: the course in `GET /api/courses` it stands in for (AP Calculus for `"MATH 11"`, say), or `null`. It can be left out, which means `null`, so clients from before it keep working. The frontend counts it as that course completed. `GET` always includes it.

**400** for any credit not in this shape, a `requirementId` that isn't a requirement (`"Requirement 99 doesn't exist"`), one that isn't a University Core requirement (`"\"requirementId\" must be a University Core requirement"`), or more than 100 credits. Also **400**:

- `"\"courseCode\" must be a course code or null"` if it isn't a string or `null`.
- `"FAKE 1 is not an offered course"` if it isn't a course in our catalog (codes are case-sensitive).
- `"Two credits can't both stand in for MATH 11"` if two credits in the plan name the same course.
- `"MATH 11 is already in the plan, so a credit can't also stand in for it"` if the course is also one of the plan's courses, with any status. A `PUT` without `credits` checks its courses against the saved credits.

Each credit counts as one course toward its requirement, so one credit meets a Core area. A Pathway also needs its credits to add up to its `units`. Counting credits toward requirements and the 175 units is up to the frontend.

`GET` and `PUT /api/me/plan` (a student's first plan, with no id in the URL) were removed once the frontend moved to these routes.

### Share link

A student can share a read-only link to one plan, for example with their advisor. The link holds a random 64-character token; anyone who has it can see the plan, and nobody can change it through the link.

#### `POST /api/me/plans/:planId/share`

Turns on the plan's link. No body. Needs a login and one of the student's plans (**404** otherwise). Unlike the other `POST`s it doesn't need `Content-Type: application/json`, since there's no body; the `SameSite=Lax` session cookie already keeps other sites from calling it. Response **200**:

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

`lastSaved` is `null` if the plan was never saved. **404** `"This link was turned off or doesn't exist"` for a token that was never given out or was turned off. The response has `Cache-Control: no-store`, so a browser doesn't keep a copy after the link is turned off.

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
degree_requirement  (requirement_id PK, description, count, program_id FK, units)
course_requirement  (course_id FK, requirement_id FK, position)                       -- satisfies; PK (course_id, requirement_id)
degree_plan         (plan_id PK, student_id FK, last_saved, name, program_id FK, share_token UNIQUE) -- owns
plan_course         (plan_id FK, course_id FK, quarter, status, position)             -- contains; PK (plan_id, course_id, quarter)
plan_credit         (credit_id PK, plan_id FK, kind, description, units, requirement_id, position, course_id FK) -- includes
```

Schema changes must keep existing students and plans: add columns with `ALTER TABLE ... ADD COLUMN`, or copy into a new table and rename it. Don't drop a table that holds student data.

Implementation notes:

- `position` keeps the order of courses within a requirement, of courses within a plan's quarter, and of a plan's credits.
- Program and requirement ids are their position in `programs.json` and `requirements.json`, starting at 1, so they only stay the same if new entries are added at the end. Course ids survive a reseed, because courses are upserted by `code`.
- `degree_plan.plan_id` and `plan_credit.credit_id` are `AUTOINCREMENT`, so a deleted plan's id is never reused and a browser that still has a deleted plan open can't save over a newer one.
- `session.expires_at` is Unix time in seconds. Expired sessions are deleted the next time anyone logs in or signs up.
- `degree_plan.last_saved` is `""` until the plan is first saved (the API sends `null`). `share_token` is NULL while the plan isn't shared; a unique index keeps two plans from having the same token.
- `plan_credit.requirement_id` has no foreign key, because the server reloads `degree_requirement` on every start; `PUT` checks it instead. `plan_credit.course_id` is the course the credit stands in for, or NULL; if a course is dropped from `courses.json`, its credits stay and stand in for nothing (`ON DELETE SET NULL`).
- Deleting a student deletes their sessions and plans, and deleting a plan deletes its courses and credits (`ON DELETE CASCADE`).
- Migrations run on every start and keep every saved row: columns added since the first version (`student.confirmed_through`, `degree_plan.name`, `program_id` and `share_token`, `degree_requirement.program_id` and `units`, `plan_credit.course_id`) are added with `ALTER TABLE`; `plan_course` from before retakes (keyed by `plan_id, course_id`, no `"failed"`) and `degree_plan` from before `AUTOINCREMENT` are copied into new tables. Plans from before accounts had no owner and are dropped.
- Checks that need other tables (an offered course, the 18-unit limit, the retake rule, confirmed quarters, a Core `requirement_id`, a credit's course) are done by the server before it writes, not by constraints.

The backend seeds the database from `src/data/courses.json`, `src/data/requirements.json` and `src/data/programs.json` on every start. Every prerequisite and requirement course must be a course in `courses.json`, or the server won't start.
