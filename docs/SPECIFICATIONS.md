# Specifications

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

These specifications say how the final project behaves, as built. [REQUIREMENTS.md](REQUIREMENTS.md) says what a student needs; each specification here ends with the requirements it serves.

- Each specification is one thing a student or a test can check.
- The server checks the same rules as the app, so a save sent without the app is refused for the same reasons.
- For developers, the server's routes are documented in [API.md](../API.md).

## The plan

- A plan has 12 quarters: Fall, Winter and Spring for each of 4 years.
- Courses come from a preloaded list of offered courses. Degree requirements come from a preloaded list too.
- Each course in the plan is planned, completed or failed. A failed course can be retaken in a later quarter (F102).

## Functional specifications

### Managing an account

**Signing up**

- **F1.** Signing up asks for an email, a password of at least 8 characters, and the fall quarter the student started at SCU. (requirement 1)
- **F2.** The start quarter can be the coming fall or one of the 8 before it. (requirement 1)
- **F3.** The start quarter decides when each quarter ends (F111). (requirements 1, 17)
- **F4.** Emails ignore case and surrounding spaces. (requirements 1, 2)
- **F5.** An email must be plain ASCII. (requirement 1)
- **F6.** A user cannot sign up with an email that already has an account; the server's message is shown. (requirement 1)

**Form errors**

- **F7.** Each form checks its fields before sending, and shows every problem at once, each with its field. (requirements 1, 2)
- **F8.** A missing email shows "Enter your email". (requirements 1, 2)
- **F9.** An email that isn't shaped like an address shows "Enter an email like name@scu.edu". (requirement 1)
- **F10.** A password under 8 characters shows "Use at least 8 characters". (requirement 1)
- **F11.** A sign-up with no start quarter shows "Choose the quarter you started at SCU". (requirement 1)
- **F12.** Logging in only checks that both the email and password are filled in. (requirement 2)
- **F13.** Focus moves to the first field with a problem. (requirements 1, 2)
- **F14.** When signing up or logging in fails on the server, the server's message is shown: an invalid email, a short password, an email that already has an account, or a wrong email or password. (requirements 1, 2)
- **F15.** A wrong email and a wrong password get the same message, "Wrong email or password", so the app doesn't reveal which emails have accounts. (requirements 2, 4)

**Access**

- **F16.** A student who isn't logged in can only open the login page, the sign-up page and a shared plan's link (F213). Any other address opens the login page. (requirements 2, 4)
- **F17.** After logging in or signing up, the student lands on the page they first asked for. (requirement 2)
- **F18.** After someone logs out on purpose, the next person to log in starts on My Plan instead. (requirements 2, 3)
- **F19.** Logging in as a different student never shows the last student's plans. (requirement 4)
- **F20.** A student only ever sees and saves their own plans. A request for another student's plan is refused, even if sent without the app. (requirement 4)
- **F21.** Sign-up, login and saving only accept JSON requests, so another site can't submit a form that logs a visitor into someone else's account. (requirements 2, 4)

**Account menu and logging out**

- **F22.** The account menu shows the student's email, the fall they started, and Log out. (requirements 1, 3)
- **F23.** Logging out with everything saved logs out straight away. (requirement 3)
- **F24.** Logging out while changes are still saving asks first. (requirement 3)
- **F25.** From that question, the student can wait, and is logged out as soon as the changes save. (requirement 3)
- **F26.** From that question, the student can log out now and lose the changes. (requirement 3)
- **F27.** If the changes failed to save, logging out warns that they'll be lost. (requirement 3)
- **F28.** If logging out fails, the app says "Couldn't log out", why, and "You're still logged in.", until dismissed. (requirement 3)

**Sessions**

- **F29.** A login lasts 30 days. (requirement 2)
- **F30.** If the login ends while the app is open (it expired, or the student logged out in another tab), the next request opens the login page, which says why. (requirements 2, 4)
- **F31.** Whenever the window comes back into focus, the app checks who is logged in. (requirement 4)
- **F32.** If another tab logged out or logged in as someone else, this tab opens the login page, so it never shows another student's plans under this one's name. (requirement 4)
- **F33.** In that case, edits that hadn't saved yet are lost. This is the one exception to F62. (requirement 8)

