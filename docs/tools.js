'use strict';

const panel = el('panel');

function openPanel(id, title) {
  text('panelTitle', title);
  el('copyStep').hidden = id !== 'comparison';
  for (const section of el('panelBody').children) section.hidden = section.id !== id;
  if (!panel.open) {
    stop();
    render();
    panel.showModal();
  }
  panel.scrollTop = 0;
}
react('dismiss', () => panel.close());
panel.onclick = event => {
  if (event.target !== panel) return;
  const r = panel.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close();
};

function choice(title, description, active, select) {
  const button = node('button', undefined, 'choice');
  const label = node('span');
  label.append(node('b', title), description);
  button.append(label);
  button.setAttribute('aria-current', String(active));
  button.onclick = select;
  return button;
}
react('chipPicker', () => {
  const list = el('chipList');
  list.replaceChildren();
  for (const chip of Object.values(Lab.chips)) {
    const current = state.chip === chip;
    const item = choice(`${chip.id === 'r8' ? 'Retro' : 'Modern'} · ${chip.width}-bit`, chip.about, current, () => {
      if (current) { panel.close(); return; }
      // A high-level program is portable. Native assembly belongs to its chip.
      const portable = state.picture || (state.language !== 'asm' && custom());
      if (!portable && !mayReplace()) return;
      panel.close();
      load(chip, state.language, state.lesson, { picture: state.picture, code: portable ? source.value : undefined });
      announce(`${chip.name}. ${chip.width} bits. Program reloaded.`);
    });
    item.prepend(node('span', chip.name, 'package'));
    if (current) item.append(node('strong', '✓'));
    list.append(item);
  }
  openPanel('chips', 'Choose a processor');
});

react('lessonPicker', () => {
  const list = el('lessonList');
  list.replaceChildren();
  const labels = ['Add two values using a memory drawer.', 'Repeat instructions until a register reaches zero.',
    'Find out what happens after 255.', 'Save a number and bring it back.',
    'Paint an 8 × 8 picture by writing numbers to RAM.', 'Subtract 1 from 0 and read the same bits two ways.',
    'Start with a blank program.'];
  const solved = Lab.examples.filter((_, i) => state.answers.has(key(i))).length;
  text('progress', `${state.chip.name} · ${solved} of ${Lab.examples.length} predictions solved this session`);
  [...Lab.examples, 'Free editor'].forEach((name, i) => {
    const item = choice(name, labels[i], state.lesson === i, () => {
      if (!mayReplace()) return;
      panel.close();
      load(state.chip, state.language, i);
      announce(`${name}. Start at byte zero.`);
    });
    item.prepend(node('small', Lab.examples[i] ? pad(i + 1) : '>_'));
    if (state.answers.has(key(i))) item.append(node('strong', '✓ Solved'));
    list.append(item);
  });
  openPanel('lessons', 'Choose a lesson');
});

function renderMemory() {
  const { cpu, watch, chip } = state;
  const fmt = n => el('hex').checked ? n.toString(16).toUpperCase().padStart(2, '0') : pad(n);
  const bytes = cpu.mem;
  const binary = R8.bits(bytes[watch]);
  text('memoryInfo', `RAM[${watch}] = ${bytes[watch]} · ${binary}` +
    (chip.size === 4 ? ` · Word: ${chip.read(cpu, watch)}` : ''));
  text('memoryKey', `Each drawer shows its address above its value. Shaded drawers contain the program. The outline marks PC (${cpu.pc}). ` +
    (chip.size === 4 ? 'The board follows whole words, so it selects the start of each four-byte group. ' : '') +
    (el('hex').checked ? 'The grid uses hexadecimal. 40 in hex means 64 in decimal.' : 'The grid uses decimal numbers.'));
  el('follow').checked = state.follow;
  el('watch').value = watch;
  const grid = el('grid');
  for (let i = 0; i < bytes.length; i++) {
    let cell = grid.children[i];
    if (!cell) {
      cell = node('button');
      cell.onclick = () => setWatch(i);
      grid.append(cell);
    }
    cell.setAttribute('aria-label', `Address ${i}, value ${bytes[i]}`);
    cell.classList.toggle('selected', watch === i);
    cell.classList.toggle('pointer', cpu.pc === i);
    cell.classList.toggle('program-byte', i < cpu.program.bytes.length);
    cell.replaceChildren(node('small', fmt(i)), fmt(bytes[i]));
  }
}
function setWatch(at) {
  state.watch = state.chip.size === 4 ? at - at % 4 : at;
  state.follow = false;
  render();
  renderMemory();
}
react('ram', () => {
  openPanel('memory', 'RAM · 256 bytes');
  renderMemory();
});
el('watch').onchange = event => {
  if (event.target.reportValidity()) setWatch(+event.target.value);
};
el('follow').onchange = event => {
  state.follow = event.target.checked;
  render();
  renderMemory();
};
el('hex').onchange = renderMemory;

