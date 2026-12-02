# Usability Tests

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

We ran two usability tests of the finished app, each with one SCU student. With three of us, Keaan ran test 1 alone and two of us ran test 2, so everyone interviewed once and nobody led more than one test. Each test took about 25 minutes, on one of our laptops running the app.

| Test | Primary interviewer (leads) | Secondary interviewer (notes, asks what the primary misses) | Participant (name, year, major) |
| --- | --- | --- | --- |
| 1 | Keaan Mirchandani | None | Rahul Datta, third year, Computer Science |
| 2 | William Tran-Nguyen | Darren Hu | Gavin Lee, second year, Computer Science|

Both participants were Computer Science students in their second year or later, since the app covers the CS major, so they had real courses to enter and quarters that had ended.

## Summary

In test 1, Rahul Datta, a third-year CS student who plans in an Excel sheet and checks Workday for what he's missing, made an account, chose his emphasis, saw what he still needed, retook a failed class, found a course's prerequisites and shared his plan with no help. He said "I can see exactly which requirements I need to fulfill and which classes I can take to fulfill them," and that compared with his spreadsheet, "this is the system doing everything, and it is very readable and nice." He got stuck in three places. The 18-unit limit refused a 19-unit quarter he really took, so he had to enter wrong units. The lists in the AP and transfer credit dialog couldn't be searched ("the no-search thing is so annoying"). And he gave his chemistry credit the Core's Natural Science requirement, then thought the app had lost it when the major's "Natural science (one course)" still showed as missing. He also hesitated when "Confirm results" appeared on his empty plan, when "CSCI161" found nothing, and over whether the community college classes he took in high school are AP or transfer credit. Entering all his past classes took the longest. We learned that the app has to fit students' real records, overloads included, and that every long list needs search. We changed all six of these (listed under test 1's processed notes). We left out a status for a class in progress, Core pathways, the three-quarter Second Language rule and marking a quarter as abroad, since each needs data or rules we don't have yet.

In test 2, Gavin Lee, a second-year CS student who looks up their major's requirements on school websites and tracks their classes in a spreadsheet, made an account, set up their emphasis, saw what they had left to graduate, planned next year and found a course's prerequisites with no trouble. They said the app makes it easier to know which classes they need to graduate and to keep track of everything. They slowed down in four places. Adding AP credit took the longest: they weren't sure which kind of credit to pick, or whether to link it to MATH 11 or to a requirement. A class they added as not listed counted toward their units but not toward any requirement, because they didn't pick one. To retake a class they first had to work out that it should be marked Failed, and to share the plan they had to find Share in the plan's menu. Like Rahul, they wanted to mark a quarter as abroad instead of seeing it empty. Two of their changes are in the app now: Share has its own button next to the plan name, and a course's status is a labeled button (Planned, Completed or Failed). The credit dialog's hints from test 1 now say what "Counts as course" does and when to leave the Core requirement as None. We kept the not-listed dialog as it is, since it already says the class counts toward the Core requirement you pick, and left marking a quarter abroad for later. Across both tests, the credit dialog was the hardest part for a new student, and entering past classes and credit took the longest.

What test 1 showed, by UX framework:

- **Layout and Structure:** The plan's quarters, summary and requirements panel made sense to him; he found Retake, the prerequisite chain and Share where he looked. No change.
- **Visual Hierarchy:** "Confirm results" was the most prominent thing on an empty plan, before he had anything to confirm. It now shows only once ended quarters have courses.
- **Input & Controls:** The credit dialog's course and requirement lists had to be scrolled. They're now searchable like "Add course", and course search finds "CSCI161" without the space.
- **System Feedback & State:** The 18-unit error blocked a real overload. A quarter now shows its units out of SCU's usual 19, says "(overload)" above that, and refuses only over 25.
- **Visual Style:** He didn't mention the look, and nothing slowed him down because of it. No change.
- **Information:** He couldn't tell whether community college classes taken in high school are transfer credit, whether credit can meet no requirement, or that picking a course for credit also meets the major's requirements. The credit dialog now says each of these.

## How we ran each test

1. Asked for consent to take notes, and had the participant and interviewers sign the consent section.
2. Asked the warm-up questions about how they plan their courses today, before showing the app.
3. Gave one task at a time, read aloud as written, and asked the participant to think aloud. We didn't explain the app, point at the screen, or say whether they were right. If they asked us something, we answered "What would you try?"
4. Asked the follow-up questions.

Each participant started from the sign-up page on a fresh account, as themselves (their own start quarter and classes).

## Questions

### Warm-up (how they plan today)

1. What year are you, and what are you studying?
2. Walk us through the last time you planned which courses to take.
3. How do you keep track of which requirements you still need?
4. Tell us about a time your plan had to change. What did you do?
5. Who or what do you go to when you're unsure your plan works?

### Tasks (read aloud, one at a time)

1. "You've just come to SCU. Make an account."
2. "Add the courses you've already taken, and say how each one went."
3. "Set up the plan for your emphasis."
4. "Say you got AP Calculus credit in high school. Add it."
5. "Find out what you still need to graduate."
6. "Plan the courses you'd take next year."
7. "Say you didn't pass one of your classes last quarter. Plan to take it again."
8. "You're thinking about studying abroad one quarter. See how your plan would change."
9. "Find out what you'd need to take before a course you're interested in."
10. "Your advisor wants to see your plan before your meeting. Get it to them."

### Follow-up

1. What was it like to do that?
2. Which part took the longest, and why?
3. Was anything confusing or surprising? Tell us about it.
4. How does this compare with how you plan today?
5. Tell us about anything that slowed you down or stopped you.

## Test 1

### Consent

By signing, the participant agrees to take part and to our notes being used for this course project.

| Role | Name | Signature |
| --- | --- | --- |
| Participant | Rahul Datta | Rahul Datta |
| Interviewer | Keaan Mirchandani | Keaan Mirchandani |

### Interviewer notes

**Participant:** Rahul Datta, Computer Science, started at SCU in fall 2024 and plans to graduate in three years.

**Warm-up**

- Last time he planned courses, he used an Excel sheet. He counted the units needed to graduate and the units he already had, then put in the classes he planned to take each quarter.
- To track requirements he kept checking Workday for what he was missing, and read the bulletin for the emphasis. "I would look at Workday constantly and see which credits I'm missing."
- His plan rarely changed. Once a class filled up, but he already had a backup schedule saved in Workday, so he took a Core class he could get instead.
- When he's unsure, he asks his advisor: can you see what I'm taking and the credits I have, am I on track to graduate, and should I take these classes?

**Task 1, make an account.** Went to the sign-up page, entered an email and password, picked fall 2024 as his first quarter, and clicked "Create an account". No trouble.

**Task 2, add courses taken and how each went.**

- The plan opened with the "Confirm results" banner for the quarters that had ended. "This feels odd because I haven't added anything to confirm." He also wasn't sure what the guide's steps, the emphasis picker and the requirements panel were for yet.
- He chose the Software emphasis first, then added his past courses quarter by quarter.
- Searching "CSCI161" without a space found nothing, which confused him.
- For a course he's taking now, he didn't know which status to pick: "What if I'm currently taking it in the quarter?" He left it as Planned.
- "It definitely takes a while to add all the classes." He had to add most of his Core classes as courses that aren't listed and pick the requirement each one meets: "a bit of friction, but it's not too bad."
- Second Language showed as covered after one Spanish class, but SCU needs three quarters of a language, so one doesn't count. "That's a bit nuanced there."
- The 18-unit limit blocked him. He took 19 units in spring 2026, so he had to enter a class with fewer units than it really had. Later it stopped him adding a guitar class he's taking now. "The 18-unit cap isn't always factual."

**Task 3, set up the emphasis.** Done during task 2, from the requirements panel. No trouble.

**Task 4, add AP credit.**

- He took community college classes in high school and wasn't sure whether those are AP or transfer credit. He chose transfer.
- Adding the credit itself was easy ("that was great"), but the course and requirement lists in the dialog can't be searched, so he scrolled to find each one (MATH 11, MATH 13, CHEM 11). "The no-search thing is so annoying." "It should be more like the adding a course UI."
- He couldn't tell how to add credit that only counts as an elective, or a course like precalculus that meets no requirement. He left the requirement empty, which works, but he wasn't sure it was right.
- Typing the units by hand felt odd at first, until he remembered a transfer class can have different units than SCU's version.
- He gave his organic chemistry credit the Core Natural Science requirement, then the panel still said he was missing "Natural science (one course)". That one is the major's, which only counts the listed courses, and the two names look alike. He then searched the list for CHEM 11 to pick as the matching course.

**Task 5, find what's left to graduate.** Easy. "I can see exactly which requirements I need to fulfill and which classes I can take to fulfill them." Two things confused him: whether classes not listed under a requirement can count too, and how Core pathways work (we don't support pathways). He was glad he could link his social entrepreneurship class to a Core requirement himself.