### Building a plan

**Adding a course**

- **F34.** A user cannot add a course that isn't in the course list; the plan shows an error ("CSCI 10 is not an offered course"). (requirement 5)
- **F35.** The search when adding a course only shows offered courses that aren't already in the plan. (requirement 5)
- **F36.** A user cannot add a course that is already in the plan ("CSCI 10 is already in the plan"), unless it is retaken after failing it (F102). (requirement 5)
- **F37.** A user cannot add a course that would put a quarter over 18 units; the plan shows "Year 1 Fall can't have more than 18 units". (requirement 5)
- **F38.** A quarter with exactly 18 units is allowed. (requirement 5)
- **F39.** The 18-unit error stays with that quarter until the plan changes. (requirement 5)
- **F40.** When adding from the requirements panel, the 18-unit error shows in the quarter menu until it closes. (requirement 5)
- **F41.** A save with a course that isn't offered is refused, even if sent without the app. (requirement 5)
- **F42.** A save with a course listed twice in a quarter is refused. (requirement 5)
- **F43.** A save with a course listed again after an attempt that wasn't failed is refused. (requirements 5, 16)
- **F44.** A save with a quarter over 18 units is refused. (requirement 5)

**Prerequisites**

- **F45.** Adding a course with missing prerequisites still adds it, so the student can fix the order. (requirements 5, 7)
- **F46.** A course with missing prerequisites shows a warning that lists them. (requirement 7)
- **F47.** A prerequisite only counts if it is planned in an earlier quarter. One that is missing, in the same quarter, or in a later quarter is missing. (requirement 7)
- **F48.** When a prerequisite can be met by one of several courses (for example, CSCI 61 or CSEN 79), any one of them is enough. (requirement 7)

**Removing a course**

- **F49.** A planned course is removed straight away. (requirement 6)
- **F50.** Removing a completed or failed course asks first ("Remove CSCI 10 from Year 1 Fall?", "It's marked completed. Removing it clears that too.", with "Keep it" and "Remove course"). (requirements 6, 14, 15)
- **F51.** Removing a course from the plan also clears its mark. (requirement 6)
- **F52.** After a course is removed, focus moves to that quarter's "Add course". (requirement 6)

**Saving**

