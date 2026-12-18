/* R8 v1. All addresses and data are bytes. No timers or DOM in the machine. */
'use strict';

const R8 = (() => {
  const ops = ['HLT', 'LDI', 'STA', 'LDA', 'ADD', 'SUB', 'OUT', 'JMP', 'JNZ'];
  const lessons = {
    'First sum': 'LDI 5\nSTA 64\nLDI 3\nADD 64\nOUT\nHLT',
    'Countdown': 'LDI 1\nSTA 64\nLDI 5\nOUT\nSUB 64\nJNZ 6\nOUT\nHLT',
    'Wrap around': 'LDI 255\nSTA 64\nLDI 1\nADD 64\nOUT\nHLT',
    'Memory echo': 'LDI 42\nSTA 200\nLDI 0\nLDA 200\nOUT\nHLT',
  };
  const bits = n => n.toString(2).padStart(8, '0');
  const hasOperand = op => op !== 0 && op !== 6;

  function assemble(source) {
    const bytes = [];
    const lines = source.split('\n').map((raw, i) => {
      const line = raw.split(';')[0].trim().toUpperCase();
      if (!line) return { raw, at: null };
      const [name, arg, ...extra] = line.split(/\s+/);
      const op = ops.indexOf(name);
      function error(why) {
        throw new Error(`Line ${i + 1} · ${why}`);
      }
      if (op < 0) error('Unknown command. See Commands in the lab guide.');
      if (extra.length) error(`${name} takes at most one operand.`);
      if (!hasOperand(op) && arg !== undefined) error(`${name} takes no operand.`);
      if (hasOperand(op) && (!/^\d{1,3}$/.test(arg) || +arg > 255)) {
        error(`${name} needs one decimal number from 0 to 255.`);
      }
      if (bytes.length === 256) error('Only 128 instructions fit in RAM.');
      const at = bytes.length;
      bytes.push(op, Number(arg || 0));
      return { raw, at };
    });
    if (!bytes.length) throw new Error('Enter at least one instruction.');
    return { source, bytes, lines };
  }

  function decode(cpu, at = cpu.address) {
    // A fetched byte stays in its register, even if the memory later changes.
    const current = at === cpu.address;
    const op = current && (cpu.phase || cpu.halt) ? cpu.ir : cpu.mem[at];
    const arg = current && (cpu.phase === 2 || cpu.halt) ? cpu.arg : cpu.mem[(at + 1) & 255];
    const command = ops[op] ? ops[op] + (hasOperand(op) ? ` ${arg}` : '') : `Invalid ${op}`;
    return { op, arg, at, command };
  }

  class CPU {
    constructor(source) {
      this.program = assemble(source);
      this.mem = new Uint8Array(256);
      this.mem.set(this.program.bytes);
      this.pc = this.a = this.ir = this.arg = this.phase = this.ticks = 0;
      this.log = [];
      this.halt = false;
      this.history = [];
    }

    get address() { return (this.pc - (this.halt ? 2 : this.phase)) & 255; }
    get last() { return this.history.at(-1); }
    get bus() { return this.last?.action ?? 'Ready'; }

    clock() {
      if (this.halt) return;
      const { pc, a, ir, arg, phase, ticks, log } = this;
      const instruction = decode(this);
      // Only STA can change memory. Save the old byte rather than cloning RAM.
      const snapshot = { pc, a, ir, arg, phase, ticks, log };
      const event = { ...instruction, snapshot, count: 1, tick: ++this.ticks };
      if (phase < 2) {
        const value = this.mem[pc];
        if (phase === 0) this.ir = value;
        else this.arg = value;
        this.pc = (pc + 1) & 255;
        this.phase++;
        event.action = `RAM[${pc}] → ${phase ? 'operand' : 'opcode'} · ${value}`;
        event.change = `${phase ? 'Arg' : 'IR'} read ${value} from RAM[${pc}]. PC is now ${this.pc}.`;
      } else {
        this.phase = 0;
        const m = this.mem[arg];
        const label = `RAM[${arg}]`;
        let transfer;
        switch (ir) {
          case 0:
            this.halt = true;
            event.action = 'HALTED';
            event.change = `Processor stopped at PC ${pc}.`;
            break;
          case 1:
            this.a = arg;
            transfer = `${arg} → A`;
            break;
          case 2:
            event.oldByte = m;
            this.mem[arg] = a;
            transfer = `A → ${label}`;
            event.change = `${label}: ${m} → ${a}. A stayed at ${a}.`;
            break;
          case 3:
            this.a = m;
            transfer = `${label} → A`;
            break;
          case 4:
          case 5:
            this.a = (ir === 4 ? a + m : a - m) & 255;
            transfer = `${a} ${ir === 4 ? '+' : '−'} ${m} → ${this.a}`;
            event.change = `A: ${transfer}.`;
            break;
          case 6:
            this.log = [...log.slice(-63), a];
            transfer = 'A → CRT';
            event.change = `Printed ${a}. A stayed at ${a}.`;
            break;
          case 7:
          case 8: {
            const jump = ir === 7 || a !== 0;
            if (jump) this.pc = arg;
            transfer = `PC = ${this.pc}`;
            event.change = jump ? `PC jumped from ${pc} to ${arg}.` : `A is zero. PC continued to ${pc}.`;
            break;
          }
          default:
            this.halt = true;
            event.action = `Fault · invalid opcode ${ir}`;
            event.change = `Stopped on unknown opcode ${ir} at byte ${instruction.at}.`;
        }
        event.action ??= `${ops[ir]} · ${transfer}`;
        event.change ??= a === this.a ? `A stayed at ${a}.` : `A changed from ${a} to ${this.a}.`;
      }
      this.history.push(event);
      if (this.history.length > 768) this.history.shift();
    }

    step() {
      if (this.halt) return;
      const count = 3 - this.phase;
      for (let i = 0; i < count; i++) this.clock();
      this.last.count = count;
    }

    undo() {
      const count = Math.min(this.last?.count ?? 0, this.history.length);
      for (let i = 0; i < count; i++) {
        const e = this.history.pop();
        if (e.oldByte !== undefined) this.mem[e.arg] = e.oldByte;
        Object.assign(this, e.snapshot);
        this.halt = false;
      }
    }
  }

  // Ripple from bit 0 (the ones column) to bit 7, without using CPU arithmetic.
  function addBits(x, y) {
    const stages = [];
    let value = 0, carry = 0;
    for (let i = 0; i < 8; i++) {
      const a = (x >> i) & 1, b = (y >> i) & 1;
      const sum = a ^ b ^ carry;
      const out = (a & b) | ((a ^ b) & carry);
      stages.unshift({ a, b, carry, sum, out });
      value |= sum << i;
      carry = out;
    }
    return { stages, value, carry };
  }

  return { CPU, ops, lessons, assemble, decode, bits, addBits };
})();

if (typeof module !== 'undefined') module.exports = R8;
