'use strict';

const Teacher = (() => {
  const retro = [
    ['Halt', 'Stop the processor. The output stays visible.', 'Padding'],
    ['Load immediate', 'Put the number itself into A, replacing the previous value.', 'Number'],
    ['Store in memory', 'Copy A into the numbered RAM slot. A keeps its value.', 'Address'],
    ['Load from memory', 'Replace A with the contents of the numbered RAM slot.', 'Address'],
    ['Add from memory', 'Add the contents of a RAM slot to A. Keep the low eight bits.', 'Address'],
    ['Subtract from memory', 'Subtract the contents of a RAM slot from A. Keep the low eight bits.', 'Address'],
    ['Output', 'Print A as a decimal number. A keeps its value.', 'Padding'],
    ['Jump', 'Continue at the given byte address, even if A is zero.', 'Byte target'],
    ['Jump if non-zero', 'Jump to the given byte address only if A is not zero.', 'Byte target'],
  ];
  const modern = [
    ['Breakpoint', 'Stop in the lab. The output stays visible.', 'System'],
    ['Add immediate', 'Add a signed 12-bit constant to a register. Use x0 to start from zero.', 'Register, constant'],
    ['Store word', 'Write a register to four bytes starting at base + offset, low byte first.', 'Register, offset(base)'],
    ['Load word', 'Read four bytes at base + offset into a register, low byte first.', 'Register, offset(base)'],
    ['Add registers', 'Add two registers. Keep the low 32 bits.', 'Three registers'],
    ['Subtract registers', 'Subtract the second source from the first. Keep the low 32 bits.', 'Three registers'],
    ['Environment call', 'In this lab the environment prints x1 as an unsigned decimal number.', 'System'],
    ['Jump and link', 'Save PC + 4 and jump to a label or byte address. Use x0 to discard the return address.', 'Register, target'],
    ['Branch if not equal', 'Jump to a label or byte address when two registers differ.', 'Two registers, target'],
  ];

  function describe(chip, cpu, at = cpu.address) {
    const d = chip.core.decode(cpu, at);
    const { arg: b, op } = d;
    const rv = chip.id === 'rv';
    const guide = rv ? modern : retro;
    const [title, text, kind] = guide[op] ?? ['Unknown opcode', 'Check the last jump or store. This instruction will stop the CPU.', 'Unknown'];
    const info = { ...d, title, text, kind, opcode: d.opcode ?? op, path: ['CPU', 'Stop'] };
    const p = rv ? d.address : b;
    if (op >= 2 && op <= (rv ? 3 : 5)) info.watch = p;
    const ram = `RAM[${p}]`, m = chip.read(cpu, p), a = cpu.a;
    const odd = op >= 7 && b % chip.size !== 0;
    const bytes = cpu.program.bytes;
    info.written = bytes[at] !== undefined && Array.from(cpu.mem.slice(at, at + chip.size))
      .some((value, i) => value !== bytes[at + i]);
    if (at % chip.size || odd) info.warning = rv ? 'Unaligned word address.' : 'Odd byte address: the CPU may read an operand as an opcode.';
    if (info.written) info.warning = `Source overwritten. Decoding live RAM. ${info.warning ?? ''}`;
    function set(plain, path, change) { Object.assign(info, { text: plain, path, change }); }
    if (!rv) {
      const next = (at + 2) & 255;
      switch (op) {
        case 1: set(`Put the number ${b} in A, replacing ${a}. No memory lookup is needed.`, [b, 'A'], `A: ${a} → ${b}`); break;
        case 2: set(`Copy ${a} from A into drawer ${b} in RAM. A will still hold ${a}.`, ['A', ram], `${ram}: ${m} → ${a}`); break;
        case 3: set(`${b} is a drawer number. Copy the ${m} inside it into A.`, [ram, 'A'], `A: ${a} → ${m}`); break;
        case 4:
          set(`${b} is the address of a drawer in RAM. Add the ${m} inside it to the ${a} already in A.`, [ram, 'Adder', 'A'], `A: ${a} + ${m} → ${(a + m) & 255}`);
          info.add = [a, m];
          break;
        case 5: set(`Drawer ${b} holds ${m}. Subtract that ${m} from the ${a} in A.`, [ram, 'Subtract', 'A'], `A: ${a} − ${m} → ${(a - m) & 255}`); break;
        case 6: set(`Print the ${a} in A on the screen. Printing leaves A unchanged.`, ['A', 'Output'], `Output appends ${a}`); break;
        case 7: set(`Continue at byte ${b} instead of byte ${next}. This jump always happens.`, [b, 'PC'], `PC → ${b}`); break;
        case 8: set(a ? `A holds ${a}, so jump to byte ${b}.` : `A is zero, so continue to byte ${next}.`, ['A ≠ 0?', a ? `PC ${b}` : `PC ${next}`], `PC → ${a ? b : next}`); break;
      }
    } else {
      const { rs, rt, rd } = d;
      const r = `x${rd}`, s = `x${rs}`, t = `x${rt}`;
      const x = cpu.x[rs], y = cpu.x[rt];
      const result = n => rd ? `${r}: ${cpu.x[rd]} → ${n >>> 0}` : 'x0 stays zero';
      switch (op) {
        case 1: set(`Add ${b} to ${s} (${x}) and write the result to ${r}.`, [`${s} + ${b}`, r], result(x + b)); break;
        case 2: set(`Store ${y} from ${t} in the four bytes starting at address ${p}.`, [t, ram], `${ram}: ${m} → ${y}`); break;
        case 3: set(`Read the 32-bit word at address ${p} into ${r}. It holds ${m}.`, [ram, r], result(m)); break;
        case 4: case 5:
          set(`${op === 4 ? 'Add' : 'Subtract'} using ${s} (${x}) and ${t} (${y}). Store the result in ${r}.`,
            [`${s} ${op === 4 ? '+' : '−'} ${t}`, r], result(op === 4 ? x + y : x - y)); break;
        case 6: set(`Ask the lab to print the value in x1 (${a}).`, ['x1', 'Output'], `Output appends ${a}`); break;
        case 7: set(`Jump to byte ${b}. ${rd ? `Save ${at + 4} in ${r}.` : 'Discard the return address.'}`, [b, 'PC'], `PC → ${b}`); break;
        case 8: set(`${s} and ${t} ${x !== y ? `differ. Jump to byte ${b}.` : `match. Continue to byte ${at + 4}.`}`, [`${s} ≠ ${t}?`, 'PC'], `PC → ${x !== y ? b : at + 4}`); break;
      }
    }
    if (op === 2 && Pixels.rowAt(chip, p) !== -1) {
      const row = Pixels.rowAt(chip, p) + 1;
      const value = rv ? cpu.x[d.rt] : a;
      info.title = 'Draw a row';
      info.text = `Store ${value} in ${ram}. Row ${row} reads its eight bits: ${R8.bits(value & 255)}. Each 1 lights a pixel.`;
    }
    return info;
  }

  function challenge(chip, lesson, review = false) {
    const rv = chip.id === 'rv';
    return [
      [`What ${review ? 'did' : 'will'} ${chip.work} hold after ${rv ? 'ADD' : 'ADD 64'}?`, 8,
        rv ? 'LW brings 5 into x2. ADD uses x1 and x2.' : '64 is an address. Look at the value stored there, then look at A.',
        rv ? 'x1 holds 3 and x2 holds 5. ADD makes 8.' : 'A holds 3. RAM[64] holds 5. ADD uses the contents, so 3 + 5 = 8.',
        'Change the 3 to 8 and run. Which three lights make 13?'],
      [review ? 'How many numbers did the program print?' : 'How many numbers will be printed?', 6, 'Count the zero after the loop, too.',
        'The loop prints 5, 4, 3, 2 and 1. The last print adds zero.', 'Change the starting 5 to 3. How many numbers appear now?'],
      [review ? `What did ${chip.work} hold after 1 + 255?` : `What fits in ${chip.work} after 1 + 255?`, rv ? 256 : 0,
        `One more than 255 needs a ninth bit. This chip has ${chip.width} bits.`,
        rv ? '256 fits in a 32-bit register. The lowest eight lights still show zero.' : '256 needs nine bits. Keeping the low eight leaves 0.',
        `Switch to ${rv ? 'R8' : 'RV32I'} and compare the same sum on a ${rv ? 'smaller' : 'larger'} register.`],
      [`What number ${review ? 'came' : 'comes'} back from RAM?`, 42, 'Clearing a register does not empty drawer 200.',
        'The store saved 42 in RAM. The load brings it back.', `Change the load address from 200 to ${rv ? '204' : '201'}. What comes back?`],
      ['Which number lights just the two middle pixels?', 24,
        'Look at the weights under the two middle lights. Add those weights together.',
        'The middle bits weigh 16 and 8. Together they make 24, or 00011000. That draws the tip of the heart.',
        'Draw a new pattern in Pixel studio.'],
      [`What ${review ? 'did' : 'will'} ${chip.name} print for 0 − 1?`, 2 ** chip.width - 1,
        `The screen prints unsigned numbers. One step below zero wraps to the largest value that fits in ${chip.width} bits.`,
        `All ${chip.width} bits are 1. That means ${2 ** chip.width - 1} unsigned, or −1 in signed two’s complement. The bits are identical.`,
        'Compare the same subtraction on both chips, then switch the register view to Signed.'],
    ][lesson];
  }

  return { retro, modern, describe, challenge };
})();
