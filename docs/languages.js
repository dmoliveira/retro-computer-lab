/* Compilers share a tiny, labelled IR. Learner input is never host-language code. */
'use strict';

// The display observes RAM; it never intercepts writes or changes CPU timing.
const Pixels = (() => {
  const presets = {
    Heart: [102, 255, 255, 255, 255, 126, 60, 24],
    Smile: [60, 66, 165, 129, 165, 153, 66, 60],
    Rocket: [24, 60, 60, 36, 60, 126, 219, 24],
  };
  const address = (chip, row) => 224 + row * (chip.width / 8);
  const read = (chip, cpu) => Array.from({ length: 8 }, (_, i) => cpu.mem[address(chip, i)]);
  const rowAt = (chip, at) => {
    const row = (at - 224) / (chip.width / 8);
    return Number.isInteger(row) && row >= 0 && row < 8 ? row : -1;
  };

  function source(chip, lang, rows) {
    const program = [];
    rows.forEach((n, row) => {
      const at = address(chip, row);
      if (lang === 'basic') program.push(`LET A = ${n}`, `LET RAM(${at}) = A`);
      else if (lang === 'python') program.push(`a = ${n}`, `ram[${at}] = a`);
      else program.push(...chip.emit(1, n), ...chip.emit(2, at));
    });
    if (lang === 'basic') program.push('PRINT A', 'END');
    else if (lang === 'python') program.push('print(a)');
    else program.push(...chip.emit(6), ...chip.emit(0));
    return program.join('\n');
  }
  return { presets, address, rowAt, read, source };
})();