- **F53.** The whole plan, including which courses are completed, saves on its own. There is no Save button. (requirement 8)
- **F54.** The plan saves about a second after the student stops editing. (requirement 8)
- **F55.** Several quick edits are sent as one save. (requirement 8)
- **F56.** Only one save runs at a time. Edits made during a save are saved right after it. (requirement 8)
- **F57.** Undoing every edit before it saves counts as saved, and nothing is sent. (requirement 8)
- **F58.** Closing the tab with unsaved changes asks first. (requirement 8)
- **F59.** Each plan is saved to the student's own account (F20, F183). (requirements 4, 8)
- **F60.** The save status shows "Unsaved changes", "Saving…", or when the plan was last saved (the time if it was today, otherwise the date). (requirement 8)
- **F61.** If saving fails, the page shows why ("The server can't be reached. Check your connection and try again." when it can't be reached). (requirement 8)
- **F62.** A failed save keeps the edits and offers "Try again". (requirement 8)
- **F63.** A failed save isn't retried on its own until the plan changes again, and the error goes away when it does. (requirement 8)
- **F64.** If a page can't load, it says "Couldn't load this page" and why, with "Try again". (requirement 8)
- **F65.** An unknown address says "Page not found", with "Go to My Plan". (requirement 8)

**Loading**

- **F66.** When the student comes back, the saved plan is loaded, including which courses are completed. (requirement 8)
- **F67.** If nothing is saved yet, the student starts with an empty plan. (requirement 8)
- **F68.** Saved courses the server would now refuse (no longer offered, over 18 units in a quarter, a broken retake, or a course a credit stands in for) are skipped when loading, so the plan can still save. (requirement 8)

**Emphasis**

- **F69.** The requirements panel has an Emphasis picker: Software, Algorithms and Complexity, Data Science or Security. (requirement 9)
- **F70.** A plan checks the major's requirements, the University Core's (F155) and its emphasis's. (requirement 9)
- **F71.** The requirements panel, the summary and the course pages ("Satisfies") only show the requirements the plan checks. (requirements 9, 12)
- **F72.** A plan with no emphasis chosen checks only the major's and the Core's requirements, and says to choose one. (requirement 9)
- **F73.** The emphasis is saved to the plan right away. (requirements 8, 9)
- **F74.** The emphasis can be set back to "Choose an emphasis". (requirement 9)
- **F75.** Each plan has its own emphasis, so a "what if" plan can try a different one. (requirements 9, 28)
- **F76.** A new plan, empty or a copy, starts with the open plan's emphasis. (requirements 9, 27)
- **F77.** Plans saved before emphases existed have none chosen. (requirement 9)

### Finding courses

**Course lookup**

- **F78.** The course lookup page lists every offered course. (requirement 10)
- **F79.** The list filters by code, title or description as the student types. (requirement 10)
- **F80.** The search stays in the page address, so "All courses" on a course page goes back to the same results. (requirement 10)
- **F81.** Each course in the list shows whether it is planned, completed (including by credit, F137), or only failed. (requirements 10, 14, 15)
- **F82.** A search with no matches says "No courses match" the search, with a hint to try a course code or fewer words. (requirement 10)

**Course page**

- **F83.** Each course's page shows its title, units and description. (requirement 11)
- **F84.** The course page lists every quarter the course is in the plan with its status (for example "Failed in Year 1 Fall" and "Completed in Year 1 Spring"). (requirements 11, 16)
- **F85.** When credit stands in for the course, its page says "Completed with credit:" and the credit's description (F137). (requirements 11, 20)
- **F86.** The course page lists its prerequisites, with either/or groups joined by "or". (requirement 11)
- **F87.** The course page lists the degree requirements it counts toward. (requirement 12)
- **F88.** The course page lists the courses it is a prerequisite for. (requirement 13)
- **F89.** Each prerequisite, and each course it is a prerequisite for, links to its own page. (requirements 11, 13)

**Prerequisite graph**

- **F90.** A course with prerequisites shows its whole prerequisite chain as a graph: every course it needs, directly or through another. (requirement 13)
- **F91.** The graph puts each course one row above the highest course that needs it, so every arrow points from a course to one that needs it, and the courses to take first come before the courses that need them. (requirement 13)
- **F92.** Either/or options meet at an "or" before the arrow, so any one of them is enough. (requirement 13)
- **F93.** Each course in the graph shows whether it is completed, in the plan, only failed, or none of these. (requirements 13, 14, 15)
- **F94.** Each course in the graph links to its own page. (requirement 13)

### Recording what's done

**Course status**

- **F95.** Each course in the plan has a status: planned, completed or failed. (requirements 14, 15)
- **F96.** A course's status button opens a menu with Planned, Completed and Failed. (requirements 14, 15)
- **F97.** Only courses in the plan can be marked. (requirements 14, 15)
- **F98.** A failed course doesn't count toward requirements. (requirement 15)
- **F99.** A failed course doesn't count toward units completed or planned. (requirement 15)
- **F100.** A failed course doesn't count as a prerequisite for a later course. (requirement 15)
- **F101.** A failed course still counts toward its quarter's 18 units, since it was taken that quarter. (requirement 15)

**Retakes**

- **F102.** A failed course shows "Failed" and a "Retake" button, which offers only the quarters after it. (requirement 16)
- **F103.** For a course failed in the last quarter, "Retake" says there's no later quarter. (requirement 16)
- **F104.** The search when adding a course and the requirements panel also offer a course whose only attempts failed. (requirement 16)
- **F105.** A user cannot retake a course in the quarter it was failed or an earlier one; the plan shows "Retake CSCI 10 after Year 1 Fall, when it was failed". (requirement 16)
- **F106.** A retake counts toward requirements like any other course. (requirement 16)
- **F107.** A retake can itself be failed and retaken again. (requirement 16)
- **F108.** Once a course is retaken, the failed attempt says "Failed, retaken in" the retake's quarter. (requirement 16)
- **F109.** A retaken attempt's status can't be changed until the retake is removed, so every attempt but the last is always failed. The server checks the same rule. (requirement 16)
- **F110.** Both attempts are saved. (requirements 8, 16)

**When a quarter ends**

- **F111.** A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year, counting from the fall the student started. (requirement 17)
- **F112.** A quarter has ended from that day on, by the date in California, where SCU is. The server uses the same dates and time zone. (requirement 17)
- **F113.** A quarter that ends while the page is open is noticed when the window comes back into focus. (requirement 17)

**Confirming results**

- **F114.** Once a quarter has ended and isn't confirmed yet, the summary says so (for example "Year 1 Fall to Year 1 Spring have ended") with a "Confirm results" button. (requirement 17)
- **F115.** "Confirm results" opens a list of every course in those quarters of the open plan, each with Passed and Failed. (requirement 17)
- **F116.** A course already marked completed or failed starts with that choice. (requirement 17)
- **F117.** A quarter with no courses says so. (requirement 17)
- **F118.** An attempt that was retaken later stays Failed. (requirements 16, 17)
- **F119.** Confirm is turned off until every course has a result. (requirement 17)
- **F120.** Confirming saves the results to the open plan first, then copies those quarters into every one of the student's plans, since the past is the same in each. (requirement 17)
- **F121.** The other plans keep their later quarters. (requirement 17)
- **F122.** If saving the results fails, the dialog says so with "Try again". (requirement 17)
- **F123.** If confirming fails, the dialog shows why, the results are put back, and nothing is confirmed. (requirement 17)

**Confirmed quarters**

- **F124.** Confirmed quarters say "Confirmed" and are locked in every plan: no adding, removing or changing a course's status. (requirement 17)
- **F125.** Adding or retaking a course only offers quarters after the confirmed ones. (requirements 16, 17)
- **F126.** A save that changes which courses are in a confirmed quarter, or leaves one planned, is refused, even if sent without the app. (requirement 17)
- **F127.** Quarters confirmed in another tab lock in this one too when the window comes back into focus. (requirement 17)
- **F128.** If another tab confirms while this one has unsaved edits, the edits keep their later quarters and take the confirmed quarters from the server. (requirements 8, 17)
- **F129.** A year whose quarters are all confirmed starts collapsed to "Year 1 · Confirmed · 27 units", and opens when clicked. (requirement 17)
- **F130.** A plan made with no courses starts with the confirmed quarters. (requirements 17, 27)

**Changing results**

- **F131.** After confirming, the summary says "Results confirmed through" the last confirmed quarter, with "Change results". (requirement 18)
- **F132.** "Change results" opens the same list for every ended quarter, so a wrong result can be fixed and confirmed again. (requirement 18)
- **F133.** Confirming never confirms fewer quarters than before. (requirement 18)
- **F134.** "Unlock past quarters" asks first ("Unlock past quarters?", with "Keep them locked" and "Unlock"). (requirement 18)
- **F135.** Unlocking unlocks every confirmed quarter in every plan, so a course that was left out or is in the wrong quarter can be added, removed or moved. Unlocking copies nothing between plans. (requirement 18)
- **F136.** After unlocking, the summary asks to confirm those quarters again. (requirement 18)

**Other credit**

- **F137.** "Other credit" lists units that aren't courses in the plan: a Core class, an elective, AP, transfer or study abroad credit. (requirements 19, 21)
- **F138.** Each credit shows its description, kind, units and what it counts as: "Counts as MATH 11", "Counts as MATH 11 and toward Core: Ethics", "Counts toward Core: Ethics", or "Doesn't count toward a requirement". (requirements 19, 20, 21)
- **F139.** "Other credit" shows the total units of all credit. (requirement 19)
- **F140.** "Add credit" asks for the kind, a description, units, "Counts as course" (optional: the course it stands in for, "Like MATH 11 for AP Calculus AB") and "Counts toward a Core requirement" ("None" or one of the University Core's requirements). (requirements 19, 20, 21)
- **F141.** A credit's description is 1 to 100 characters, surrounding spaces ignored, with no tabs or line breaks. (requirement 19)
- **F142.** A credit's units are a whole number from 1 to 60. (requirement 19)
- **F143.** Each problem with a credit shows with its field, and focus moves to the first one. Nothing is added until they're fixed. (requirement 19)
- **F144.** Removing a credit asks first ("Remove “PHIL 6”?", with "Keep it" and "Remove credit"). (requirement 19)
- **F145.** A user cannot make a credit stand in for a course that's in the plan ("MATH 11 is already in your plan. Remove it from the plan first."). (requirement 20)
- **F146.** A user cannot make a credit stand in for a course another credit stands in for. (requirement 20)
- **F147.** A user cannot add a course to the plan that a credit stands in for ("You already have credit for MATH 11"). (requirement 20)
- **F148.** A plan can have up to 100 credits. (requirement 19)
- **F149.** Credit counts as completed, since it's already earned. (requirement 19)
- **F150.** A credit that stands in for a course counts as that course, completed before Year 1, so it meets that course's requirements and the prerequisites of later courses. (requirement 20)
- **F151.** Other credit counts toward the summary's completed units. (requirements 19, 24)
- **F152.** Credit is saved with the plan. (requirements 8, 19)
- **F153.** A copied plan gets the same credit, and each plan has its own. (requirements 19, 28)
- **F154.** The server checks the same credit rules, even for a save sent without the app. (requirements 19, 20)

**University Core**

- **F155.** The requirements panel's University Core group is a checklist of its 20 requirements. (requirements 21, 22)
- **F156.** A Core requirement lists no courses, so one that isn't met has a "+" ("Add credit for Core: Ethics") that opens the "Add credit" dialog with that requirement chosen. (requirement 21)
- **F157.** The Pathway also needs its credits to add up to 16 units, and says how many more credits and units it needs. (requirement 21)
- **F158.** A requirement met with credit names it ("With PHIL 6"). (requirements 21, 22)

### Tracking progress

**Requirements panel**

- **F159.** Each requirement shows whether it is completed, covered by the plan, or not covered. (requirements 22, 23)
- **F160.** The panel says how many requirements are completed and how many more the plan covers. (requirements 22, 23)
- **F161.** The panel groups requirements into the major, the emphasis and the University Core. (requirement 22)
- **F162.** Each group shows how many of its requirements are completed. (requirement 22)
- **F163.** Each group can be collapsed, and the University Core group starts collapsed. (requirement 22)
- **F164.** Inside a group, requirement names drop the group's prefix ("Electives (two courses)" under "Software emphasis"). (requirement 22)
- **F165.** A requirement that isn't covered lists the courses that would meet it. (requirement 23)
- **F166.** Each listed course has a button that adds it to a quarter the student picks. (requirements 5, 23)
- **F167.** Some requirements need every listed course. Others need a set number of them (for example, 2 of 5 electives). (requirements 22, 23)

**Summary**

- **F168.** The plan page's summary answers "am I on track?" with one headline (F172). (requirements 24, 25, 26)
- **F169.** The summary shows units completed (completed courses and other credit), units planned, and how many are still to go, out of the 175 units needed to graduate. (requirement 24)
- **F170.** The summary shows finished quarters to confirm (F114). (requirement 17)
- **F171.** A student whose plan is empty is told to start by adding the courses they've already taken, and any AP or transfer credit. (requirements 5, 19)

**When the plan finishes**

- **F172.** The headline says when the plan finishes and what's left to graduate, for example "Finishes Spring 2027 (Year 2 Spring) · 24 requirements and 135 units to go". (requirements 25, 26)
- **F173.** Before an emphasis is chosen, the headline also counts it ("· an emphasis, 24 requirements and 135 units to go"). (requirements 9, 26)
- **F174.** The finish is the last quarter with a course that isn't failed, shown as the term on the calendar and the plan's year and term, counting from the fall the student started. (requirement 25)
- **F175.** An empty plan says "No courses yet". (requirement 25)

**Meeting everything to graduate**

- **F176.** Graduating needs an emphasis (the B.S. needs one). (requirement 26)
- **F177.** Graduating needs every requirement the plan checks. (requirement 26)
- **F178.** Graduating needs 175 units, counting courses that aren't failed (in any requirement or none) and other credit. (requirements 24, 26)
- **F179.** Once the whole plan meets all three, the summary says "This plan meets everything to graduate" and when it finishes. (requirement 26)
- **F180.** Once the completed courses and other credit meet all three, the summary says the student has met everything to graduate. (requirement 26)
- **F181.** Once the plan meets everything to graduate, each quarter after it finishes says "After graduation". Courses can still be added to those quarters. (requirements 25, 26)
- **F182.** A year whose quarters are all after graduation says so in its heading. (requirements 25, 26)

### Trying other plans

**Plan menu**

- **F183.** The open plan's name is a menu that lists the student's plans; choosing one opens it. (requirements 27, 29)
- **F184.** The plan menu has "New plan…", "Rename…", "Share…" and "Delete…", each opening its own dialog. (requirements 27, 28, 30, 31, 32)
- **F185.** An opened plan shows its own courses, requirements and save status. (requirement 29)
- **F186.** Every edit saves to the plan it was made in. (requirements 8, 29)
- **F187.** A student's first plan, an empty "Main plan", is made when they sign up (or, for an account from before that, when the server starts), so every student always has at least one. (requirement 27)

**New plan**

- **F188.** "New plan" asks for a name and whether to start with no courses or a copy of the open plan, then makes it and opens it. (requirements 27, 28)
- **F189.** A plan name is 1 to 60 characters, surrounding spaces ignored, with no tabs or line breaks. (requirements 27, 30)
- **F190.** A problem with a plan name shows with the field, and focus moves to it. (requirements 27, 30)
- **F191.** An emoji counts as one character in a plan name. (requirements 27, 30)
- **F192.** Plan names don't have to be different. (requirements 27, 30)
- **F193.** A student can have up to 20 plans. (requirement 27)
- **F194.** A copy made with unsaved changes waits until they're saved and is then made by itself, so it has them. (requirement 28)
- **F195.** If those changes couldn't be saved, the dialog says so and the copy has the last saved version. (requirement 28)
- **F196.** A new plan never shows another plan's courses. (requirement 27)

**Rename and delete**

- **F197.** "Rename" changes only the open plan's name. (requirement 30)
- **F198.** "Delete" asks first, then deletes the open plan and its courses. (requirement 31)
- **F199.** After a delete, the oldest plan left opens without the page going blank while it loads. (requirement 31)
- **F200.** "Delete" is turned off when the student has only one plan. (requirement 31)

**Switching plans**

- **F201.** Opening another plan while changes are still saving waits and opens it as soon as they save, or opens it now if the student chooses to lose them. (requirement 29)
- **F202.** If the changes failed to save, opening another plan warns that they'll be lost. (requirement 29)
- **F203.** The open plan is remembered in that browser, so reloading the page opens the same plan. (requirement 29)
- **F204.** If the remembered plan was deleted, the oldest plan opens. (requirements 29, 31)
- **F205.** Plans made, renamed or deleted in another tab show up when the window comes back into focus. (requirements 27, 30, 31)
- **F206.** If the open plan was deleted in another tab, its next save fails and the oldest plan opens instead. (requirement 31)

**Sharing a link**

- **F207.** "Share…" opens a dialog that says who can see the link and what they see. (requirement 32)
- **F208.** "Turn on link" makes the open plan's link and shows it with "Copy link" ("Copied" once copied). (requirement 32)
- **F209.** Once the link is on, the plan menu says "Sharing…" and marks the plan "Shared". (requirement 32)
- **F210.** Opening "Sharing…" again shows the same link. (requirement 32)
- **F211.** If copying isn't allowed, the link is selected with "Press Ctrl+C (⌘C on a Mac) to copy the link." (requirement 32)
- **F212.** If the link can't be loaded, the dialog says "Couldn't get the link" and why, with "Try again". (requirement 32)

**The shared page**

- **F213.** Opening a shared link needs no login, whether or not someone is logged in. (requirement 32)
- **F214.** The shared page shows the plan as last saved: its name, emphasis, the quarter the student started, when it was last saved, when it finishes and whether it meets everything to graduate (F176), every quarter's courses with their status, other credit, and each requirement's state. (requirement 32)
- **F215.** Each requirement on the shared page shows the same states as on the plan page: completed, covered by the plan, or not covered. (requirement 32)
- **F216.** Nothing on the shared page can change the plan. (requirement 32)
- **F217.** The shared page never shows the student's email. (requirements 4, 32)

**Turning the link off**

- **F218.** "Turn off link" asks first ("Turn off the link?": anyone it was sent to, like an advisor, can't open it anymore, and turning it on again makes a new one). (requirement 33)
- **F219.** After that, the link is off and the old link stops working. (requirement 33)
- **F220.** A link that was turned off, never existed, or was cut short says "This plan isn't shared". (requirements 32, 33)

## Non-functional specifications

Each of these is checked by an automated test, named after it.

### Usability

- **N1.** The plan saves itself after an edit; the page has no save button. (tested in tests/saving.test.tsx: "has no save button", "saves the whole plan, with completed courses, shortly after an edit")
- **N2.** Closing the tab with unsaved changes asks first. (tested in tests/saving.test.tsx: "asks before closing the tab while there are unsaved changes")
- **N3.** Deleting a plan asks first, and "Keep it" deletes nothing. (tested in tests/planSwitcher.test.tsx: "asks before deleting, then opens the oldest plan left")
- **N4.** Removing a completed or failed course asks first, and "Keep it" keeps it. (tested in tests/planPage.test.tsx: "asks before removing a %s course, since its result goes too")
- **N5.** Removing a credit asks first, and "Keep it" keeps it. (tested in tests/creditsPage.test.tsx: "adds a credit for a Core area, counts it, saves it, and removes it")
- **N6.** Turning off a shared link asks first, and the link can be kept on. (tested in tests/sharing.test.tsx: "asks before turning the link off, and can keep it on")
- **N7.** Unlocking past quarters asks first, and "Keep them locked" changes nothing. (tested in tests/finishedQuarters.test.tsx: "unlocks past quarters after asking, so a missed course can be added, then confirmed again")
- **N8.** Logging out while changes are saving asks first. (tested in tests/accounts.test.tsx: "asks before logging out while changes are saving, then logs out once they save")

### Reliability

- **N9.** When a save fails, the edits stay in the plan, the server's message is shown, and the save is not retried in a loop. (tested in tests/saving.test.tsx: "keeps the edits, shows the server's message, and doesn't retry in a loop when saving fails")
- **N10.** An account, its session, its plan, its other credit and its share link are all still there after the server restarts. (tested in server/tests/api_test.cpp: testPersistence)

### Security

- **N11.** Passwords are stored hashed (Argon2id), never as plain text. (tested in server/tests/api_test.cpp: testSignUp)
- **N12.** A wrong password and an unknown email get the same answer, "Wrong email or password". (tested in server/tests/api_test.cpp: testLogin)
- **N13.** An expired or unknown session is refused. (tested in server/tests/api_test.cpp: testSessions)
- **N14.** Logging out ends the session, so it no longer works. (tested in server/tests/api_test.cpp: testSessions)
- **N15.** A share link's token is 64 hex characters, and each shared plan gets its own. (tested in server/tests/api_test.cpp: testShareLinks)
- **N16.** The shared page never includes the student's email. (tested in server/tests/api_test.cpp: testShareLinks)
- **N17.** A request over 1 MB is refused before it is read. (tested in server/tests/api_test.cpp: testBodyTooLarge)
- **N18.** Sign-up and login only accept JSON requests, so a form on another site can't log a visitor in. (tested in server/tests/api_test.cpp: testAuthNeedsJson)
- **N19.** A student can't read or change another student's plans; they are refused the same as plans that don't exist. (tested in server/tests/api_test.cpp: testSavePlan, testPlans)

### Accessibility

- **N20.** When a form has a problem, focus moves to the first field with a problem. (tested in tests/accounts.test.tsx: "moves focus to the first field with a problem")
- **N21.** After a course is removed, focus moves to that quarter's add button, named "Add a course to Year 1 Fall". (tested in tests/planPage.test.tsx: "removes a planned course straight away")
- **N22.** Each course's status button has a name that includes the course and its status, for example "CHEM 11 status: Completed". (tested in tests/retakesPage.test.tsx)
- **N23.** Each course's remove button has a name that includes the course and quarter, for example "Remove CSCI 10 from Year 1 Fall". (tested in tests/planPage.test.tsx)