**Task 6, plan next year.** Added classes without trouble, apart from the 18-unit limit (above).

**Task 7, retake a failed class.** Changed the class to Failed, found the Retake button, and picked a later quarter. No trouble.

**Task 8, study abroad.** He'd add it as other credit, but said it feels odd that the quarter abroad then looks empty in the plan. He'd rather mark that quarter as abroad.

**Task 9, find a course's prerequisites.** His first idea was to add the course to a quarter and read the warning. Then he opened the course and found the full prerequisite chain. No trouble.

**Task 10, get the plan to the advisor.** Found Share, turned on the link, and said he'd copy it into an email. No trouble.

**Follow-up**

- Confirming results made sense once he had courses in his quarters, and he liked that it names the year. It was only confusing on an empty plan.
- What took longest: entering all his classes, especially the Core classes he had to add by hand with units and a requirement. "Once you have everything set up, I can imagine it's very nice and very maintainable."
- Suggestions: search in the credit dialog, and more classes in the course list.
- Compared with today: "Excel spreadsheets are very manual, and I have to calculate things in my head. This is the system doing everything, and it is very readable and nice. I like this much more."
- He's graduating in three years, so year 4 stays empty. That was fine, since nothing in the requirements or units stopped him.

### Processed notes

**What went smoothly.** Making an account, choosing the emphasis, seeing what's left to graduate, retaking a failed class, finding prerequisites and sharing the plan. He needed no help with any of these. He preferred the app to his spreadsheet because it does the counting for him.

