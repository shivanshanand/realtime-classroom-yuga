/**
 * Real-Time Classroom Server
 * Express + Socket.io v4 — serves static files and handles classroom events.
 */

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');

const PORT = process.env.PORT || 3000;
const CLASSROOM_ROOM = 'classroom';

// ─── Hardcoded question bank (single quiz, multiple MCQs) ───────────────────
const QUESTIONS = [
  {
    id: 'Question 1',
    question: 'What does HTML stand for?',
    options: [
      'Hyper Text Markup Language',
      'High Tech Modern Language',
      'Home Tool Markup Language',
      'Hyperlinks and Text Markup Language',
    ],
    correctAnswer: 0,
    duration: 15,
  },
  {
    id: 'Question 2',
    question: 'Which protocol powers real-time communication in this app?',
    options: ['HTTP', 'WebSocket', 'FTP', 'SMTP'],
    correctAnswer: 1,
    duration: 15,
  },
  {
    id: 'Question 3',
    question: 'Which HTML tag is used to create a hyperlink?',
    options: ['<link>', '<a>', '<href>', '<url>'],
    correctAnswer: 1,
    duration: 15,
  },
  {
    id: 'Question 4',
    question: 'Which CSS property changes the text color?',
    options: ['font-color', 'text-color', 'color', 'background-color'],
    correctAnswer: 2,
    duration: 15,
  },
  {
    id: 'Question 5',
    question: 'Which JavaScript keyword declares a block-scoped variable?',
    options: ['var', 'let', 'define', 'const & var'],
    correctAnswer: 1,
    duration: 15,
  },
];

const DEFAULT_IMAGE_URL = 'https://picsum.photos/800/600';

// ─── In-memory classroom state (no database) ──────────────────────────────
const classroomState = {
  boardContent: '',
  currentMedia: null,
  activeQuestion: null,
  quizSessionActive: false,
  connectedClients: { teacher: 0, student: 0 },
};

let activeQuestionTimeout = null;

function clearActiveQuestionTimeout() {
  if (activeQuestionTimeout) {
    clearTimeout(activeQuestionTimeout);
    activeQuestionTimeout = null;
  }
}

function findQuestionIndex(questionId) {
  return QUESTIONS.findIndex((q) => q.id === questionId);
}

/** Emit one MCQ to students and schedule auto-end timer */
function emitQuestion(teacherSocket, index) {
  const question = QUESTIONS[index];

  if (!question) {
    classroomState.activeQuestion = null;
    classroomState.quizSessionActive = false;
    io.to(CLASSROOM_ROOM).emit('quiz-session-end', {
      totalQuestions: QUESTIONS.length,
    });
    console.log('[quiz] session complete');
    return;
  }

  classroomState.activeQuestion = {
    id: question.id,
    index,
    startedAt: Date.now(),
  };

  teacherSocket.to(CLASSROOM_ROOM).emit('send-quiz', {
    id: question.id,
    question: question.question,
    options: question.options,
    duration: question.duration,
    questionNumber: index + 1,
    totalQuestions: QUESTIONS.length,
    sessionActive: classroomState.quizSessionActive,
  });

  console.log(`[quiz] sent ${question.id} (${index + 1}/${QUESTIONS.length})`);

  clearActiveQuestionTimeout();
  activeQuestionTimeout = setTimeout(() => {
    if (classroomState.activeQuestion?.id !== question.id) return;

    teacherSocket.to(CLASSROOM_ROOM).emit('quiz-end', {
      quizId: question.id,
      correctAnswer: question.correctAnswer,
      correctOption: question.options[question.correctAnswer],
      questionNumber: index + 1,
      totalQuestions: QUESTIONS.length,
    });

    classroomState.activeQuestion = null;

    if (classroomState.quizSessionActive) {
      setTimeout(() => emitQuestion(teacherSocket, index + 1), 2500);
    }
  }, question.duration * 1000);
}

// ─── Express setup ──────────────────────────────────────────────────────────
const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  pingTimeout: 60000,
  pingInterval: 25000,
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/teacher', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'teacher.html'));
});

app.get('/student', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'student.html'));
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', clients: classroomState.connectedClients });
});

app.get('/api/questions', (_req, res) => {
  res.json(
    QUESTIONS.map(({ id, question, duration }) => ({
      id,
      question,
      duration,
    }))
  );
});

