# Specifications

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

These specifications say how the final project behaves, as built. [REQUIREMENTS.md](REQUIREMENTS.md) says what a student needs; each specification here ends with the requirements it serves.

- Each specification is one thing a student or a test can check.
- The server checks the plan and credit rules again (F41–F44, F44j, F126, F154), so a save sent without the app is refused for the same reasons.
- For developers, the server's routes are documented in [API.md](../API.md).
- Numbers that are skipped belong to specifications we removed; the rest keep their numbers so tests and docs that cite them still match.

## Terms used below

- *Quarter*: one of a plan's 12 quarters, Fall, Winter and Spring of Years 1–4.
- *Status*: planned, completed or failed (F95).
- *Met*: a requirement the student's completed courses and credit already satisfy. The requirements list labels it "Completed".
- *Covered by the plan*: met once the courses whose status is planned are counted, but not yet by completed courses and AP and transfer credit alone.
- *Credit*: AP, transfer or study abroad credit, units earned outside the student's SCU quarters (F137). The API and the diagrams call it other credit.
- *Unlisted course*: a course the student adds to a quarter that isn't in the course list, like most University Core classes (F44b).
- *Listed course*: one of the 70 courses in the preloaded course list. The app's error messages call it an offered course. Degree requirements come from a preloaded list too.

## Functional specifications

### Managing an account

**Signing up**

