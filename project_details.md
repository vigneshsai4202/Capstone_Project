# AI-Powered Personalized Learning Path Generator — Project Details

---

## 1. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript, Vite, Tailwind CSS |
| Backend | Node.js + Express + TypeScript |
| Database | SQLite (via `sqlite3` npm package) |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| AI Content | Google Gemini API (via REST) |
| Translation | Google Translate unofficial API (gtx client) |
| File Uploads | Base64 → Buffer → disk (`/uploads/private-messages/`) |

---

## 2. Project Structure

```
root/
├── backend/
│   ├── data/
│   │   └── app.db                  ← SQLite database file
│   ├── uploads/
│   │   └── private-messages/       ← uploaded files stored here
│   └── src/
│       ├── index.ts                ← Express app entry, mounts all routes
│       ├── db/
│       │   ├── connection.ts       ← DB init, migrations, run/get/all helpers
│       │   ├── ensureAdmin.ts      ← Creates default admin on first start
│       │   ├── migrate.ts          ← CLI migration runner
│       │   └── seed.ts             ← Seeds courses, units, quizzes, questions
│       ├── middleware/
│       │   └── auth.ts             ← JWT verify, requireAuth, requireAdmin
│       ├── routes/
│       │   ├── auth.ts             ← /api/auth/register, /login, /me
│       │   ├── courses.ts          ← /api/courses (list + detail + chat)
│       │   ├── quizzes.ts          ← /api/quizzes/unit/:id, /submit
│       │   ├── aiContent.ts        ← /api/ai-content/ml-unit, /ml-quiz
│       │   ├── admin.ts            ← /api/admin/overview, /students, /messages
│       │   ├── activity.ts         ← /api/activity/ping
│       │   ├── studentInbox.ts     ← /api/inbox
│       │   ├── privateMessages.ts  ← /api/private-messages/*
│       │   └── translate.ts        ← /api/translate
│       └── services/
│           └── aiProviders.ts      ← OpenAI / Gemini / Grok summary helpers
│
└── frontend/
    └── src/
        ├── api/
        │   ├── client.ts           ← Axios singleton + auth interceptor
        │   └── translate.ts        ← translateBatch with client-side cache
        ├── components/
        │   ├── Layout.tsx          ← Nav bar, footer, Outlet
        │   ├── CourseCard.tsx      ← Course tile with enroll/resume button
        │   ├── CourseChatPanel.tsx ← Peer discussion chat widget
        │   └── ...
        ├── content/
        │   ├── machineLearning.ts  ← Static ML unit content (14 units)
        │   └── mlI18n.ts           ← Translation wrapper + cache
        ├── pages/
        │   ├── DashboardPage.tsx
        │   ├── CoursesPage.tsx
        │   ├── CourseDetailPage.tsx
        │   ├── UnitPage.tsx
        │   ├── QuizPage.tsx
        │   ├── InboxPage.tsx       ← Unified inbox (3 tabs)
        │   └── AdminDashboardPage.tsx
        └── state/
            ├── AuthContext.tsx
            ├── LanguageContext.tsx
            ├── ThemeContext.tsx
            └── NotificationContext.tsx
```

---

## 3. Database Schema

All data is stored in a single SQLite file at `backend/data/app.db`.

