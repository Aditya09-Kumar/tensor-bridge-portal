# Tensor School · C++ & Logical Thinking Bridge Course Portal

An interactive 10-level C++ learning quest and cohort management portal for the **Tensor School · School of CS & AI** beginner bridge programme.

## Features

- **10-Level C++ Quest (50 Problems):** Each level features 5 graded challenges (`2 Easy`, `2 Medium`, `1 Difficult`), hints (`-1 XP`), first-try bonuses (`+10 XP`), completion stars, badges, and an *Explain Your Program* reflection box.
- **Flexible Level Unlocking:** Supports lecture-gated progression as well as student self-paced unlocking (`Unlock All 10 Levels` / `Unlock Level N Now`) and faculty cohort overrides.
- **Student Self-Registration & Progress Tracking:** New students can register at `#/register`, track overall completion, learning outcomes, and view read-only interview status.
- **Faculty & Teacher Management:** Primary faculty (`bandaleaditya04567@gmail.com`) can manage cohort unlocks, review student code explanations and comments, score personal interviews, export class CSV reports, change their password, and register additional teachers.
- **Dark & Bright Themes:** Persistent header theme switch across all views.
- **Security:** Passwords hashed with `bcryptjs`, `HttpOnly` session cookies (2-hour TTL), strict role/student isolation (`403`), and pre-solve stripping of problem answers and explanations.

## Tech Stack

- **Backend:** Node.js + Express (`server.js`, `src/`)
- **Frontend:** Vanilla HTML, CSS (`DM Sans`, `Source Sans 3`, `Fira Code`), and JavaScript (`public/`)
- **Storage:** Atomic JSON file store (`data/store.json`, ignored by Git)
- **Testing:** Built-in `node:test` runner (`test/app.test.js`)

## Quick Start

```zsh
npm install
npm run reset:fresh
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

## Available Scripts

| Command | Description |
| --- | --- |
| `npm start` | Start the Express server on `http://localhost:3000` |
| `npm test` | Run the automated test suite (`node --test test/app.test.js`) |
| `npm run reset:fresh` | Reset `data/store.json` to 0 fake students and the primary faculty account |
| `npm run reset` | Populate `data/store.json` with sample demo cohort data |

## Project Structure

```text
tensor-bridge-portal/
├── server.js               # Express entry point and static serving
├── package.json
├── public/
│   ├── index.html          # App shell, fonts, header, and footer
│   ├── assets/             # Logo lockup, arrow mark, and favicon
│   ├── css/styles.css      # Bright/Dark theme variables and responsive styles
│   └── js/                 # API client, theme manager, charts, and views
├── src/
│   ├── auth.js             # Bcrypt hashing, session cookies, and RBAC guards
│   ├── problems.js         # 50 beginner C++ challenges across 10 levels
│   ├── progress.js         # XP, stars, badges, status, and answer grading
│   ├── seed.js             # Course curriculum and seed generator
│   ├── store.js            # Atomic JSON persistence and schema normalization
│   ├── reset.js            # Demo cohort reset script
│   ├── resetFresh.js       # Clean 0-student production reset script
│   └── routes/             # Auth, course, student, and faculty API routes
└── test/
    └── app.test.js         # Automated unit, RBAC, UI, and regression tests
```

## Contact & Support

- **Email:** [bandaleaditya04567@gmail.com](mailto:bandaleaditya04567@gmail.com)
- **Phone:** 7569939909