**Where he got stuck, and why.**

1. **The 18-unit limit is too strict.** He has taken 19 units, and SCU lets students overload, but the app refuses more than 18. He had to enter wrong units to make his real history fit.
2. **Lists in the credit dialog can't be searched.** Finding a course or requirement means scrolling a long list, unlike the Add course picker.
3. **Major and Core requirements look alike.** The major's "Natural science (one course)" and "Core: Natural Science" read almost the same. His credit met the Core one, so he thought the app had lost it when the major's still showed as missing.
4. **Entering past classes takes a long time,** mostly the Core classes we don't list, each with units and a requirement.
5. **"Confirm results" shows on an empty plan,** before there is anything to confirm.
6. **Search needs the space:** "CSCI161" finds nothing.
7. **No status for a class in progress.** He wasn't sure Planned was right for a class he's taking now.
8. **Smaller questions:** whether community college classes from high school are AP or transfer credit; how to add credit that meets no requirement; whether unlisted classes can count for a requirement; pathways; one language class covering Second Language; and a quarter abroad looking empty.

**What we changed.**

1. A quarter can go over SCU's usual 19 units: it says "(overload)" and is refused only over 25, the most SCU allows with approval.
2. The course and Core requirement lists in the credit dialog can be searched, like "Add course", and the courses are grouped the same way.
3. "Counts as course" now says it meets that course's prerequisites and requirements, so picking CHEM 11 for chemistry credit meets the major's natural science requirement too.
4. "Confirm results" shows only once the quarters that ended have courses in them.
5. A search without the space, like "CSCI161", finds the course.
6. The credit dialog says community college classes, even ones taken in high school, are transfer credit, and that "None" is for credit that only counts toward units, like an elective.

We're leaving these as known limits: a status for a class in progress, Core pathways, needing three quarters of a language for Second Language, and marking a quarter as abroad.

## Test 2

### Consent

By signing, the participant agrees to take part and to our notes being used for this course project.

