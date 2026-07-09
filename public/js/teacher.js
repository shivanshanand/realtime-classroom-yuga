/**
 * Teacher Dashboard — Socket.io client
 * Handles live board, media push, and quiz dispatch.
 */

(function () {
  'use strict';

  // ─── DOM refs ─────────────────────────────────────────────────────────────
  const boardInput = document.getElementById('board-input');
  const boardPreview = document.getElementById('board-preview');
  const clearBoardBtn = document.getElementById('clear-board-btn');
  const pushImageBtn = document.getElementById('push-image-btn');
  const questionSelect = document.getElementById('question-select');
  const sendQuestionBtn = document.getElementById('send-question-btn');
  const startQuizSessionBtn = document.getElementById('start-quiz-session-btn');
  const connectionStatus = document.getElementById('connection-status');
  const clientCount = document.getElementById('client-count');
  const quizResponses = document.getElementById('quiz-responses');

  // ─── Socket.io with reconnection ────────────────────────────────────────────
  const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,
  });

  let debounceTimer = null;
  let questions = [];

  // ─── Load question bank from server ───────────────────────────────────────
  async function loadQuestions() {
    try {
      const res = await fetch('/api/questions');
      questions = await res.json();

      questionSelect.innerHTML = '';
      questions.forEach((q, index) => {
        const option = document.createElement('option');
        option.value = q.id;
        option.textContent = `${index + 1}. ${q.question}`;
        questionSelect.appendChild(option);
      });

      sendQuestionBtn.disabled = false;
      startQuizSessionBtn.disabled = false;

      const descEl = document.getElementById('quiz-desc');
      if (descEl) {
        descEl.textContent = `Send one question or run all ${questions.length} in sequence.`;
      }
    } catch (err) {
      console.error('[teacher] failed to load questions:', err);
      questionSelect.innerHTML = '<option value="">Failed to load questions</option>';
    }
  }

  loadQuestions();

  // ─── Connection status UI ─────────────────────────────────────────────────
  function setStatus(state, label) {
    connectionStatus.className = `status-badge status-${state}`;
    connectionStatus.textContent = label;
  }

  socket.on('connect', () => {
    setStatus('connected', 'Connected');
    socket.emit('join-classroom', { role: 'teacher' });
  });

  socket.on('disconnect', (reason) => {
    setStatus('disconnected', 'Disconnected');
    console.warn('[teacher] disconnected:', reason);
  });

  socket.on('connect_error', (err) => {
    setStatus('disconnected', 'Connection error');
    console.error('[teacher] connect_error:', err.message);
  });

  socket.on('reconnect_attempt', () => {
    setStatus('connecting', 'Reconnecting…');
  });

  socket.on('reconnect', () => {
    setStatus('connected', 'Connected');
    socket.emit('join-classroom', { role: 'teacher' });
  });

  socket.on('error', ({ message }) => {
    console.error('[teacher] server error:', message);
    alert(message);
  });

  socket.on('classroom-state', ({ boardContent }) => {
    if (boardContent && !boardInput.value) {
      boardInput.value = boardContent;
      boardPreview.textContent = boardContent;
    }
  });

  socket.on('connection-status', ({ connectedClients }) => {
    clientCount.textContent = `Students: ${connectedClients.student}`;
  });

  // ─── Live Board ───────────────────────────────────────────────────────────
  function emitBoardUpdate(content) {
    boardPreview.textContent = content;
    socket.emit('board-update', { content });
  }

  boardInput.addEventListener('input', () => {
    const content = boardInput.value;
    boardPreview.textContent = content;

    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      socket.emit('board-update', { content });
    }, 80);
  });

  clearBoardBtn.addEventListener('click', () => {
    boardInput.value = '';
    emitBoardUpdate('');
    socket.emit('board-clear');
  });

  // ─── Media Push ───────────────────────────────────────────────────────────
  pushImageBtn.addEventListener('click', () => {
    pushImageBtn.disabled = true;
    pushImageBtn.textContent = 'Pushing…';

    socket.emit('push-media', {
      url: 'https://picsum.photos/800/600',
    });

    setTimeout(() => {
      pushImageBtn.disabled = false;
      pushImageBtn.textContent = 'Push Image';
    }, 800);
  });

  // ─── Send Question / Full Quiz Session ────────────────────────────────────
  function disableQuizButtons(ms) {
    sendQuestionBtn.disabled = true;
    startQuizSessionBtn.disabled = true;
    setTimeout(() => {
      sendQuestionBtn.disabled = questions.length === 0;
      startQuizSessionBtn.disabled = questions.length === 0;
    }, ms);
  }

  sendQuestionBtn.addEventListener('click', () => {
    const questionId = questionSelect.value;
    if (!questionId) return;

    disableQuizButtons(1500);
    socket.emit('send-quiz', { questionId });
  });

  startQuizSessionBtn.addEventListener('click', () => {
    disableQuizButtons(3000);
    socket.emit('send-quiz', { startSession: true });
  });

  socket.on('quiz-session-end', ({ totalQuestions }) => {
    const empty = quizResponses.querySelector('.empty-state');
    if (empty) empty.remove();

    const li = document.createElement('li');
    li.textContent = `Quiz session finished — ${totalQuestions} questions sent`;
    quizResponses.prepend(li);
  });

  // ─── Quiz responses from students ─────────────────────────────────────────
  socket.on('quiz-response', ({ quizId, question, selectedOption, isCorrect, timestamp }) => {
    const empty = quizResponses.querySelector('.empty-state');
    if (empty) empty.remove();

    const li = document.createElement('li');
    li.className = isCorrect ? 'correct' : 'incorrect';
    li.textContent = `[${quizId}] Option ${selectedOption + 1} — ${isCorrect ? 'Correct ✓' : 'Incorrect ✗'} (${new Date(timestamp).toLocaleTimeString()})`;
    li.title = question;
    quizResponses.prepend(li);
  });
})();
