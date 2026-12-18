'use strict';

(() => {
  const lesson = el('compareLesson');
  const language = el('compareLanguage');
  const position = el('position');
  const views = [...el('numberView').children];
  const chips = [Lab.chips.r8, Lab.chips.rv];
  const slugs = Lab.examples.map(name => name.toLowerCase().replaceAll(' ', '-'));
  const shareUrl = el('shareUrl');
  let traces, keyStep, format = 'unsigned';

  Lab.examples.forEach((name, i) => lesson.add(new Option(name, i)));
  for (const [id, lang] of Object.entries(Lab.languages)) language.add(new Option(lang.name, id));

  function formatValue(n, width) {
    if (format === 'hex') return '0x' + n.toString(16).toUpperCase().padStart(width / 4, '0');
    if (format === 'signed' && n >= 2 ** (width - 1)) return String(n - 2 ** width);
    return String(n);
  }

  function card(chip) {
    const root = node('div', undefined, 'compare-card');
    root.id = `compare-${chip.id}`;
    root.setAttribute('role', 'group');
    root.setAttribute('aria-label', chip.name);
    const heading = node('div', undefined, 'compare-heading');
    const clocks = node('span');
    heading.append(node('strong', chip.name), node('small', `${chip.width}-bit`), clocks);
    const register = node('div', undefined, 'register');
    const number = node('b');
    register.append(node('span', chip.work), number);
    const bytes = node('div', undefined, 'compare-bits');
    const details = node('dl');
    const fields = {};
    for (const label of ['Last', 'Next', 'Output']) {
      const row = node('div');
      fields[label] = node('dd');
      row.append(node('dt', label), fields[label]);
      details.append(row);
    }
    const nextLine = fields.Next.previousElementSibling;
    const nextSource = node('span', '', 'next-source');
    const nextCommand = node('span');
    fields.Next.append(nextSource, nextCommand);
    const pointers = node('div', undefined, 'pointers');
    const pc = node('span'), size = node('span');
    pointers.append(pc, size);
    const resume = node('button', `Open ${chip.name} →`);
    resume.title = 'Continue from this step in the main lab';
    resume.onclick = () => {
      if (!mayReplace()) return;
      panel.close();
      load(chip, language.value, +lesson.value, { steps: +position.value });
      el(state.cpu.halt ? 'undo' : 'step').focus({ preventScroll: true });
      window.scrollTo(0, 0);
      report();
    };
    root.append(heading, register, bytes, details, pointers, resume);
    el('machines').append(root);
    return (trace, frame) => {
      clocks.textContent = `${frame.clocks} clocks`;
      number.textContent = formatValue(frame.value, chip.width);
      const groups = frame.value.toString(2).padStart(chip.width, '0').match(/.{8}/g);
      bytes.replaceChildren(...groups.map(group => node('span', group)));
      fields.Last.textContent = frame.last ?? 'Ready';
      nextLine.textContent = frame.source ? `Next · line ${frame.line + 1}` : 'Next';
      nextSource.textContent = frame.source ?? '';
      nextCommand.textContent = frame.next ?? 'Halted';
      fields.Output.textContent = frame.output || 'Blank';
      pc.textContent = `PC ${pad(frame.pc)}`;
      size.textContent = `${trace.bytes} B code`;
    };
  }
  const paint = chips.map(card);

  function explain(step, r8, rv) {
    const name = Lab.examples[+lesson.value];
    if (format === 'hex') {
      return 'One hex digit represents four bits. R8 needs two digits for its register. RV32I needs eight. The last two digits are the byte shown by the lights.';
    }
    if (format === 'signed') {
      if (name === 'Below zero' && step >= keyStep) {
        return 'Both registers read −1. In two’s complement, a full row of ones represents −1 at any width. Switch back to Unsigned to see why the printed values differ.';
      }
      if (r8.value >= 128 && r8.value === rv.value) {
        return `The low bytes match. On R8 the top bit means −128, so ${r8.value} becomes ${r8.value - 256} when read as signed. On RV32I the sign bit is still zero, so x1 reads ${rv.value}.`;
      }
      return 'In two’s complement, the leftmost bit has negative weight: −128 on R8 and −2,147,483,648 on RV32I. A leading 1 makes the signed value negative.';
    }
    if (name === 'Pixel heart') {
      return 'Both machines draw one row every two instructions. R8 stores bytes one address apart. RV32I stores four-byte words. Look at the store addresses as you step.';
    }
    if (name === 'Memory echo') {
      return step < keyStep ? 'Watch the register clear to zero after the store. Does clearing it also clear RAM[200]?' :
        'Both machines recover 42 from RAM[200]. Each ran one load, but the R8 load reads one byte and the RV32I load reads four.';
    }
    if (name === 'Countdown') {
      return 'Each subtraction takes one R8 instruction but two RV32I instructions: a load followed by a subtract. Watch the outputs fall out of sync and meet again at zero.';
    }
    if (step < 3) return 'Step both processors through the same lesson. Follow the program counters: each R8 instruction occupies two bytes and each RV32I instruction occupies four.';
    if (step === 3) {
      return `R8 can ${name === 'Below zero' ? 'subtract' : 'add'} directly from RAM. RV32I first needs to load the number into x2. Which register will change on the next step?`;
    }
    if (step === 4) return `R8 has finished the arithmetic. RV32I has loaded ${rv.x2} into x2, but x1 still holds ${rv.value}. Step once more.`;
    if (name === 'Below zero') return 'Subtracting 1 from 0 fills both registers with ones. R8 has eight, RV32I has 32. Choose Signed to read those bits as negative numbers.';
    if (name === 'Wrap around') return 'The ninth bit is the difference. R8 drops it and wraps to 0. RV32I keeps it, so x1 holds 256. The highlighted low byte is identical on both chips.';
    if (r8.halted && rv.halted) return 'Both chips printed 8. RV32I used one extra instruction to load the number from memory. These counts describe the lesson, not the speed of real hardware.';
    if (r8.halted) return 'The outputs match. R8 has stopped, so the final step runs only on RV32I. EBREAK tells the lab to stop.';
    return 'Both working registers now hold 8. The R8 has already printed it. Find the RV32I instruction that makes the two outputs match.';
  }

  // Share a built-in checkpoint, never an editor buffer or a local file path.
  function stepLink() {
    const page = location.protocol === 'file:' ? 'https://dmoliveira.github.io/retro-computer-lab/' :
      location.origin + location.pathname;
    return `${page}#compare/${slugs[+lesson.value]}/${language.value}/${position.value}/${format}`;
  }

  function seek(target) {
    position.value = target;
    const step = +position.value;
    const frames = traces.map(({ frames }) => frames[Math.min(step, frames.length - 1)]);
    el('machines').classList.toggle('show-source', frames.some(frame => frame.source));
    frames.forEach((frame, index) => paint[index](traces[index], frame));
    text('stepLabel', `Step ${step} of ${position.max}`);
    position.setAttribute('aria-valuetext', el('stepLabel').textContent);
    text('compareNote', explain(step, ...frames));
    text('compareReport', `Step ${step}. ` + frames.map((frame, i) =>
      `${chips[i].name}: ${formatValue(frame.value, chips[i].width)}, ${frame.next ? 'next ' + frame.next : 'halted'}.`).join(' '));
    text('copyLabel', 'Copy link');
    shareUrl.hidden = true;
    shareUrl.value = stepLink();
    const end = step === +position.max;
    el('backBoth').disabled = step === 0;
    el('stepBoth').disabled = end;
    text('finishBoth', end ? 'Restart' : 'Finish');
  }

  function prepare(start = 0) {
    traces = chips.map(chip => Lab.trace(chip, language.value, +lesson.value));
    position.max = Math.max(...traces.map(t => t.frames.length - 1));
    const name = Lab.examples[+lesson.value];
    // Match actual operations, including compiler-generated loop guards.
    const modern = traces[1].frames;
    if (name === 'Pixel heart') keyStep = modern.findLastIndex(f => f.op === 2);
    else if (name === 'Memory echo') keyStep = modern.findIndex(f => f.op === 3);
    else keyStep = modern.findIndex(f => f.op === 4 || f.op === 5);
    el('keyStep').title = `Jump to step ${keyStep}`;
    seek(start === 'end' ? +position.max : start);
  }

  function setFormat(value) {
    format = value;
    for (const view of views) view.setAttribute('aria-pressed', String(view.value === format));
  }

  function show(index, lang, start, view) {
    openPanel('comparison', 'Compare chips');
    el('customNotice').hidden = !free();
    lesson.value = index;
    language.value = lang;
    setFormat(view);
    prepare(start);
    lesson.focus({ preventScroll: true });
  }
  function open() {
    if (free()) show(2, state.language, 0, 'unsigned');
    else show(state.lesson, state.language, state.cpu.halt ? 'end' : Math.floor(state.cpu.ticks / 3), 'unsigned');
  }

  function openLink() {
    const match = /^#compare\/([a-z-]+)\/([a-z]+)\/(\d{1,3})\/([a-z]+)$/.exec(location.hash);
    if (!match) return;
    const [, slug, lang, step, view] = match;
    const index = slugs.indexOf(slug);
    if (index < 0 || !Object.hasOwn(Lab.languages, lang) || !views.some(button => button.value === view)) return;
    show(index, lang, +step, view);
  }

  react('copyStep', async () => {
    const url = shareUrl.value;
    try {
      await navigator.clipboard.writeText(url);
      if (shareUrl.value !== url) return;
      text('copyLabel', 'Copied!');
      text('compareReport', 'Link to this step copied.');
      shareUrl.hidden = true;
    } catch {
      if (shareUrl.value !== url) return;
      shareUrl.hidden = false;
      panel.scrollTop = 0;
      shareUrl.focus();
      shareUrl.select();
      text('compareReport', 'Link selected. Copy it to share this step.');
    }
  });
  window.addEventListener('hashchange', openLink);
  panel.addEventListener('close', () => {
    if (location.hash.startsWith('#compare/') && !el('comparison').hidden) {
      history.replaceState(null, '', location.href.split('#')[0]);
    }
  });
  react('compareChips', open);
  react('sideBySide', open);
  for (const button of views) button.onclick = () => {
    setFormat(button.value);
    seek(+position.value);
  };
  lesson.onchange = language.onchange = () => prepare();
  position.oninput = () => seek(+position.value);
  react('backBoth', () => seek(+position.value - 1));
  react('stepBoth', () => seek(+position.value + 1));
  react('finishBoth', () => seek(position.value === position.max ? 0 : +position.max));
  react('keyStep', () => seek(keyStep));
  openLink();
})();
