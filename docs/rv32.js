/* A small RV32I teaching target, little endian. ECALL is the lab's print service.
   Three visible stages are a teaching choice, not a timing claim about RISC-V. */
'use strict';

const RV32 = (() => {
  const ops = ['EBREAK', 'ADDI', 'SW', 'LW', 'ADD', 'SUB', 'ECALL', 'JAL', 'BNE'];

  function encode(line, pc, labels) {
    const [name, rest = ''] = line.split(/\s+(.+)/);
    const args = rest ? rest.split(/\s*,\s*/) : [];
    const fail = why => { throw new Error(why); };
    function count(n) {
      if (args.length !== n) fail(`${name} takes ${n} operands.`);
    }
    function reg(token) {
      if (!/^X([0-9]|[12]\d|3[01])$/.test(token)) fail('Use a register from x0 to x31.');
      return Number(token.slice(1));
    }
    function imm(token) {
      if (!/^-?\d+$/.test(token) || +token < -2048 || +token > 2047) fail('Use a number from −2048 to 2047.');
      return +token & 4095;
    }
    function target(token) {
      const address = labels.get(token) ?? (/^\d+$/.test(token) ? Number(token) : -1);
      if (address < 0 || address > 252 || address % 4) fail('Use a label or aligned target from 0 to 252.');
      return address - pc;
    }
    switch (name) {
      case 'ADDI':
        count(3);
        return (imm(args[2]) << 20) | (reg(args[1]) << 15) | (reg(args[0]) << 7) | 0x13;
      case 'ADD':
      case 'SUB':
        count(3);
        return (name === 'SUB' ? 1 << 30 : 0) | (reg(args[2]) << 20) |
          (reg(args[1]) << 15) | (reg(args[0]) << 7) | 0x33;
      case 'LW':
      case 'SW': {
        count(2);
        const mem = /^(-?\d+)\((X\d+)\)$/.exec(args[1]);
        if (!mem) fail('Use offset(register), for example 64(x0).');
        const offset = imm(mem[1]), base = (reg(mem[2]) << 15) | 0x2000;
        const r = reg(args[0]);
        if (name === 'LW') return base | (offset << 20) | (r << 7) | 3;
        return base | ((offset >>> 5) << 25) | (r << 20) | ((offset & 31) << 7) | 0x23;
      }
      case 'BNE': {
        count(3);
        const d = target(args[2]);
        return ((d & 4096) << 19) | ((d & 0x7e0) << 20) | (reg(args[1]) << 20) |
          (reg(args[0]) << 15) | ((d & 30) << 7) | ((d & 2048) >>> 4) | 0x1063;
      }
      case 'JAL': {
        count(2);
        const d = target(args[1]);
        return ((d & 0x100000) << 11) | ((d & 0x7fe) << 20) | ((d & 2048) << 9) |
          (d & 0xff000) | (reg(args[0]) << 7) | 0x6f;
      }
      case 'ECALL':
      case 'EBREAK':
        count(0);
        return name === 'ECALL' ? 0x73 : 0x100073;
      default: fail('Unknown instruction. See the RV32I command list.');
    }
  }

  function assemble(source) {
    const labels = new Map();
    let size = 0;
    const lines = source.split('\n').map((raw, i) => {
      let line = raw.split(/[;#]/)[0].trim().toUpperCase();
      const match = /^([A-Z_]\w*):\s*/.exec(line);
      if (match) {
        if (labels.has(match[1])) throw new Error(`Line ${i + 1} · Label already used.`);
        labels.set(match[1], size);
        line = line.slice(match[0].length);
      }
      if (!line) return { raw, at: null };
      if (size >= 256) throw new Error(`Line ${i + 1} · Only 64 instructions fit in RAM.`);
      size += 4;
      return { raw, line, at: size - 4 };
    });
    if (!size) throw new Error('Enter at least one instruction.');
    const data = new DataView(new ArrayBuffer(size));
    lines.forEach(({ line, at }, i) => {
      if (at === null) return;
      try {
        data.setUint32(at, encode(line, at, labels), true);
      } catch (error) {
        throw new Error(`Line ${i + 1} · ${error.message}`);
      }
    });
    return { source, bytes: Array.from(new Uint8Array(data.buffer)), lines };
  }

  const valid = at => at >= 0 && at <= 252 && at % 4 === 0;

  function decode(cpu, at = cpu.address) {
    const w = at === cpu.address && (cpu.phase || cpu.halt) ? cpu.word : cpu.read(at);
    const opcode = w & 127, rd = (w >>> 7) & 31;
    const rs = (w >>> 15) & 31, rt = (w >>> 20) & 31;
    let op = -1, arg = 0, operands = '';
    if (w === 0x100073 || w === 0x73) op = w === 0x73 ? 6 : 0;
    if ((w & 0x707f) === 0x13) {
      op = 1;
      arg = w >> 20;
      operands = ` x${rd}, x${rs}, ${arg}`;
    } else if ((w & 0x707f) === 0x2023 || (w & 0x707f) === 0x2003) {
      op = opcode === 3 ? 3 : 2;
      arg = op === 3 ? w >> 20 : ((w >> 25) << 5) | rd;
      operands = ` x${op === 3 ? rd : rt}, ${arg}(x${rs})`;
    } else if ((w & 0xbe00707f) === 0x33) {
      op = (w & (1 << 30)) ? 5 : 4;
      operands = ` x${rd}, x${rs}, x${rt}`;
    } else if (opcode === 0x6f) {
      op = 7;
      arg = at + (((w >> 31) << 20) | (w & 0xff000) | ((w >>> 9) & 2048) | ((w >>> 20) & 2046));
      operands = ` x${rd}, ${arg}`;
    } else if ((w & 0x707f) === 0x1063) {
      op = 8;
      arg = at + (((w >> 31) << 12) | ((w << 4) & 2048) | ((w >>> 20) & 0x7e0) | ((w >>> 7) & 30));
      operands = ` x${rs}, x${rt}, ${arg}`;
    }
    const address = (cpu.x[rs] + arg) >>> 0;
    return { at, op, opcode, rd, rs, rt, arg, address, word: w, command: (ops[op] ?? 'Invalid word') + operands };
  }

  class CPU {
    constructor(source) {
      this.program = assemble(source);
      this.mem = new Uint8Array(256);
      this.data = new DataView(this.mem.buffer);
      this.mem.set(this.program.bytes);
      this.x = new Uint32Array(32);
      this.pc = this.phase = this.ticks = this.word = this.ir = 0;
      this.log = [];
      this.halt = false;
      this.history = [];
    }

    get a() { return this.x[1]; }
    get address() { return this.halt ? this.last.at : this.pc; }
    get last() { return this.history.at(-1); }
    read(at) { return valid(at) ? this.data.getUint32(at, true) : 0; }

    clock() {
      if (this.halt) return;
      const { pc, phase, ticks, word, ir, log } = this;
      const snapshot = { pc, phase, ticks, word, ir, log, x: this.x.slice() };
      const e = { ...decode(this), snapshot, count: 1, tick: ++this.ticks };
      const { op, rd, rs, rt, arg, address } = e;
      if (!valid(pc)) {
        this.halt = true;
        e.change = `Fault: PC ${pc} is outside aligned program memory.`;
      } else if (phase === 0) {
        this.word = e.word;
        this.phase++;
        e.change = `Fetched four bytes starting at RAM[${pc}].`;
      } else if (phase === 1) {
        this.ir = e.opcode;
        this.phase++;
        e.change = `Decoded opcode ${this.ir}: ${ops[op] ?? 'unknown'}.`;
      } else {
        this.phase = 0;
        this.pc = pc + 4;
        const s = this.x[rs], t = this.x[rt];
        const write = n => {
          if (rd) this.x[rd] = n;
          e.change = rd ? `x${rd} changed from ${snapshot.x[rd]} to ${this.x[rd]}.` : 'x0 stays zero.';
        };
        if ((op === 2 || op === 3) && !valid(address)) {
          this.halt = true;
          e.change = `Fault: ${address} is not a valid aligned word address.`;
        } else switch (op) {
          case 0: this.halt = true; e.change = `Processor stopped at PC ${this.pc}.`; break;
          case 1: write(s + arg); break;
          case 2:
            e.oldWord = this.read(address);
            this.data.setUint32(address, t, true);
            e.change = `RAM[${address}]: ${e.oldWord} → ${t}.`;
            break;
          case 3: write(this.read(address)); break;
          case 4: write(s + t); break;
          case 5: write(s - t); break;
          case 6: this.log = [...log.slice(-63), this.a]; e.change = `Printed ${this.a}.`; break;
          case 7: write(pc + 4); this.pc = arg >>> 0; e.change += ` PC → ${this.pc}.`; break;
          case 8: if (s !== t) this.pc = arg >>> 0; e.change = `PC → ${this.pc}.`; break;
          default: this.halt = true; e.change = `Fault: unsupported instruction at byte ${pc}.`;
        }
      }
      e.action = e.change;
      this.history.push(e);
      if (this.history.length > 768) this.history.shift();
    }

    step() {
      const start = this.ticks;
      if (this.halt) return;
      do this.clock(); while (this.phase && !this.halt);
      this.last.count = this.ticks - start;
    }

    undo() {
      const count = Math.min(this.last?.count ?? 0, this.history.length);
      for (let i = 0; i < count; i++) {
        const e = this.history.pop();
        if (e.oldWord !== undefined) this.data.setUint32(e.address, e.oldWord, true);
        Object.assign(this, e.snapshot);
        this.halt = false;
      }
    }
  }
  return { CPU, ops, decode, assemble };
})();
