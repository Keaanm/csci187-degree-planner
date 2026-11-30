# User Requirements

CSCI 187 Group 6: Darren Hu, Keaan Mirchandani, William Tran-Nguyen

## MVP requirements

Each requirement names the specification in [SPECIFICATIONS.md](SPECIFICATIONS.md) that says exactly how it works.

The user should be able to:

### Tracking progress
1. Record which courses they have completed (spec 6)
2. See which degree requirements they have completed and which remain (spec 5)
3. See how many units they have completed and how many remain (spec 7)

### Finding courses
1. Look up individual courses (spec 8)
2. See course descriptions and prerequisites (spec 9)
3. See which requirements the course satisfies (spec 9)

### Building a 4-year plan
1. Add courses to a quarter in their 4-year plan (specs 1 and 2)
2. See which remaining requirements their planned courses satisfy (spec 5)
3. Be warned when a course is placed before its prerequisites (spec 3)
4. Save their 4-year plan so it is still there when they come back (spec 4)

## Final project requirements

The user should also be able to:

### Accounts (built)
1. Sign up with their email, a password and the quarter they started at SCU (spec 10)
2. Log in and out, and see only their own plans (spec 10)

### Planning
1. Keep several named plans, and copy one to try a "what if" plan (built, spec 11)
2. Choose their CS emphasis, and see the requirements for that emphasis and the University Core (built, specs 5 and 12)
3. Have courses in quarters that have ended count as completed, after confirming which ones they passed (built, spec 14)
4. Mark a course as failed and retake it in a later quarter (built, specs 6 and 13)
5. Add University Core, elective, AP/transfer and study abroad units, including credit that stands in for a course (built, spec 15)
6. See when their plan finishes and when they have met every requirement (built, spec 16)
7. See a course's chain of prerequisites as a graph (built, spec 9)
8. Share a read-only link to a plan with their advisor (built, spec 17)

## Later (not in the final project)

We left these out to keep the scope right for three people (Henry left the group after the proposal):

- The CS minor, other majors, and courses that count toward more than one requirement
- Advisor accounts, and advisor features beyond a share link (an advisor's list of students, recommendations)
- Each quarter's schedule: which quarters a course is usually offered, upcoming quarter search, time filters, conflict warnings, comparing schedules, backup and alternative classes, and replanning when a course becomes unavailable
- Professor ratings
- Starting from the department's sample plan
- Choosing which study abroad program to take
- PDF export
