'use strict';

const el = id => document.getElementById(id);
function text(id, value) { el(id).textContent = value; }
function node(tag, label, className) {
  const item = document.createElement(tag);
  if (label !== undefined) item.textContent = label;
  if (className) item.className = className;
  return item;
}
const pad = n => String(n).padStart(2, '0');
const state = {
  chip: Lab.chips.r8, language: 'asm', lesson: 0, cpu: null,
  timer: null, editing: false, dirty: false, preview: null, error: '',
  watch: 64, follow: true, answers: new Set(), answerHint: false, experiment: '',
  picture: null, video: false,
};
const source = el('source');
let markedLines = new Set();
const react = (id, fn) => { el(id).onclick = fn; };
const original = () => Lab.example(state.chip, state.language, state.lesson);
const custom = () => source.value !== original();
const free = () => custom() || state.lesson === Lab.examples.length;
const key = (lesson = state.lesson) => `${state.chip.id}:${lesson}`;
const infoAt = at => Teacher.describe(state.chip, state.cpu, at);
const inspected = () => infoAt(state.preview ?? state.cpu.address);
const lessonHelp = review => Teacher.challenge(state.chip, state.lesson, review);
const halted = () => state.cpu.halt && !state.dirty;
const fault = () => halted() && (state.cpu.last.op < 0 || state.cpu.last.op > 8 || state.cpu.last.change.startsWith('Fault'));

function announce(message) { text('announcer', message); }

function stop() {
  clearInterval(state.timer);
  state.timer = null;
}

function forgetGuess() {
  el('guess').value = '';
  text('answer', '');
  state.answerHint = false;
}

function mayReplace() {
  stop();
  render();
  return !custom() || confirm('Replace your custom program? Your edits will be lost.');
}

function buildListing() {
  const { cpu, language } = state;
  const list = el('listing');
  markedLines.clear();
  list.replaceChildren();
  list.classList.toggle('dense', language !== 'asm' || state.chip.size > 2);
  cpu.program.lines.forEach(({ raw, at }, i) => {
    const row = node('button', undefined, 'line');
    const pos = node('span', at === null ? '' : pad(at), 'offset');
    const pointer = node('span', '', 'pointer');
    pointer.setAttribute('aria-hidden', 'true');
    const code = node('span', undefined, 'src');
    const split = raw.indexOf(Lab.languages[language].comment);
    code.textContent = split < 0 ? raw : raw.slice(0, split);
    if (split >= 0) code.append(node('em', raw.slice(split)));
    row.append(pos, pointer, code);
    row.disabled = at === null;
    row.title = at === null ? '' : `Preview line ${i + 1} · byte ${at}`;
    row.onclick = () => {
      stop();
      const address = row.getAttribute('aria-current') === 'true' ? cpu.address : at;
      state.preview = state.preview === address ? null : address;
      render();
      announce(state.preview === null ? 'Following live instruction.' : `Preview. ${inspected().command}. ${inspected().text}`);
    };
    list.append(row);
  });
}

function renderVideo() {
  const { chip, cpu } = state;
  const last = cpu.last;
  if (last?.op === 2 && last.snapshot.phase === 2 && Pixels.rowAt(chip, last.address ?? last.arg) >= 0) {
    state.video = true;
  }
  el('display').hidden = !state.video || state.editing;
  if (el('display').hidden) return;
  const rows = Pixels.read(chip, cpu);
  const grid = el('videoGrid');
  const bits = rows.map(R8.bits).join('');
  if (bits === grid.dataset.bits) return;
  grid.dataset.bits = bits;
  for (let i = 0; i < 64; i++) grid.children[i].classList.toggle('lit', bits[i] === '1');
  el('display').setAttribute('aria-label', `Pixel studio. Display rows: ${rows.join(', ')}`);
}

