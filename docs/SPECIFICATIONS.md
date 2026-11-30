# Functional Specifications

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

These specifications cover the final project as built.

- The plan logic lives in `src/DegreePlan.ts`.
- The pages are in `src/pages/`.
- The backend that saves the plan is in `server/` (routes in [API.md](../API.md)).

## The plan

- A plan has 12 quarters: Fall, Winter and Spring for each of 4 years.
- Courses come from the preloaded list in `src/data/courses.json`. Requirements come from `src/data/requirements.json`. The backend seeds its SQLite database from these files.
- Each course in the plan is planned, completed or failed. A failed course can be retaken in a later quarter (spec 13).

## Specifications

1. **Only accept classes that are actually offered.**

   A student can only add a course that is in the course list.

   - The search when adding a course only shows offered courses that aren't already in the plan.
   - The plan rejects any other course code with an error.
   - A course can only be in the plan once, unless it is retaken after failing it (spec 13).

   **Backend**
   - The backend rejects a save with a course that isn't offered.
   - It rejects a save with a course listed twice in a quarter.
   - It rejects a save with a course listed again after an attempt that wasn't failed.

2. **Only accept a max of 18 units per quarter.**

   A quarter can hold at most 18 units.

   - If adding a course would put a quarter over 18 units, the course is not added and an error is shown:
     - under that quarter until the plan changes, or
     - when adding from the requirements panel, in the quarter menu until it closes.
   - A quarter with exactly 18 units is allowed.
   - The backend also rejects a save with a quarter over 18 units.

3. **Warn when the user adds a class that needs a prerequisite done first.**

   The plan warns about missing prerequisites but still adds the course, so the student can fix the order.

   - A prerequisite only counts if it is planned in an earlier quarter.
   - If it is missing, in the same quarter, or in a later quarter, the course shows a warning that lists the missing prerequisites.
   - When a prerequisite can be met by one of several courses (for example, CSCI 61 or CSEN 79), any one of them is enough.