function inspector() {
  const { cpu, chip, preview } = state;
  const info = inspected();
  const { at, op, arg, command, path, title, kind, opcode } = info;
  const bytes = Array.from({ length: chip.size }, (_, i) => cpu.mem[(at + i) & 255]);
  const binary = bytes.map(R8.bits).join(' ');
  const line = Lab.lineAt(chip, cpu, at);
  const row = cpu.program.lines[line];
  const phase = cpu.halt ? 'Stopped' : chip.stages[cpu.phase];
  const fields = [
    ['Source', row ? `Line ${line + 1} · ${row.raw}` : 'Outside the original instructions'],
    ['Address', `Byte ${at}`],
    ['Opcode', `${opcode} · ${chip.core.ops[op] ?? 'unknown'}`],
    ['Operand', chip.id === 'r8' ? `${kind} · ${arg}` : kind],
    ['RAM bytes', binary],
    ['Transfer', path.join(' → ')],
    ['On execution', info.change ?? info.text],
    ['Live CPU', `${phase} · ${cpu.ticks} clocks`],
  ];
  if (chip.width === 32) {
    fields.push(['x1 · 32 bits', cpu.a.toString(2).padStart(32, '0').match(/.{8}/g).join(' ')]);
    fields.push(['Other registers', Array.from(cpu.x, (v, i) => i > 2 && v ? `x${i}: ${v}` : '').filter(Boolean).join(', ') || 'x3–x31 are zero']);
  }
  const dl = node('dl');
  for (const [label, value] of fields) dl.append(node('dt', label), node('dd', value));
  el('decoded').replaceChildren(node('h3', `${command} · ${title}`));
  if (info.warning) el('decoded').append(node('p', info.warning));
  el('decoded').append(dl);
  el('circuit').hidden = !info.add;
  const list = el('machineList');
  list.replaceChildren();
  for (let i = 0; i < cpu.program.bytes.length; i += chip.size) {
    const inst = infoAt(i);
    const from = Lab.lineAt(chip, cpu, i);
    const item = node('button', `${pad(i)}  ${inst.command}  ·  line ${from + 1}${inst.written ? ' (overwritten)' : ''}`);
    item.setAttribute('aria-pressed', String(at === i));
    item.onclick = () => { state.preview = i; render(); inspector(); el('dismiss').focus(); };
    list.append(item);
  }
  el('assembly').open = state.language !== 'asm';
  openPanel('inspector', preview === null ? 'Instruction inspector' : 'Preview · live register values');
}
react('instruction', inspector);
react('inspectButton', inspector);
react('bus', () => { state.preview = null; inspector(); });

function renderEvents() {
  const list = el('events');
  const entries = state.cpu.history.filter(e => el('fetches').checked || e.snapshot.phase === 2 || e.change.startsWith('Fault'));
  list.replaceChildren();
  if (!entries.length) list.append(node('li', 'No completed instructions yet.'));
  for (const entry of entries.reverse()) {
    const item = node('li');
    item.append(node('strong', `Clock ${entry.tick} · byte ${pad(entry.at)} · ${entry.command}`), entry.change);
    list.append(item);
  }
}
react('history', () => { openPanel('timeline', 'Execution history'); renderEvents(); });
el('fetches').onchange = renderEvents;

