'use strict';

const PEER_PREFIX = 'quizparty-v1-';
const SHAPES = ['▲', '◆', '●', '■'];

const $ = sel => document.querySelector(sel);

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function showView(id) {
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === id));
  window.scrollTo(0, 0);
}

function showSub(root, id) {
  document.querySelectorAll(`#${root} > div`).forEach(v => v.classList.toggle('active', v.id === id));
  window.scrollTo(0, 0);
}

/* Оставляем арабские цифры для отображения, чтобы не ломать существующий код */
function faNum(n) {
  return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

/* Перевод персидских/арабских цифр с клавиатуры телефона в обычные */
function asciiDigits(s) {
  return String(s)
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

/* Русские порядковые числительные: 1 -> "1-й", 2 -> "2-й" и т.д. */
function faRank(n) {
  return `${n}-й`;
}

function joinUrl(pin) {
  return location.origin + location.pathname + '#join/' + pin;
}
