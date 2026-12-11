// Page reader for Google Sheets. Evaluate this file in the page once after every
// load, then call the functions it installs on `window`. This is the code that
// produced the logs under evidence/runs/ on 2026-12-11 (Chrome 158, macOS),
// reformatted. The selectors are Google's and can change without notice: check
// them first when a run returns empty values.
//
//   __begin(caseId, run)  call in ready mode, after the reset and before setup
//   await __before()      call after setup, before the `when` inputs
//   await __after()       call after the `when` inputs; returns the run record

window.__ev = [];
for (const type of ['keydown', 'input', 'keyup']) {
  document.addEventListener(
    type,
    (e) => window.__ev.push([Math.round(performance.now()), type, e.key || e.inputType || '', e.isTrusted]),
    true
  );
}

window.__snap = () => {
  const editor = document.querySelector('#waffle-rich-text-editor');
  const bar = document.querySelector('#t-formula-bar-input .cell-input');
  const text = (el) => (el ? el.innerText : '').replace(/\n$/, '');

  // Caret: number of characters between the start of the focused editor and the
  // selection focus. null when focus is in neither editor.
  const sel = getSelection();
  let caret = null;
  const host = [editor, bar].find((h) => h && sel.focusNode && h.contains(sel.focusNode));
  if (host) {
    const range = document.createRange();
    range.selectNodeContents(host);
    range.setEnd(sel.focusNode, sel.focusOffset);
    caret = range.toString().length;
  }

  // The reference being pointed is the underlined leaf span in the in-cell editor.
  const underlined = [...editor.querySelectorAll('span')]
    .filter((s) => /underline/.test(getComputedStyle(s).textDecorationLine) && s.children.length === 0)
    .map((s) => s.innerText);

  return {
    nameBox: document.querySelector('#t-name-box').value,
    editor: text(editor),
    formulaBar: text(bar),
    caret,
    focus: host === editor ? 'cell' : host === bar ? 'bar' : 'none',
    underlined,
  };
};

window.__begin = (caseId, run) => {
  window.__ev = [];
  window.__run = { caseId, run, startedAt: new Date().toISOString(), ready: window.__snap() };
  return 'begin ' + caseId + ' #' + run;
};

window.__before = async () => {
  await new Promise((r) => setTimeout(r, 250));
  window.__run.before = window.__snap();
  return 'before ok';
};

window.__after = async () => {
  await new Promise((r) => setTimeout(r, 400));
  const R = window.__run;
  R.after = window.__snap();
  const ev = window.__ev;
  const t0 = ev.length ? ev[0][0] : 0;
  R.events = ev.map((e) => '+' + (e[0] - t0) + ' ' + e[1] + ' ' + e[2] + (e[3] ? '' : ' UNTRUSTED'));
  return R;
};

// Environment, for evidence/runs/session.json.
({ userAgent: navigator.userAgent, lang: document.documentElement.lang, viewport: [innerWidth, innerHeight] });