function showGuide(tab) {
  openPanel('manual', 'Lab guide');
  document.querySelectorAll('#manual [data-guide]').forEach(button => {
    const selected = button.dataset.guide === tab;
    button.setAttribute('aria-pressed', String(selected));
    el(button.dataset.guide).hidden = !selected;
  });
  const { chip } = state;
  const rv = chip.id === 'rv';
  const help = rv ?
    'This RV32I subset has 32 registers. x0 always reads zero. x1 is our working register; the lights show its low byte. OP is the 7-bit opcode. Each instruction is a four-byte word. The lab models fetch, decode and execute. A load or store uses an address divisible by four from 0 to 252. ECALL prints x1 and EBREAK stops in this environment.' :
    'A is the accumulator. The lights show its eight bits. Each instruction takes two bytes. The first clock reads the opcode into IR, the second reads the operand into Arg. PC advances after each read. The third clock executes. Even HLT and OUT have a second byte, padded with zero.';
  text('modelHelp', `${help} Program and data share 256 bytes of RAM. A store can rewrite an instruction. The three stages are a teaching model.`);
  const commands = el('commands');
  commands.replaceChildren(node('h3', rv ? 'RV32I · teaching subset' : 'R8 · nine commands'));
  const guides = rv ? Teacher.modern : Teacher.retro;
  const samples = rv ? ['EBREAK', 'ADDI x1, x0, 5', 'SW x1, 64(x0)', 'LW x2, 64(x0)', 'ADD x1, x1, x2',
    'SUB x1, x1, x2', 'ECALL', 'JAL x0, 0', 'BNE x1, x0, 12'] :
    ['HLT', 'LDI 5', 'STA 64', 'LDA 64', 'ADD 64', 'SUB 64', 'OUT', 'JMP 0', 'JNZ 6'];
  guides.forEach(([name, description], i) => {
    const entry = node('div', undefined, 'guide-row');
    entry.append(node('code', `${rv ? '' : i + ' · '}${samples[i]}`), node('strong', name), node('div', description));
    commands.append(entry);
  });
  text('langTitle', `${chip.name} assembly`);
  text('langHelp', rv ? 'Use x0 to x31. Write one instruction per line. Separate operands with commas. Branch to byte addresses or labels such as loop: using BNE x1, x0, loop. Start comments with ; or #.' :
    'Write one command per line. Use decimal numbers from 0 to 255. Names are case-insensitive. Start comments with ;. Jump targets are byte addresses. Up to 128 instructions fit.');
  el('samples').replaceChildren();
  for (const [id, lang] of Object.entries(Lab.languages)) {
    el('samples').append(node('h3', lang.name), node('pre', Lab.example(chip, id, 0)));
  }
  if (tab === 'binary') {
    studio.byte = state.cpu.a & 255;
    renderStudio();
    renderAdder();
  }
}
react('guideButton', () => showGuide('start'));
react('syntax', () => showGuide('languages'));
react('ledPanel', () => showGuide('binary'));
document.querySelectorAll('[data-guide]').forEach(button => button.onclick = () => showGuide(button.dataset.guide));
const motion = el('motion');
motion.checked = !matchMedia('(prefers-reduced-motion: reduce)').matches;
motion.onchange = () => document.body.classList.toggle('animate', motion.checked);
motion.onchange();

const studio = { byte: 0, frames: [] };
for (let i = 7; i >= 0; i--) {
  const button = node('button');
  button.setAttribute('aria-label', `Toggle ${1 << i}`);
  button.onclick = () => { studio.byte ^= 1 << i; renderStudio(); };
  el('switches').append(button);
}
function renderStudio() {
  const { byte, frames } = studio;
  const weights = [];
  [...el('switches').children].forEach((button, i) => {
    const value = 1 << (7 - i), enabled = !!(byte & value);
    button.setAttribute('aria-pressed', String(enabled));
    button.replaceChildren(node('b', enabled ? 1 : 0), String(value));
    if (enabled) weights.push(value);
  });
  text('sumBits', `${weights.join(' + ') || '0'} = ${byte}${byte === 13 ? ' · You made 13!' : ''}`);
  text('frames', frames.map((n, i) => `${i + 1}   ${R8.bits(n)}   ${n}`).join('\n'));
  el('removeFrame').disabled = el('loadLights').disabled = !frames.length;
  el('addFrame').disabled = frames.length >= 8;
}
react('addFrame', () => { studio.frames.push(studio.byte); renderStudio(); });
react('removeFrame', () => { studio.frames.pop(); renderStudio(); });
react('loadLights', () => {
  if (!mayReplace()) return;
  panel.close();
  const { chip, language } = state;
  load(chip, language, Lab.examples.length, { code: Lab.lights(chip, language, studio.frames) });
  el('run').focus();
});

function renderAdder() {
  const left = el('leftAdd'), right = el('rightAdd');
  if (!left.validity.valid || !right.validity.valid) {
    text('addResult', 'Enter two bytes, each from 0 to 255.');
    el('adder').replaceChildren();
    return;
  }
  const x = +left.value, y = +right.value;
  const { stages, value, carry } = R8.addBits(x, y);
  const table = node('table');
  for (const [label, prop] of [['Bit', 'index'], ['X', 'a'], ['Y', 'b'], ['In', 'carry'], ['Out', 'out'], ['Sum', 'sum']]) {
    const row = node('tr');
    row.append(node('th', label));
    stages.forEach((stage, i) => row.append(node('td', prop === 'index' ? 7 - i : stage[prop])));
    table.append(row);
  }
  el('adder').replaceChildren(table);
  const test = new R8.CPU(`LDI ${y}\nSTA 64\nLDI ${x}\nADD 64\nHLT`);
  for (let i = 0; i < 4; i++) test.step();
  text('addResult', `Eight adders: ${value}. Carry out: ${carry}. R8 ADD: ${test.a}. ${test.a === value ? 'The results match.' : 'Results differ.'}`);
}
el('leftAdd').oninput = el('rightAdd').oninput = renderAdder;
react('circuit', () => {
  const [x, y] = inspected().add;
  el('leftAdd').value = x;
  el('rightAdd').value = y;
  showGuide('binary');
  el('addTitle').scrollIntoView({ block: 'center' });
});