function selectLine() {
  const { chip, cpu, preview } = state;
  const list = el('listing');
  const active = Lab.lineAt(chip, cpu, cpu.address);
  const selected = preview === null ? -1 : Lab.lineAt(chip, cpu, preview);
  const modified = new Set();
  cpu.program.bytes.forEach((byte, i) => {
    if (byte !== cpu.mem[i]) modified.add(Lab.lineAt(chip, cpu, i - i % chip.size));
  });
  // Only touch rows whose marks can have changed. A short program may have
  // hundreds of comment or blank lines, including inside a fast loop.
  const next = new Set([active, selected, ...modified]);
  next.delete(-1);
  for (const i of new Set([...markedLines, ...next])) {
    const row = list.children[i];
    const current = i === active;
    if (current !== (row.getAttribute('aria-current') === 'true')) {
      row.setAttribute('aria-current', String(current));
      row.children[1].textContent = current ? '▶' : '';
    }
    if (cpu.program.sourceMap) {
      const offset = current ? cpu.address : cpu.program.lines[i].at;
      row.children[0].textContent = offset === null ? '' : pad(offset);
    }
    row.classList.toggle('preview', selected === i);
    row.classList.toggle('overwritten', modified.has(i));
  }
  markedLines = next;
  const line = list.children[active];
  if (!line || preview !== null || state.editing) return;
  const top = line.offsetTop - list.offsetTop;
  if (top < list.scrollTop || top + line.offsetHeight > list.scrollTop + list.clientHeight + 1) {
    list.scrollTop = Math.max(0, top - list.clientHeight / 3);
  }
}

function setupBoard() {
  const { chip, language, lesson } = state;
  document.body.dataset.chip = chip.id;
  document.title = `Retro Computer Lab · ${chip.name}`;
  text('model', chip.name);
  text('chipName', chip.name);
  el('chipPicker').setAttribute('aria-label', `Change processor: ${chip.name}`);
  text('cpuTitle', `${chip.name} CPU`);
  text('lessonTitle', Lab.examples[lesson] ?? 'Free editor');
  text('lessonNumber', Lab.examples[lesson] ? `Lesson ${pad(lesson + 1)}` : 'Custom');
  el('language').value = language;
  text('languageName', Lab.languages[language].short);
  text('bitTitle', chip.width === 8 ? 'Accumulator A' : 'x1 · low byte');
  const regs = Object.keys(chip.registers(state.cpu)).map(name => {
    const reg = node('div');
    reg.append(node('dt', name), node('dd'));
    return reg;
  });
  el('registers').replaceChildren(...regs);
}

function setEditor(editing) {
  state.editing = editing;
  if (!editing) state.experiment = '';
  source.hidden = !editing;
  el('listing').hidden = editing;
  el('edit').querySelector('use').setAttribute('href', editing ? '#check' : '#editIcon');
  el('edit').querySelector('span').textContent = editing ? 'Done' : 'Edit';
  el('edit').title = editing ? 'Assemble the program' : 'Edit the program';
  if (editing) source.focus();
}

function reload(steps = 0) {
  stop();
  state.preview = null;
  forgetGuess();
  try {
    state.cpu = Lab.create(state.chip, state.language, source.value);
    state.video = state.cpu.program.bytes.some((_, i) => {
      if (i % state.chip.size) return false;
      const d = state.chip.core.decode(state.cpu, i);
      return d.op === 2 && Pixels.rowAt(state.chip, d.address ?? d.arg) >= 0;
    });
    state.error = '';
    state.dirty = false;
    state.follow = true;
    state.watch = state.video ? 224 : state.lesson === 3 ? 200 : 64;
    // Resume a teaching checkpoint by replaying it, preserving Undo and history.
    for (let i = 0; i < steps && !state.cpu.halt; i++) {
      state.watch = infoAt(state.cpu.address).watch ?? state.watch;
      state.cpu.step();
    }
    setEditor(false);
    buildListing();
  } catch (error) {
    state.dirty = true;
    state.error = error.message;
    setEditor(true);
    announce(state.error);
  }
  render();
  return !state.dirty;
}

