'use strict';

const LS_KEY = 'quizparty.quizzes.v1';

function sampleQuiz() {
  /* same as quizzes/yalda.json */
  return { id: uid(), ...JSON.parse(JSON.stringify(YALDA_QUIZ)) };
}

const YALDA_QUIZ = {
  "title": "Новогодняя викторина",
  "questions": [
    {
      "text": "Как называется самый короткий день в году?",
      "answers": [
        { "text": "День летнего солнцестояния", "correct": false },
        { "text": "День зимнего солнцестояния", "correct": true },
        { "text": "Весеннее равноденствие", "correct": false },
        { "text": "Осеннее равноденствие", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "В каком месяце обычно отмечают Новый год в России?",
      "answers": [
        { "text": "В декабре", "correct": true },
        { "text": "В ноябре", "correct": false },
        { "text": "В январе", "correct": false },
        { "text": "В марте", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Продолжите фразу: «В лесу родилась...»",
      "answers": [
        { "text": "берёзка", "correct": false },
        { "text": "ёлочка", "correct": true },
        { "text": "сосенка", "correct": false },
        { "text": "ива", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Кто главный герой новогодних праздников в России?",
      "answers": [
        { "text": "Дед Мороз", "correct": true },
        { "text": "Санта-Клаус", "correct": false },
        { "text": "Снеговик", "correct": false },
        { "text": "Леший", "correct": false }
      ],
      "time": 30,
      "points": "standard"
    },
    {
      "text": "Что принято дарить на Новый год?",
      "answers": [
        { "text": "Подарки", "correct": true },
        { "text": "Камни", "correct": false },
        { "text": "Листья", "correct": false },
        { "text": "Песок", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Сколько дней длятся новогодние каникулы в России?",
      "answers": [
        { "text": "1 день", "correct": false },
        { "text": "3 дня", "correct": false },
        { "text": "8 дней", "correct": true },
        { "text": "30 дней", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Как называется главная ёлка страны в Москве?",
      "answers": [
        { "text": "Кремлёвская ёлка", "correct": true },
        { "text": "Красная ёлка", "correct": false },
        { "text": "Царь-ёлка", "correct": false },
        { "text": "Соборная ёлка", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Что обычно бьют в полночь на Новый год?",
      "answers": [
        { "text": "Куранты", "correct": true },
        { "text": "Барабаны", "correct": false },
        { "text": "Колокола", "correct": false },
        { "text": "Гонг", "correct": false }
      ],
      "time": 30,
      "points": "standard"
    },
    {
      "text": "Какое дерево является символом Нового года?",
      "answers": [
        { "text": "Дуб", "correct": false },
        { "text": "Берёза", "correct": false },
        { "text": "Ёлка", "correct": true },
        { "text": "Клён", "correct": false }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "Кто помогает Деду Морозу?",
      "answers": [
        { "text": "Снегурочка", "correct": true },
        { "text": "Баба-Яга", "correct": false },
        { "text": "Кощей", "correct": false },
        { "text": "Кот Леопольд", "correct": false }
      ],
      "time": 30,
      "points": "double"
    }
  ]
};

function getQuizzes() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* corrupted storage — reseed */ }
  const seed = [sampleQuiz()];
  saveQuizzes(seed);
  return seed;
}

function saveQuizzes(quizzes) {
  localStorage.setItem(LS_KEY, JSON.stringify(quizzes));
}

function getQuiz(id) {
  return getQuizzes().find(q => q.id === id) || null;
}

function upsertQuiz(quiz) {
  const all = getQuizzes();
  const i = all.findIndex(q => q.id === quiz.id);
  if (i >= 0) all[i] = quiz; else all.push(quiz);
  saveQuizzes(all);
}

function deleteQuiz(id) {
  saveQuizzes(getQuizzes().filter(q => q.id !== id));
}

function blankQuestion() {
  return {
    text: '',
    answers: [
      { text: '', correct: false }, { text: '', correct: false },
      { text: '', correct: false }, { text: '', correct: false },
    ],
    time: 20,
    points: 'standard',
  };
}

function newQuiz() {
  return { id: uid(), title: '', questions: [blankQuestion()] };
}

/* Returns a list of human-readable problems; empty list = ready to host. */
function validateQuiz(quiz) {
  const problems = [];
  if (!quiz.title.trim()) problems.push('• У квиза нет названия.');
  if (!quiz.questions.length) problems.push('• Добавьте хотя бы один вопрос.');
  quiz.questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.text.trim()) problems.push(`• У вопроса ${faNum(n)} нет текста.`);
    const filled = q.answers.filter(a => a.text.trim());
    if (filled.length < 2) problems.push(`• Для вопроса ${faNum(n)} нужно минимум 2 варианта ответа.`);
    if (!q.answers.some(a => a.correct && a.text.trim())) problems.push(`• Для вопроса ${faNum(n)} не указан правильный вариант.`);
  });
  return problems;
}

/* Strip empty answer slots before playing/exporting. */
function normalizeQuiz(quiz) {
  return {
    ...quiz,
    questions: quiz.questions.map(q => ({
      ...q,
      answers: q.answers.filter(a => a.text.trim()),
    })),
  };
}

function importQuizJson(text) {
  const data = JSON.parse(text);
  if (!data || typeof data.title !== 'string' || !Array.isArray(data.questions)) {
    throw new Error('Этот файл не является файлом квиза');
  }
  const quiz = {
    id: uid(),
    title: String(data.title).slice(0, 80),
    questions: data.questions.map(q => ({
      text: String(q.text || '').slice(0, 200),
        image:
          typeof q.image === 'string' &&
          /^data:image\/(jpeg|png|webp);base64,/.test(q.image)
          ? q.image
          : '',
      answers: (Array.isArray(q.answers) ? q.answers : []).slice(0, 4).map(a => ({
        text: String(a.text || '').slice(0, 100),
        correct: !!a.correct,
      })),
      time: [5, 10, 20, 30, 60, 90].includes(+q.time) ? +q.time : 20,
      points: ['standard', 'double', 'none'].includes(q.points) ? q.points : 'standard',
    })),
  };
  if (!quiz.questions.length) throw new Error('В этом квизе нет ни одного вопроса');
  return quiz;
}

function exportQuiz(quiz) {
  const clean = normalizeQuiz(quiz);
  delete clean.id;
  const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (quiz.title.trim() || 'quiz').replace(/[^\p{L}\p{N}\- ]+/gu, '').replace(/ +/g, '-').toLowerCase() + '.quizparty.json';
  a.click();
  URL.revokeObjectURL(a.href);
}
