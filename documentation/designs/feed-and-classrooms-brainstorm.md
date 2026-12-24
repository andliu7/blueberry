# Feed and classrooms: brainstorm and decision memo

| | |
|---|---|
| State | Brainstorm only. Nothing here is built. No code, SQL or migration changed |
| Written | 21 Dec 2026 (gauntlet dec21, piece brainstorm). Revised 22 Dec after review round 1 |
| Reads with | `documentation/FEED-OPTIONS.md` (24 Oct), `documentation/designs/classrooms.md`, `classrooms.review.md`, `classrooms.draft.sql` (17 Dec) |
| What it adds | Outside research on six products, feed options tied to classes, a recommended answer for each of the 16 open classroom questions, and a first slice smaller than the design's Phase 0 plus Phase 1 |
| How to use it | Section 0 is the tick sheet. Sections 1 to 5 are the evidence behind each line |

How sure each fact is: **[official]** means the company's own page said it. **[secondhand]** means
a school guide, review or news site said it. **[not found]** means the search did not answer it,
so it is not claimed. Three help centers (Khan Academy, Duolingo for Schools, Quizlet) refuse
automated page fetches, so their facts come from search summaries of the official pages linked.
Prices change; check the linked page before quoting one.

HCI citations use the handbook key from `reports/hci-eval-dec15/methods-from-notes.md`
(N06 p12 means Notes06, page 12).

---

## 0. Tick sheet (15 minutes)

Tick a box to accept the recommendation. Cross it and write a word to change it. "Keeps" means the
default already in `classrooms.md` section 14 stands. "Changes" means this memo recommends
something different from that default. The number in brackets is the section with the evidence.

### Feed

- [- means yes nothing means no, i vote yes for this] **F-1. The Feed becomes "due first".** Top card is class work due, then your own week
  (FEED-OPTIONS Direction A). With no class, the Feed is Direction A alone. (2.2)
- [-] **F-2. Teacher posts ship before any chat.** A teacher writes short notes to the class.
  Students read them. No replies in the first version. Built second, after the first slice. (2.3)
- [-] **F-3. Classmates' progress is counts only.** "31 classmates cleared SN2", never a name, and
  hidden under 5 people. No named classmate activity and no class leaderboard. (2.4)
