# Real-Time Classroom Prototype

A lightweight real-time classroom prototype built for the YUGA AI technical challenge. Teachers control a live board, push media, and send timed MCQ quizzes while students receive updates instantly via **Socket.io**.

## Tech Stack

| Layer    | Technology                          |
|----------|-------------------------------------|
| Server   | Node.js, Express, Socket.io v4      |
| Client   | Vanilla HTML, CSS, JavaScript       |
| Storage  | None (in-memory state only)         |
| Auth     | None                                |

## Folder Structure

```
realtime-classroom/
├── package.json          # Dependencies & scripts
├── server.js             # Express + Socket.io server
├── README.md
└── public/
    ├── index.html        # Landing page (pick Teacher or Student)
    ├── teacher.html      # Teacher dashboard
    ├── student.html      # Student view + quiz modal
    ├── css/
    │   └── styles.css    # Shared styles
    └── js/
        ├── teacher.js    # Teacher Socket.io client
        └── student.js    # Student Socket.io client
```

## Features

- **Live Board** — Teacher types; student board mirrors in real time (`board-update`)
- **Media Push** — One-click image push to all students (`push-media`)
- **Pop-up MCQ Quiz** — 10 hardcoded questions; send one or run full session sequentially (`send-quiz`, `quiz-submit`, `quiz-end`, `quiz-session-end`)
- **Connection status** — Live badges for connected / reconnecting / disconnected
- **Reconnection** — Automatic Socket.io reconnect with state sync on rejoin

## Setup & Run

### Prerequisites

- Node.js 18+

### Install & start

```bash
npm install
npm run dev
```

The server starts at **http://localhost:3000**

| URL                        | Role    |
|----------------------------|---------|
| http://localhost:3000      | Home    |
| http://localhost:3000/teacher | Teacher |
| http://localhost:3000/student | Student |

## How to Test

1. Run `npm run dev`
2. Open **http://localhost:3000/teacher** in one browser tab
3. Open **http://localhost:3000/student** in a second tab (side-by-side)
4. Confirm both show **Connected** status badges

### Live Board
- Type in the teacher textarea → student board updates instantly

### Media Push
- Click **Push Image** on teacher → image appears on student screen

### MCQ Quiz
- Pick a question from the dropdown → **Send Question**
- Or click **Start Full Quiz** to run all 10 sequentially (15s each)
- Student gets modal with progress, timer, options, and submit feedback
- After timer → correct answer revealed; next question auto-advances in full session
- Teacher sees submissions in **Quiz Responses**

## Socket.io Events

| Event              | Direction        | Description                          |
|--------------------|------------------|--------------------------------------|
| `join-classroom`   | Client → Server  | Join as `teacher` or `student`       |
| `classroom-state`  | Server → Client  | Sync board content on join           |
| `connection-status`| Server → All     | Updated client counts                |
| `board-update`     | Teacher → Students | Live board content               |
| `board-clear`      | Teacher → Students | Clear the board                  |
| `push-media`       | Teacher → All    | Push image URL to students           |
| `send-quiz`        | Teacher → Students | Send one question or start full session |
| `quiz-submit`      | Student → Server | Submit selected answer             |
| `quiz-submitted`   | Server → Student | "Submitted" confirmation           |
| `quiz-response`    | Server → All     | Notify teacher of submission         |
| `quiz-end`         | Server → Students| Reveal correct answer after timer    |
| `quiz-session-end` | Server → All     | Full quiz session finished           |

## Deployment Notes

This app needs a **persistent Node.js process** (WebSockets require it). Static-only hosts like Vercel's default serverless setup won't work without extra configuration.

## License

MIT