4. **The plan saves automatically.**

   The whole plan, including which courses are completed, saves to the database on its own. There is no Save button.

   **Behaviour**
   - The plan saves about a second after the student stops editing.
   - Only one save runs at a time. Edits made during a save are saved right after it.
   - Undoing every edit before it saves counts as saved, and nothing is sent.
   - Closing the tab with unsaved changes asks first.
   - Each plan is saved to the student's own account (specs 10 and 11).

   **Save status**
   - A quiet status sits next to the plan's name and stays in view while scrolling.
   - It shows "Unsaved changes", "Saving…", or when the plan was last saved (the time if it was today, otherwise the date).

   **Errors**
   - If saving fails, the page shows why ("The server can't be reached. Check your connection and try again." when it can't be reached).
   - It keeps the edits and offers "Try again".
   - It doesn't retry on its own until the plan changes again, and the message goes away when it does.
   - If a page can't load, it says "Couldn't load this page" and why, with "Try again".
   - Unknown addresses say "Page not found", with "Go to My Plan".

   **Loading**
   - When the student comes back, the saved plan is loaded.
   - If nothing is saved yet, the student starts with an empty plan.
   - Saved courses the server would now refuse (no longer offered, over 18 units in a quarter, a broken retake, or a course a credit stands in for) are skipped, so the plan can still save.

5. **Show which degree requirements the planned courses satisfy.**

   The plan page has a requirements panel that shows which requirements are completed, covered by the plan, or not covered.

   **Layout**
   - On wide screens the panel stays beside the plan, always the height of the window, with its own scroll, so opening or closing a group never moves the page.
   - On narrow screens it comes after the plan.

   **Groups**
   - The panel says how many requirements are completed and how many more the plan covers.
   - It groups them: the major, the emphasis and the University Core.
   - Each group shows how many of its requirements are completed, and each can be folded away. The Core starts folded.
   - Inside a group, names drop the group's prefix ("Electives (two courses)" under "Software emphasis").

   **Each requirement**
   - It is marked completed (a green check, on one line), covered by your plan (a blue dashed circle), or not covered.
   - A requirement that isn't covered lists the courses that would meet it. Each has a button that adds it to a quarter the student picks.
   - Some requirements need every listed course. Others need a set number of them (for example, 2 of 5 electives).

6. **Record completed and failed courses.**

   Each course in the plan has a status: planned, completed or failed.

   **Behaviour**
   - A circle next to each course shows its status: planned (empty), completed (a green check) or failed (a red X, with the title crossed out).
   - Clicking it opens a menu with Planned, Completed and Failed.
   - Only courses in the plan can be marked.
   - On a touch screen, the status and remove buttons are easy to tap.

   **Removing a course**
   - Removing a course from the plan also clears its mark.
   - So removing a completed or failed course asks first ("Remove CSCI 10 from Year 1 Fall?", "It's marked completed. Removing it clears that too.", with "Keep it" and "Remove course").
   - A planned course is removed straight away.
   - Focus then moves to that quarter's "Add course".

   **Failed courses**
   - A failed course doesn't count toward requirements, units completed or planned, or as a prerequisite for a later course.
   - It still counts toward its quarter's 18 units, since it was taken that quarter.

7. **Show degree progress from completed courses.**

   A summary at the top of the plan page answers "am I on track?".

   - It has one headline (spec 16).
   - Below it is one bar of the 175 units needed to graduate: units completed (completed courses and other credit), units planned, and how many are still to go.
   - Finished quarters to confirm show in it too (spec 14).
   - A student whose plan is empty is told to start by adding the courses they've already taken, and any AP or transfer credit.

8. **Look up courses.**

   The course lookup page lists every offered course.

   - It filters the list by code, title or description as the student types.
   - The search stays in the page address, so "All courses" on a course page goes back to the same results.
   - Each course shows whether it is planned, completed (including by credit, spec 15), or only failed.
   - A search with no matches says "No courses match" the search, with a hint to try a course code or fewer words.

9. **Show course details.**

   Each course has its own page with its details and its prerequisite chain.

   **Details**
   - Title and units.
   - Every quarter it is in the plan with its status (for example "Failed in Year 1 Fall" and "Completed in Year 1 Spring"), or "Completed with credit:" and the credit's description when credit stands in for it (spec 15).
   - Description.
   - Prerequisites (either/or groups shown with "or").
   - The degree requirements it counts toward.
   - The courses it is a prerequisite for.
   - Prerequisites and the courses it is a prerequisite for link to their own pages.

   **Prerequisite graph**
   - A course with prerequisites also shows its whole prerequisite chain as a graph.
   - The course is at the bottom. Every course it needs, directly or through another, is in rows above it, each one row above the highest course that needs it.
   - So every arrow points down and the courses to take first are at the top.
   - Either/or options are dashed lines that meet at an "or" before the arrow, so any one of them is enough.
   - Each course in the graph is green if completed, blue if in the plan, red and crossed out if only failed, and plain otherwise.
   - Each course in the graph links to its own page.
   - A wide graph scrolls sideways instead of shrinking.

10. **Students have their own accounts.**

    Every page needs a login, except a shared plan's link (spec 17). A student only ever sees and saves their own plans.

    **Access**
    - A student who isn't logged in only sees the login page and the sign-up page. Any other address goes to the login page.
    - After logging in or signing up, they land on the page they first asked for.
    - After someone logs out on purpose, the next person to log in starts on My Plan instead.
    - Logging in as a different student never shows the last student's plans.

    **Sign-up**
    - Signing up asks for an email, a password of at least 8 characters, and the fall quarter they started at SCU (the coming fall or one of the 8 before it).
    - The start quarter decides when each quarter ends (spec 14).
    - Emails ignore case and surrounding spaces, and must be plain ASCII.

    **Form errors**
    - Each form checks its fields before sending and shows every problem under its field at once: "Enter your email", "Enter an email like name@scu.edu", "Use at least 8 characters", "Choose the quarter you started at SCU".
    - Logging in only checks that both are filled in.
    - Focus moves to the first field with a problem.
    - Otherwise the server's message is shown when signing up or logging in fails: an invalid email, a short password, an email that already has an account, or a wrong email or password.
    - A wrong email and a wrong password get the same message, so the app doesn't reveal which emails have accounts.

    **Account menu and logging out**
    - The header's account button is a circle with the first letter of the student's email.
    - It opens a menu with their email, the fall they started, and Log out.
    - Logging out while changes are still saving asks first: the student can wait, and is logged out as soon as they save, or log out now and lose them.
    - If the changes failed to save, it warns that they'll be lost.
    - If logging out fails, an alert below the header says "Couldn't log out", why, and "You're still logged in.", until dismissed.

    **Session**
    - A login lasts 30 days.
    - If it ends while the app is open (it expired, or the student logged out in another tab), the next request sends the student to the login page, which says why.
    - Whenever the window comes back into focus, the app checks who is logged in.
    - If another tab logged out or logged in as someone else, this one goes to the login page the same way, so it never shows another student's plans under this one's name.
    - If another tab confirmed quarters, they lock here too.
    - Edits that hadn't saved yet are lost in that case. This is the one exception to spec 4 keeping edits when a save fails.

    **Security**
    - Sign-up, login and saving only accept JSON requests, so another site can't submit a form that logs a visitor into someone else's account.

11. **Keep several plans.**

    A student can keep up to 20 plans and switch between them from the plan menu.

    **Plan menu**
    - The open plan's name, at the top of the plan page, is a menu.
    - It lists the student's plans to open any other one.
    - It has "New plan…", "Rename…", "Share…" and "Delete…", each opening its own dialog (the "…" says it asks first).
    - Choosing another plan in the menu opens it, and it then shows its own courses, requirements and save status.
    - Every edit saves to the plan it was made in.

    **First plan**
    - A student's first plan, an empty "Main plan", is made when they sign up (or, for an account from before that, when the server starts).
    - So every student always has at least one.

    **New plan**
    - "New plan" asks for a name and whether to start with no courses or a copy of the open plan, makes it, and opens it.
    - The name is 1 to 60 characters, surrounding spaces ignored, no tabs or line breaks. Problems show under the field, and focus moves to it.
    - A copy with unsaved changes waits until they're saved and is then made by itself, so it has them.
    - If they couldn't be saved, the dialog says so and the copy has the last saved version.
    - A new plan never shows another plan's courses.

    **Rename and delete**
    - "Rename" changes only the open plan's name.
    - "Delete" asks first, deletes the open plan and its courses, and opens the oldest plan left without the page going blank while it loads.
    - "Delete" is turned off when the student has only one plan.

    **Switching plans**
    - Opening another plan while changes are still saving waits and opens it as soon as they save, or opens it now if the student chooses to lose them.
    - If the changes failed to save, it warns that they'll be lost.
    - The open plan is remembered in that browser, so reloading the page opens the same plan. If that plan was deleted, the oldest plan opens.

    **Other tabs**
    - Plans made, renamed or deleted in another tab show up when the window comes back into focus.
    - If the open plan was deleted in another tab, its next save fails and the oldest plan opens instead.

    **Limits**
    - Plan names don't have to be different.
    - An emoji counts as one character.
    - A student can have up to 20 plans.

12. **Choose an emphasis for each plan.**

    Each plan has its own emphasis, which decides which requirements it checks.

    - The requirements panel starts with an Emphasis picker: Software, Algorithms and Complexity, Data Science or Security.
    - A plan checks the major's requirements, the University Core's (spec 15) and its emphasis's.
    - The requirements panel, the summary and the course pages ("Satisfies") only show those.
    - A plan with no emphasis chosen checks only the major's and the Core's requirements and says to choose one.
    - The choice is saved to the plan right away and can be set back to "Choose an emphasis".
    - Each plan has its own, so a "what if" plan can try a different emphasis.
    - A new plan, empty or a copy, starts with the open plan's emphasis.
    - Plans saved before emphases existed have none chosen.

13. **Retake a failed course.**

    A student can add a failed course again in a later quarter.

    - A failed course shows "Failed" and a "Retake" button, which offers only the quarters after it (the last quarter says there's none).
    - The search when adding a course and the requirements panel also offer a course whose only attempts failed.
    - Adding it to that quarter or an earlier one shows "Retake CSCI 10 after Year 1 Fall, when it was failed".
    - The retake counts toward requirements like any other course, and can itself be failed and retaken again.
    - Once a course is retaken, the failed attempt says "Failed, retaken in" the retake's quarter.
    - Its status can't be changed until the retake is removed, so every attempt but the last is always failed, the same rule the backend checks.
    - Both attempts are saved.

14. **Confirm the results of quarters that have ended.**

    Once a quarter ends, the student confirms each course's result, and the quarter locks in every plan.

    **When a quarter ends**
    - A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year, counting from the fall the student started.
    - It has ended from that day on, by the date in California, where SCU is (the backend uses the same dates and time zone).
    - A quarter that ends while the page is open is noticed when the window comes back into focus.

    **Confirming**
    - Once a quarter has ended and isn't confirmed yet, the summary says so (for example "Year 1 Fall to Year 1 Spring have ended") with a "Confirm results" button.
    - It opens a list of every course in those quarters of the open plan, each with Passed and Failed.
    - A course already marked completed or failed starts with that choice.
    - A quarter with no courses says so.
    - An attempt that was retaken later stays Failed.
    - Confirm is turned off until every course has a result.
    - Confirming saves the results to the open plan first. Then the backend copies those quarters into every one of the student's plans, since the past is the same in each.
    - The other plans keep their later quarters.

    **Errors**
    - If saving the results fails, the dialog says so with "Try again".
    - If confirming fails, the dialog shows why, the results are put back, and nothing is confirmed.

    **Confirmed quarters**
    - Confirmed quarters say "Confirmed" and are locked in every plan: no adding, removing or changing a course's status.
    - Adding or retaking a course only offers later quarters.
    - The backend enforces this too: a save that changes which courses are in a confirmed quarter, or leaves one planned, is refused.
    - If another tab confirms while this one has unsaved edits, the edits keep their later quarters and take the confirmed quarters from the server.
    - A year whose quarters are all confirmed starts folded into one line ("Year 1 · Confirmed · 27 units") that opens on click.
    - A plan made with no courses starts with the confirmed quarters.

    **Changing results**
    - Afterwards the summary says "Results confirmed through" the last one, with "Change results".
    - "Change results" opens the same list for every ended quarter, so a wrong result can be fixed and confirmed again.
    - It never confirms fewer quarters than before.
    - "Unlock past quarters", next to "Change results", fixes a course that was left out or is in the wrong quarter. It asks first ("Unlock past quarters?", with "Keep them locked" and "Unlock"), then unlocks every confirmed quarter in every plan, so courses can be added, removed and moved again. The summary then asks to confirm those quarters again.
    - The backend unlocks when PATCH /api/me sends `confirmedThrough: null`, and copies nothing.

15. **Add other credit, and meet the University Core with it.**

    A student can add credit that isn't a course in the plan, and use it to meet courses and University Core requirements.

    **The Other credit card**
    - "Other credit" sits above Year 1, since AP and transfer credit come first.
    - It lists units that aren't courses in the plan: a Core class, an elective, AP, transfer or study abroad credit.
    - Each credit shows its description, kind, units and what it counts as: "Counts as MATH 11", "Counts as MATH 11 and toward Core: Ethics", "Counts toward Core: Ethics", or "Doesn't count toward a requirement".
    - The card shows the total units.

    **Adding credit**
    - "Add credit" asks for:
      - the kind;
      - a description (1 to 100 characters, surrounding spaces ignored, no tabs or line breaks);
      - whole units from 1 to 60;
      - "Counts as course" (optional: the course it stands in for, "Like MATH 11 for AP Calculus AB");
      - "Counts toward a Core requirement" ("None" or one of the University Core's requirements).
    - Each problem shows under its field, and focus moves to the first one. Nothing is added until they're fixed.
    - Removing a credit asks first ("Remove “PHIL 6”?", with "Keep it" and "Remove credit").

    **Limits**
    - A credit can't stand in for a course that's in the plan ("MATH 11 is already in your plan. Remove it from the plan first."), or one another credit stands in for.
    - A course a credit stands in for can't be added to the plan ("You already have credit for MATH 11").
    - A plan can have up to 100 credits.

    **How credit counts**
    - Credit counts as completed, since it's already earned.
    - A credit that stands in for a course counts as that course, completed before Year 1, so it meets that course's requirements and the prerequisites of later courses.
    - Other credit counts toward the summary's completed units.

    **University Core**
    - The requirements panel's University Core group is a checklist of its 20 requirements.
    - A Core requirement lists no courses, so one that isn't met has a "+" ("Add credit for Core: Ethics") that opens the same dialog with that requirement chosen.
    - The Pathway also needs its credits to add up to 16 units, and says how many more credits and units it needs.
    - A requirement met with credit names it ("With PHIL 6").

    **Saving**
    - Credit is saved with the plan.
    - A copied plan gets the same credit, and each plan has its own.
    - The backend checks the same rules.

16. **Show when the plan finishes and when it meets everything to graduate.**

    The summary's headline says when the plan finishes and what's left to graduate.

    **Headline**
    - Example: "Finishes Spring 2027 (Year 2 Spring) · 24 requirements and 135 units to go" (or "· an emphasis, 24 requirements and 135 units to go" before one is chosen).
    - The finish is the last quarter with a course that isn't failed, as the term on the calendar and the plan's year and term, counting from the fall the student started.
    - An empty plan says "No courses yet".

    **What graduating takes**
    - An emphasis (the B.S. needs one).
    - Every requirement the plan checks.
    - 175 units, counting courses that aren't failed (in any requirement or none) and other credit.

    **When it's met**
    - Once the whole plan has both, it says "This plan meets everything to graduate" and when it finishes, in green.
    - Once the completed courses and other credit have both, it says the student has met everything to graduate.
    - Once the plan meets everything to graduate, each quarter after it finishes says "After graduation" and is shown muted (courses can still be added).
    - A year whose quarters are all after graduation says so in its heading.

17. **Share a read-only link to a plan.**

    A student can share a link that shows a plan read-only, with no login needed.

    **Turning the link on**
    - "Share…" in the plan menu opens a dialog that says who can see the link and what they see.
    - "Turn on link" makes the open plan's link and shows it with "Copy link" ("Copied" once copied).
    - The plan menu then says "Sharing…" and marks the plan "Shared".
    - Opening it again shows the same link.
    - If copying isn't allowed, the link is selected with "Press Ctrl+C (⌘C on a Mac) to copy the link."

    **Turning the link off**
    - "Turn off link" asks first ("Turn off the link?": anyone it was sent to, like an advisor, can't open it anymore, and turning it on again makes a new one).
    - Then it turns the link off, and the old link stops working.

    **Errors**
    - If the link can't be loaded, the dialog says "Couldn't get the link" and why, with "Try again".
    - A link that was turned off, never existed, or was cut short says "This plan isn't shared".

    **The shared page**
    - Opening the link needs no login, whether or not someone is logged in.
    - It shows the plan as last saved, read-only: its name, emphasis, the quarter the student started, when it was last saved, when it finishes and whether it meets everything to graduate (spec 16), every quarter's courses with their status, other credit, and each requirement's state.
    - Nothing on the page can change the plan.
    - It never shows the student's email.
    - Each requirement uses the plan page's colors: green for completed, blue for covered by the plan.
