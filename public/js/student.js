/**
 * Student View — Socket.io client
 * Mirrors live board, receives media, handles quiz modal + timer.
 */

(function () {
  'use strict';

  // ─── DOM refs ─────────────────────────────────────────────────────────────
  const boardDisplay = document.getElementById('board-display');
  const mediaContainer = document.getElementById('media-container');
  const connectionStatus = document.getElementById('connection-status');
  const quizModal = document.getElementById('quiz-modal');
  const quizOverlay = document.getElementById('quiz-overlay');
  const quizQuestion = document.getElementById('quiz-question');
  const quizProgress = document.getElementById('quiz-progress');
  const quizOptions = document.getElementById('quiz-options');
  const quizForm = document.getElementById('quiz-form');
  const quizSubmitBtn = document.getElementById('quiz-submit-btn');
  const quizTimer = document.getElementById('quiz-timer');
  const quizFeedback = document.getElementById('quiz-feedback');
  const quizResult = document.getElementById('quiz-result');

  // ─── Socket.io with reconnection ────────────────────────────────────────────
  const socket = io({
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,
  });

  let activeQuizId = null;
  let timerInterval = null;
  let closeModalTimer = null;
  let timeLeft = 0;
  let hasSubmitted = false;
  let inQuizSession = false;

  // ─── Connection status UI ─────────────────────────────────────────────────
  function setStatus(state, label) {
    connectionStatus.className = `status-badge status-${state}`;
    connectionStatus.textContent = label;
  }

  socket.on('connect', () => {
    setStatus('connected', 'Connected');
    socket.emit('join-classroom', { role: 'student' });
  });

  socket.on('disconnect', (reason) => {
    setStatus('disconnected', 'Disconnected');
    console.warn('[student] disconnected:', reason);
  });

  socket.on('connect_error', (err) => {
    setStatus('disconnected', 'Connection error');
    console.error('[student] connect_error:', err.message);
  });

  socket.on('reconnect_attempt', () => {
    setStatus('connecting', 'Reconnecting…');
  });

  socket.on('reconnect', () => {
    setStatus('connected', 'Connected');
    socket.emit('join-classroom', { role: 'student' });
  });

  socket.on('error', ({ message }) => {
    console.error('[student] server error:', message);
  });

  // ─── Sync state on (re)join ───────────────────────────────────────────────
  socket.on('classroom-state', ({ boardContent, currentMedia }) => {
    if (boardContent) updateBoard(boardContent);
    if (currentMedia) showMedia(currentMedia);
  });

  // ─── Live Board ───────────────────────────────────────────────────────────
  function updateBoard(content) {
    if (!content || content.trim() === '') {
      boardDisplay.innerHTML = '<p class="empty-state">Waiting for teacher to start writing…</p>';
      return;
    }
    boardDisplay.textContent = content;
  }

  socket.on('board-update', ({ content }) => {
    updateBoard(content);
  });

  // ─── Media Push ───────────────────────────────────────────────────────────
  function showMedia(url) {
    mediaContainer.innerHTML = '';
    const img = document.createElement('img');
    img.src = url;
    img.alt = 'Shared classroom media';
    img.loading = 'lazy';
    img.onerror = () => {
      mediaContainer.innerHTML = '<p class="empty-state">Failed to load image</p>';
    };
    mediaContainer.appendChild(img);
  }

  socket.on('push-media', ({ url }) => {
    showMedia(url);
  });

  // ─── Quiz Modal ───────────────────────────────────────────────────────────
  function clearTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function clearCloseModalTimer() {
    if (closeModalTimer) {
      clearTimeout(closeModalTimer);
      closeModalTimer = null;
    }
  }

  function resetQuizUI() {
    clearTimer();
    clearCloseModalTimer();
    activeQuizId = null;
    hasSubmitted = false;
    quizOptions.innerHTML = '';
    quizProgress.textContent = '';
    quizFeedback.className = 'quiz-feedback hidden';
    quizFeedback.textContent = '';
    quizResult.className = 'quiz-result hidden';
    quizResult.textContent = '';
    quizSubmitBtn.disabled = false;
    quizTimer.className = 'quiz-timer';
    quizTimer.textContent = '15';
  }

  function closeQuizModal() {
    quizModal.classList.add('hidden');
    quizOverlay.classList.add('hidden');
    resetQuizUI();
  }

  function startTimer(duration) {
    timeLeft = duration;
    quizTimer.textContent = timeLeft;

    timerInterval = setInterval(() => {
      timeLeft -= 1;
      quizTimer.textContent = timeLeft;

      if (timeLeft <= 10) {
        quizTimer.classList.add('warning');
      }

      if (timeLeft <= 0) {
        clearTimer();
        quizTimer.textContent = '0';
        quizTimer.classList.add('expired');
        quizSubmitBtn.disabled = true;

        // Disable all radio inputs when time is up
        quizOptions.querySelectorAll('input').forEach((input) => {
          input.disabled = true;
        });
      }
    }, 1000);
  }

  function openQuiz({ id, question, options, duration, questionNumber, totalQuestions, sessionActive }) {
    resetQuizUI();
    activeQuizId = id;
    hasSubmitted = false;
    inQuizSession = Boolean(sessionActive);

    if (questionNumber && totalQuestions) {
      quizProgress.textContent = sessionActive
        ? `Question ${questionNumber} of ${totalQuestions}`
        : `${id} · ${questionNumber}/${totalQuestions}`;
    } else {
      quizProgress.textContent = id;
    }

    quizQuestion.textContent = question;

    options.forEach((optionText, index) => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'quiz-option';
      radio.value = String(index);

      const span = document.createElement('span');
      span.textContent = optionText;

      label.appendChild(radio);
      label.appendChild(span);
      quizOptions.appendChild(label);
    });

    quizModal.classList.remove('hidden');
    quizOverlay.classList.remove('hidden');
    startTimer(duration);
  }

  socket.on('send-quiz', (quizData) => {
    openQuiz(quizData);
  });

  socket.on('quiz-end', ({ quizId, correctAnswer, correctOption, questionNumber, totalQuestions }) => {
    if (activeQuizId !== quizId) return;

    clearTimer();
    quizSubmitBtn.disabled = true;
    quizOptions.querySelectorAll('input').forEach((input) => {
      input.disabled = true;
    });

    quizResult.classList.remove('hidden');
    const progress = questionNumber && totalQuestions ? ` (Q${questionNumber}/${totalQuestions})` : '';
    quizResult.innerHTML = `<strong>Time's up!</strong>${progress} Correct answer: <em>${correctOption}</em> (Option ${correctAnswer + 1})`;

    // Auto-close only for single-question mode; session waits for next send-quiz
    clearCloseModalTimer();
    if (!inQuizSession) {
      closeModalTimer = setTimeout(closeQuizModal, 4000);
    }
  });

  socket.on('quiz-session-end', () => {
    inQuizSession = false;
    clearCloseModalTimer();
    closeModalTimer = setTimeout(closeQuizModal, 3000);
  });

  quizForm.addEventListener('submit', (e) => {
    e.preventDefault();

    if (hasSubmitted || !activeQuizId) return;

    const selected = quizForm.querySelector('input[name="quiz-option"]:checked');
    if (!selected) {
      alert('Please select an answer before submitting.');
      return;
    }

    hasSubmitted = true;
    quizSubmitBtn.disabled = true;
    quizOptions.querySelectorAll('input').forEach((input) => {
      input.disabled = true;
    });

    socket.emit('quiz-submit', {
      quizId: activeQuizId,
      selectedOption: parseInt(selected.value, 10),
    });
  });

  socket.on('quiz-submitted', ({ message }) => {
    quizFeedback.classList.remove('hidden');
    quizFeedback.classList.add('success');
    quizFeedback.textContent = message;
  });

  // Close modal if user clicks overlay (only after quiz ended or submitted)
  quizOverlay.addEventListener('click', () => {
    if (hasSubmitted || timeLeft <= 0) {
      closeQuizModal();
    }
  });
})();