```
┌─────────────────────────────────────────────────────────────────┐
│  Users                                                          │
│  id | name | email | password_hash | role | created_at         │
│  role: 'student' | 'admin'                                      │
└──────────────────────────┬──────────────────────────────────────┘
                           │ user_id FK
        ┌──────────────────┼──────────────────────┐
        │                  │                      │
        ▼                  ▼                      ▼
┌──────────────┐  ┌─────────────────┐  ┌──────────────────────┐
│ UserProgress │  │    Scores       │  │  UserDailyActivity   │
│ user_id      │  │ user_id         │  │  user_id             │
│ course_id    │  │ quiz_id         │  │  active_date (TEXT)  │
│ unit_id      │  │ unit_id         │  └──────────────────────┘
│ is_unlocked  │  │ score           │
│ is_completed │  │ passed          │
│ last_score   │  │ created_at      │
│ last_attempt │  └─────────────────┘
└──────────────┘

┌──────────────┐     ┌──────────────┐     ┌──────────────────┐
│   Courses    │────▶│    Units     │────▶│     Quizzes      │
│ id           │     │ id           │     │ id               │
│ title        │     │ course_id FK │     │ unit_id FK       │
│ slug         │     │ unit_number  │     │ title            │
│ description  │     │ title        │     │ total_marks      │
│ total_units  │     │ content      │     └────────┬─────────┘
└──────────────┘     │ detailed_    │              │
                     │  content     │              ▼
                     │ is_detailed_ │     ┌──────────────────┐
                     │  version_of  │     │    Questions     │
                     └──────────────┘     │ id               │
                                          │ quiz_id FK       │
                                          │ question_text    │
                                          │ option_a/b/c/d   │
                                          │ correct_option   │
                                          │ explanation      │
                                          └──────────────────┘

┌─────────────────────┐   ┌──────────────────────┐
│  AdminMessages      │   │  PrivateMessages      │
│  user_id (student)  │   │  from_user_id         │
│  admin_user_id      │   │  to_user_id           │
│  subject / body     │   │  content              │
│  is_read            │   │  attachment_name/path │
│  created_at         │   │  is_read              │
└─────────────────────┘   └──────────────────────┘

┌──────────────────────┐   ┌──────────────────────┐
│  PrivateChatRequests │   │  CourseMessages       │
│  from_user_id        │   │  course_id            │
│  to_user_id          │   │  user_id              │
│  status              │   │  content              │
│  (pending/accepted/  │   │  created_at           │
│   rejected)          │   └──────────────────────┘
└──────────────────────┘

┌──────────────────────┐   ┌──────────────────────┐
│  AISummaries         │   │  CourseCollabRequests │
│  user_id             │   │  course_id            │
│  topic               │   │  from_user_id         │
│  combined_summary    │   │  to_user_id           │
│  providers_used      │   │  status               │
└──────────────────────┘   └──────────────────────┘
```

---

## 4. Full Application Flow

### 4.1 Registration & Login

```
User fills Register form
        │
        ▼
POST /api/auth/register
  ├─ Validate name/email/password
  ├─ Check email not already taken (Users table)
  ├─ bcrypt.hash(password, 10)
  ├─ INSERT INTO Users (role = 'student')
  └─ Return JWT token + user object
        │
        ▼
Frontend: AuthContext.login(token, user)
  ├─ Saves token + user to localStorage
  ├─ role === 'admin' → navigate /admin/dashboard
  └─ role === 'student' → navigate /dashboard
```

```
User fills Login form
        │
        ▼
POST /api/auth/login
  ├─ Find user by email
  ├─ bcrypt.compare(password, hash)
  ├─ INSERT OR IGNORE INTO UserDailyActivity (today's date)
  └─ Return JWT token + user object
```

Every subsequent API call includes `Authorization: Bearer <token>` header,
verified by `requireAuth` middleware which decodes the JWT and sets `req.user`.

---

### 4.2 Course Enrollment Flow

```
Student visits /courses
        │
        ▼
GET /api/courses
  └─ Returns all courses with completionPercent + enrolled flag
     (enrolled = true if any UserProgress row exists for that course)
        │
        ▼
Student clicks "Enroll" on a course card
        │
        ▼
Navigate to /courses/:slug  (CourseDetailPage)
        │
        ▼
GET /api/courses/:slug
  ├─ Fetch course + all base units
  ├─ Check UserProgress rows for this user+course
  ├─ If NO progress rows exist yet:
  │     INSERT INTO UserProgress (unit_id = unit_1, is_unlocked = 1, is_completed = 0)
  │     ← This is the enrollment moment
  └─ Return course + units with isUnlocked/isCompleted/lastScore per unit
        │
        ▼
Student sees course page:
  Unit 1 → UNLOCKED (can open)
  Unit 2..N → LOCKED (greyed out)
```

---

