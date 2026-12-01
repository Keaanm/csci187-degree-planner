# Proposal and Interview Summary

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen (Henry Packer was in the group when we wrote the proposal and ran the interviews)

## Proposal

Our project is a course planning and degree progress tool for SCU Computer Science undergraduates. Today students plan by hand from a PDF requirement sheet, tracing prerequisite chains themselves, and every change means redoing the whole plan. That stops many students from exploring their options. Advisor meetings are short and often spent re-explaining a student's situation instead of making decisions.

The tool fixes the moment a plan has to change: a class fills up, a course isn't offered at a time that works, or the student wants to fit in a study abroad quarter. It lets students see their progress toward degree requirements, see prerequisite chains, quickly try "what if" plans, and share a plan with their advisor. To keep the data manageable, our team preloads the requirements, so students only enter the courses they've taken.

Primary users: Computer Science students mapping out their classes to graduate on time. Secondary users: the academic advisors who meet with them. We can reach both directly, since we are SCU students.

### What we built against the proposal

| Proposal | Built |
| --- | --- |
| Progress toward degree requirements | Yes: requirements completed, covered by the plan, or not covered, and units out of 175 (specs F159, F169) |
| CS major with its emphases | Yes: all four emphases, chosen per plan (spec F69) |
| University Core | Yes: every Core area, met with other credit (spec F155) |
| Visualize prerequisite chains | Yes: a graph on each course's page (spec F90) and warnings in the plan (spec F46) |
| Quickly test "what if" scenarios | Yes: several named plans, copied from each other (specs F183, F188) |
| Changing a plan when a class fills up | Partly: a course can be removed from one quarter and added to another, the plan saves itself, and a copied "what if" plan keeps the original safe (specs F53, F188). Knowing which classes are full or offered each quarter needs schedule data we don't have, so backup classes are under "Later" |
| Study abroad and AP/transfer credit | Yes: other credit, which can stand in for a course (specs F137, F150) |
| Share a plan with an advisor | Yes: a read-only link that needs no login (spec F213) |
| CS minor | No. Henry left the group after the proposal, so the three of us dropped the minor and kept everything else. It is listed under "Later" in [REQUIREMENTS.md](REQUIREMENTS.md) |
| Advisors or staff entering other majors | No. The proposal named this as a later step |

## Interviews

We interviewed two SCU students in pairs, before building anything, about how they plan their courses today. Interviewees are described by their major rather than by name, since this repository is public.

### Interview 1: a Finance student

Interviewers: Keaan Mirchandani and Henry Packer.

Questions:

1. What year are you, and what's your major? Do you have a minor?
2. Are you planning or have done study abroad during your time at university?
3. Can you walk me through how you currently plan out your courses for a quarter?
4. How do you figure out which requirements you still need to complete?
5. Tell us about the last time your plan changed: a full class, a dropped course, adding a minor, switching majors. What did you do next?
6. When you're unsure if a plan will work, what do you usually do?
7. Have you ever considered changing your major, or adding a minor? What happened?
8. If you've ever looked into a minor, second major, or study abroad: walk us through how you figured out whether it would fit.
9. What part of planning takes the most time?
10. Do you have an academic advisor? Tell me about the last time you talked to an advisor about your degree or course plan. What did you need help with?
11. Besides your advisor, who or what do you go to for planning help?
12. How sure are you that you'll graduate on time, and what is that based on?
13. Do you plan one quarter at a time, one year at a time or all four years at a time?

Notetaker 1:

- He is studying Finance and isn't planning to study abroad.
- He looks up every class he needs across Workday and the department website, and which prerequisites they have, so he takes them in the right order. Then he plans each quarter, balancing Core classes with electives, checks class times for conflicts, and saves a schedule. In case classes fill up, he keeps a backup schedule.
- He uses Workday and the department website to see which requirements he still needs.
- Last time his plan changed, a class filled up, so he registered for one from his backup schedule.
- When he's unsure a plan will work, he books an appointment with his advisor to review it.
- He has never considered changing his major or adding a minor.
- He last met his advisor a year ago to check he was on track to graduate. The advisor pulled up his Workday, checked which credits he had left, and confirmed that the classes he planned for the next quarter met the Core requirements. He brought his computer; his plan didn't change, the meeting confirmed it.
- He gets no other help besides his advisor.
- What takes the most time is finding classes that fit the requirements for the next quarter at times he likes (he avoids early classes), with good professor ratings, while balancing Core requirements and electives. Making a backup schedule doubles the work.
- He planned all four years roughly, then changes things each quarter based on what's offered.
- He is sure he'll graduate on time because Workday looks right and his advisor confirmed it.

Notetaker 2:

- Looks at prerequisites to decide the order of courses.
- Considers Rate My Professor ratings.
- Checks class times and avoids very early classes.
- Plans roughly across four years but adjusts quarter by quarter.

Processed findings:

- His workflow: work out which requirements and prerequisites he still needs, from Workday and the department website; plan a quarter around prerequisites, Core requirements, class times and professor ratings; keep a backup schedule; see his advisor when unsure.
- Challenges: finding a set of classes that meets the requirements and his preferences takes a long time; backup schedules are extra work; he juggles several sources; he balances many things at once.
- He trusts Workday and his advisor to tell him he'll graduate on time.

### Interview 2: a Computer Science and Mathematics student

Interviewers: Darren Hu and William Tran-Nguyen.

Questions:

1. What's your name, major, and year?
2. Have you ever changed your major?
3. Can you tell us how you figured out what classes to take?
4. How do you keep track of what classes to take next?
5. Is there anything challenging about the method you're using now?
6. Can you walk me through the last time you planned out a schedule for fall, winter or spring?
7. Did anything unexpected ever happen, like a full class or a schedule conflict?
8. If yes, what did you do?
9. What has been the most frustrating part about planning a schedule?
10. Have you dropped a class?
11. If yes, how did that affect your schedule for the quarter?
12. What is the longest step in planning out what classes you need?
13. Do you plan classes for the short term or long term?
14. Are you minoring in anything?
15. If yes, how does that affect how you plan classes?
16. Do you have an academic advisor? Tell me about the last time you talked to them about your course plan.
17. How does your advisor affect how you plan your classes?

Follow-up questions: You said your Google Sheet looks messy; what makes it messy? You said something unexpected made you stop planning all four years; what happened? How does your Japanese minor affect which classes you take and when?

Notes (taken together by both interviewers):

- A junior in Computer Science and Mathematics, minoring in Japanese, in the Software emphasis. He has never changed his major.
- He uses Workday to see his graduation requirements, plus the emphasis's extra ones. In his first two years he followed the department's sample schedule, but couldn't follow it exactly and adapted it.
- He tracks classes in a Google Sheet listing his graduation requirements, and checks them off as he completes them.
- It isn't hard, but it feels primitive: when he doesn't get a class, he has to go back and adjust the sheet by hand, and it looks a little messy.
- A few classes filled up before he could enroll; he had backup classes ready.
- He has never dropped a class.
- The longest part is finding classes at the times he needs, since some are only offered at certain times.
- He planned all four years at first, but when something unexpected happened he gave that up and now plans quarter by quarter.

Processed findings:

- He abandoned his long-term plan, so the app must make updating a plan quick.
- He tracks requirements and prerequisites in Workday and a Google Sheet, so the app should check requirements off from his plan automatically.
- Classes he wanted were full two or three times, so being able to keep alternatives matters.
- His minor is a separate set of requirements he tracks alongside his major.

### What the interviews changed

Both students plan across four years but redo the plan quarter by quarter when something changes, and both check requirements by hand against Workday. That shaped our core features: requirements check themselves off from the plan, plans are quick to change and copy for "what if" alternatives, and prerequisite warnings replace tracing chains by hand. Class times, professor ratings, conflicts and backup schedules came up too, but they need each quarter's schedule, which we don't have, so they are listed under "Later" in [REQUIREMENTS.md](REQUIREMENTS.md).