const Lab = (() => {
  function retro(op, n) {
    return [`${R8.ops[op]}${n === undefined ? '' : ' ' + n}`];
  }
  function modern(op, n) {
    return [
      ['EBREAK'], [`ADDI x1, x0, ${n}`], [`SW x1, ${n}(x0)`], [`LW x1, ${n}(x0)`],
      [`LW x2, ${n}(x0)`, 'ADD x1, x1, x2'], [`LW x2, ${n}(x0)`, 'SUB x1, x1, x2'],
      ['ECALL'], [`JAL x0, ${n}`], [`BNE x1, x0, ${n}`],
    ][op];
  }

  const chips = {
    r8: {
      id: 'r8', name: 'R8', width: 8, size: 2, core: R8, emit: retro, work: 'A',
      stages: ['Fetch opcode', 'Read operand', 'Execute'],
      registers: cpu => ({ PC: cpu.pc, A: cpu.a, IR: cpu.ir, Arg: cpu.arg }),
      read: (cpu, at) => cpu.mem[at],
      about: 'One working register, eight lights and two bytes per instruction. Start here to see how a computer adds.',
    },
    rv: {
      id: 'rv', name: 'RV32I', width: 32, size: 4, core: RV32, emit: modern, work: 'x1',
      stages: ['Fetch word', 'Decode', 'Execute'],
      registers: cpu => ({ PC: cpu.pc, x1: cpu.a, x2: cpu.x[2], OP: cpu.ir }),
      read: (cpu, at) => cpu.read(at),
      about: 'A RISC-V subset with 32 registers and four-byte instructions. Try Wrap around: does 255 + 1 still give zero?',
    },
  };

  const examples = [...Object.keys(R8.lessons), 'Pixel heart'];
  const python = [
    'a = 5\nram[64] = a\na = 3\na = a + ram[64]\nprint(a)',
    'a = 1\nram[64] = a\na = 5\nwhile a != 0:\n    print(a)\n    a = a - ram[64]\nprint(a)',
    'a = 255\nram[64] = a\na = 1\na = a + ram[64]\nprint(a)',
    'a = 42\nram[200] = a\na = 0\na = ram[200]\nprint(a)',
  ];
  const basic = [
    'LET A = 5\nLET RAM(64) = A\nLET A = 3\nLET A = A + RAM(64)\nPRINT A\nEND',
    'LET A = 1\nLET RAM(64) = A\nLET A = 5\nWHILE A <> 0\n  PRINT A\n  LET A = A - RAM(64)\nWEND\nPRINT A\nEND',
    'LET A = 255\nLET RAM(64) = A\nLET A = 1\nLET A = A + RAM(64)\nPRINT A\nEND',
    'LET A = 42\nLET RAM(200) = A\nLET A = 0\nLET A = RAM(200)\nPRINT A\nEND',
  ];

  function parse(source, style) {
    const py = style === 'python';
    const rows = source.split('\n');
    const ir = [], loops = [];
    let line = 0;
    function error(why, at = line) { throw new Error(`Line ${at + 1} · ${why}`); }
    function emit(op, n, at = line) {
      const ins = { op, n, line: at };
      ir.push(ins);
      return ins;
    }
    function endLoop() {
      if (!loops.length) error('WEND needs a matching WHILE.');
      const { start, exit, header } = loops.pop();
      if (ir.length === start) error('Add a statement inside the loop.', header);
      emit(exit ? 8 : 7, start, py ? header : line);
      if (exit) exit.n = ir.length;
    }
    for (; line < rows.length; line++) {
      const raw = rows[line].split(py ? '#' : "'")[0].trimEnd();
      if (!raw) continue;
      let s = raw.trim();
      if (py) {
        const indent = raw.length - s.length;
        while (loops.length && indent <= loops.at(-1).indent) endLoop();
        const loop = loops.at(-1);
        if (loop) loop.body ??= indent;
        if (indent !== (loop?.body ?? 0)) error('Check the indentation of this line.');
        if (s === 'while a != 0:' || s === 'while True:') s = s === 'while True:' ? 'WHILE 1' : 'WHILE A <> 0';
        else if (s === 'print(a)') s = 'PRINT A';
        else {
          if (!/^[a-z0-9[\] +=-]+$/.test(s) || s.includes('(')) error('Use the Python subset in the lab guide.');
          s = s.replaceAll('[', '(').replaceAll(']', ')').toUpperCase();
        }
      } else {
        s = s.toUpperCase().replace(/^LET\s+/, '');
        if (s === 'WEND') { endLoop(); continue; }
        if (s === 'END') { emit(0); continue; }
      }
      if (s === 'WHILE A <> 0' || s === 'WHILE 1') {
        // A pre-test skips the body for an initial zero. Repeat at its first word.
        let exit;
        if (s !== 'WHILE 1') {
          emit(8, ir.length + 2);
          exit = emit(7);
        }
        loops.push({ start: ir.length, exit, header: line, indent: raw.length - raw.trim().length });
        continue;
      }
      if (s === 'PRINT A') { emit(6); continue; }
      const set = /^A\s*=\s*(\d+)$/.exec(s);
      const write = /^RAM\((\d+)\)\s*=\s*A$/.exec(s);
      const read = /^A\s*=\s*(?:A\s*([+-])\s*)?RAM\((\d+)\)$/.exec(s);
      if (!set && !write && !read) error(`Use the ${py ? 'Python' : 'BASIC'} subset in the lab guide.`);
      const n = Number(set?.[1] ?? write?.[1] ?? read[2]);
      if (n > 255) error('Use a number from 0 to 255.');
      emit(set ? 1 : write ? 2 : !read[1] ? 3 : read[1] === '+' ? 4 : 5, n);
    }
    if (!py && loops.length) error('Close this loop with WEND.', loops.at(-1).header);
    while (loops.length) endLoop();
    if (!ir.length) throw new Error('Enter at least one statement.');
    if (ir.at(-1).op !== 0) emit(0, undefined, null);
    return ir;
  }

  const languages = {
    asm: { name: 'Assembly', short: 'ASM', comment: ';' },
    basic: { name: 'BASIC', short: 'BASIC', comment: "'", examples: basic, parse: src => parse(src, 'basic') },
    python: { name: 'Python', short: 'Python', comment: '#', examples: python, parse: src => parse(src, 'python') },
  };

  function lower(chip, ir) {
    let pc = 0;
    const offsets = ir.map(({ op, n }) => {
      const start = pc;
      pc += chip.emit(op, n).length * chip.size;
      return start;
    });
    return ir.flatMap(({ op, n, line }) =>
      chip.emit(op, op === 7 || op === 8 ? offsets[n] : n).map(text => ({ text, line })));
  }

  function example(chip, lang, index) {
    if (index === examples.length) return '';
    if (examples[index] === 'Pixel heart') return Pixels.source(chip, lang, Pixels.presets.Heart);
    if (lang !== 'asm') return languages[lang].examples[index];
    const source = R8.lessons[examples[index]];
    if (chip.id === 'r8') return source;
    const { bytes } = R8.assemble(source);
    const ir = [];
    for (let i = 0; i < bytes.length; i += 2) {
      const op = bytes[i], arg = bytes[i + 1];
      ir.push({ op, n: op >= 7 ? arg / 2 : arg });
    }
    return lower(chip, ir).map(row => row.text).join('\n');
  }

  function create(chip, lang, source) {
    const compiler = languages[lang].parse;
    if (!compiler) return new chip.core.CPU(source);
    const native = lower(chip, compiler(source));
    const lines = source.split('\n').map(raw => ({ raw, at: null }));
    const sourceMap = [];
    native.forEach(({ line }, i) => {
      if (line === null) {
        line = lines.length;
        lines.push({ raw: '· end ·', at: null });
      }
      if (i * chip.size >= 256) throw new Error(`Line ${line + 1} · Compiled program exceeds 256 bytes.`);
      lines[line].at ??= i * chip.size;
      sourceMap.push(line);
    });
    const cpu = new chip.core.CPU(native.map(row => row.text).join('\n'));
    Object.assign(cpu.program, { lines, sourceMap, source });
    return cpu;
  }

  function lineAt(chip, cpu, at) {
    if (cpu.program.sourceMap) return cpu.program.sourceMap[at / chip.size] ?? -1;
    return cpu.program.lines.findIndex(l => l.at === at);
  }

  function lights(chip, lang, frames) {
    if (lang === 'python') return ['while True:', ...frames.map(n => `    a = ${n}`)].join('\n');
    if (lang === 'basic') return ['WHILE 1', ...frames.map(n => `  LET A = ${n}`), 'WEND'].join('\n');
    return [...frames.map(n => chip.emit(1, n)[0]), chip.emit(7, 0)[0]].join('\n');
  }

  return { chips, languages, examples, example, create, lineAt, lights };
})();
