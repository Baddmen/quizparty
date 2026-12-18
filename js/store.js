'use strict';

const LS_KEY = 'quizparty.quizzes.v1';

function sampleQuiz() {
  /* same as quizzes/yalda.json */
  return { id: uid(), ...JSON.parse(JSON.stringify(YALDA_QUIZ)) };
}

const YALDA_QUIZ = {
  "title": "کوییز شب یلدا",
  "questions": [
    {
      "text": "اسم دیگر شب یلدا چیست؟",
      "answers": [
        {
          "text": "شب سده",
          "correct": false
        },
        {
          "text": "شب چله",
          "correct": true
        },
        {
          "text": "چهارشنبه‌سوری",
          "correct": false
        },
        {
          "text": "جشن مهرگان",
          "correct": false
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "در تقویم ایرانی، شب یلدا بین کدام دو ماه است؟",
      "answers": [
        {
          "text": "آذر و دی",
          "correct": true
        },
        {
          "text": "آبان و آذر",
          "correct": false
        },
        {
          "text": "دی و بهمن",
          "correct": false
        },
        {
          "text": "اسفند و فروردین",
          "correct": false
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "ادامه بده: «صد دانه یاقوت، ...»",
      "answers": [
        {
          "text": "ردیف به ردیف",
          "correct": false
        },
        {
          "text": "دسته به دسته",
          "correct": true
        },
        {
          "text": "دانه به دانه",
          "correct": false
        },
        {
          "text": "شاخه به شاخه",
          "correct": false
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "وقتی می‌گوییم «زیر بغلش هندوانه گذاشت»، یعنی چه؟",
      "answers": [
        {
          "text": "بیش از حد از او تعریف کرد",
          "correct": true
        },
        {
          "text": "مسئولیتش را کمتر کرد",
          "correct": false
        },
        {
          "text": "اشتباهش را پنهان کرد",
          "correct": false
        },
        {
          "text": "او را به مهمانی دعوت کرد",
          "correct": false
        }
      ],
      "time": 30,
      "points": "standard"
    },
    {
      "text": "واژهٔ «یلدا» در ریشهٔ خود چه معنایی دارد؟",
      "answers": [
        {
          "text": "تاریکی",
          "correct": false
        },
        {
          "text": "دورهمی",
          "correct": false
        },
        {
          "text": "زایش و تولد",
          "correct": true
        },
        {
          "text": "آغاز زمستان",
          "correct": false
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "در واسا حوالی یلدا، خورشید چه می‌کند؟",
      "answers": [
        {
          "text": "چند هفته طلوع نمی‌کند",
          "correct": false
        },
        {
          "text": "دقیقاً ۱۲ ساعت بالای افق می‌ماند",
          "correct": false
        },
        {
          "text": "تمام شب بالای افق می‌ماند",
          "correct": false
        },
        {
          "text": "طلوع می‌کند؛ مدت کمی بالای افق می‌ماند",
          "correct": true
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "یلدا در پروندهٔ یونسکو به نام ایران و کدام کشور ثبت شده است؟",
      "answers": [
        {
          "text": "تاجیکستان",
          "correct": false
        },
        {
          "text": "ارمنستان",
          "correct": false
        },
        {
          "text": "افغانستان",
          "correct": true
        },
        {
          "text": "ترکیه",
          "correct": false
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "چلهٔ کوچک زمستان چند روز طول می‌کشد؟",
      "answers": [
        {
          "text": "۱۰ روز",
          "correct": false
        },
        {
          "text": "۳۰ روز",
          "correct": false
        },
        {
          "text": "۲۰ روز",
          "correct": true
        },
        {
          "text": "۴۰ روز",
          "correct": false
        }
      ],
      "time": 30,
      "points": "standard"
    },
    {
      "text": "کدام جشن فنلاندی در حوالی بلندترین روزهای سال برگزار می‌شود؟",
      "answers": [
        {
          "text": "Vappu",
          "correct": false
        },
        {
          "text": "Pääsiäinen",
          "correct": false
        },
        {
          "text": "Joulu",
          "correct": false
        },
        {
          "text": "Juhannus",
          "correct": true
        }
      ],
      "time": 20,
      "points": "standard"
    },
    {
      "text": "واژهٔ «یلدا» از کدام زبان وارد فارسی شده است؟",
      "answers": [
        {
          "text": "پهلوی",
          "correct": false
        },
        {
          "text": "عربی",
          "correct": false
        },
        {
          "text": "سریانی",
          "correct": true
        },
        {
          "text": "یونانی",
          "correct": false
        }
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
  if (!quiz.title.trim()) problems.push('• کوییز عنوان ندارد.');
  if (!quiz.questions.length) problems.push('• دست‌کم یک سؤال اضافه کنید.');
  quiz.questions.forEach((q, i) => {
    const n = i + 1;
    if (!q.text.trim()) problems.push(`• سؤال ${faNum(n)} متن ندارد.`);
    const filled = q.answers.filter(a => a.text.trim());
    if (filled.length < 2) problems.push(`• سؤال ${faNum(n)} دست‌کم ۲ گزینه لازم دارد.`);
    if (!q.answers.some(a => a.correct && a.text.trim())) problems.push(`• برای سؤال ${faNum(n)} گزینهٔ درست مشخص نشده است.`);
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
    throw new Error('این فایل، فایل کوییز نیست');
  }
  const quiz = {
    id: uid(),
    title: String(data.title).slice(0, 80),
    questions: data.questions.map(q => ({
      text: String(q.text || '').slice(0, 200),
      answers: (Array.isArray(q.answers) ? q.answers : []).slice(0, 4).map(a => ({
        text: String(a.text || '').slice(0, 100),
        correct: !!a.correct,
      })),
      time: [5, 10, 20, 30, 60, 90].includes(+q.time) ? +q.time : 20,
      points: ['standard', 'double', 'none'].includes(q.points) ? q.points : 'standard',
    })),
  };
  if (!quiz.questions.length) throw new Error('این کوییز هیچ سؤالی ندارد');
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