### 4.3 Learning & Quiz Flow (Adaptive Progression)

This is the core adaptive engine of the platform.

```
Student opens Unit 1 → /courses/:slug/units/1
        │
        ▼
GET /api/courses/:slug/units/1
  └─ Checks UserProgress.is_unlocked = 1 → allowed
     Returns unit content (title + content text)
        │
        ▼
UnitPage renders static content from machineLearning.ts
  (or AI-generated content if "Use AI content" is clicked)
        │
        ▼
Student clicks "Take Quiz" → /courses/:slug/units/1/quiz
        │
        ▼
GET /api/quizzes/unit/:unitId
  ├─ Verify unit is unlocked for this user
  ├─ Fetch quiz + questions (WITHOUT correct_option — never sent to client)
  └─ Return questions with 4 options each
        │
        ▼
Student answers all questions, clicks Submit
        │
        ▼
POST /api/quizzes/submit  { unitId, answers: [{questionId, selectedOption}] }
        │
        ▼
Backend grading logic:
  ├─ Fetch correct_option for each question from DB
  ├─ Count correct answers
  ├─ score = (correctCount / totalQuestions) * total_marks
  ├─ passed = score >= 70
  │
  ├─ INSERT INTO Scores (user_id, quiz_id, unit_id, score, passed)
  │
  ├─ UPDATE UserProgress SET last_score = score, is_completed = passed
  │
  └─ IF passed:
       ├─ Find next unit (unit_number + 1)
       └─ INSERT/UPDATE UserProgress for next unit → is_unlocked = 1
            ← THIS unlocks the next unit
        │
        ▼
Response: { score, passed, nextUnitUnlocked, nextUnitNumber }
        │
        ├─ IF passed (score ≥ 70%):
        │     ├─ Confetti animation shown
        │     ├─ After 1.5s → navigate back to /courses/:slug
        │     └─ Next unit now shows as UNLOCKED on course page
        │
        └─ IF failed (score < 70%):
              ├─ After 1.5s → navigate to /courses/:slug/units/1/detailed
              └─ Detailed version page shown (deeper explanation)
```

#### Score → Next Action Decision Table

| Score | passed | is_completed | Next unit unlocked | Redirect |
|---|---|---|---|---|
| ≥ 70% | ✅ true | ✅ 1 | ✅ Yes | Course page (next unit available) |
| < 70% | ❌ false | ❌ 0 | ❌ No | Detailed version of same unit |

The student can retake the quiz as many times as needed. Each attempt is recorded in `Scores` table. `UserProgress.last_score` always holds the most recent attempt score.

---

### 4.4 Detailed Version (Remediation) Flow

```
Student fails quiz (score < 70%)
        │
        ▼
Redirected to /courses/:slug/units/1/detailed
        │
        ▼
GET /api/courses/:slug/units/1/detailed
  ├─ Fetch base unit
  ├─ Check UserProgress:
  │     is_completed must be 0 (not yet passed)
  │     last_score must be < 70
  └─ Return detailed_content from Units table
        │
        ▼
Student reads deeper explanation
        │
        ▼
Student retakes quiz → same flow as 4.3
```

---

### 4.5 AI Content Generation Flow

#### AI Unit Content (Gemini)

```
Student clicks "Use AI-based content" on UnitPage
        │
        ▼
POST /api/ai-content/ml-unit  { unitNumber, unitTitle, language }
        │
        ▼
Backend:
  ├─ Read GEMINI_API_KEY from .env
  ├─ Discover available Gemini models via API
  ├─ Try models in order (gemini-2.5-flash → 2.0-flash → 1.5-flash → ...)
  ├─ Send structured prompt asking for JSON:
  │     { title, overview, keyTakeaways[], sections[], practice[] }
  ├─ Parse + sanitize JSON response
  └─ Return { content: AiUnitContent }
        │
        ▼
Frontend replaces static content with AI content
(cached in component state — not persisted to DB)
```

#### AI Quiz Questions (Gemini)