- **F1.** Signing up needs three inputs: an email, a password, and the fall quarter the student started at SCU. (requirement 1)
- **F2.** The start quarter is one of 9 falls: the next fall to begin (from September 1 on, that is next year's fall) and the 8 falls before it. (requirement 1)
- **F3.** The start quarter decides when each quarter ends (F111). (requirements 1, 17)
- **F4.** Emails ignore case and surrounding spaces. (requirements 1, 2)
- **F5.** Signing up with an email that has a character outside ASCII (for example "é") is refused with "Enter a valid email address". (requirement 1)
- **F6.** Signing up with an email that already has an account is refused with "An account with that email already exists". (requirement 1)

**Form errors**

- **F7.** A sign-up or login form with a problem isn't sent. (requirements 1, 2)
- **F7b.** Every problem in the form shows at the same time, each with the field it is about. (requirements 1, 2)
- **F8.** A missing email shows "Enter your email". (requirements 1, 2)
- **F9.** An email that isn't in the form name@domain.tld (no spaces, exactly one "@", and a dot with text on each side of it after the "@") shows "Enter an email like name@scu.edu". (requirement 1)
- **F10.** A password under 8 characters shows "Use at least 8 characters". (requirement 1)
- **F11.** A sign-up with no start quarter shows "Choose the quarter you started at SCU". (requirement 1)
- **F12.** Logging in only checks that both the email and password are filled in. (requirement 2)
- **F12b.** A login with no password shows "Enter your password". (requirement 2)
- **F13.** In every form, focus moves to the first field with a problem. (requirements 1, 2, 19, 27, 30)
- **F14.** When the server refuses a sign-up or login, its message is shown. It is one of these: (1) "Enter a valid email address", (2) "Password must be at least 8 characters", (3) "Password must be at most 256 characters", (4) "An account with that email already exists", (5) "Wrong email or password". (requirements 1, 2)
- **F15.** A wrong email and a wrong password get the same message, "Wrong email or password", so the app doesn't reveal which emails have accounts. (requirements 2, 4)

**Access**

- **F16.** A student who isn't logged in can open only the login page, the sign-up page and a shared plan's link (F213). (requirements 2, 4)
- **F16b.** Any other address opens the login page. (requirement 2)
- **F17.** After logging in or signing up, the student lands on the page they first asked for. (requirement 2)
- **F18.** After a student chooses Log out, the next login opens My Plan, not the page the previous student was on. (requirements 2, 3)
- **F19.** Logging in as a different student never shows the last student's plans. (requirement 4)
- **F20.** A student sees and saves only their own plans. (requirement 4)

**Account menu and logging out**

- **F22.** The account menu shows the student's email, the fall they started, and Log out. (requirements 1, 3)
- **F23.** Logging out when every change is saved logs out without asking. (requirement 3)
- **F24.** Logging out while changes are still saving asks first: "Your changes are still saving". (requirement 3)
- **F25.** From that question, the student can wait, and is logged out as soon as the changes save. (requirement 3)
- **F26.** From that question, the student can log out now and lose the changes. (requirement 3)
- **F27.** If the changes failed to save, logging out asks "Log out without saving?" and says "Your latest changes couldn't be saved. If you log out now, they'll be lost." (requirement 3)
- **F28.** If logging out fails, the app says "Couldn't log out", why, and "You're still logged in.", until dismissed. (requirement 3)

**Sessions**

- **F29.** A login lasts 30 days. (requirement 2)
- **F30.** If the login ends while the app is open (it expired, or the student logged out in another tab), the next time the app reaches the server (a save, opening a page, or the window coming back into focus) it opens the login page, which says "You were logged out because your session ended. Log in again to keep planning. Changes made after your last save weren't kept." (requirements 2, 4)
- **F32.** When the window comes back into focus after another tab logged out or logged in as someone else, this tab opens the login page, so it never shows another student's plans under this one's name. (requirement 4)

### Building a plan

**Adding a course**

- **F34.** A code that isn't in the course list can't be added as a listed course; the plan shows "<code> is not an offered course" (for example "CSCI 999 is not an offered course"). The app only offers courses in the list, so this is checked by a coded test. A class we don't list is added as an unlisted course instead (F44b). (requirement 5)
- **F35.** The search when adding a course shows every listed course. One in the plan with an attempt that isn't failed, or that a credit stands in for (F147), is greyed out, can't be picked, and says where it is ("In Year 1 Fall") or "Have credit". A course whose every attempt in the plan failed can be picked (F104). (requirements 5, 16)
- **F35b.** The search groups its courses under "Major and other courses" and "University Core (a few of the classes)". A course a major or emphasis requirement lists, like MATH 11, is in the first group even if it also meets a Core area. (requirements 5, 21)
- **F35c.** Below the search results, outside the scrolling list and always in view, is "Course not in the list? Add it yourself". Once something is typed, it says "Add “PHIL 26” as a course that isn’t listed" and fills in that name (F44b). (requirements 5, 21)
- **F36.** A user cannot add a course that is already in the plan ("CSCI 10 is already in the plan"), unless it is retaken after failing it (F102). (requirement 5)
- **F37.** A user cannot add a course that would put a quarter over 25 units; the plan shows "Year 1 Fall can't have more than 25 units". (requirement 5)
- **F38.** A quarter with exactly 25 units is allowed. (requirement 5)
- **F38b.** Each quarter shows its units out of SCU's usual 19 ("12/19 units"). Over 19 is an overload, which a student can get approved, so it's allowed and the quarter says "23/19 units (overload)". The quarter choices when adding, moving or retaking a course say "23/19 (overload)", the "Quarter" choice for an unlisted course says "23/19 units, overload", and the shared page says "23 units (overload)". (requirements 5, 32)
- **F39.** The 25-unit error stays with that quarter until the plan changes. (requirement 5)
- **F40.** When a course added from a requirement's course list (F166) would put the chosen quarter over 25 units, "Year 1 Fall can't have more than 25 units" shows with the quarter choices until the student closes them. (requirement 5)
- **F41.** A save with a course that isn't in the course list is refused, even if sent without the app. (requirement 5)
- **F42.** A save with a course listed twice in a quarter is refused. (requirement 5)
- **F43.** A save with a course listed again after an attempt that wasn't failed is refused. (requirements 5, 16)
- **F44.** A save with a quarter over 25 units is refused. (requirement 5)

**Unlisted courses**

- **F44b.** "Add a course that isn’t listed" asks for the course's name ("Its code and title, like PHIL 26: Ethics"), its units (starting at 4) and "Meets a University Core requirement" ("None" or one of the University Core's requirements, with "(met)" or "(covered by your plan)" after ones already met). From a quarter's search, it is added to that quarter. (requirements 5, 21)
- **F44c.** An unlisted course's name is 1 to 100 characters, surrounding spaces ignored, with no tabs or line breaks. (requirement 21)
- **F44d.** An unlisted course can't have a listed course's code as its name, in any case ("CSCI 10 is in the course list, so search for it instead"). (requirement 21)
- **F44d2.** Unlisted course names match ignoring case, so "phil 26" can't be added while "PHIL 26" is in the plan ("phil 26 is already in your plan as PHIL 26"), and a retake uses the same name. (requirements 16, 21)
- **F44e.** An unlisted course's units are a whole number from 1 to 18, and they count toward its quarter's units ("Year 1 Fall can't have more than 25 units"). (requirements 5, 21)
- **F44f.** An unlisted course with a problem isn't added; each problem shows with its field. (requirement 21)
- **F44g.** An unlisted course shows in its quarter, on the plan page and the shared page, with its name, its units and "Counts toward Core: Ethics", or "Not in the course list" when it meets no requirement. (requirements 5, 21, 32)
- **F44h.** An unlisted course has a status, is retaken, removed, saved, confirmed and copied into other plans like any course (F95, F102, F49, F53, F120b, F188). (requirements 6, 14, 15, 16, 17, 21, 28)
- **F44i.** An unlisted course's edit button changes its name, units and Core requirement, keeping its place and status, including a failed one that was retaken later. It has none in a confirmed quarter. (requirement 38)
- **F44j.** A save with an unlisted course that breaks F44c, F44d, F44d2 or F44e, names a requirement that isn't a University Core one, or changes a confirmed quarter's unlisted course other than its result, is refused. (requirements 17, 21)

**Prerequisites**

- **F45.** Adding a course with missing prerequisites still adds it, so the student can fix the order. (requirements 5, 7)
- **F46.** A course with missing prerequisites shows a warning that names each missing one, for example "Take CSCI 61 or CSEN 79 in an earlier quarter first". (requirement 7)
- **F47.** A prerequisite counts only if it is in the plan in an earlier quarter with status planned or completed, or is met by credit (F150). One that is missing, failed, in the same quarter, or in a later quarter is missing. (requirement 7)
- **F48.** When a prerequisite can be met by one of several courses (for example, CSCI 61 or CSEN 79), any one of them is enough. (requirement 7)

**Removing a course**

- **F49.** Removing a course whose status is planned removes it without asking. (requirement 6)
- **F50.** Removing a completed or failed course asks first ("Remove CSCI 10 from Year 1 Fall?", "It's marked completed. Removing it clears that too.", with "Keep it" and "Remove course"). (requirements 6, 14, 15)
- **F52.** After a course is removed, focus moves to that quarter's "Add a course to <quarter>" button (for example "Add a course to Year 1 Fall"). (requirement 6)
- **F52b.** After a course is removed, its quarter says "Removed CSCI 10." with "Undo", which puts the course back with its status. It goes away once the plan changes in any other way, or once the quarter is confirmed. After "Undo", focus moves to the quarter's "Add course". (requirements 6, 35)

