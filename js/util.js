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

/* Persian digits for display: faNum(120) -> "۱۲۰" */
function faNum(n) {
  return String(n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);
}

/* Persian/Arabic digits typed on a phone keyboard -> ASCII digits */
function asciiDigits(s) {
  return String(s)
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
}

/* "اول", "دوم", "سوم", otherwise "۴ام" */
function faRank(n) {
  return ['اول', 'دوم', 'سوم'][n - 1] || faNum(n) + 'ام';
}

function joinUrl(pin) {
  return location.origin + location.pathname + '#join/' + pin;
}