```
Student clicks "Generate 10 AI questions" on QuizPage
        │
        ▼
POST /api/ai-content/ml-quiz  { unitId, unitTitle, quizContext, language }
        │
        ▼
Backend:
  ├─ Check current question count for this quiz
  ├─ If already ≥ 20 questions → return early (already generated)
  ├─ Build prompt with unit content context
  ├─ Call Gemini API → get JSON array of 10 MCQ objects
  ├─ Validate each question (has text, 4 options, valid correct_option)
  └─ INSERT 10 new rows into Questions table (permanently stored in DB)
        │
        ▼
Quiz reloaded → now has up to 20 questions
```

---

### 4.6 Translation Flow

```
Student selects Hindi or Spanish in LanguageSelect
(only visible on /courses/:slug/units/:number pages)
        │
        ▼
UnitPage useEffect fires (language changed)
        │
        ▼
getMlUnitLocalized(unitNumber, language, api)
  ├─ Check localizedUnitCache (module-level Map)
  ├─ If cached → return immediately
  └─ If not cached:
       ├─ Collect all text strings from unit content
       ├─ POST /api/translate { target: 'hi'|'es', texts: string[] }
       │     Backend calls Google Translate gtx API for each string
       └─ Rebuild MlUnitContent with translated strings
            └─ Store in localizedUnitCache
        │
        ▼
Page re-renders with translated content
```

---

### 4.7 Notification Flow

```
NotificationProvider mounts (wraps entire app)
        │
        ▼
Every 15 seconds (and on mount/login):
  Parallel fetch with Bearer token:
  ├─ GET /api/inbox → count messages where is_read = 0
  ├─ GET /api/private-messages/requests → count pending incoming requests
  └─ GET /api/private-messages/unread-count → count unread private messages
        │
        ▼
counts = { unreadInstructor, pendingRequests, unreadPrivate, total }
        │
        ▼
Layout.tsx nav bar:
  total > 0 → red badge on 🔔 Inbox link

InboxPage tab bar:
  "Instructor Messages" tab → badge = unreadInstructor
  "Private Messages" tab   → badge = pendingRequests + unreadPrivate
        │
        ▼
When student opens a conversation:
  POST /api/private-messages/conversations/:id/read
  → UPDATE PrivateMessages SET is_read = 1 WHERE to_user_id = me AND from_user_id = other
  → refresh() called → counts update immediately
```

---

### 4.8 Admin Flow

```
Admin logs in → redirected to /admin/dashboard
        │
        ▼
GET /api/admin/overview
  Returns: totalStudents, activeStudyingToday, examsTakenToday,
           averageScore, learnersWithLowScores
        │
        ▼
GET /api/admin/students
  Returns per-student: quizAttempts, bestScore, latestUnitScore,
                       unitsCompleted, lastExamAt
        │
        ▼
Admin sends message to a student:
POST /api/admin/messages { userId, subject, body }
  └─ INSERT INTO AdminMessages
        │
        ▼
Student sees message in Inbox → Instructor Messages tab
  (badge count increments on next 15s poll)
```

---

## 5. Complete Request Flow Diagram