- [ohh perhaps students can create group chats kinda like slack idk if I will mmake it so teachers can edit or not yet. my understanding though is that people can friend toher students or just people they know without even being in their class so they can discuss things. they can friend request like other people's posts (only if they want to post an accomplishment, not jsut every lesson completed. )] **F-4. Lab mates (opt-in friends, Direction C) stays parked** until two real classes have
  finished a term. (2.5)

### Classes, the 16 open questions

- [ yes for now but keep this in mind because idk. if there are teachers at another school using this they should have to pay for it I think. idk thoguh. ] **Q1a. Who pays.** Students, as today. Creating and running a class is free for teachers
  during the pilot. Keeps. (4)
- [ what dio you mean by worth having.  uhhhhh I have no clue what this means. so if students don't pay they can have a 14 day grace period to get that money? sure. however I'm thinking instead that a teacher pays, they can decide how to charge their students maybe, but it's cheaper as a package to have a classroom (there would be a minimum amount of people so a group of studnets cant just make one and be good. maybe count in 5s, the more students in a classroom the less per student but there is a limit to how much it goes down bc we need to make money. )] **Q1b. Grace period, decided later.** A 14-day window where assigned work is open to every
  class member is worth having, but it is billing work and belongs to the Stripe design. Ticking
  this approves nothing to build now. *Until it exists:* pilot teachers assign free items, and the
  owner grants access by hand if a pilot class needs a Pro item. (4)
- [-] **Q2. Who may create a class.** Staff, tutors and a hand-kept teacher list. Keeps. (4)
- [i think you need to do more research on how to decide prices for these ideas i have. ] **Q3. Teacher plan price and name.** Decide after two pilot classes finish a term. Keeps. (4)
- [hm okay maybe the professor can have more say on the type of questions - whether they get unlimited tries or not. I've seen teachers on pearson textbook homeworks who allow only 5 attempts and that's pretty good usually. idk though. I do like pearson homework thoush] **Q4. Retries.** One answer on every quiz question. Assigned practice keeps unlimited tries
  and reports "first try" as its own mark. Keeps. Know that Achieve and Aktiv both sell "several
  tries, a small penalty each", so a professor coming from them will ask for it. (3, 4)
- [not sure what this means.] **Q5. Teacher sees work outside the class.** No. Keeps. (4)
- [sure yeah idk about the legal requirements but learning should not be charged crazy money for - If there si a child prodigy perhaps they should be allowed to decide to buy or not ] **Q6. Minimum age.** 13 and over, said at sign-up and at join. No class for under-13s.
  Keeps. Needs a lawyer's read before any high-school class gets student posting. (1.8, 4)
- [eh it would just be a toggle for the teacher before it starts. whether they want students to post. I feel like default don't allow the students to post] **Q7. Chat default.** *Changes.* A new class starts as "Only teachers can post". The teacher
  can open it to students later. (Was: on for staff and tutor classes.) (2.6, 4)
- [-] **Q8. Model moderation for chat.** No. Keeps. (4)
- [like deleting chat messages after not being used. but warn the user. they can choose tosave in settings ] **Q9. Chat retention.** 365 days, 90 after archive. Keeps. (4)
- [-] **Q10. "Left the quiz screen N times" count.** No. Keeps. (3, 4)
- [perhaps wait yeah universities may prefer to have an email think about pearson - when I use it it requires email to login I beileve. ] **Q11. Email in the roster.** Name only. Keeps. The grades CSV carries names for matching.
  (1.0 name rows, 4)
- [sure. like TAs to professors. professors are the top if they are and then they can have several TAs to help with grading and ig we need to do some research on how that would be allocated - usually for graded assignments TAs get a certain page or part allocated to them and then they grade that specific part for many students. ik it's hard to connect api to elms canvas but idk if we can make it easier on the TAs without compromising things like privacy and security we should look into it. ] **Q12. Co-teachers.** The owner may promote any member, logged, with the real-name warning.
  Keeps. Not in the first slice. (4)
- [sure. but only show to the teacher. and pro can decide to change thier name color maybe. idk ] **Q13. Count of students without Pro.** Not shown. Keeps. (4)
- [sure. for a class that lasts a sem - like half a year, even after their exam they should still get a grace period of premium or pro for a few weeks to a month. extensions are at a discount. make sure we have decent profit margins though. and mark how we could lose money. ] **Q14. Owner deletes account with active classes.** Refuse until transferred or archived.
  Keeps. Not in the first slice. (4)
- [i think? not sure what this means. ] **Q15. Train-tab clear completes a reaction assignment.** No. Keeps. (4)
- [idk what phase 1 means. what is an assignable set? sets of lessons from a teacher? oh yeah sure if a student is enrolled in a class they should be able to just clikc on the exact assignments assigned to them. ] **Q16. Phase 1 assignable set.** Lessons, units and the sandbox mechanisms that exist.
  Keeps. The first slice offers lessons and mechanisms only; units follow. (4, 5)

### New questions this research raised

- [yeah. show it, encourage them to do it. students should still be able to do late work without being given the answers but the teachers will decide to allocate penalties to the student as they wish. for speciific students who maybe switched in late perhaps they should allow them grace to get full points but for a student just not doing it they should not just get points back. ] **N1. Late joiners: one choice left.** The design already marks old work "joined late",
  never "missing" (`classrooms.md` 5.4). Still open: show that work as optional (the design) or
  hide it (Duolingo). Recommended: show it, optional, labeled "Assigned before you joined". (3)
- [what is a roster inport - are you saying we canimport the students from a group database. sure??? but idk what this means] **N2. Roster import (Google Classroom, Clever).** Do not build. Code and link only. (1.7)
- [is LMS elms? i forget what that means. what is lta? ] **N3. LMS (Canvas) link.** Grades CSV export first. LTI only when a professor's school asks
  for it and will install it. (1.6)
- [-] **N4. First slice.** Build the slice in section 5: create, join, assign a lesson or a
  mechanism with a due date, done counts, due card in the Feed. About half of what Phase 0 plus
  Phase 1 would ship (14 and a half of 27 items), plus the one Feed card. (5)
- [- let me know the progress on this one - I gotta ask him if he's on it. if he's not I might handle it here bc I want to see it and I have a vision for it. we shoulid build out what I said so though. and save these as prefernces but let me knw inputs or counterarguments too. ] **N5. Who builds the Feed part.** Ryan owns the feed bar (team split, 4 Dec). Hand him
  section 2 and the slice's due card, or say Claude builds it. (5.5)
- [yes, make sure to use colors and stuff to keep readability and clarity and organization. keep it modern and the site consistent. ] **N6. What the Grades tab reports.** Done or not done, on time or late, and the share who got
  it right on the first try. No mastery levels. (1.9)
- [tell me about these ferpa requiremtns. maybe we can implement that too. ] **N7. Course-grade use (FERPA).** In the pilot, Blueberry work counts as practice or a small
  completion credit. Blueberry does not call itself "FERPA compliant". A lawyer reads this with Q6
  before a school is asked to require it. (1.8)

## 0.5 Andrew's answers, 24 Dec (read from his notes in section 0)

**Accepted as written:**
- F-1: the Feed shows what is due first.
- F-2: teacher posts come before any chat.
- F-3: classmates' progress is shown as counts only.
- Q2 (who creates a class), Q8 (no model moderation), Q10 (no screen-leave count).
- N4: build the first slice.

**Changed or added by Andrew:**
- **F-4, friends and groups (new direction, still parked until designed).** Students can friend anyone, not only classmates. They can make Slack-like group chats to discuss work. Posts are opt-in accomplishments, never every lesson cleared. Friends can like posts. Whether teachers can moderate student groups is undecided.
- **Q1a / Q1b / Q3, who pays.**
  - Students pay for now.
  - Teachers at other schools should probably pay. His preferred model: a teacher buys a classroom package and decides how to charge students. Seats are sold in blocks of 5 with a minimum class size, so a few students can't make a cheap class among themselves. The price per student falls as classes grow, down to a floor.
  - Needs pricing research before deciding: margins, and the ways we could lose money.
  - The 14-day grace period is fine.
- **Q4, retries.** The professor decides, per assignment: one try, a set number (Pearson-style, often 5) or unlimited. Default: one try on quizzes, unlimited on practice.
- **Q6, age.** 13 and over stands. Learning should not cost a lot. A younger student could be allowed with a guardian's decision; this needs a lawyer.
- **Q7, chat default.** It is a toggle the teacher sets before the class starts. The default is that students cannot post.
- **Q9, retention.** Unused chat messages are deleted after a period, with a warning first. Students can choose to keep theirs in Settings.
- **Q11, email.** Universities may want email login and an email roster, like Pearson. Revisit; the default is still name only.
- **Q12, co-teachers.**
  - A professor is at the top, with several TAs under them.
  - Research how grading is split: usually a TA grades one question or page across many students.
  - Look at making TA work easier with Canvas/ELMS without hurting privacy or security.
- **Q13, Pro count.** Shown to the teacher only. A later idea: Pro students may pick a name color.
- **Q14, after the term.** Students keep Pro for a few weeks to a month after a semester class ends, and extensions are discounted. Keep the margins healthy and list the ways we could lose money.
- **Q16.** A student enrolled in a class taps straight into each assignment.
- **N1, late joiners.** Show work assigned before they joined and encourage them to do it. Late work never reveals answers. The teacher sets late penalties. Students who switched in late can be given full credit; students who simply skipped do not get points back.
- **N5, who builds the Feed.** Andrew will ask Ryan. If Ryan isn't on it, Andrew may build it himself here, to his vision.
- **N6, Grades tab.** Use color and clear organization; keep it modern and consistent with the site.
- **N7, FERPA.** He wants it explained, and implemented if we can.

**Answered in plain words (he asked what these mean):**
- **Q5:** can a teacher see a student's work outside the class, for example their solo lessons? Recommended: no.
- **Q15:** if a student clears a reaction in the Sandbox on their own, does that count for an assigned reaction? Recommended: no, only work done from the assignment counts.
- **Phase 1:** the first build phase in `classrooms.md`. An "assignable set" is what a teacher can assign: lessons, units and Sandbox mechanisms.
- **N2, roster import:** pulling a class list from Google Classroom or Clever instead of students typing a join code. Not built.
- **N3, LMS and LTI:** an LMS is the school's course site; ELMS at UMD is Canvas. LTI is the standard plug-in that lets Canvas open Blueberry and receive grades. Start with a grades CSV export; build LTI only when a school asks.
- **FERPA:** a US law that protects student education records at schools that take federal money. A school can share records with a vendor like Blueberry only as a "school official" under a written agreement. We may use the records only for the school's purpose and must protect them and delete them on request. What we can build:
  - a data-processing agreement template;
  - name and email only shown to the class's own teachers;
  - export and delete on request;
  - no advertising use.

  We should not claim "FERPA compliant" until a lawyer reviews it.

---

## 1. What each company does

### 1.0 Side by side

Canvas is in the table as a place classes live. Its LTI plumbing is section 1.6.

| | Khan Academy | Duolingo for Schools | Quizlet | Macmillan Achieve | Google Classroom | Canvas |
|---|---|---|---|---|---|---|
| How a student joins | Class code or join link; teacher-made accounts; Google Classroom import; district roster | Six-letter code or link | Join link; invite by email or username | Course ID, or launch from the school's LMS | Class code, invite link or email invite | Enrolled by the school; a teacher can switch on a secret URL or join code if the school allows it |
| Roster import | Google Classroom (adds, never removes); Clever or ClassLink for districts | Google Classroom import takes names and emails only | [not found] | Through the LMS | It is the roster others import from | The school's records fill it |
| A student under several teachers | Yes, "any number of coaches" | [not found] | Yes, many classes | Yes, one enrollment per course | Yes | Yes, one enrollment per course; a course can hold teachers and TAs [secondhand] |
| Assignments with due dates | Yes | Yes, late work shows "missed" | Yes, a set and a study mode with a start and an end date | Yes, synced to the LMS gradebook | Yes | Yes |
| Completion detected without "turn in" | Yes | Yes | Yes, progress tracked per student | Yes | No, the student clicks Turn in | No, the student submits |
| Reports | Six reports; started, completed, on time; mastery level per skill | Dashboard: points earned, time spent, latest assignment | Class Progress (paid): study activity and best scores | Reports tab, per-student gradebook by unit or week | Turned in, assigned, graded counts; grades grid | Gradebook; optional Learning Mastery Gradebook by outcome |
| Student-to-student contact | No class chat found. Public question threads under lessons, closed to under-13 accounts | No class chat found. Optional class leaderboard; outside discussion is a teacher switch | No messaging found. Study Groups of up to 8 share progress | [not found] in the product; the LMS around it has discussions | Class stream, three permission levels, mute | Discussions; students may start topics unless the teacher turns it off [secondhand for the default] |
| Name privacy: what the teacher sees | The linked student's learning activity; teachers can make accounts with usernames. Email shown or not: [not found] | Name or the alias the teacher typed; accounts need no email [secondhand for aliases] | Usernames in Class Progress | [not found]; with an LMS launch the school's identity is passed | Name, photo and email | Full name, email and latest activity |
| Name privacy: what classmates see | [not found] | [not found], including what the leaderboard shows | [not found] | [not found] | Name and photo, and they can find your email | Names on the People page; email only if the school grants that permission |
| Price to the teacher | Free | Free | Free classes; about 36 USD a year for progress [secondhand]; one free year for verified teachers | Free | Free | Free account for one teacher; schools pay for the full product |
| Price to the student | Free | Free | Free; Learn and Test are free on class sets | 45 to 135 USD a term | Free | Free |

Every cell is [official] unless tagged. Sources are in the product sections below.

### 1.1 Khan Academy

- **Joining.** Students join with the class code or the class join link, at `khanacademy.org/join`
  or from their account settings. Teachers can also create student accounts from the Roster tab
  and download the passwords. [official]
  [Roster setup](https://support.khanacademy.org/hc/en-us/sections/18377377883149-Setting-up-your-classes-and-student-roster),
  [student login guide](https://support.khanacademy.org/hc/en-us/articles/360031102971),
  [getting students started](https://support.khanacademy.org/hc/en-us/articles/360031055631-How-do-my-students-get-started-on-Khan-Academy)
- **Google Classroom import.** The teacher imports a roster. A sync "will never delete students"
  from the Khan class, it only adds, and it never changes the Google roster. An optional switch
  keeps adding new Google students. Imported students sign in with Google and need no code.
  [official]
  [Import a Google Classroom roster](https://support.khanacademy.org/hc/en-us/articles/360030760852-How-do-I-import-my-Google-Classroom-roster-to-Khan-Academy)
- **District rosters.** With Khan Academy Districts the school's records are the only source. The
  teacher does nothing in Khan to add a student, and data flows one way from Clever. A
  district-synced class cannot also use the Google import. [official]
  [District-synced classes](https://support.khanacademy.org/hc/bg/articles/39673686410893)
- **Several teachers.** "A user can have any number of coaches." Outside the district product
  there is no shared class: each teacher sees only the assignments they made, but every teacher
  can see the student's overall progress and activity. District classes allow one primary teacher
  and up to nine co-teachers, set in the school's records. [official]
  [Multiple coaches](https://support.khanacademy.org/hc/en-us/articles/203610350-Can-a-user-have-multiple-coaches-Is-there-a-way-to-add-a-co-teacher),
  [co-teaching guide](https://support.khanacademy.org/hc/en-us/articles/7688634914189-Guide-to-Co-teaching-for-Khan-Academy-Districts-Teachers)
- **Assignments and reports.** The current platform has an Assignments Overview page and six
  teacher reports. The Assignments report shows who started, who finished and whether it was on
  time. The older platform let a teacher download scores as CSV. Mastery reports are in 1.9.
  [official]
  [Reports on the current platform](https://support.khanacademy.org/hc/en-us/articles/38554738905997-What-teacher-reports-are-available-on-Khan-Academy-Reimagined),
  [reports on the older platform](https://support.khanacademy.org/hc/en-us/articles/360031129891-How-do-I-view-my-students-performance-and-progress)
- **Student contact.** No class chat or classmate list turned up in the class tools. Khan does
  have public question-and-answer threads under its lessons, and an under-13 account cannot post
  in them or receive email. [official for the under-13 rule; the absence of a class chat is
  "not found", so it is not claimed as a rule]
  [Child account restrictions](https://support.khanacademy.org/hc/en-us/articles/29415446635021)
- **Names.** A linked teacher can view the student's learning activity. Teacher-made accounts use
  a username. What classmates can see of each other was not found. [official for the first two]
  [Common Sense privacy report](https://privacy.commonsense.org/privacy-report/khan-academy)
- **Price.** The library and platform "will always remain 100% free". Khanmigo for Teachers is
  free, paid for by Microsoft. Students get Khanmigo only through a school or district deal.
  District prices were not found. [official]
  [Khanmigo free for teachers](https://blog.khanacademy.org/empowering-teachers-with-ai-tools-now-free-forever/)

### 1.2 Duolingo for Schools

- **Joining.** A six-letter class code typed at `duolingo.com/classroom` or in account Settings.
  A classroom link also works. Teachers can add students themselves or let them join. A Google
  Classroom import brings in names and email addresses only, and a teacher can make student
  accounts with no email. [official for the code and the import, secondhand for the link]
  [Adding students](https://duolingoschools.zendesk.com/hc/en-us/articles/6845646493965),
  [launch post](https://blog.duolingo.com/introducing-duolingo-for-schools-the-ultimate-partner-for-language-teachers)
- **Due dates.** The teacher picks a due date. Unfinished work shows as "missed". A student who
  joins after a due date cannot see that assignment. [official]
  [How late assignments work](https://duolingoschools.zendesk.com/hc/en-us/articles/6893917651469-How-do-late-assignments-work)
- **Privacy switches.** Teachers get a small set of switches per classroom. One decides whether
  students may join discussions with people outside the class. Mature words are hidden by default.
  Students in a classroom see no ads. [official, from an older teacher guide; the current list may
  differ] [Teacher guide PDF](https://schools-cdn.duolingo.com/documents/214566024b2e7c04285dd733ab8eab2d.pdf),
  [Common Sense privacy evaluation](https://privacy.commonsense.org/evaluation/duolingo)
- **Student contact.** No class chat was found. A teacher can turn on a leaderboard inside the
  class. What name it shows for each student was not found. [official for the leaderboard, same
  teacher guide]
- **Names.** One school district's privacy review says teachers can create student accounts under
  aliases and students can change their display name. [secondhand]
  [District privacy review](https://www.sd68.bc.ca/wp-content/uploads/Duolingo-PPIA.pdf)
- **Price.** Free.
- **It is closing.** Reports from April 2026 onward say Duolingo for Schools ends on 31 July 2027,
  that no new classrooms can be made, and that Duolingo gave "focus on the core learning
  experience" as the reason. [secondhand; Duolingo's own notice could not be opened]
  [Report](https://piunikaweb.com/2026/04/24/duolingo-for-schools-is-being-discontinued-after-july-2027/)

  This matters more than any single feature. A large consumer learning company decided a free
  teacher dashboard was not worth keeping. A teacher product that earns nothing and serves a
  second audience is easy to start and hard to keep.

### 1.3 Quizlet

- **Joining.** A teacher opens the class, picks Add members and types emails or usernames; invites
  stay pending until accepted. [official] A join link on the Members page lets anyone with the
  link in. [secondhand] Owners and admins can let students add sets and members. [official]
  [Classes help](https://help.quizlet.com/hc/en-us/sections/360004018792-Classes),
  [managing classes](https://help.quizlet.com/hc/articles/360031160932-Guide-Managing-classes)
- **Assignments.** Quizlet has them. The teacher picks a set, picks the study mode students must
  finish, and sets a start and an end date. Students get a link and a passcode, or a QR code.
  Active and expired assignments sit under Activities, with progress per student and for the
  class. What a student sees after the end date was not found. [official]
  [Using Assignments](https://help.quizlet.com/hc/articles/39836814088845-Using-Assignments)
- **Reports.** Class Progress shows students' study activity and best scores on the class sets,
  listed by username, and needs the paid teacher plan. [official]
  [Creating a class](https://help.quizlet.com/hc/articles/360030513392)
- **Price.** Classes are free up to a limit (one guide says 8). Quizlet Plus for teachers is about
  35.99 USD a year after a 30-day trial. [secondhand; sources disagree on the monthly figure]
  [Zemith](https://www.zemith.com/learn/quizlet-pricing), [Brighterly](https://brighterly.com/blog/quizlet-cost)
- **Free year for teachers.** A teacher who verifies with a school-issued email gets one free year
  of the teacher plan. Most are verified at once. [official] One guide says a United States
  version of the offer had a sign-up deadline of 31 January 2026; whether it is open today was not
  confirmed. [secondhand]
  [Free Quizlet Plus for verified teachers](https://help.quizlet.com/hc/en-au/articles/42790125124109-Free-Quizlet-Plus-for-verified-teachers)
- **Class members study free.** Students get unlimited, ad-free Learn and Test when they are
  logged in, are in a class the teacher made, and study sets the teacher added from the class
  page. It does not upgrade the rest of the student's account. [official]
  [Free student access to Learn and Test modes](https://help.quizlet.com/hc/en-au/articles/34270983035149-Free-student-access-to-Learn-and-Test-modes)
- **Student contact.** No class chat or messaging was found. Study Groups, added in 2025, let up
  to 8 students join by invite link, see who is studying the same public set and track the group's
  progress. "Study with friends" shares a set by link; the talking happens in whatever app the
  link was sent through. [official]
  [Study Groups](https://help.quizlet.com/hc/articles/39890856206733),
  [Study with friends](https://help.quizlet.com/hc/en-au/articles/48158602540685-Using-Study-with-friends)

### 1.4 Macmillan Achieve (Sapling's successor) and Aktiv Chemistry

These two are the closest to Blueberry's market: college chemistry homework that a professor
requires.

- **Joining.** The student signs in, picks "Enroll in a new course" and types the course ID from
  the instructor. Where the school has linked Achieve to Canvas, the student launches it from the
  Canvas course and the accounts are tied together. [official and school guides]
  [Course registration](https://sites.google.com/macmillan.com/achievegetstarted/course-registration),
  [Canvas student guide](https://spu.atlassian.net/wiki/spaces/ETMH/pages/116981819/Macmillian+Learning+Register+via+Canvas+-+Student+Guide)
- **Grades.** Achieve grades sync to the Canvas gradebook. The Reports tab gathers results across
  assignments, and the per-student gradebook can be viewed by unit, category or week. [official
  and school guides]
  [UCLA guide](https://dts.ucla.edu/initiatives/bruin-learn-center-excellence/academic-tech-tools/macmillan-learning-achieve),
  [what's new](https://www.macmillanlearning.com/digital/achieve/whats-new)
- **Price, paid by the student.** Achieve for Organic Chemistry, one term, with the e-book and
  iClicker Student: 134.99 USD (read on 22 Dec). Achieve Essentials for McMurry's Organic
  Chemistry, one term, homework only: 45.00 USD. [official]
  [Achieve for Organic Chemistry](https://store.macmillanlearning.com/us/product/Achieve-for-Organic-Chemistry-1-Term-Online/p/1319392040),
  [Achieve Essentials, McMurry](https://store.macmillanlearning.com/us/product/Achieve-Essentials-for-McMurry-Organic-Chemistry-A-Tenth-Edition-1-Term-Access/p/1319568629)
- **Grace period.** The store page says "A grace period may be available for this course".
  [official] School guides put it at two weeks, and one notes it applies to courses of six weeks
  or more. [secondhand]
  [Grace period FAQ](https://augustatech.libanswers.com/faq/375214)
- **Tries per question.** The instructor picks a ready-made grading policy or writes one. One
  ready-made policy, Unpenalized, gives unlimited tries with no deduction. A chemistry professor
  quoted by Macmillan allows several tries and has Achieve take 5 percent off per try. Another
  instructor example gives one try on a quiz and three on homework. Default numbers were not
  found. [official, from Macmillan's own blog, read through search summaries because the pages
  load empty to a fetch]
  [Grading policies in Achieve](https://community.macmillanlearning.com/t5/macmillan-learning-digital-blog/big-decisions-in-achieve-finding-the-grading-policies-that-work/m-p/15538),
  [Tips to prevent cheating on homework](https://community.macmillanlearning.com/t5/macmillan-learning-digital-blog/tips-to-prevent-cheating-on-homework-in-achieve/m-p/14427)
- **Secure testing.** Achieve includes Respondus LockDown Browser at no extra cost: the student is
  held in a full-screen view until they submit. Its exam builder draws a different random exam for
  each student from question pools, and the instructor can hide quiz questions and answers until
  after the due date. [official]
  [Securing assessments with Achieve and Respondus](https://www.macmillanlearning.com/ed/UK/blog/beyond-ai-detection)
- **Aktiv Chemistry.** 45 USD per term and a 14-day grace period from the start of classes for
  every student. [official] A drawing tool for organic structures, and Canvas integration at the
  schools that list it. [school listings] Its grading settings include "variable attempts per
  problem" and "penalties for incorrect attempts". Its quizzes and exams offer optional
  proctoring through Proctorio, which "locks down student browsers" and watches the webcam and
  microphone, plus question pools, shuffled order, and extra time or a different start time for
  one student. [official]
  [Aktiv affordability](https://aktiv.com/?p=3260), [Aktiv FAQ](https://aktiv.com/?p=29644),
  [Aktiv quizzes and exams](https://aktiv.com/platform/exams/),
  [University of Minnesota listing](https://it.umn.edu/node/156801)
- **Student contact and names.** Nothing found inside either product. Both sit inside an LMS
  course that has its own discussions and roster. [not found]

### 1.5 Google Classroom

- **Joining.** Every class has an invite link and a class code, both on by default. The teacher
  can reset them or turn them off so nobody new can join. Students can also join from an email
  invite. [official]
  [Invite students](https://support.google.com/edu/classroom/answer/6020282),
  [join with a code](https://support.google.com/edu/classroom/answer/15605102)
- **Stream permissions.** Three levels: students can post and comment, students can only comment,
  only teachers can post or comment. Google's own training material warns that "students can post
  and comment" is the default and tells teachers to change it if they do not want that. [official]
  [Set stream permissions](https://support.google.com/edu/classroom/answer/6099424)
- **Mute.** A teacher can mute one student from the People page or from a post. The student gets
  no notice and can still send the teacher private comments. Students can delete their own posts
  but not edit them. [official, same page]
- **Names.** "Teachers in your classes can find your name, photo, and email address." Classmates
  see each other's names and photos, and "other students in your classes can find your email
  address in Classroom and other Google services". [official, read on 22 Dec]
  [Your personal information in Classroom by role](https://support.google.com/edu/classroom/answer/6386395)
- **Completion.** The student clicks Turn in (see `classrooms.md` section 2).
- **Price.** Classroom is part of Google Workspace for Education Fundamentals, which Google offers
  "at no cost" to qualifying schools and colleges. Paid editions add features. [official]
  [Education Fundamentals](https://edu.google.com/intl/en_ie/products/workspace-for-education/education-fundamentals/)

### 1.6 Canvas, and LTI 1.3

**Canvas as a place classes live.**

- **Joining.** The school normally enrolls students from its own records. If the school's account
  allows it, a teacher can tick "Let students self-enroll by sharing with them a secret URL or
  code" in Course Settings. [official]
  [Self-enrollment with a join code or secret URL](https://community.canvaslms.com/docs/DOC-1939)
- **Several teachers.** Roles are set per course: Teacher, TA, Designer, Observer. Whether a
  teacher may add a co-teacher or TA alone depends on the school. [secondhand, university guides]
  [UW-Madison roles](https://kb.wisc.edu/63420), [University of Minnesota roles](https://it.umn.edu/services-technologies/how-tos/canvas-role-types)
- **Quizzes.** One attempt by default. The teacher can allow more and keep the highest, latest or
  average score. A quiz can require an access code and can be limited to a range of IP addresses,
  such as a testing room. [official and school guides]
  [Quiz options](https://guides.instructure.com/m/4152/l/41475-what-options-can-i-set-in-a-quiz),
  [Quiz settings to maximize security](https://community.canvaslms.com/docs/DOC-3313)
- **Student contact.** Discussions. A course setting lets students start their own topics, and
  the teacher can turn it off. Community members say it is on by default. [official for the
  setting, secondhand for the default]
  [Allow students to create a discussion](https://community.canvaslms.com/docs/DOC-2791)
- **Names.** The teacher's People page shows full name, email and latest activity. Students see
  classmates' names there. Whether they see email depends on a permission the school sets.
  [official for the permission, school guides for the rest]
  [Student People page](https://community.canvaslms.com/docs/DOC-10675),
  [email permission](https://developerdocs.instructure.com/services/canvas/permissions/details/file.permissions_read_email_addresses)
- **Price.** Schools pay for Canvas. A single teacher can use a Free-for-Teacher account, which
  Instructure calls "always free". It allows outside tools in one course at a time and gives no
  admin access, so an LTI 1.3 key cannot be installed on it. [official]
  [Free-for-Teacher](https://www.instructure.com/canvas-free-for-teacher/orientation)

**LTI 1.3** is how Achieve and Aktiv appear inside a professor's Canvas course. It has three
services:

| Service | What it gives a tool like Blueberry |
|---|---|
| Deep Linking | The professor picks one piece of Blueberry content as a Canvas assignment |
| Assignment and Grade Services | Blueberry writes a score into a Canvas gradebook column |
| Names and Role Provisioning | Blueberry reads the course roster from Canvas |

Each school's Canvas admin has to add a developer key for the tool and switch on the services, and
the tool signs its messages with a published key pair. [official]
[Canvas LTI vocabulary](https://community.canvaslms.com/t5/Canvas-Resource-Documents/LTI-Vocabulary/ta-p/637146),
[Canvas tools intro](https://canvas.wisc.edu/doc/api/file.tools_intro.html),
[1EdTech implementation guide](https://standards.1edtech.org/lti/guides/implementation_guide/implementation-guide)

What this means for Blueberry: LTI is a per-school install that a school's IT office approves. A
tutor or a single professor cannot turn it on alone, and the free Canvas account cannot hold the
key. It is worth building when one named school asks and agrees to install it, and not before. A
grades CSV that a professor uploads to Canvas covers the need until then. The design has that
export (section 6.2); the first slice leaves it for the step after (5.3).

### 1.7 Roster import: Google Classroom and Clever

- **Google Classroom API.** Reading a roster needs the `classroom.rosters.readonly` scope. Google
  reviews apps that ask for sensitive or restricted scopes, says the review can take weeks, and
  requires a yearly outside security assessment when restricted data is stored on a server. School
  admins can also block third-party apps outright. Whether the roster scope is "sensitive" or
  "restricted" was not confirmed. [official]
  [Classroom auth scopes](https://developers.google.com/workspace/classroom/guides/auth),
  [restricted scope verification](https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification)
- **Clever.** Built for K-12 districts. The app maker pays for rostering: Secure Sync has a
  50-school minimum, yearly billing and a custom quote. [official]
  [Clever pricing](https://clever.com/pricing)

What this means for Blueberry: both serve K-12 schools with central IT. Blueberry's first classes
are a college section and a tutor's group, where a code on a slide does the job. Skip both (N2).

### 1.8 Age and privacy law (not legal advice)

- **COPPA.** The amended rule was published on 22 April 2025 and the compliance date was
  22 April 2026, so it is in force now. [official]
  [Federal Register](https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule)
- The FTC did **not** write its "a school may consent for the parent" guidance into the rule.
  [secondhand, law firm summary]
  [Loeb summary](https://www.loeb.com/en/insights/publications/2025/05/childrens-online-privacy-in-2025-the-amended-coppa-rule)
- **FERPA** (the United States student records law). A company counts as a "school official", and
  so may hold student records for a school, only when all four of these hold: it does a job the
  school would otherwise use staff for; it is "under the direct control" of the school for how the
  records are used and kept; it uses the data only for that purpose and does not pass it on; and
  it fits the criteria in the school's yearly FERPA notice. [official]
  [Who is a school official](https://studentprivacy.ed.gov/faq/who-school-official-under-ferpa)
- Privacy groups read "direct control" as: the school can tell the company to delete data, and
  the company cannot change its terms alone. [secondhand]
  [CDT on the school official exception](https://cdt.org/insights/commercial-companies-and-ferpas-school-official-exception-a-survey-of-privacy-policies/)

What this means for Blueberry, as our reading and not a lawyer's: a professor who tells a class
to use Blueberry, with no contract between Blueberry and the school, has not made Blueberry a
school official. The students signed up themselves, so the account data is theirs under
Blueberry's own privacy policy. The grades CSV becomes the school's record once the professor
keeps it. Two things follow. Blueberry should not print "FERPA compliant" anywhere, because
nothing has been agreed with a school. And a school that installs Blueberry through LTI (N3) will
ask for a contract with deletion on request, so that work travels with LTI, not with the pilot.
Privacy law outside the United States was not researched.

### 1.9 Mastery reports, and what Blueberry's Grades tab should show

| Product | What the teacher's report shows |
|---|---|
| Khan Academy | Each skill moves through Attempted, Familiar, Proficient and Mastered. The Skills report shows the level per student per skill. The class page shows a goal such as "3 of 22 skills to Proficient". A Mastery Progress file downloads as CSV. The older Course Mastery report was not carried to the current platform [official] |
| Duolingo for Schools | Points earned, time spent and each student's latest assignment. No mastery level [official, teacher guide] |
| Quizlet | Study activity and best score per set. No mastery level [official] |
| Achieve | Score per assignment, viewable by unit, category or week [official and school guides] |
| Google Classroom | Turned in or not, and the grade the teacher typed. No mastery level [official; screens 4 and 5 in 1.11] |
| Canvas | The optional Learning Mastery Gradebook: students down the side, course outcomes across the top, color by mastery level, CSV export. It only fills in if the teacher has tied each assignment to an outcome [official] |

Sources: [Khan mastery levels](https://support.khanacademy.org/hc/en-us/articles/5548760867853),
[Khan skill progress](https://support.khanacademy.org/hc/articles/47078681852045-Where-can-I-view-my-skill-progress-in-Khan-Academy-Reimagined),
[Canvas Learning Mastery Gradebook](https://community.canvaslms.com/docs/DOC-1908).

Only Khan computes mastery itself, and it can because every exercise is tagged to a skill and
students repeat skills over weeks. Canvas shows mastery only where a teacher did the tagging by
hand.

**Recommendation (N6).** The Grades tab reports three things per assignment: done or not done,
on time or late, and the share of students who got it right on the first try. No mastery levels.
Reasons: the journal already records the first-try fact (`flawless` on `node_cleared` and on
`reaction_pushed`), so nothing new is measured. A "Mastered" label would be Blueberry vouching for
a student on the strength of one clear, which it cannot back. And first-try rate is the number a
professor can act on the next morning: a mechanism that 30 percent got on the first try is the one
to go over in lecture. The first slice shows the done and late counts; the first-try share comes
with the grid in the step after.

### 1.10 Five patterns across all of them

1. **Code plus link is the standard.** Every product has it. Roster import is a second step that
   only the K-12 products built.
2. **A student space with posting was found only in the two LMSs, and both ship teacher
   controls.** Classroom has three permission levels and a mute. Canvas lets the teacher stop
   students from starting topics. In the learning apps no class chat was found: Quizlet has small
   invite-only study groups that share progress, Khan has public question threads closed to
   under-13s, Duolingo has an optional class leaderboard. For Achieve and Aktiv the answer was
   not found. That is an absence in what was read, not proof of a rule.
3. **A student can sit in many classes, and class data stays in its class.** Khan is the one
   exception on the second half: any coach sees the student's overall activity.
4. **Three pricing models.** Free to everyone (Khan, Duolingo, Classroom). Teacher pays for
   reports, with a free first year (Quizlet). Student pays per term with a two-week grace period
   (Achieve, Aktiv).
5. **The apps detect completion themselves.** Only the LMSs ask the student to submit.

One more, for the chemistry homework products only: **graded homework allows several tries with a
small penalty, and exams come with a lockdown option.** Sections 3 and 4 set Q4 and the
closed-book wish against that.

### 1.11 Reference screens

Seven screens from Mobbin, saved in
`C:/Users/zeusa/Downloads/Projects/grignard/reports/gauntlet-dec21/brainstorm/screens/`. Mobbin
holds Google Classroom flows and none for Khan's class tools, Duolingo for Schools, Quizlet
classes or Achieve, so those four have no screen here. No product was used hands-on, since that
needs a teacher account and a student account in each.

| File | Shows | What to take from it |
|---|---|---|
| `01-classroom-join-dialog.jpg` ([Mobbin](https://mobbin.com/screens/96f5b533-76eb-4902-92a2-178aa187ad1e)) | Join class: "You're currently signed in as", name and email, Switch account, then the code field and the code rules | The join preview in the design goes one step past this by showing the name the teacher will see |
| `02-classroom-stream-code-upcoming.jpg` ([Mobbin](https://mobbin.com/screens/f43bb1b8-a178-49bd-8f52-067cbeb9977d)) | Teacher's stream: class code card with a menu, an Upcoming card with the next due item, a teacher post with "Add comment" under it | Due work and the teacher's note share one column. F-1 and F-2 are the same layout inside Blueberry's Feed |
| `03-classroom-invite-link-and-emails.jpg` ([Mobbin](https://mobbin.com/screens/7a9201a7-52c5-48dd-8a93-bda10f6571b9)) | Invite students: the invite link with a copy button, and a list of people shown by email address | Email is on show throughout Classroom. Q11 keeps it out of Blueberry's roster |
| `04-classroom-grades-grid.jpg` ([Mobbin](https://mobbin.com/screens/f359ba63-ca2d-4f2a-ab77-e489afd44be5)) | Grades: students down the side, one assignment column, class average row | The grid the design copies. Nearly empty for a class with one assignment, which is why the slice starts with counts |
| `05-classroom-home-due-per-class.jpg` ([Mobbin](https://mobbin.com/screens/aa370228-dde6-4234-9c50-257d4ef13888)) | Home: one card per class, each listing "Due today" and "Due Friday" items | Classroom keeps due work split by class. F-1 merges it into one card with a class label per row |
| `06-schoolai-join-code-qr.jpg` ([Mobbin](https://mobbin.com/screens/e41f697d-e25c-45a6-b43e-fbeb6ac78ff1)) | SchoolAI (not one of the six): "Learners join at schoolai.com/join and use code", a large code, a QR code, Copy join link | A projector view of the code with a QR beside it. Quizlet assignments offer a QR too. Cheap to add after the slice |
| `07-schoolai-class-mastery.jpg` ([Mobbin](https://mobbin.com/screens/14950322-bbc7-4cea-90ed-66e9909b8468)) | SchoolAI (not one of the six): a class mastery dial, outcome dots per student, and a mood label on each student such as "Frustrated" | What N6 avoids. A label on a named student is a judgment the product has to defend |

---

## 2. Options for Blueberry's feed, tied to classes

### 2.1 Where the Feed is today

`FEED-OPTIONS.md` laid out three directions on 24 Oct: A, the lab notebook (your own week); B,
class pulse (anonymous counts plus staff posts); C, lab mates (opt-in friends with cheers). It
recommended A first. `src/game/tabs/feed/` now has a `weekModel.ts` beside the feed and activity
models, so part of A is in. That file predates the classrooms design, so it has no idea of a class
under a named teacher. This section adds that.

A student may be in more than one class (Orgo II lecture and a tutor's group). Every option below
keeps **one** Feed with a small class name on each item, not one Feed per class. Fewer places to
check means a faster choice (Hick-Hyman law, N06 p12).

### 2.2 Option F-1: due first (recommended)

```
+------------------------------------------+
|  DUE FOR CLASS                           |
|  Orgo II 0102   SN1 mechanism   Fri 5pm  |
|  Orgo II 0102   Unit 3          Mon      |
|  Lee tutoring   pKa drill       done     |
+------------------------------------------+
|  FROM DR. LEE              Tue 2:10pm    |
|  Quiz 3 covers Units 1 and 2.            |
+------------------------------------------+
|  YOUR WEEK                               |
|  4 lessons cleared   2 on the first try  |
+------------------------------------------+
```

- **What it is.** The top card lists assigned work, soonest first, at most three rows, each one a
  tap into the lesson, unit or mechanism. Done items show as done for the rest of the day and then
  drop off.
- **Why.** Unfinished tasks stay on a person's mind, and a short visible list lets them close
  each one (Zeigarnik effect, N09a p9). A status on every row tells the student at a glance
  whether the app has counted their work, which closes the gap between doing a thing and knowing
  it registered (gulf of evaluation, N02 p6). No "turn in" step, the same as Khan and Duolingo.
- **Data.** `my_class_todo()` from the classrooms design, Phase 1. No new table.
- **Tone.** Late work reads "Due Friday, still open" in the same color as the rest. No red, no
  countdown, no streak language. The class already supplies the pressure.
- **Overlap.** The design puts a "Due soon" strip on the Path tab (6.4), fed by the same call.
  The first slice builds only the Feed card, so there is one place to look; the Path strip
  follows if students ask where their work is (5.2, row 24).
- **In the sketch.** The middle card is a teacher post (F-2). It is built after the first slice.

### 2.3 Option F-2: teacher posts (recommended, with F-1)

- **What it is.** A teacher writes a short plain-text note to one class. Members see it in the
  Feed under the due card, with the teacher's name and the class name. No replies, no reactions,
  no pictures in the first version.
- **Why.** This is the "staff voice" gap in FEED-OPTIONS (item 4), now scoped to a class. It is
  also the safe first step toward the owner's class chat: the same table and screen later gain
  student replies when the teacher opens them (section 3, wish 2).
- **Why it should look different from the student's own activity.** A post from a person should
  stand out from machine-made lines, so it gets the only face and name on the screen (Von Restorff
  effect, N09a p6). Use it for teacher posts only, or it stops working.
- **Data.** One new table, `class_posts` (class, author, body, time). Teachers of the class
  insert; members read. It reuses the display-name word filter and the class RLS helpers. This is
  a new table, so by `DESIGN-FIRST.md` it needs a short spec section and a reviewer pass before
  it is built.
- **Risk.** Low. The only authors are people the owner already let create a class (Q2).
- **When.** Right after the first slice (5.7). It is kept out of the slice because it is the one
  part that needs a new table.

### 2.4 Option F-3: class pulse, counts only (recommended later, same rules as Direction B)

- **What it is.** "31 classmates cleared SN2 this week." "Hardest step this week: the hydride
  shift in E1, 42 percent right on the first try. Try it."
- **Rules.** Counts and rates only. Nothing shows for a group under 5. No names, no ranks.
- **Why counts and not names.** Named progress turns a study tool into a ranking, and the student
  at the bottom of a required class cannot leave. The owner's 17 Dec privacy rule already says
  classmates see display names only; counts go one step safer and need no opt-in.
- **Data.** A `security definer` function over `progress_events` limited to class members and
  assigned items. One function, no table.
- **What the market does.** Duolingo for Schools lets a teacher turn on a class leaderboard (1.2).
  That is a ranking by name, which this option avoids on purpose.
- **When.** After F-1 and F-2, and only for classes of 10 or more, so the floor of 5 has room.

### 2.5 Option F-4: named classmate activity and cheers (not recommended yet)

- **What it is.** FEED-OPTIONS Direction C inside a class: "Sam cleared SN2", one-tap cheer.
- **Why not yet.** It needs opt-in, blocking, reports and a rate limit before the first cheer.
  Nothing like it was found inside a class in the products read; the nearest is Quizlet's Study
  Groups, which are invite-only, capped at 8 and outside the class (1.3). Park it until two real
  classes have finished a term and someone asks for it.

### 2.6 Option F-5: class chat (the owner's wish; see section 3 for the staged path)

Risks and what answers each one:

| Risk | What the market does | What Blueberry would do |
|---|---|---|
| Insults, slurs, harassment | Classroom: mute one student, delete any post | Word filter on write, report button, three reports hide a post, teacher mute and delete (already in the design, section 9) |
| Sharing quiz answers | Achieve can hide quiz questions and answers until the due date. No product was found pausing a chat | Student posting pauses while a quiz in that class is open (already in the design, RLS check 31a) |
| Contact with minors | Duolingo: outside discussion is a teacher switch. Khan: under-13 accounts cannot post in discussions | 13 and over only, no direct messages, the teacher sees everything |
| Nobody is watching | Classroom: default is open, and Google's own training warns about it. Canvas: the teacher can stop students starting topics | Default closed: only teachers post until the teacher opens it (Q7) |
| It becomes the support desk | Not found | A fixed line under the box: "Your teacher and classmates read this. For help with the app, use Feedback." |
| Moderation cost | No per-message model found | Filter, reports and the teacher first. No model (Q8) |

A design that makes the unsafe state impossible beats one that warns about it (constraints and
poka-yoke, N02; N06 p17). "Closed until the teacher opens it" is a constraint. "Open with a
warning" is a sign on a door.

### 2.7 What the notes do not cover

The handbook has no concept for social comparison or peer pressure in ranked lists, so sections
2.4 and 2.5 argue from the privacy rule and from what the six products chose, not from a cited
effect.

---

## 3. The owner's 17 Dec wishes against the market

| Wish (17 Dec) | Who does it | What they do | For Blueberry |
|---|---|---|---|
| 1. Join code | All six | Code plus link. Classroom adds reset and "turn off". Duolingo's code is 6 letters. Quizlet assignments add a QR code | Keep the design: 7 characters, link, reset, turn off, and the join preview that shows the name the teacher will see. The preview goes past every product here. Offer the link first on phones, because tapping beats typing a code from a slide (recognition over recall, N10b p11); keep the code for the projector |
| 2. Class chat | Google Classroom (stream) and Canvas (discussions). Not found in the learning apps | Classroom: three levels, mute, default open with a warning. Canvas: teacher can stop students starting topics | Build it in three steps on one table. Step 1: teacher posts (F-2). Step 2: students reply under a teacher post, if the teacher switches it on. Step 3: students start posts. Each step ships only if the one before caused no trouble. Default is step 1 |
| 3. Assigned reactions, pKa, units with due dates | Khan, Duolingo, Quizlet, Achieve, Aktiv | Due date, done detected by the app, "missed" after the date | The design has this for lessons, units and reactions in Phase 1. Drawing a mechanism as assigned work is what Achieve and Aktiv also sell, so this is the wish a professor will compare most closely. Class pKa values are what none of them can assign; they wait for Phase 2 as designed |
| 4. Own quizzes | Quizlet (sets), Classroom (forms), Canvas (quizzes), Achieve and Aktiv (homework, exam builder) | Teacher writes or picks items, the product grades the simple kinds | Phase 2 as designed. Not in the first slice. A teacher can already get most of the value by assigning existing lessons |
| 5. Closed-book quizzes with chosen aids | Achieve, Aktiv, Canvas | Achieve: Respondus LockDown Browser included, a random exam per student from pools, answers hidden until the due date. Aktiv: optional Proctorio, which locks the browser and watches the webcam. Canvas: access code, IP range, time limit | See below the table |
| 6. Mechanisms right on the first try | Achieve, Aktiv, Canvas, each from the other side | Achieve: the instructor's choice, from unlimited free tries to a deduction per try (5 percent in one professor's course), and one try on a quiz. Aktiv: "variable attempts per problem" with "penalties for incorrect attempts". Canvas quizzes: one attempt unless the teacher allows more | See below the table |

**Wish 5, re-argued.** Closed book is not Blueberry's own idea. The two closest rivals both lock
the browser, and Aktiv watches the camera. A professor will compare Blueberry's closed-book quiz
to those, and Blueberry cannot match them: it runs in an ordinary browser tab and on a phone, and
cannot see a second device. What is Blueberry's own is the other half of the wish, the chosen
aids. None of the three lets a teacher say "the periodic table is allowed, the pKa table is not"
and then shows exactly that inside the quiz. So:

- Keep the wish, and keep the honest line from the design: Blueberry controls what Blueberry
  shows.
- Sell it as a low-stakes quiz, the kind a professor gives weekly. Tell professors plainly that
  for a proctored exam they should use what their school already licenses.
- Take the cheap protections the rivals use, most of which the design already has: a time limit,
  one answer per question, question order shuffled per student (`order_seed`), and results held
  until the quiz is closed for everyone (the 18 Dec fix, R31). An access code read out in the
  room, as Canvas has, is a small addition worth a line in the Phase 2 design.
- Do not build a lockdown, a camera check or the "left the screen" count (Q10). Each one is
  surveillance Blueberry cannot make reliable.

**Wish 6 and Q4, re-argued.** The market is not "one answer everywhere". For graded homework,
Achieve and Aktiv let the professor allow several tries and take a little off for each. For
quizzes, one try is the usual setting (Canvas's default, and the Achieve instructor's example).
The owner's wish and the design's default (one answer per quiz question) match the quiz half of
that. The homework half is where Blueberry differs, and the recommendation is to differ on
purpose:

- Assigned practice (a lesson or a mechanism from the catalog) allows unlimited tries, like
  Achieve's Unpenalized policy, and the teacher sees the first-try share beside the done count
  (N6). A professor who wants "right on the first try" to count gets the number. A student who
  missed it still finishes the work and learns it.
- A per-try penalty is not built now. It needs scores on assigned practice, and the first slice
  has completion only. It is the Q4 alternative already written in the design ("up to 3 tries for
  less credit") and is the first request to expect from a professor moving from Achieve or Aktiv.
  If a pilot professor asks, it gets its own short design in Phase 2.

**N1, late joiners.** This is already designed: `classrooms.md` 5.4 returns `joined_late`, never
`missing`, and the Work tab has a "Joined late" chip (6.2). The research adds one comparison.
Duolingo hides an assignment from a student who joined after its due date. The design shows it.
Recommended: keep showing it, because in a chemistry course the week 2 mechanism is needed in
week 6, and mark it optional. Student label: "Assigned before you joined". Teacher's grid:
"Joined late". No new work beyond the label text.

Two things the owner did not ask for that every product has, and the design already covers: a way
to turn the code off, and a way to remove a student.

One thing the market does that the owner should decide against on purpose: Khan lets any coach see
a student's whole activity. The 17 Dec privacy rule points the other way, and Q5 keeps it that way.

---

## 4. A recommended answer for each of the 16 open questions

"Default" is the one in `classrooms.md` section 14.

| # | Question | Recommended answer | Keeps or changes | Evidence |
|---|---|---|---|---|
| Q1a | Who pays | Students pay for Pro as today. Creating and running a class is free for teachers in the pilot | Keeps | Achieve and Aktiv charge the student (1.4). Quizlet charges the teacher and gives verified teachers the first year free (1.3), the nearest precedent for "teachers free in the pilot" |
| Q1b | Grace period | Later, in the Stripe design: assigned items open to a member for 14 days after they join. Not built in the slice. Until then pilot teachers assign free items (the picker already marks Pro ones), and the owner grants access by hand if a pilot class needs a Pro item | Adds a later rule | Aktiv gives every student 14 days from the start of classes; Achieve's store page says a grace period may apply (1.4). Quizlet opens its paid study modes to class members on the class's sets (1.3). Without some version of this, the first thing a free student sees from their professor is a paywall |
| Q2 | Who may create a class | Staff, tutors and a hand-kept teacher list. Add a "Request a teacher account" link that emails the owner | Keeps | The free products let anyone create a class and carry abuse teams to match. Quizlet checks teachers by school email before the free year (1.3). A list of ten names is the cheapest check there is |
| Q3 | Price and name of the teacher plan | No price until two pilot classes finish a term. Call it "Teacher plan" until then | Keeps | Anchors when the time comes: Quizlet teacher plan about 36 USD a year, first year free for verified teachers; Aktiv 45 USD per student per term; Achieve 45 to 135 USD per student per term (1.3, 1.4). Duolingo closing its free teacher product is the warning against free forever (1.2) |
| Q4 | Retries | One answer per quiz question. Assigned practice: unlimited tries, first-try share shown to the teacher | Keeps | One try is the usual quiz setting (Canvas default, 1.6). For homework the rivals allow several tries with a penalty (1.4), which Blueberry answers with the first-try share and can add later. Full argument in section 3 |
| Q5 | Teacher sees work outside the class | No | Keeps | Khan allows it (1.1). The owner's 17 Dec rule does not, and college students are adults who chose to join one class |
| Q6 | Minimum age | 13 and over, stated at sign-up and on the join screen. No under-13 accounts | Keeps | COPPA's amended rule is in force and the school-consent route is not in the rule text (1.8). Khan shuts under-13 accounts out of its discussions (1.1). Get a lawyer's read before a high-school class gets student posting |
| Q7 | Chat default | "Only teachers can post" for every new class. The teacher can open replies, then posts | **Changes** | Two arguments, neither resting on what the learning apps do. First, a closed default is a constraint and an open default with a warning is a notice (2.6). Second, Classroom ships open and Google's own training tells teachers to change it (1.5). A Blueberry class may also have a teacher who never opens the chat tab, and a room nobody watches should not be open. That no class chat was found in the learning apps (1.10, pattern 2) fits this but does not prove it |
| Q8 | Model moderation | No | Keeps | No per-message model was found in any product read. Filter, reports and a teacher who is present come first |
| Q9 | Chat retention | 365 days, 90 after archive | Keeps | Not researched. A year covers a regrade dispute across two terms |
| Q10 | "Left the quiz screen" count | No | Keeps | Aktiv with Proctorio and Achieve with Respondus go much further than a count (1.4), and a professor who needs that level has it from the school. A bare count from a phone browser is a weak signal a teacher will over-read |
| Q11 | Email in the roster | Name only | Keeps | Classroom and Canvas show the teacher an email because the school issued it (1.0, 1.5, 1.6). Quizlet shows usernames (1.3). Blueberry's is a personal email. The grades CSV has names, which is enough to match a Canvas roster |
| Q12 | Co-teachers | Owner may promote any member; logged; owner is warned co-teachers see real names | Keeps | Khan only allows co-teachers through district records (1.1), and Canvas often leaves adding a TA to the school (1.6). Blueberry has neither. TAs are students, so a teacher-list rule would block the main use. Left out of the first slice |
| Q13 | Count of students without Pro | Not shown | Keeps | Reveals who pays in a small class. With the Q1b grace period the student gets their own notice instead |
| Q14 | Owner deletes account with active classes | Refuse until transferred or archived | Keeps | A class of grades should not vanish because of one tap (comfort when learning: reversible actions, N06). Left out of the first slice, where the only owners are the two pilot teachers |
| Q15 | Train-tab clear completes a reaction assignment | No | Keeps | The owner's 15 Nov list has the sandbox replacing Train, so one completion path is enough |
| Q16 | Phase 1 assignable set | Lessons, units, sandbox mechanisms that exist | Keeps | The catalog is generated, so tonight's catalogue and trainer work widens the set with no design change. The first slice offers lessons and mechanisms and adds units after |

Fifteen defaults stand. One changes (Q7). One gains a later rule (Q1b). The research mostly
confirms the 17 Dec design. Where it pushes back is on two claims this memo made in its first
draft and has now dropped: that closed-book quizzes are Blueberry's alone, and that nobody else
allows retries.

---

## 5. A first slice to build

Review finding R25 said the design is "a small LMS built before anyone decided who pays". The
design's answer moved extensions to Phase 2, split recommendations into Phase 1b and dropped bulk
assign. This slice cuts further, into Phase 0 and Phase 1 themselves.

### 5.1 What a teacher and a student can do

1. A person on the teacher list creates a class and gets a code and a link.
2. A student opens the link or types the code, sees the preview ("Dr. Lee will see your name as
   ...; classmates see ..."), and joins.
3. The teacher assigns one lesson or one sandbox mechanism, with a due date.
4. The student sees it in the Feed's due card, taps it, does it. It turns to done by itself.
5. The teacher sees, per assignment, how many are done, how many were assigned and how many are
   late. The count refreshes every 30 seconds.
6. The teacher can reset or turn off the code and remove a student. A student can leave.

### 5.2 Size against Phase 0 plus Phase 1

Counted as things a person can do or see, from `classrooms.md` sections 5.7, 6.2 to 6.4, 7.1 and
10.1.

| # | Phase 0 plus Phase 1 ships | In the slice |
|---|---|---|
| 1 | Create a class | Yes |
| 2 | Code and invite link, copy | Yes |
| 3 | Reset the code | Yes |
| 4 | Turn off joining | Yes |
| 5 | Join with the name preview | Yes |
| 6 | People tab with the real-name rule | Yes |
| 7 | Remove a student; leave a class | Yes |
| 8 | Classes list, side menu row, "Join a class" row in Settings | Yes |
| 9 | Mute a student | No. Nothing to mute until there is chat |
| 10 | Make co-teacher | No. One teacher per pilot class |
| 11 | Transfer ownership | No |
| 12 | Archive a class | No. Turning off joining covers one term |
| 13 | Account deletion refuses while classes are active | No. The owners are two known pilot teachers. Stated as a risk in 5.6 |
| 14 | Assign a lesson | Yes |
| 15 | Assign a sandbox mechanism, with the `reaction_pushed` event | Yes |
| 16 | Assign a whole unit | No. A teacher assigns its lessons one at a time |
| 17 | Due date | Yes |
| 18 | Schedule an assignment for later | No. The column stays, set to "now" |
| 19 | Close submissions after the due date | No. Late work counts as late |
| 20 | Work tab: student status chips | Yes |
| 21 | Work tab: teacher's three counts, polled | Yes |
| 22 | Grades tab: student by assignment grid | No. Counts only |
| 23 | Export CSV | No. Comes with the grid |
| 24 | "Due soon" strip on the Path tab | No. The Feed due card is the one student surface |
| 25 | "Assigned by" tag on the lesson intro | No |
| 26 | Catalog generator for the assign picker | Yes |
| 27 | Gradebook timing test at 500 students | Half. Only the counts call is timed |

Fourteen and a half of 27 stay. One thing is added that Phase 0 plus Phase 1 does not have: the
Feed due card. Teacher posts (F-2) are **not** in the slice. They need a new table and a spec
section, so they are the step after (5.7).

By files (design 10.1): the slice does not write `GradesTab.tsx` or `DueSoonStrip.tsx`, does not
touch the Path tab, the lesson intro or the `delete-account` Edge Function, and writes a smaller
`PeopleTab.tsx` and `AssignSheet.tsx`. It adds one card to the Feed.

### 5.3 What is not smaller: the database

The slice applies the drafted Part 0, Part 1 and Part 2 SQL unchanged. That SQL has been through
review, and a trimmed copy would be a new file nobody has reviewed. So the tables and functions
for co-teachers, transfer, scheduling, units and the gradebook exist from day one with no screen
in front of them, and a crafted request could still reach them. For that reason **every RLS check
from 1 to 19 still applies**:

| Checks | Still apply | Why |
|---|---|---|
| 1 to 6, 10 to 13 | Yes | They guard what the slice uses: create, join, roster, guests, rate limit |
| 7 (co-teacher cannot change a role) | Yes | No screen makes a co-teacher, but the role column ships, so the guard must hold |
| 8 (cap of 20 classes), 9 (owner deletion cascade) | Yes | Same reason; the SQL ships |
| 14 (no read before `available_at`) | Yes | Scheduling has no screen, but the column ships and the completion rule reads it. The test inserts a future date directly |
| 15 to 18 | Yes | They guard assign, counts and the to-do call the due card reads |
| 19 (work before joining does not count; unit rule) | Yes | The unit half tests SQL that ships, though no screen offers a unit |

What the slice drops from the design's done-when is the gradebook half of the timing test (the
grid is not called), the Path and Grades screenshots, and the 1b recommendation check.

### 5.4 Left out on purpose

From Phase 0 and 1: rows marked No in 5.2. From later phases, as designed: per-student extensions
(Phase 2), recommendations (1b), quizzes and closed book (2), class pKa values (2), chat (4), any
billing (5). From this memo: teacher posts (F-2), class pulse counts (F-3), the first-try share
(N6, needs the grid), the grace period (Q1b), a QR code for the join link, roster import and LTI.

### 5.5 Done when

- RLS checks 1 to 19 pass on a local database.
- The counts timing test meets its budget: `class_work_counts` under 300 ms on the seeded class
  (design section 11).
- The owner creates a class on a laptop, joins from a phone with the link, assigns the SN2
  mechanism due tomorrow, finishes it on the phone, and sees the count change on the laptop within
  30 seconds.
- A student in two classes sees both classes' work in one due card, each row labeled.
- A student with no class sees the Feed exactly as it is today.
- A student who joins after a due date sees that work as "Assigned before you joined", not as
  missing.

### 5.6 Before it can start, and the risks taken

- The owner ticks F-1, Q1b, Q2, Q16, N1, N4 and N5 in section 0. F-1 is on the list because the
  due card is the one new screen the slice builds.
- The prerequisite migrations in design section 5.8 are confirmed live. The owner applies
  migrations; no agent does.
- Ryan owns the feed bar. The due card is his to build or to hand over (N5).
- Risk taken: with item 13 cut, a pilot teacher who deletes their account deletes their class.
  Two people can do this in the pilot, and both will be told.
- Risk taken: no CSV, so a pilot professor who wants names against work has no export yet. The
  People tab and the counts are what they get until the grid ships.

### 5.7 The step after, in order

1. Teacher posts (F-2): a `class_posts` spec section in `classrooms.md`, one reviewer pass, then
   the table, a compose box and a Feed card. Three RLS checks: a student cannot insert a post; a
   member of class A reads no post of class B; a removed student reads none.
2. Grades grid, CSV and the first-try share (N6).
3. Units, the Path strip, co-teachers and the owner lifecycle (rows 10 to 13, 16, 24).

### 5.8 How to learn from it

Run it with one real section and one tutor group for a term. The four numbers in design section
1.4 are the measures. Add one: how many students open the Feed on a day something is due,
against a day nothing is. If the due card does not bring them in, the class pulse and chat steps
will not either.

---

## Sources

Read on 21 and 22 Dec 2026. Help centers that block automated fetches were read through search
summaries of the pages linked here.

**Khan Academy**
- https://support.khanacademy.org/hc/en-us/sections/18377377883149-Setting-up-your-classes-and-student-roster
- https://support.khanacademy.org/hc/en-us/articles/360031102971
- https://support.khanacademy.org/hc/en-us/articles/360031055631-How-do-my-students-get-started-on-Khan-Academy
- https://support.khanacademy.org/hc/en-us/articles/360030760852-How-do-I-import-my-Google-Classroom-roster-to-Khan-Academy
- https://support.khanacademy.org/hc/bg/articles/39673686410893
- https://support.khanacademy.org/hc/en-us/articles/203610350-Can-a-user-have-multiple-coaches-Is-there-a-way-to-add-a-co-teacher
- https://support.khanacademy.org/hc/en-us/articles/7688634914189-Guide-to-Co-teaching-for-Khan-Academy-Districts-Teachers
- https://support.khanacademy.org/hc/en-us/articles/38554738905997-What-teacher-reports-are-available-on-Khan-Academy-Reimagined
- https://support.khanacademy.org/hc/en-us/articles/360031129891-How-do-I-view-my-students-performance-and-progress
- https://support.khanacademy.org/hc/en-us/articles/29415446635021
- https://support.khanacademy.org/hc/en-us/articles/5548760867853
- https://support.khanacademy.org/hc/articles/47078681852045-Where-can-I-view-my-skill-progress-in-Khan-Academy-Reimagined
- https://privacy.commonsense.org/privacy-report/khan-academy
- https://blog.khanacademy.org/empowering-teachers-with-ai-tools-now-free-forever/

**Duolingo for Schools**
- https://duolingoschools.zendesk.com/hc/en-us/articles/6845646493965
- https://duolingoschools.zendesk.com/hc/en-us/articles/6893917651469-How-do-late-assignments-work
- https://schools-cdn.duolingo.com/documents/214566024b2e7c04285dd733ab8eab2d.pdf
- https://blog.duolingo.com/introducing-duolingo-for-schools-the-ultimate-partner-for-language-teachers
- https://privacy.commonsense.org/evaluation/duolingo
- https://www.sd68.bc.ca/wp-content/uploads/Duolingo-PPIA.pdf
- https://piunikaweb.com/2026/04/24/duolingo-for-schools-is-being-discontinued-after-july-2027/

**Quizlet**
- https://help.quizlet.com/hc/en-us/sections/360004018792-Classes
- https://help.quizlet.com/hc/articles/360031160932-Guide-Managing-classes
- https://help.quizlet.com/hc/articles/360030513392
- https://help.quizlet.com/hc/articles/39836814088845-Using-Assignments
- https://help.quizlet.com/hc/en-au/articles/42790125124109-Free-Quizlet-Plus-for-verified-teachers
- https://help.quizlet.com/hc/en-au/articles/34270983035149-Free-student-access-to-Learn-and-Test-modes
- https://help.quizlet.com/hc/articles/39890856206733
- https://help.quizlet.com/hc/en-au/articles/48158602540685-Using-Study-with-friends
- https://www.zemith.com/learn/quizlet-pricing
- https://brighterly.com/blog/quizlet-cost

**Macmillan Achieve and Aktiv Chemistry**
- https://store.macmillanlearning.com/us/product/Achieve-for-Organic-Chemistry-1-Term-Online/p/1319392040
- https://store.macmillanlearning.com/us/product/Achieve-Essentials-for-McMurry-Organic-Chemistry-A-Tenth-Edition-1-Term-Access/p/1319568629
- https://sites.google.com/macmillan.com/achievegetstarted/course-registration
- https://spu.atlassian.net/wiki/spaces/ETMH/pages/116981819/Macmillian+Learning+Register+via+Canvas+-+Student+Guide
- https://augustatech.libanswers.com/faq/375214
- https://dts.ucla.edu/initiatives/bruin-learn-center-excellence/academic-tech-tools/macmillan-learning-achieve
- https://www.macmillanlearning.com/digital/achieve/whats-new
- https://community.macmillanlearning.com/t5/macmillan-learning-digital-blog/big-decisions-in-achieve-finding-the-grading-policies-that-work/m-p/15538
- https://community.macmillanlearning.com/t5/macmillan-learning-digital-blog/tips-to-prevent-cheating-on-homework-in-achieve/m-p/14427
- https://www.macmillanlearning.com/ed/UK/blog/beyond-ai-detection
- https://aktiv.com/?p=3260
- https://aktiv.com/?p=29644
- https://aktiv.com/platform/exams/
- https://it.umn.edu/node/156801

**Google Classroom**
- https://support.google.com/edu/classroom/answer/6020282
- https://support.google.com/edu/classroom/answer/15605102
- https://support.google.com/edu/classroom/answer/6099424
- https://support.google.com/edu/classroom/answer/6386395
- https://edu.google.com/intl/en_ie/products/workspace-for-education/education-fundamentals/
- https://developers.google.com/workspace/classroom/guides/auth
- https://developers.google.com/identity/protocols/oauth2/production-readiness/restricted-scope-verification

**Canvas, LTI and Clever**
- https://community.canvaslms.com/docs/DOC-1939
- https://kb.wisc.edu/63420
- https://it.umn.edu/services-technologies/how-tos/canvas-role-types
- https://guides.instructure.com/m/4152/l/41475-what-options-can-i-set-in-a-quiz
- https://community.canvaslms.com/docs/DOC-3313
- https://community.canvaslms.com/docs/DOC-2791
- https://community.canvaslms.com/docs/DOC-10675
- https://developerdocs.instructure.com/services/canvas/permissions/details/file.permissions_read_email_addresses
- https://community.canvaslms.com/docs/DOC-1908
- https://www.instructure.com/canvas-free-for-teacher/orientation
- https://community.canvaslms.com/t5/Canvas-Resource-Documents/LTI-Vocabulary/ta-p/637146
- https://canvas.wisc.edu/doc/api/file.tools_intro.html
- https://standards.1edtech.org/lti/guides/implementation_guide/implementation-guide
- https://clever.com/pricing

**Law**
- https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule
- https://www.loeb.com/en/insights/publications/2025/05/childrens-online-privacy-in-2025-the-amended-coppa-rule
- https://studentprivacy.ed.gov/faq/who-school-official-under-ferpa
- https://cdt.org/insights/commercial-companies-and-ferpas-school-official-exception-a-survey-of-privacy-policies/

**Reference screens (Mobbin)**
- Listed with links in section 1.11.

## Not done, and not claimed

- No product was used hands-on. The seven screens are Mobbin captures, five of Google Classroom
  and two of SchoolAI; none shows Khan, Duolingo for Schools, Quizlet classes, Achieve or Canvas.
- Fetched and read directly on 22 Dec: the two Macmillan store pages, the Macmillan Respondus
  post, Aktiv's exams page, Google's stream and personal-information pages, and the Department of
  Education's school-official page. Everything else is from search summaries of the linked pages.
- Not found: what classmates can see of each other in Khan, Duolingo, Quizlet and Achieve; any
  student-to-student contact inside Achieve or Aktiv; Duolingo's current list of privacy switches;
  Khan Academy Districts pricing; Achieve's default number of tries; whether Quizlet's free
  teacher year is open today; whether Google's roster scope is "sensitive" or "restricted".
- The FERPA paragraph in 1.8 is this memo's reading of one official page and one privacy group's
  summary. It is not legal advice. Privacy law outside the United States was not researched.
- Duolingo for Schools closing comes from news and guide sites, not from Duolingo's own page.
- Prices are as listed on 21 and 22 Dec 2026 and the Quizlet figure is from third parties.