function load(chip, language, lesson, { code, steps = 0, picture = null } = {}) {
  stop();
  Object.assign(state, { chip, language, lesson, error: '', dirty: false, preview: null, experiment: '', picture, video: false });
  source.value = picture ? Pixels.source(chip, language, picture) : code ?? original();
  state.cpu = new chip.core.CPU(chip.emit(0)[0]);
  setupBoard();
  if (source.value === '') {
    state.dirty = true;
    state.watch = 64;
    state.follow = true;
    forgetGuess();
    setEditor(true);
    render();
  } else reload(steps);
}

function renderBoard(live, status) {
  const { chip, cpu } = state;
  if (state.follow && live.watch !== undefined && live.watch < 256) state.watch = live.watch;
  text('ticks', `${cpu.ticks} clock${cpu.ticks === 1 ? '' : 's'}`);
  Object.values(chip.registers(cpu)).forEach((v, i) => {
    const dd = el('registers').children[i].lastElementChild;
    dd.textContent = pad(v);
    dd.classList.toggle('large', v > 999);
  });
  const value = chip.read(cpu, state.watch);
  text('address', `[${state.watch}]`);
  text('value', value);
  const memory = el('value').parentElement;
  memory.classList.toggle('compact', value > 99 || state.watch > 99);
  memory.classList.toggle('long', value > 999);
  el('ram').setAttribute('aria-label', `Inspect RAM. Address ${state.watch} holds ${value}`);
  const bits = R8.bits(cpu.a & 255);
  text('bits', bits);
  for (let i = 0; i < 8; i++) el('lights').children[i].classList.toggle('on', bits[i] === '1');
  const partial = cpu.phase > 0;
  let path = live.path;
  if (partial && chip.id === 'r8') path = [`RAM[${(cpu.pc - 1) & 255}]`, cpu.phase === 1 ? `IR (${cpu.ir})` : `Arg (${cpu.arg})`];
  if (partial && chip.id === 'rv') path = cpu.phase === 1 ? [`RAM[${cpu.pc}]`, 'Word'] : ['Word', `OP (${cpu.ir})`];
  if (halted()) path = [fault() ? 'Fault' : 'Halted'];
  if (state.dirty) path = ['Awaiting code'];
  const active = !cpu.halt && !state.dirty;
  el('ramWire').classList.toggle('lit', active && (partial || live.watch !== undefined));
  el('registerWire').classList.toggle('lit', active && !partial && [1,3,4,5].includes(live.op));
  el('outputWire').classList.toggle('lit', active && !partial && live.op === 6);
  text('busLabel', partial && !state.dirty ? `Clock ${cpu.phase}/3` : 'Data bus');
  const flow = el('flow');
  flow.classList.toggle('wide', path.join('').length > 16);
  flow.replaceChildren();
  path.forEach((part, i) => {
    if (i) {
      const arrow = el('try').querySelector('svg').cloneNode(true);
      if (cpu.ticks) arrow.classList.add('pulse');
      flow.append(arrow);
    }
    flow.append(node('span', part));
  });
  el('bus').setAttribute('aria-label', `${partial ? 'Last transfer' : 'On execution'}: ${path.join(' to ')}. Inspect live instruction`);
  text('out', cpu.log.join(' '));
  el('cursor').hidden = cpu.halt;
  el('outputLine').scrollLeft = el('outputLine').scrollWidth;
  text('status', status);
  text('miniStatus', status);
  const message = state.error || state.experiment;
  text('screenMessage', message);
  el('screenMessage').hidden = !message;
  el('status').parentElement.dataset.mode = status.toLowerCase();
}

