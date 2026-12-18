'use strict';

// A drawing is eight bytes. The editor only changes a draft; the processor
// must actually execute its stores before any of the CRT pixels light up.
(() => {
  const pad = el('pixelPad');
  const cells = [];
  const history = [];
  let rows = Pixels.presets.Heart.slice();
  let selected = 0;
  let stroke = null;
  let loadedPicture = null;

  function draw() {
    const row = selected >> 3;
    const weights = [];
    for (let i = 0; i < 64; i++) {
      const weight = 128 >> (i % 8);
      const on = Boolean(rows[i >> 3] & weight);
      const button = cells[i];
      button.setAttribute('aria-pressed', String(on));
      button.tabIndex = i === selected ? 0 : -1;
      if (on && (i >> 3) === row) weights.push(weight);
    }
    rows.forEach((value, i) => {
      const label = el('rowValues').children[i];
      label.classList.toggle('selected', row === i);
      label.textContent = `[${Pixels.address(state.chip, i)}] ${value}`;
    });
    text('pixelMath', `Row ${row + 1}: ${weights.join(' + ') || '0'} = ${rows[row]}`);
    el('undoDrawing').disabled = !history.length;
  }

  function save() {
    history.push(rows.slice());
    if (history.length > 64) history.shift();
  }

  function paint(index, lit) {
    selected = index;
    const mask = 128 >> (index % 8);
    if (lit) rows[index >> 3] |= mask;
    else rows[index >> 3] &= ~mask;
    draw();
  }

  for (let i = 0; i < 64; i++) {
    const button = node('button');
    button.dataset.index = i;
    button.setAttribute('aria-label', `Row ${(i >> 3) + 1}, column ${i % 8 + 1}, weight ${128 >> (i % 8)}`);
    button.onclick = event => {
      if (event.detail !== 0) return; // Pointer strokes are handled below.
      save();
      paint(i, button.getAttribute('aria-pressed') !== 'true');
    };
    button.onkeydown = event => {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[event.key];
      if (!delta) return;
      event.preventDefault();
      selected = (i + delta + 64) % 64;
      draw();
      cells[selected].focus();
    };
    cells.push(button);
    pad.append(button);
    if (i % 8 === 0) el('rowValues').append(node('span'));
  }
  pad.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || !event.target.matches('button')) return;
    event.preventDefault();
    save();
    stroke = { pointer: event.pointerId, lit: event.target.getAttribute('aria-pressed') !== 'true' };
    pad.setPointerCapture(event.pointerId);
    paint(Number(event.target.dataset.index), stroke.lit);
  };
  pad.onpointermove = event => {
    if (event.pointerId !== stroke?.pointer) return;
    const cell = document.elementFromPoint(event.clientX, event.clientY);
    if (!cell || cell.parentElement !== pad) return;
    const index = Number(cell.dataset.index);
    if (index !== selected) paint(index, stroke.lit);
  };
  pad.onlostpointercapture = () => { stroke = null; };

  function replace(drawing) {
    save();
    rows = drawing.slice();
    draw();
  }
  for (const [name, preset] of Object.entries(Pixels.presets)) {
    const button = node('button', name);
    button.onclick = () => replace(preset);
    el('presets').append(button);
  }
  const copy = node('button', 'Copy display');
  copy.onclick = () => replace(Pixels.read(state.chip, state.cpu));
  el('presets').append(copy);
  react('undoDrawing', () => { rows = history.pop(); draw(); });
  react('clearDrawing', () => replace(Array(8).fill(0)));
  react('loadDrawing', () => {
    if (!state.picture && !mayReplace()) return;
    panel.close();
    const { chip, language } = state;
    const guided = rows.every((v, i) => v === Pixels.presets.Heart[i]);
    const lesson = guided ? Lab.examples.indexOf('Pixel heart') : Lab.examples.length;
    loadedPicture = guided ? Pixels.presets.Heart : rows.slice();
    load(chip, language, lesson, { picture: guided ? null : loadedPicture });
    el('run').focus();
    el('display').scrollIntoView({ block: 'center' });
    announce('Drawing loaded. Press Run to paint the screen.');
  });
  function openStudio() {
    openPanel('pixelEditor', 'Pixel studio');
    copy.hidden = !state.video;
    const sourcePicture = state.picture ?? (state.video && !free() ? Pixels.presets.Heart : null);
    if (sourcePicture && loadedPicture !== sourcePicture) {
      rows = sourcePicture.slice();
      loadedPicture = sourcePicture;
      history.length = 0;
    }
    const { chip, language } = state;
    const stride = chip.width === 8 ? 'one byte' : 'four bytes, the size of a word';
    text('pixelHelp', `${chip.name} · ${Lab.languages[language].name}. Rows start at RAM[224], ${stride} apart. The screen reads the low eight bits. The last row also prints as a number.`);
    draw();
  }
  react('pixelStudio', openStudio);
  react('display', openStudio);
})();
