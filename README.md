# 0xe-space

[![CI](https://github.com/shamir0xe/0xe-space-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/shamir0xe/0xe-space-frontend/actions/workflows/ci.yml)

A personal portfolio website built as an interactive terminal. Navigate with Unix-style commands in a VI-mode terminal — browse blog posts, view the CV, explore social links, and more.

## Features

- **VI-mode terminal** — INSERT/NORMAL/VISUAL modes shown in a Neovim-like status bar at the bottom (with the location, user and cursor position; desktop only) and a bar cursor while inserting, word motions (`w`, `b`, `e`), `d`/`c`/`y` operators, `v` to select then `d`/`c`/`y`, `p`/`P` to paste what was deleted or copied, `r` replace, undo/redo, command history, numeric count multipliers (`3w`, `2dd`)
- **Blog** — list, create, edit, and delete posts (markdown, with syntax highlighting)
- **CV** — rendered as markdown or in a Star Wars crawl (`cv sw`), downloadable as PDF
- **Authentication** — login, register with email confirmation, resend code, logout
- **Dynamic content** — social links and about-me text served from the backend via keyed API
- **AI** — `ai <question>` asks an AI through the backend (OpenRouter), for logged-in users; it remembers the session's earlier questions, spins (`| / - \`) while waiting, shows what each answer cost, and Ctrl+C cancels a question
- **Flash cards** — `translate` turns a word or phrase (English → Persian by default, any languages with `--from`/`--to`) into a card of your own, filled in by the AI: IPA, a "sounds like" respelling, the Persian meaning, phrases, similar and opposite words, a tip and examples. `flash-card` studies them with Anki's SM-2 scheduling: each card shows only the word until you press Enter or click, then its meaning and one example ("Read more..." opens the rest), and Again/Hard/Good/Easy (1–4) shows when each brings the card back
- **Tab completion** — Tab completes a command name like bash (`fla` → `flash-card`); a second Tab lists the matches when several fit. Phones get a Tab button next to the arrow keys
- **Installable app** — a web app manifest and a service worker let phones install the site from the browser ("Add to Home Screen" / "Install app"); it opens full screen with its own icon. The worker caches nothing (`public/sw.js`): pages always come from the network, so a deploy shows up at once, and offline it shows a short "You're offline" page
- **Lobbies** — chat rooms in the terminal's look (`@user> message`, typed with the same vi prompt), public or invite-only, with live messages over server-sent events, older messages loaded on demand, and unread counts: a badge on the pink Lobby tab, a "new messages" line above the terminal prompt and `*` before lobbies with unread messages
- **Ctrl+C** — cancels the line being typed, a multi-step command or the auto-typing, like in a shell (`^C` button on phones)

## Terminal Commands

| Command | Description |
|---|---|
| `help` / `ls` | List all commands |
| `about_me` | About me section |
| `cv` | View CV as markdown |
| `cv pdf` | Download CV as PDF |
| `cv sw` | View CV as Star Wars crawl |
| `blog` | Navigate to the blog page |
| `socials` | Show all social links |
| `leetcode` `codeforces` `topcoder` | Competitive programming profiles |
| `github` `twitter` `youtube` | Social profiles |
| `post ls [page]` | List blog posts |
| `post new` | Create a post (opens editor, admin) |
| `post edit <id>` | Edit a post (admin) |
| `post delete <id>` | Delete a post with its comments (admin) |
| `post rate <id> <1-5>` / `post unrate <id>` | Rate a post / remove your rating |
| `post comments <id> [page]` | Show a post's comments |
| `post comment <id>` | Comment on a post (the next line is the comment) |
| `post uncomment <comment-id>` | Delete your comment (admins: any comment) |
| `lobby` / `lobby ls [page]` | Your lobbies and the public ones, most recently active first; `*` marks unread messages |
| `lobby new <name> [--private]` | Create a lobby (up to 5 open ones per user) |
| `lobby open <name>` | Open a lobby's chat room (`/lobby/<name>`) |
| `lobby join <name>` / `lobby leave <name>` | Join a public lobby / leave one |
| `lobby invite <name> <handle>` | Add a user to your private lobby (owner or admin) |
| `lobby members <name>` | List a lobby's members |
| `lobby close <name>` | Close a lobby for good, after typing its name (owner or admin) |
| `ai <question>` | Ask the AI (login required); it remembers this session's questions. Shows the model, the cost, the session's cost and your budget |
| `ai --usage` | What this session spent, and your total and budget |
| `translate [--from <lang>] [--to <lang>] [--no-card] <text>` | Translate (English → Persian by default) and save it as one of your flash cards (login required); `--no-card` only translates. A word you already have costs nothing |
| `flash-card` | Study your due cards: Enter (or click) shows the answer, then 1–4 (or the buttons) answer Again/Hard/Good/Easy, Enter alone is Good; `m` (or "Read more...") shows or hides the details; `q` or Ctrl+C stops |
| `flash-card ls [page]` | List your cards and when each is due |
| `flash-card rm <word>` | Delete a card |
| `login` | Sign in with username or email |
| `register` | Create account |
| `confirm_code` | Verify your email with the received code (logs you in) |
| `resend_code` | Resend the verification code |
| `forgot_password` | Email a password reset code |
| `reset_password` | Set a new password with the reset code |
| `whoami` | Show current user |
| `logout` | Sign out |
| `set_key <key>` | Edit a site setting: `about_me`, `cv`, `github`, `twitter`, `youtube`, `leetcode`, `codeforces`, `topcoder` (admin) |
| `keys` | List all stored keys with visibility, last update and a preview (admin) |
| `clear` | Clear the terminal |
| `reload` | Reload the page |

## Setup

```bash
cp .env.sample .env
# edit .env: set VITE_BASE_URL to your backend API base URL
make setup      # install dependencies
make dev        # start the dev server
```

Or without Make:

```bash
npm install
npm run dev
```

## Development

```bash
make dev        # start dev server (http://localhost:5173)
make build      # production build → dist/
make preview    # serve the production build locally
make lint       # ESLint
make typecheck  # type-check without building
make test       # run unit tests
make check      # lint + typecheck + test
make clean      # remove dist/
```

## Environment

| Variable | Description |
|---|---|
| `VITE_BASE_URL` | Backend API base URL including the version. Defaults to `/api/v1` (same origin, as in production); locally use `http://localhost:8080/api/v1` |

## Architecture

```
src/
├── commands/          one class/component per terminal command
├── components/        shared UI + React Contexts (Auth, Cursor)
├── facades/apiCall/   HTTP layer — BaseAPI + per-domain subclasses
├── helpers/
│   ├── chat/          multi-turn interactive command sessions
│   └── terminals/viTerminal/  VI-mode terminal engine + history
├── mediators/
│   ├── CommandMediator/   parses input, routes to command handlers
│   └── TypeSetterMediator/ programmatic keystroke injection
├── models/            TypeScript types (User, Post, ServerResponse)
├── factories/         object constructors (PostFactory)
├── orchestrators/     multi-step workflows (post-login user fetch)
├── actions/           side-effect operations (createGuestUser)
└── configs/           static config (general, typing, star-wars)
```

**Request flow:** user keystroke → `ViTerminal` → `onLineEnd` → `CommandMediator` → command class → `[JSX, Chat | null]`. Commands that need multi-turn input (login, register, set_key) return a `Chat` object; the terminal routes subsequent lines through `chat.receive()` until `chat.isEnded()`.

**Lobbies:** `/lobby` lists them and `/lobby/:name` is the chat room, which renders `<Terminal>` with the messages above the prompt; `useTerminalEngine` runs the same vi engine there as on the terminal page. In a room, Enter sends the line and `/help`, `/join`, `/leave`, `/invite <handle>`, `/members`, `/close` and `/exit` are room commands (`//text` sends a message starting with `/`). New messages arrive on the lobby's event stream; after a reconnect the room fetches what it missed with `?after=`. `LobbyNotificationsProvider` keeps the unread counts: fetched on login and refreshed by the user's notification stream. Streams are read with `fetch` (`facades/apiCall/eventStream.ts`), because `EventSource` can't send the `Authorization` header.

**Auth:** Bearer token stored in a 30-day cookie via `CookiesFacade`. On page load, `postLoginProcess` reads the cookie, fetches user info to restore auth state and renews the cookie.

## Tech Stack

- React 18 + TypeScript 5 + Vite 6
- Tailwind CSS + Open Props
- React Router v7
- react-markdown + rehype-highlight
- js-cookie
- Vitest (unit tests)