function renderLesson(status) {
  const { chip, cpu, editing, preview, dirty, error } = state;
  const info = inspected();
  const peeking = preview !== null;
  const done = halted() && !peeking;
  const last = cpu.last;
  text('mode', dirty ? 'Program editor' : peeking ? 'Preview' : done ? status : cpu.phase ? `Next: ${chip.stages[cpu.phase]}` : 'Next instruction');
  text('byte', dirty ? '' : `Byte ${pad(info.at)}`);
  el('live').hidden = !peeking;
  el('instruction').hidden = dirty;
  text('instruction', info.command);
  text('meaning', dirty ? (error ? 'Check your code' : 'Editing program') : done ? (fault() ? 'Processor fault' : 'Program halted') : info.title);
  text('plain', dirty ? error || 'Press Done to load your code. Reset, Run, Step and Clock also assemble it.' :
    done ? (fault() ? last.change + ' Edit the code or reset.' : 'The screen keeps its output. Press Reset to start again, or Undo to go back.') : info.text);
  let warning = info.warning;
  if (peeking) warning = `Preview uses the current register and RAM values. Live byte: ${pad(cpu.address)}. ${warning ?? ''}`;
  if (dirty) warning = 'The board shows the previous state.';
  el('warning').hidden = !warning;
  text('warning', warning ?? '');
  text('effect', last ? `${cpu.phase ? `Clock ${cpu.phase}` : last.command} · ${last.change}` : 'Ready. Press Step to begin.');
  el('quiz').hidden = free() || editing;
  el('free').hidden = !el('quiz').hidden;
  if (!el('quiz').hidden) {
    const review = cpu.halt || (state.lesson === 0 && cpu.history.some(e => e.op === 4 && e.snapshot.phase === 2));
    text('quizMode', review ? 'Review' : 'Predict');
    text('question', lessonHelp(review)[0]);
  }
  el('earned').hidden = !state.answers.has(key());
  text('tryLabel', [2, 5].includes(state.lesson) ? 'Compare chips' : 'Try a change');
  el('nextLesson').hidden = !done;
  text('nextLesson', state.lesson === Lab.examples.length - 1 ? 'Switch chip' : 'Next lesson');
  el('restore').hidden = !custom() || !Lab.examples[state.lesson];
  text('editorHelp', `${Lab.languages[state.language].name} · ${chip.name}. ${free() ? 'Make a program, then step through it. Watch which values change.' : 'Change a number, then press Done to reload from byte zero.'}`);
  if (state.video && !editing) {
    text('editorHelp', 'Each store writes one row of pixels. Press Run to draw the picture, or click the display to open Pixel studio.');
  }
}

function render() {
  const { cpu, timer, editing, dirty } = state;
  const status = state.error || fault() ? 'Fault' : editing ? 'Editing' : timer ? 'Running' :
    cpu.halt ? 'Halted' : cpu.ticks ? 'Paused' : 'Ready';
  const run = el('run');
  run.querySelector('span').textContent = timer ? 'Pause' : 'Run';
  run.querySelector('use').setAttribute('href', timer ? '#pause' : '#play');
  run.disabled = el('step').disabled = el('clock').disabled = halted();
  el('undo').disabled = dirty || !cpu.history.length;
  el('bus').disabled = el('inspectButton').disabled = dirty;
  renderVideo();
  if (!editing) selectLine();
  renderBoard(infoAt(cpu.address), status);
  renderLesson(status);
}

function report() {
  const { cpu, chip } = state;
  const next = cpu.halt ? `Stopped. Output ${cpu.log.join(' ') || 'blank'}.` :
    `Next ${infoAt(cpu.address).command}, ${chip.stages[cpu.phase]}.`;
  announce(`${cpu.ticks} clocks. ${cpu.last?.change ?? 'Ready.'} ${chip.work} holds ${cpu.a}. ${next}`);
}

function ready() {
  state.preview = null;
  if (state.dirty && !reload()) return false;
  setEditor(false);
  return !state.cpu.halt;
}

function advance(full) {
  const automatic = Boolean(state.timer);
  if (full) state.cpu.step();
  else state.cpu.clock();
  if (state.cpu.halt) stop();
  render();
  if (!state.timer || (automatic && +el('speed').value <= 2 && !state.cpu.phase)) report();
}

function run() {
  if (state.timer) {
    stop();
    report();
  } else if (ready()) {
    state.timer = setInterval(() => advance(false), 1000 / +el('speed').value);
    announce('Running. Press Pause to stop.');
  }
  render();
}