| Role | Name | Signature |
| --- | --- | --- |
| Participant |Gavin Lee |Gavin Lee|
| Primary interviewer |William Tran-Nguyen |William Tran-Nguyen |
| Secondary interviewer |Darren Hu |Darren Hu |

### Individual notes: primary interviewer

Warm Up:
1. They are a Sophmore and study computer science
2. They planned their courses by doing research and manually inputting what courses they needed for their major by looking it up on school websites
3. They kept track by putting the courses they need to take and what they've taken already in a spreadsheet
4. They had to change plans when there were courses that were only available in certain quarters
5. They go to an academic advisor if they are unsure about their plans

Tasks:
1. Easily created the account by following the instructions.
2. Had some confusion on how to do this part. They added the CS courses easily. But when they added a non CS class to a quarter as one that isn't listed, it counted toward that quarter's units, but not toward any requirement.
3. Easily did this by selecting their emphasis and saw all the classes they needed and added it to their plan by pressing the add button.
4. A little confusing. They easily found where to add credit, but weren't sure what kind of credit to pick, or whether to link it to MATH 11 or a requirement.
5. Easily able to see what classes they needed because it was shown under emphasis and the bar that shows progress until graduation
6. Easily able to add courses to future quarters as the same as before
7. Was a little confusing because they had to figure out they needed to set the class to failed but after that it was smooth sailing.
8. Struggled a little. They added study abroad credit, but it showed up with AP and transfer credit instead of in the quarter they'd be away, so that quarter just looked empty. They'd rather be able to mark the quarter as abroad. 
9. Easy to do because they added an advanced course and created a warning and listed all the prerequisites that need to be taken.
10. Had to realize they needed to click the dropdown on the plan but after that they got the link to share the plan easily.

Follow up:
1. Most of the tasks were easy to do but it was a little unclear on how to do certain things
2. The part that took the longest was AP credit choices. They weren't sure what kind of credit was linked to category.
3. They found the Retake part interesting because they had to mark a class as failed first before seeing it.
4. Makes it easier for them to know what classes they need to take for graduation and their major and keep track of everything.
5. The parts that slowed them down were usually parts where they didn't know how to get to the place they needed but once they did it was smooth sailing.


Secondary Notes:
1. They are a Sophomore and is a Computer Science & Mathematics student. They are interested in the Software emphasis.
2. Before inputing classes into their schedule, they look at Workday for what classes to take/what is available.
3. They use a google sheets to keep track of what classes they took/take and what future classes are needed.
4. They had to change plans to account for classes that were offered only during specific quarters
5. They periodically meet with an academic advisor to go over their plans
6. They had a hard time shifting everything when one of the classes they wanted to take filled up too quickly.

Tasks:
1. Created an account with no difficulties.
2. Tried to add a course from their minor, but that course did not fulfill any of their requirements.
3. Selected their emphasis when they first made schedule so did not have difficulty with this.
4. Took a little time to figure it out but eventually did. Had some difficulties adding transfer credit.
5. Had no difficulties, UI clearly shows that is needed.
6. No issues
7. Had to set failed course to failed in their past schedule before adding it again, caused some difficulties and confusion
8. They are a study abroad student, when adding study abroad units to transfer/ap credit section, made schedule look a little off, since they had just had an empty quarter.
9. No difficulties.
10. No issue, shared it after clicking for a bit.

Follow up:
1.Some of the flow could have been better, like with the link sharing
2. Took a long time dealing with transfer/ap credit
3. We were told it was an improvement when compared to Workday's UI. Workday does well as a registration/class finder, but when it comes to displaying what courses you've taken when/what remaining graduation requirements are left, its shown as just a line of text.
4. We were also told that the parts that took a little extra time to figure out, once they used those features once, it would no longer be a stumble.

PROCESSED NOTES

What went smooth: Making an account, setting up the emphasis, seeing what's left to graduate, planning next year, and finding prerequisites.

What to change: Put a Share button next to the plan name instead of only in the dropdown, Explain in the "isn't listed" dialog that the class counts only toward units unless a Core requirement is picked, Make a course's status a labeled button that says Planned, Completed or Failed, so it's clear how to mark a class Failed and retake it, Explain in the credit dialog what each kind of credit is and when to pick a course or a requirement.

Known limits: refer to the known limits in test 1