// ─── Socket.io event handlers ───────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[connect] ${socket.id}`);

  let role = null;

  // Client identifies as teacher or student
  socket.on('join-classroom', ({ role: clientRole }) => {
    if (clientRole !== 'teacher' && clientRole !== 'student') {
      socket.emit('error', { message: 'Invalid role. Use "teacher" or "student".' });
      return;
    }

    role = clientRole;
    socket.join(CLASSROOM_ROOM);
    classroomState.connectedClients[role] += 1;

    console.log(`[join] ${socket.id} joined as ${role}`);

    // Send current classroom state to the joining client
    socket.emit('classroom-state', {
      boardContent: classroomState.boardContent,
      currentMedia: classroomState.currentMedia,
      connectedClients: { ...classroomState.connectedClients },
    });

    // Notify everyone about updated connection counts
    io.to(CLASSROOM_ROOM).emit('connection-status', {
      connectedClients: { ...classroomState.connectedClients },
    });
  });

  // ── Live Board ──────────────────────────────────────────────────────────
  socket.on('board-update', ({ content }) => {
    if (role !== 'teacher') {
      socket.emit('error', { message: 'Only the teacher can update the board.' });
      return;
    }

    classroomState.boardContent = content ?? '';
    socket.to(CLASSROOM_ROOM).emit('board-update', { content: classroomState.boardContent });
  });

  // ── Media Push ──────────────────────────────────────────────────────────
  socket.on('push-media', ({ url }) => {
    if (role !== 'teacher') {
      socket.emit('error', { message: 'Only the teacher can push media.' });
      return;
    }

    const mediaUrl = url || DEFAULT_IMAGE_URL;
    classroomState.currentMedia = mediaUrl;

    io.to(CLASSROOM_ROOM).emit('push-media', { url: mediaUrl });
    console.log(`[media] pushed ${mediaUrl}`);
  });

  // ── MCQ Quiz (multiple questions) ─────────────────────────────────────────
  socket.on('send-quiz', ({ questionId, quizId, startSession }) => {
    if (role !== 'teacher') {
      socket.emit('error', { message: 'Only the teacher can send a quiz.' });
      return;
    }

    clearActiveQuestionTimeout();

    if (startSession) {
      classroomState.quizSessionActive = true;
      emitQuestion(socket, 0);
      return;
    }

    classroomState.quizSessionActive = false;
    const id = questionId || quizId;
    const index = id ? findQuestionIndex(id) : 0;
    emitQuestion(socket, index >= 0 ? index : 0);
  });

  // Student quiz submission
  socket.on('quiz-submit', ({ quizId, selectedOption }) => {
    if (role !== 'student') {
      socket.emit('error', { message: 'Only students can submit quiz answers.' });
      return;
    }

    const question = QUESTIONS.find((q) => q.id === quizId);
    if (!question) {
      socket.emit('error', { message: 'Question not found.' });
      return;
    }

    const isCorrect = selectedOption === question.correctAnswer;

    socket.emit('quiz-submitted', {
      quizId,
      message: 'Submitted',
      isCorrect,
    });

    io.to(CLASSROOM_ROOM).emit('quiz-response', {
      quizId,
      question: question.question,
      selectedOption,
      isCorrect,
      timestamp: Date.now(),
    });

    console.log(`[quiz] student submitted ${quizId}: option ${selectedOption}`);
  });

  // Clear board (teacher utility)
  socket.on('board-clear', () => {
    if (role !== 'teacher') return;
    classroomState.boardContent = '';
    io.to(CLASSROOM_ROOM).emit('board-update', { content: '' });
  });

  socket.on('disconnect', (reason) => {
    console.log(`[disconnect] ${socket.id} (${reason})`);

    if (role) {
      classroomState.connectedClients[role] = Math.max(
        0,
        classroomState.connectedClients[role] - 1
      );
      io.to(CLASSROOM_ROOM).emit('connection-status', {
        connectedClients: { ...classroomState.connectedClients },
      });
    }
  });

  socket.on('error', (err) => {
    console.error(`[socket error] ${socket.id}:`, err.message);
  });
});

// ─── Start server ───────────────────────────────────────────────────────────
server.listen(PORT, () => {
  console.log(`\n  Real-Time Classroom running at http://localhost:${PORT}`);
  console.log(`  Teacher: http://localhost:${PORT}/teacher`);
  console.log(`  Student: http://localhost:${PORT}/student\n`);
});

module.exports = { app, server, io };
