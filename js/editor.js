'use strict';

/* Quiz editor. Edits `edQuiz` in place and auto-saves to localStorage on every change. */
let edQuiz = null;
let edIndex = 0;

function renderEditor(quizId) {
  edQuiz = getQuiz(quizId);
  if (!edQuiz) { location.hash = 'library'; return; }
  edIndex = 0;
  showView('view-editor');
  $('#ed-title').value = edQuiz.title;
  edRenderTabs();
  edRenderQuestion();
}

function edSave() {
  if (edQuiz) upsertQuiz(edQuiz);
}

function edRenderTabs() {
  $('#ed-qlist').innerHTML = edQuiz.questions.map((q, i) => `
    <button class="q-tab ${i === edIndex ? 'sel' : ''}" data-i="${i}">
      <small>${faNum(i + 1)}</small>${esc(q.text.trim() || 'Вопрос без названия')}
    </button>`).join('');
}

function edRenderQuestion() {
  const q = edQuiz.questions[edIndex];
  if (!q) return;
  $('#ed-qlabel').textContent = `Вопрос ${faNum(edIndex + 1)} из ${faNum(edQuiz.questions.length)}`;
  $('#ed-qtext').value = q.text;
  $('#ed-qtime').value = String(q.time);
  $('#ed-qpoints').value = q.points;

  // Предпросмотр картинки вопроса
  const preview = $('#ed-qimage-preview');
  const removeButton = $('#ed-qimage-remove');

  if (q.image) {
    preview.src = q.image;
    preview.hidden = false;
    removeButton.hidden = false;
  } else {
    preview.removeAttribute('src');
    preview.hidden = true;
    removeButton.hidden = true;
  }

  $('#ed-qimage').value = '';

  $('#ed-answers').innerHTML = q.answers.map((a, i) => `
    <div class="ans-row" data-i="${i}">
      <div class="ans-swatch c${i}">${SHAPES[i]}</div>
      <input type="text" maxlength="100" placeholder="Вариант ${faNum(i + 1)}${i >= 2 ? ' (необязательно)' : ''}" dir="auto" value="${esc(a.text)}">
      <input type="checkbox" title="Правильный вариант" ${a.correct ? 'checked' : ''}>
      ${q.answers.length > 2 ? '<button class="btn sm" data-act="rm" title="Удалить">✕</button>' : ''}
    </div>`).join('');
  $('#ed-adda').style.display = q.answers.length < 4 ? '' : 'none';
}

function initEditorEvents() {
  $('#ed-title').addEventListener('input', e => {
    if (!edQuiz) return;
    edQuiz.title = e.target.value;
    edSave();
  });

  $('#ed-qlist').addEventListener('click', e => {
    const tab = e.target.closest('.q-tab');
    if (!tab) return;
    edIndex = +tab.dataset.i;
    edRenderTabs();
    edRenderQuestion();
  });

  $('#ed-addq').addEventListener('click', () => {
    edQuiz.questions.push(blankQuestion());
    edIndex = edQuiz.questions.length - 1;
    edSave(); edRenderTabs(); edRenderQuestion();
  });

  $('#ed-qtext').addEventListener('input', e => {
    edQuiz.questions[edIndex].text = e.target.value;
    edSave(); edRenderTabs();
  });

  // Загрузка изображения
  $('#ed-qimage').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      alert('Выберите файл изображения');
      return;
    }

    const oldImage = edQuiz.questions[edIndex].image;

    try {
      const image = await compressQuestionImage(file);
      edQuiz.questions[edIndex].image = image;
      edSave();
      edRenderQuestion();
    } catch (error) {
      edQuiz.questions[edIndex].image = oldImage;
      alert(error.message);
    }
  });

  // Удаление изображения
  $('#ed-qimage-remove').addEventListener('click', () => {
    delete edQuiz.questions[edIndex].image;
    edSave();
    edRenderQuestion();
  });

  $('#ed-qtime').addEventListener('change', e => {
    edQuiz.questions[edIndex].time = +e.target.value;
    edSave();
  });
  $('#ed-qpoints').addEventListener('change', e => {
    edQuiz.questions[edIndex].points = e.target.value;
    edSave();
  });

  $('#ed-answers').addEventListener('input', e => {
    const row = e.target.closest('.ans-row');
    if (!row) return;
    const a = edQuiz.questions[edIndex].answers[+row.dataset.i];
    if (e.target.type === 'text') a.text = e.target.value;
    if (e.target.type === 'checkbox') a.correct = e.target.checked;
    edSave();
  });
  $('#ed-answers').addEventListener('click', e => {
    const btn = e.target.closest('button[data-act="rm"]');
    if (!btn) return;
    const row = btn.closest('.ans-row');
    edQuiz.questions[edIndex].answers.splice(+row.dataset.i, 1);
    edSave(); edRenderQuestion();
  });
  $('#ed-adda').addEventListener('click', () => {
    const q = edQuiz.questions[edIndex];
    if (q.answers.length < 4) q.answers.push({ text: '', correct: false });
    edSave(); edRenderQuestion();
  });

  $('#ed-qup').addEventListener('click', () => edMoveQuestion(-1));
  $('#ed-qdown').addEventListener('click', () => edMoveQuestion(1));
  $('#ed-qdup').addEventListener('click', () => {
    const copy = JSON.parse(JSON.stringify(edQuiz.questions[edIndex]));
    edQuiz.questions.splice(edIndex + 1, 0, copy);
    edIndex++;
    edSave(); edRenderTabs(); edRenderQuestion();
  });
  $('#ed-qdel').addEventListener('click', () => {
    if (edQuiz.questions.length === 1) {
      edQuiz.questions[0] = blankQuestion();
    } else {
      edQuiz.questions.splice(edIndex, 1);
      edIndex = Math.min(edIndex, edQuiz.questions.length - 1);
    }
    edSave(); edRenderTabs(); edRenderQuestion();
  });

  $('#ed-export').addEventListener('click', () => exportQuiz(edQuiz));
  $('#ed-host').addEventListener('click', () => { location.hash = 'host/' + edQuiz.id; });
}

function edMoveQuestion(dir) {
  const to = edIndex + dir;
  if (to < 0 || to >= edQuiz.questions.length) return;
  const [q] = edQuiz.questions.splice(edIndex, 1);
  edQuiz.questions.splice(to, 0, q);
  edIndex = to;
  edSave(); edRenderTabs(); edRenderQuestion();
}

// Сжатие изображения перед сохранением
function compressQuestionImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onerror = () => {
      reject(new Error('Не удалось прочитать файл'));
    };

    reader.onload = () => {
      const img = new Image();

      img.onerror = () => {
        reject(new Error('Не удалось открыть изображение'));
      };

      img.onload = () => {
        const maxSize = 1200;
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));

        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);

        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const result = canvas.toDataURL('image/jpeg', 0.72);

        if (result.length > 900000) {
          reject(new Error('Изображение слишком большое. Выберите фотографию поменьше.'));
          return;
        }

        resolve(result);
      };

      img.src = reader.result;
    };

    reader.readAsDataURL(file);
  });
}