react('run', run);
react('reset', () => { if (reload()) report(); });
for (const id of ['step', 'clock']) react(id, () => {
  stop();
  if (ready()) advance(id === 'step');
});
react('undo', () => {
  stop();
  state.preview = null;
  setEditor(false);
  state.cpu.undo();
  render();
  report();
});
react('live', () => { state.preview = null; render(); });
el('speed').onchange = event => {
  text('frequency', `${event.target.value} Hz`);
  if (state.timer) { stop(); run(); }
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.timer) { stop(); render(); }
});
el('brightness').oninput = event => {
  const value = +event.target.value;
  document.querySelector('.terminal').style.filter = `brightness(${value}%)`;
  document.querySelector('.dial i').style.transform = `rotate(${(value - 100) * 4}deg)`;
};
react('edit', () => {
  stop();
  state.preview = null;
  if (state.editing && state.dirty) { reload(); return; }
  setEditor(!state.editing);
  render();
});
source.oninput = () => {
  stop();
  state.picture = null;
  state.dirty = true;
  state.error = '';
  forgetGuess();
  render();
};
el('language').onchange = event => {
  const next = event.target.value;
  if (state.picture || mayReplace()) load(state.chip, next, state.lesson, { picture: state.picture });
  else event.target.value = state.language;
};
react('restore', () => { if (mayReplace()) load(state.chip, state.language, state.lesson); });

function hint() {
  state.answerHint = true;
  text('answer', lessonHelp()[2]);
}
react('hint', hint);
react('explain', () => {
  if (!state.answerHint) {
    hint();
    text('answer', `${lessonHelp()[2]} Press Explain again to see why.`);
  } else text('answer', lessonHelp()[3]);
});
react('try', () => {
  if ([2, 5].includes(state.lesson)) { el('compareChips').click(); return; }
  if (state.video) { el('pixelStudio').click(); return; }
  stop();
  state.preview = null;
  state.experiment = lessonHelp()[4];
  setEditor(true);
  const number = ['3', '5', '', '200'][state.lesson];
  const start = source.value.lastIndexOf(number);
  source.setSelectionRange(start, start + number.length);
  source.scrollIntoView({ block: 'center' });
  render();
});
react('nextLesson', () => {
  if (state.lesson === Lab.examples.length - 1) el('chipPicker').click();
  else load(state.chip, state.language, state.lesson + 1);
});
el('prediction').onsubmit = event => {
  event.preventDefault();
  const guess = el('guess').value.trim();
  const [, answer, clue, explanation] = lessonHelp();
  if (state.lesson === 5 && /^[-−]1$/.test(guess)) {
    text('answer', 'That is right for signed arithmetic. The screen reads the same bits as an unsigned number. What is the largest value that fits?');
    state.answerHint = true;
    return;
  }
  if (!/^\d+$/.test(guess)) { text('answer', 'Enter a whole number first.'); return; }
  state.answerHint = true;
  if (+guess === answer) {
    state.answers.add(key());
    el('earned').hidden = false;
    text('answer', `Correct! ${explanation}`);
  } else if (state.lesson === 0 && state.chip.id === 'r8' && +guess === 67) {
    text('answer', 'You added the address. Drawer 64 holds 5. Try adding that to 3.');
  } else if (state.lesson === 0 && state.chip.id === 'r8' && +guess === 5) {
    text('answer', 'LDA 64 would load 5. ADD 64 adds that 5 to what is already in A.');
  } else text('answer', `Try again. ${clue}`);
};
el('guess').oninput = () => { text('answer', ''); };

for (const [id, lang] of Object.entries(Lab.languages)) el('language').add(new Option(lang.name, id));
for (let i = 7; i >= 0; i--) {
  const light = node('span');
  light.append(node('i'), String(1 << i));
  el('lights').append(light);
}
for (let i = 0; i < 64; i++) el('videoGrid').append(node('i'));
load(Lab.chips.r8, 'asm', 0, { steps: 3 });