**Moving a course**

- **F52c.** Each course in a quarter that isn't confirmed has "Move", which lists the other quarters that aren't confirmed, each with its units; choosing one moves the course there, keeping its status. (requirement 34)
- **F52d.** A move that would put the quarter over 25 units, or put a retake before its failed attempt, is refused with the same message as adding (F37, F105), and the course stays where it was. (requirements 16, 34)
- **F52e.** A failed course that was retaken has no "Move"; its retake can be moved instead. (requirements 16, 34)
- **F52f.** When no other quarter is open, "Move" says "There's no other open quarter to move it to." (requirement 34)

**Saving**

- **F53.** The whole plan, including each course's status, saves without a Save button. (requirement 8)
- **F54.** The plan saves 1 second after the student's last edit. (requirement 8)
- **F55.** Edits made less than 1 second apart are sent as one save. (requirement 8)
- **F56.** Edits made while a save is running are saved as soon as it finishes. (requirement 8)
- **F57.** If edits put the plan back exactly as it was last saved before the save starts, the save status shows it as saved and no save is sent. (requirement 8)
- **F58.** Closing the tab with unsaved changes asks first. (requirement 8)
- **F60.** The save status shows "Unsaved changes", "Saving…", or when the plan was last saved (the time if it was today, otherwise the date). (requirement 8)
- **F61.** If saving fails, the page shows why ("The server can't be reached. Check your connection and try again." when it can't be reached). (requirement 8)
- **F62.** A failed save keeps the edits and offers "Try again". (requirement 8)
- **F63.** A failed save isn't retried until the plan changes again. (requirement 8)
- **F63b.** The save error goes away when the plan changes. (requirement 8)
- **F64.** If a page can't load, it says "Couldn't load this page" and why, with "Try again". (requirement 8)

**Loading**

- **F66.** When the student comes back, the saved plan is loaded, including which courses are completed. (requirement 8)
- **F67.** If nothing is saved yet, the student starts with an empty plan. (requirement 8)
- **F68.** Saved courses the server would now refuse (no longer in the course list, over 25 units in a quarter, listed again after an attempt that wasn't failed (F43), or a course a credit stands in for) are skipped when loading, so the plan can still save. (requirement 8)

**Emphasis**

- **F69.** A plan has at most one emphasis, chosen from these four: (1) Software, (2) Algorithms and Complexity, (3) Data Science, (4) Security. (requirement 9)
- **F70.** A plan's degree requirements are the CS major's, the University Core's (F155) and its emphasis's. (requirement 9)
- **F71.** Only the plan's degree requirements (F70) are shown anywhere requirements are listed, including a course's "Satisfies" list. (requirements 9, 12)
- **F72.** A plan with no emphasis has only the major's and the Core's requirements. (requirement 9)
- **F72b.** The emphasis picker is inside the requirements' emphasis group. With no emphasis chosen, the group is "Emphasis", with one requirement that isn't covered: "Choose your emphasis" ("The B.S. needs one. Its requirements show here once you do."). (requirements 9, 22)
- **F72c.** Until an emphasis is chosen, choosing one counts as one requirement in the plan's total ("0 of 26 requirements completed"), on the plan page and the shared page; once chosen, the emphasis's own requirements take its place. (requirements 9, 22, 32)
- **F73.** Choosing an emphasis saves it without the 1-second wait of F54. (requirements 8, 9)
- **F74.** A plan's emphasis can be cleared, leaving the plan with no emphasis (F72). (requirement 9)
- **F75.** Each plan has its own emphasis, so a "what if" plan can try a different one. (requirements 9, 28)
- **F76.** A new plan, empty or a copy, starts with the open plan's emphasis. (requirements 9, 27, 28)

### Finding courses

**Course lookup**

- **F78.** The Courses page lists all 70 listed courses. (requirement 10)
- **F79.** As the student types, course lookup shows only courses whose code, title or description contains the search text, ignoring case and surrounding spaces. A code also matches without its space, so "csci161" finds CSCI 161; adding a course searches the same way. (requirement 10)
- **F79b.** Course lookup lists courses by department, then by number, so CSCI 127 comes before CSCI 187. (requirement 10)
- **F80.** Going back to course lookup from a course page ("All courses") shows the same search and results. (requirement 10)
- **F81.** Each course in the list shows whether it is planned, completed (including through credit, F150), or failed with no other attempt. (requirements 10, 14, 15)
- **F82.** A search with no matches says "No courses match “<search>”. Try a course code like CSCI 61, or fewer words." (requirement 10)

**Course page**

- **F83.** Each course's page shows its title, units and description. (requirement 11)
- **F84.** The course page lists every quarter the course is in the plan with its status (for example "Failed in Year 1 Fall" and "Completed in Year 1 Spring"). (requirements 11, 16)
- **F85.** When credit stands in for the course, its page says "Completed with credit:" and the credit's description (F150). (requirements 11, 20)
- **F85b.** A course's page has "Add to plan", which adds it to a quarter the student picks, like F166, unless it's already in the plan or a credit stands in for it. For a course whose every attempt failed, it offers only the quarters after the last one (F102). (requirements 5, 11, 16)
- **F85c.** An address for a code that isn't a course says "Course not found", with a "Search all courses" link to the Courses page. (requirement 10)
- **F86.** The course page lists its prerequisites, with either/or groups joined by "or". (requirement 11)
- **F87.** The course page lists the degree requirements it counts toward. (requirement 12)
- **F88.** The course page lists the courses it is a prerequisite for. (requirement 13)
- **F89.** Each prerequisite, and each course it is a prerequisite for, links to its own page. (requirements 11, 13)

**Prerequisite graph**

- **F90.** A course with prerequisites shows its whole prerequisite chain as a graph: every course it needs, directly or through another. (requirement 13)
- **F91.** Reading the graph from top to bottom gives an order in which its courses can be taken: every course comes before every course that needs it. (requirement 13)
- **F91b.** Each arrow in the graph goes from a course to a course that needs it. (requirement 13)
- **F92.** When any one of several courses meets a prerequisite, the graph joins them at a point labeled "or", with one arrow to the course that needs them. (requirement 13)
- **F93.** Each course in the graph shows whether it is completed, in the plan, failed with no other attempt, or none of these. (requirements 13, 14, 15)
- **F93b.** A legend under the graph shows a box for each of those four, and the course the page is about has a ring around its box, also in the legend. (requirement 13)
- **F94.** Each course in the graph links to its own page. (requirement 13)
- **F94b.** On a narrow screen the graph shrinks to fit. When that would make its course codes too small to read, it scrolls sideways instead and says "Scroll sideways to see the whole chain." (requirement 13)

### Recording what's done

**Course status**

- **F95.** Each course in the plan has a status: planned, completed or failed. (requirements 14, 15)
- **F95b.** Each course shows its status as a button with its icon and name ("Planned", "Completed" or "Failed"), which opens the choices (F96). (requirements 14, 15)
- **F96.** A student can set a course in the plan to planned, completed or failed, except where F109 and F124b say it can't change. (requirements 14, 15)
- **F97.** Only courses in the plan have a status. (requirements 14, 15)
- **F98.** A failed course doesn't count toward requirements. (requirement 15)
- **F99.** A failed course doesn't count toward units completed or planned. (requirement 15)
- **F100.** A failed course doesn't count as a prerequisite for a later course. (requirement 15)
- **F101.** A failed course still counts toward its quarter's units, since it was taken that quarter. (requirement 15)

**Retakes**

- **F102.** A failed course can be retaken in any quarter that is after the one it was failed in and isn't confirmed (F125). (requirement 16)
- **F103.** A course failed in the last quarter can't be retaken; "Retake" says "There's no quarter left to add it to." (requirement 16)
- **F104.** A course whose every attempt failed can be added again, both from the course search and from a requirement's course list (F166). (requirements 5, 16)
- **F105.** A user cannot retake a course in the quarter it was failed or an earlier one; the plan shows "Retake CSCI 10 after Year 1 Fall, when it was failed". The app only offers later quarters (F102), so this is checked by a coded test. (requirement 16)
- **F106.** A retake counts toward requirements like any other course. (requirement 16)
- **F107.** A retake can itself be failed and retaken again. (requirement 16)
- **F108.** Once a course is retaken, the failed attempt says "Failed, retaken in" the retake's quarter. (requirement 16)
- **F109.** The status of an attempt that was retaken can't change until the retake is removed. (requirement 16)
- **F110.** Every attempt of a course is saved. (requirements 8, 16)

**When a quarter ends**

- **F111.** A quarter ends on Dec 15 (Fall), Mar 25 (Winter) or Jun 15 (Spring) of its school year, counting from the fall the student started. (requirement 17)
- **F112.** A quarter counts as ended from its end date (F111) on, using the date in California. (requirement 17)
- **F113.** A quarter that ends while the page is open is noticed when the window comes back into focus, or within an hour. (requirement 17)

**Confirming results**

- **F114.** Once a quarter has ended and isn't confirmed, and the open plan has courses in the quarters waiting to be confirmed, the plan says so, with the last one's term ("Year 1 Spring (Spring 2026) has ended" for one quarter, "Year 1 Fall to Year 1 Spring (Spring 2026) have ended" for several), and offers "Confirm results". (requirement 17)
- **F114b.** Each quarter's card names its term and year ("Fall 2025"), and each year its school year ("2025–26"), counting from the fall the student started; the shared page does too. (requirements 1, 25)
- **F115.** "Confirm results" opens a list of every course in those quarters of the open plan, each with Completed and Failed. (requirement 17)
- **F116.** A course already marked completed or failed starts with that choice. (requirement 17)
- **F117.** A quarter with no courses says "No courses". (requirement 17)
- **F118.** An attempt that was retaken later stays Failed. (requirements 16, 17)
- **F119.** Results can't be confirmed until every course in the list is marked Completed or Failed. (requirement 17)
- **F120.** Confirming saves the results to the open plan. (requirement 17)
- **F120b.** Confirming then copies those quarters into every one of the student's other plans. (requirement 17)
- **F121.** The other plans keep their later quarters. (requirement 17)
- **F121b.** Confirming is refused, and nothing is confirmed or copied, when the copy would leave another plan breaking a rule: a course planned again after it was passed, a course and a credit standing in for it, or one unlisted course under two spellings that differ only in case. The message names the plan, for example "In "Abroad": CSCI 62 is in the plan more than once; only a failed attempt can be retaken". (requirements 16, 17, 20, 21)
- **F122.** If saving the results to the open plan fails, the list says "Your results couldn't be saved:" and why, and offers "Try again"; nothing is confirmed. (requirement 17)
- **F123.** If saving works but confirming fails, the list says "Couldn't confirm:" and why, the open plan's results go back to what they were before, and nothing is confirmed. (requirement 17)

**Confirmed quarters**

- **F124.** Confirmed quarters show "Confirmed". (requirement 17)
- **F124b.** In every plan, no course can be added to or removed from a confirmed quarter, and a course's status there changes only through "Change results" (F132). (requirements 17, 18)
- **F125.** Adding or retaking a course only offers quarters after the confirmed ones. (requirements 5, 16, 17)
- **F126.** A save that changes which courses are in a confirmed quarter, or leaves one planned, is refused, even if sent without the app. (requirement 17)
- **F127.** Quarters confirmed in another tab lock in this one too when the window comes back into focus. (requirement 17)
- **F128.** If another tab confirms quarters while this one has unsaved edits, the edits to later quarters are kept, and the confirmed quarters show what was confirmed. (requirements 8, 17)
- **F129.** A year whose quarters are all confirmed shows as one line, "Year 1 2025–26 Confirmed · 27 units", until the student opens it. (requirement 17)
- **F130.** A new plan started empty (F188) still gets the confirmed quarters' courses and results; its later quarters are empty. (requirements 17, 27)

**Changing results**

- **F131.** After confirming, the summary says "Results confirmed through" the last confirmed quarter, with "Change results". (requirement 18)
- **F132.** "Change results" opens the same list for every ended quarter, so a wrong result can be fixed and confirmed again. (requirement 18)
- **F133.** Confirming never confirms fewer quarters than before. (requirement 18)
- **F134.** "Unlock past quarters" asks first ("Unlock past quarters?", with "Keep them locked" and "Unlock"). (requirement 18)
- **F135.** Unlocking unlocks every confirmed quarter in every plan, so courses in them can be added or removed. (requirement 18)
- **F135b.** Unlocking copies nothing between plans. (requirement 18)
- **F136.** After unlocking, the summary asks to confirm those quarters again. (requirement 18)

**AP and transfer credit**

- **F137.** A plan can hold AP and transfer credit: units earned outside the student's SCU quarters. A new credit is one of three kinds: (1) AP, (2) transfer, (3) study abroad. A credit saved earlier as a Core class or an elective keeps that kind; a class taken at SCU is an unlisted course in its quarter now (F44b). (requirement 19)
- **F138.** Each credit shows its description, kind, units and what it counts as: "Counts as MATH 11", "Counts as MATH 11 and toward Core: Ethics", "Counts toward Core: Ethics", or "Doesn't count toward a requirement". (requirements 19, 20, 21)
- **F139.** "AP and transfer credit" shows the total units of all credit. (requirement 19)
- **F139b.** With more than 4 credits, the list shows the first 4 and "Show all 6 credits (2 more)" (with the plan's counts), which shows the rest and then says "Show fewer". (requirement 19)
- **F140.** "Add credit" asks for the kind, a description, units, "Counts as course" (optional: the course it stands in for, "Like MATH 11 for AP Calculus AB. It then meets that course's prerequisites and requirements.") and "Counts toward a Core requirement" ("None" or one of the University Core's requirements; "None" is for credit that only counts toward units, like an elective). It says community college classes, even ones taken in high school, are transfer credit. (requirements 19, 20, 21)
- **F140b.** "Counts as course" and "Counts toward a Core requirement" are lists that can be searched, like adding a course. The courses are grouped like the course search (F35b). (requirements 19, 20, 21)
- **F141.** A credit's description is 1 to 100 characters, surrounding spaces ignored, with no tabs or line breaks. (requirement 19)
- **F142.** A credit's units are a whole number from 1 to 60. (requirement 19)
- **F143.** A credit with a problem isn't added; each problem shows with its field. (requirement 19)
- **F143b.** A credit's edit button opens "Add credit"'s fields (F140) with its values; saving keeps its place. A credit being edited doesn't count against itself for F146 or F148. (requirements 20, 36)
- **F144.** Removing a credit asks first ("Remove “PHIL 6”?", with "Keep it" and "Remove credit"). (requirement 37)
- **F145.** A user cannot make a credit stand in for a course that's in the plan ("MATH 11 is already in your plan. Remove it from the plan first."). (requirement 20)
- **F146.** A user cannot make a credit stand in for a course another credit stands in for ("Another credit already counts as MATH 11"). (requirement 20)
- **F147.** A user cannot add a course to the plan that a credit stands in for ("You already have credit for MATH 11"). (requirement 20)
- **F148.** A plan can have up to 100 credits; at 100, "Add credit" can't be used, and it says "A plan can have at most 100 credits". (requirement 19)
- **F149.** Credit counts as completed, since it's already earned. (requirement 19)
- **F150.** A credit that stands in for a course counts as that course, completed before Year 1, so it meets that course's requirements and the prerequisites of later courses. (requirement 20)
- **F152.** Credit is saved with the plan. (requirements 8, 19)
- **F153.** A copied plan starts with the same credit. (requirements 19, 28)
- **F153b.** Changing one plan's credit doesn't change another plan's. (requirements 19, 28)
- **F154.** A save with a credit that breaks F141, F142, F145, F146, F147 or F148 is refused, even if sent without the app. (requirements 19, 20)

**University Core**

- **F155.** The University Core has 20 requirements, and the plan shows whether each one is met. (requirements 21, 22)
- **F155b.** Most Core areas list a few SCU classes that meet them, shown as "Add this course:" or "Add one of these courses:". One of them in the plan, planned or completed, meets the area like any course, and counts in its quarter's units and toward 175. No class is listed under two Core areas. (requirements 21, 22)
- **F155c.** A Core requirement that isn't met has a "+" with "Add a course that isn’t listed…" and "Add AP or transfer credit…". (requirement 21)
- **F155d.** "Add a course that isn’t listed…" opens F44b's fields with that requirement chosen, and a "Quarter" choice of the quarters that aren't confirmed, starting with the first that can take 4 more units without an overload (F38b). (requirements 5, 21)
- **F155d2.** When every quarter is confirmed, the "Quarter" choice says "Every quarter is confirmed" once the student tries to add the course, and nothing is added. (requirement 21)
- **F155e.** An unlisted course that names a Core requirement meets it like one of its courses: covered while planned, met once completed, and not when failed. (requirements 21, 22, 23)
- **F156.** "Add AP or transfer credit…" opens "Add credit" with that requirement already chosen under "Counts toward a Core requirement" (F140), and "Transfer" as its kind. (requirement 21)
- **F157.** "Core: Pathway" needs 4 courses or credits that add up to at least 16 units. (requirement 21)
- **F157b.** Until it is met, "Core: Pathway" says how many more courses and units it needs (for example "3 more courses, 12 more units"). (requirement 22)
- **F158.** A requirement met with credit or an unlisted course names it ("With PHIL 6"). (requirements 21, 22)

### Tracking progress

**Requirements**

- **F159.** Each requirement shows whether it is met ("Completed"), covered by the plan ("Covered by your plan") or not covered ("Not covered"). (requirements 22, 23)
- **F160.** The plan says how many requirements are met and how many more its planned courses cover ("3 of 26 requirements completed, 5 more covered by your plan"). (requirements 22, 23)
- **F160b.** On a screen too narrow for the requirements to sit beside the plan, a "Go to requirements" link under the summary jumps to them. (requirement 22)
- **F161.** Requirements are grouped into the major, the emphasis and the University Core. (requirement 22)
- **F162.** Each group shows how many of its requirements are met ("3/5"). (requirement 22)
- **F163.** A student can hide or show each group's requirements; the University Core's are hidden when the plan opens. (requirement 22)
- **F164.** Inside a group, requirement names drop the group's prefix ("Electives (two courses)" under "Software emphasis"). (requirement 22)
- **F165.** A requirement that isn't covered lists the courses that would meet it. (requirement 23)
- **F166.** A student can add a course listed under a requirement straight to a quarter they choose. (requirements 5, 23)
- **F167.** Some requirements need every course they list. Others need a set number of them (for example, 2 of 5 electives). (requirements 22, 23)
- **F167b.** A course counts toward every requirement of the plan that lists it, for example MATH 11 meets both Mathematics and Core: Mathematics. (requirements 12, 22, 23)

**Summary**

- **F169.** The summary shows units completed (completed courses and AP and transfer credit), units planned, and how many are still to go, out of the 175 units needed to graduate. (requirement 24)
- **F169b.** When a plan has more than 175 units, the units bar is rescaled to fit them all, marks where 175 is, and the summary says how many units over 175 the plan is ("10 over 175"). (requirement 24)
- **F171.** When a plan has no courses and no AP and transfer credit, the summary says "Start by adding the courses you've already taken, and any AP or transfer credit:" with three steps: pick an emphasis, add each course to its quarter ("Add course") and credit ("Add credit"), and set each course taken to Completed or Failed with its "Planned" button. (requirements 5, 9, 14, 19)

**When the plan finishes**

- **F172.** The summary says in one sentence when the plan finishes and what's left to graduate, for example "Finishes Spring 2027 (Year 2 Spring) · 24 requirements and 135 units to go". (requirements 25, 26)
- **F173.** Before an emphasis is chosen, that sentence also counts it ("· an emphasis, 24 requirements and 135 units to go"). (requirements 9, 26)
- **F174.** The finish is the last quarter with a course that isn't failed, shown as the term on the calendar and the plan's year and term, counting from the fall the student started. (requirement 25)
- **F175.** An empty plan says "No courses yet". (requirement 25)

**Meeting everything to graduate**

- **F176.** Graduating needs an emphasis (the B.S. needs one). (requirement 26)
- **F177.** Graduating needs every requirement the plan checks. (requirement 26)
- **F178.** Graduating needs 175 units, counting courses that aren't failed (in any requirement or none) and AP and transfer credit. (requirements 24, 26)
- **F179.** Once the whole plan meets all three, the summary says "This plan meets everything to graduate" and when it finishes. (requirement 26)
- **F180.** Once the completed courses and AP and transfer credit alone meet all three, the summary says "You've met everything to graduate." instead of F179's message. (requirement 26)
- **F181.** Once the plan meets everything to graduate, each quarter after it finishes shows "After graduation". (requirements 25, 26)
- **F181b.** Courses can still be added to quarters after graduation. (requirement 5)
- **F182.** A year whose quarters are all after graduation shows "After graduation", with the year's units if it has any (for example "Year 4 2028–29 After graduation · 10 units"). (requirements 25, 26)

### Trying other plans

**Opening a plan**

- **F183.** The student can open any of their plans from a list of all their plans by name. (requirements 27, 29)
- **F183b.** Beside the plan's name, "New plan" and "Share" ("Sharing" while the plan has a link) open the same dialogs as the plan menu's "New plan…" and "Share…". (requirements 27, 28, 32)
- **F185.** An opened plan shows its own courses, requirements and save status. (requirement 29)
- **F186.** Every edit saves to the plan it was made in. (requirements 8, 29)
- **F187.** Signing up makes the student's first plan, an empty plan named "Main plan", so every student has at least one plan. (requirement 27)

**New plan**

- **F188.** "New plan" asks for a name and whether to start with no courses or a copy of the open plan, then makes it and opens it. (requirements 27, 28)
- **F189.** A plan name is 1 to 60 characters, surrounding spaces ignored, with no tabs or line breaks. (requirements 27, 30)
- **F190.** A problem with a plan name shows with the field, and focus moves to it. (requirements 27, 30)
- **F191.** An emoji counts as one character in a plan name. (requirements 27, 30)
- **F192.** Plan names don't have to be different. (requirements 27, 30)
- **F193.** A student can have up to 20 plans; making a 21st is refused with "Couldn't make the plan: You can have at most 20 plans". (requirement 27)
- **F194.** Copying a plan that has unsaved changes saves them first, then makes the copy, so the copy includes them. (requirement 28)
- **F195.** If those changes couldn't be saved, "New plan" says "Your latest changes to “<name>” couldn't be saved, so the copy will have the last saved version." (requirement 28)
- **F196.** A new plan started empty never shows, even while it loads, courses from the plan that was open before. (requirement 27)

**Rename and delete**

- **F197.** "Rename" changes only the open plan's name. (requirement 30)
- **F198.** "Delete" asks first ("Delete “<name>”?", "The plan and all its courses are deleted. This can't be undone. Your oldest remaining plan opens instead."), then deletes the open plan and its courses. (requirement 31)
- **F199.** After a delete, the oldest remaining plan opens. (requirement 31)
- **F199b.** While another plan loads, the app says "Opening…". (requirements 29, 31)
- **F200.** "Delete" is turned off when the student has only one plan. (requirement 31)

**Switching plans**

- **F201.** Opening another plan while changes are still saving asks first: "Your changes are still saving". (requirement 29)
- **F201b.** From that question, the student can wait, and the other plan opens as soon as the changes save. (requirement 29)
- **F201c.** From that question, the student can open the other plan now and lose the changes. (requirement 29)
- **F202.** If the changes failed to save, opening another plan asks "Switch plans without saving?" and says "Your latest changes to “<name>” couldn't be saved. If you switch now, they'll be lost." (requirement 29)
- **F203.** The open plan is remembered in that browser, so reloading the page opens the same plan. (requirement 29)
- **F204.** If the remembered plan was deleted, the oldest plan opens. (requirements 29, 31)
- **F205.** Plans made, renamed or deleted in another tab show up when the window comes back into focus. (requirements 27, 30, 31)
- **F206.** If the open plan was deleted in another tab, its next save fails and the oldest plan opens instead. (requirement 31)

**Sharing a link**

- **F207.** Before sharing, the app says: "Anyone with the link, like your advisor, can see this plan without logging in: its courses, AP and transfer credit, emphasis and requirements, as last saved. They can't change it or see your email." (requirement 32)
- **F208.** "Turn on link" makes the open plan's link and shows it. (requirement 32)
- **F208b.** "Copy link" copies the link and then says "Copied". (requirement 32)
- **F209.** A plan with its link on is labeled "Shared" in the list of plans. (requirement 32)
- **F210.** Opening "Sharing…" again shows the same link. (requirement 32)
- **F211.** If copying isn't allowed, the link is selected with "Press Ctrl+C (⌘C on a Mac) to copy the link." (requirement 32)
- **F212.** If the link can't be loaded, the app says "Couldn't get the link" and why, with "Try again". (requirement 32)

**The shared page**

- **F213.** Opening a shared link needs no login, whether or not someone is logged in. (requirement 32)
- **F214.** The shared page shows the plan as last saved: its name, emphasis, the quarter the student started, when it was last saved, when it finishes and whether it meets everything to graduate (F176–F178), every quarter's courses with their status, AP and transfer credit, and each requirement's state ("Completed", "Covered by the plan" or "Not covered"). (requirement 32)
- **F216.** Nothing on the shared page can change the plan. (requirement 32)
- **F217.** The shared page never shows the student's email. (requirements 4, 32)

**Turning the link off**

- **F218.** "Turn off link" asks first ("Turn off the link?": anyone it was sent to, like an advisor, can't open it anymore, and turning it on again makes a new one). (requirement 33)
- **F219.** After the student turns the link off, the old link stops working. (requirement 33)
- **F220.** A link that was turned off, never existed, or is missing part of its address says "This plan isn't shared". (requirements 32, 33)

## Non-functional specifications

Each of these names the requirements it serves and how it is checked: an automated test, by name, a task in the [usability tests](usability-tests.md), or a timed check (N31).

### Speed

- **N31.** The plan page shows a student's plan, with its 4 years and requirements, within 2 seconds of choosing "Log in", on a laptop running the app locally with `npm run dev`. (requirements 2, 8; checked by timing 6 logins as the demo student (`npm run demo`) on a MacBook: 0.82 to 0.87 seconds)

### Usability

- **N1.** Saving takes 0 clicks: the plan saves itself, and the page has no Save button (F53). (requirement 8; tested in tests/ui/saving.test.tsx: "has no save button", "saves the whole plan, with completed courses, shortly after an edit")
- **N2.** Closing the tab with unsaved changes asks first, so edits are never lost without a warning (F58). (requirement 8; tested in tests/ui/saving.test.tsx: "asks before closing the tab while there are unsaved changes")
- **N3.** Deleting a plan asks first, and "Keep it" deletes nothing (F198). (requirement 31; tested in tests/ui/planSwitcher.test.tsx: "asks before deleting, then opens the oldest plan left")
- **N4.** Removing a completed or failed course asks first, and "Keep it" keeps it (F50). (requirements 6, 14, 15; tested in tests/ui/planPage.test.tsx: "asks before removing a %s course, since its result goes too")
- **N5.** Removing a credit asks first, and "Keep it" keeps it (F144). (requirement 37; tested in tests/ui/creditsPage.test.tsx: "adds a credit for a Core area, counts it, saves it, and removes it")
- **N6.** Turning off a shared link asks first, and the link can be kept on (F218). (requirement 33; tested in tests/ui/sharing.test.tsx: "asks before turning the link off, and can keep it on")
- **N7.** Unlocking past quarters asks first, and "Keep them locked" changes nothing (F134). (requirement 18; tested in tests/ui/finishedQuarters.test.tsx: "unlocks past quarters after asking, so a missed course can be added, then confirmed again")
- **N8.** Logging out while changes are saving asks first (F24). (requirement 3; tested in tests/ui/accounts.test.tsx: "asks before logging out while changes are saving, then logs out once they save")
- **N24.** An unknown address says "Page not found" and is 1 click from the student's plan, with "Go to My Plan". (requirement 8; tested in tests/ui/routes.test.tsx: "says the page was not found, with a link back to My Plan")
- **N25.** A student can add a course to a quarter in 2 clicks or less: the quarter's "Add a course to <quarter>" button, then the course. Typing a search is optional. (requirement 5; checked in the usability tests, tasks 2 and 6)
- **N26.** A student can add a course listed under a requirement in 2 clicks or less: the course's "Add <code> to the plan" button, then the quarter. (requirements 5, 23; checked in the usability tests, task 6)
- **N27.** A student can mark a course completed or failed in 2 clicks or less: the course's status button, then "Completed" or "Failed". (requirements 14, 15; checked in the usability tests, task 2)
- **N28.** A student can retake a failed course in 2 clicks or less: "Retake", then the quarter. (requirement 16; checked in the usability tests, task 7)
- **N29.** A student can copy a plan in 3 clicks or less, plus typing its name: "New plan", "A copy of “<name>”", then "Make plan". (requirement 28; checked in the usability tests, task 8)
- **N30.** A student can turn on a plan's link and copy it in 3 clicks or less: "Share", "Turn on link", then "Copy link". (requirement 32; checked in the usability tests, task 10)

### Reliability

- **N9.** A failed save never loses the student's edits (F62). (requirement 8; tested in tests/ui/saving.test.tsx: "keeps the edits, shows the server's message, and doesn't retry in a loop when saving fails")
- **N10.** An account, its session, its plan, its AP and transfer credit and its share link are all still there after the server restarts. (requirements 2, 8; tested in server/tests/api_test.cpp: testPersistence)

### Security

- **N11.** Passwords are stored hashed (Argon2id), never as plain text. (requirements 2, 4; tested in server/tests/api_test.cpp: testSignUp)
- **N12.** A wrong password and an unknown email get the same answer, "Wrong email or password" (F15). (requirements 2, 4; tested in server/tests/api_test.cpp: testLogin)
- **N13.** An expired or unknown session is refused. (requirements 2, 4; tested in server/tests/api_test.cpp: testSessions)
- **N14.** Logging out ends the session, so it no longer works. (requirements 3, 4; tested in server/tests/api_test.cpp: testSessions)
- **N15.** A share link's token is 64 hex characters, and each shared plan gets its own. (requirements 4, 32; tested in server/tests/api_test.cpp: testShareLinks)
- **N16.** The data sent to the shared page never includes the student's email, so it isn't in the page's source either (F217). (requirements 4, 32; tested in server/tests/api_test.cpp: testShareLinks)
- **N17.** A request over 1 MB is refused before it is read, so one oversized request can't stop the server from saving other students' plans. (requirement 8; tested in server/tests/api_test.cpp: testBodyTooLarge)
- **N18.** Sign-up, login and every save accept only JSON requests, so a form on another site can't act as a logged-in visitor. (requirements 2, 4; tested in server/tests/api_test.cpp: testAuthNeedsJson, testSavePlanRejectsBadBodies, testCreatePlanRejectsBadBodies, testPatchPlan, testPutSavesOnePlan)
- **N19.** A student can't read or change another student's plans; they are refused the same as plans that don't exist. (requirement 4; tested in server/tests/api_test.cpp: testSavePlanOnlyOwnPlan, testOtherStudentsPlansNotFound)

### Accessibility

- **N20.** When a sign-up or login form has a problem, focus moves to the first field with a problem (F13). (requirements 1, 2; tested in tests/ui/accounts.test.tsx: "moves focus to the first field with a problem")
- **N21.** After a course is removed, keyboard focus stays in that quarter, on its "Add a course to <quarter>" button (F52). (requirement 6; tested in tests/ui/planPage.test.tsx: "removes a planned course straight away")
- **N22.** Each course's status button has a name that includes the course and its status, for example "CHEM 11 status: Completed". (requirements 14, 15; tested in tests/ui/retakesPage.test.tsx: "sets a course planned, completed or failed from its status menu")
- **N23.** Each course's remove button has a name that includes the course and quarter, for example "Remove CSCI 10 from Year 1 Fall". (requirement 6; tested in tests/ui/planPage.test.tsx: "removes a planned course straight away")