```
Browser                    Frontend (React)              Backend (Express)           SQLite DB
  │                              │                              │                        │
  │── open /dashboard ──────────▶│                              │                        │
  │                              │── GET /api/courses ─────────▶│                        │
  │                              │                              │── SELECT Courses ──────▶│
  │                              │                              │── SELECT UserProgress ─▶│
  │                              │◀─ courses + enrolled ────────│                        │
  │◀─ render dashboard ──────────│                              │                        │
  │                              │                              │                        │
  │── click Enroll ─────────────▶│                              │                        │
  │                              │── GET /api/courses/:slug ───▶│                        │
  │                              │                              │── SELECT Units ────────▶│
  │                              │                              │── INSERT UserProgress ─▶│ ← enrollment
  │                              │◀─ units with lock status ────│                        │
  │◀─ render course page ────────│                              │                        │
  │                              │                              │                        │
  │── click Open Unit 1 ────────▶│                              │                        │
  │                              │── GET /api/courses/:s/u/1 ──▶│                        │
  │                              │                              │── CHECK is_unlocked ───▶│
  │                              │◀─ unit content ──────────────│                        │
  │◀─ render unit page ──────────│                              │                        │
  │                              │                              │                        │
  │── click Take Quiz ──────────▶│                              │                        │
  │                              │── GET /api/quizzes/unit/1 ──▶│                        │
  │                              │                              │── SELECT Questions ────▶│
  │                              │◀─ questions (no answers) ────│                        │
  │◀─ render quiz ───────────────│                              │                        │
  │                              │                              │                        │
  │── submit answers ───────────▶│                              │                        │
  │                              │── POST /api/quizzes/submit ─▶│                        │
  │                              │                              │── grade answers ───────▶│
  │                              │                              │── INSERT Scores ───────▶│
  │                              │                              │── UPDATE UserProgress ─▶│
  │                              │                              │── IF passed:            │
  │                              │                              │   INSERT next unit ────▶│ ← unlock
  │                              │◀─ { score, passed } ─────────│                        │
  │◀─ show result + redirect ────│                              │                        │
```

---

## 6. How Next Content is Generated Based on Quiz Score

The adaptive logic is entirely in `POST /api/quizzes/submit`:

```
score = (correctAnswers / totalQuestions) × totalMarks

IF score >= 70:
  ┌─────────────────────────────────────────────────────┐
  │  PASS PATH                                          │
  │  1. UserProgress.is_completed = 1 for current unit  │
  │  2. Find unit where unit_number = current + 1       │
  │  3. UserProgress.is_unlocked = 1 for next unit      │
  │  4. Frontend → navigate to course page              │
  │     Next unit card is now clickable                 │
  └─────────────────────────────────────────────────────┘

IF score < 70:
  ┌─────────────────────────────────────────────────────┐
  │  FAIL PATH                                          │
  │  1. UserProgress.is_completed = 0 (stays locked)    │
  │  2. UserProgress.last_score = score (recorded)      │
  │  3. Next unit stays LOCKED                          │
  │  4. Frontend → navigate to /units/:n/detailed       │
  │     Detailed version available because:             │
  │       is_completed = 0 AND last_score < 70          │
  │  5. Student reads deeper content, retakes quiz      │
  └─────────────────────────────────────────────────────┘
```

The platform never skips units — a student must pass unit N before unit N+1 unlocks. There is no way to access a locked unit's content or quiz (the backend returns 403 if `is_unlocked = 0`).

---

## 7. Static Content vs AI Content

| Content Type | Source | Stored in DB? |
|---|---|---|
| Unit reading content | `frontend/src/content/machineLearning.ts` (14 units hardcoded) | No |
| AI unit content | Gemini API on demand | No (component state only) |
| Seed quiz questions (10/unit) | `backend/src/db/seed.ts` | Yes — Questions table |
| AI quiz questions (+10) | Gemini API → INSERT into Questions | Yes — permanently added |
| Translated content | Google Translate API | No (module-level JS cache) |
| Course/unit metadata | seed.ts → Courses + Units tables | Yes |

---

## 8. Security Notes

- Passwords hashed with bcrypt (salt rounds = 10)
- JWT secret from `process.env.JWT_SECRET` (falls back to `dev-secret-change-me`)
- Correct quiz answers (`correct_option`) are **never sent to the frontend** — grading happens server-side only
- Unit content is gated: backend returns 403 if `is_unlocked = 0`
- File uploads: base64 decoded server-side, max 10 MB, filename sanitised
- Admin routes protected by `requireAuth + requireAdmin` middleware
- API keys (Gemini, OpenAI, xAI) stored in `backend/.env`, never exposed to client

---

## 9. Running the Project

```bash
# Backend
cd backend
npm install
npm run migrate      # creates DB tables
npm run dev          # starts on http://localhost:4000

# Frontend (separate terminal)
cd frontend
npm install
npm run dev          # starts on http://localhost:5173
                     # /api requests proxied to :4000
```

Default admin: `admin@ailearning.local` / `Admin@2025!`
