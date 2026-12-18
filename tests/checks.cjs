// Run the shipped, DOM-free scripts in the same order as the page.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const oracle = require('./first-sum.json');
const context = vm.createContext({});
for (const name of ['r8', 'rv32', 'languages', 'teaching']) {
  const file = path.join(__dirname, '..', 'docs', name + '.js');
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file });
}
const { Lab, R8, RV32, Teacher, Pixels } = vm.runInContext('({ Lab, R8, RV32, Teacher, Pixels })', context);
const { r8, rv } = Lab.chips;

const cpu = new R8.CPU(R8.lessons['First sum']);
for (const row of oracle) {
  const { command, title, at } = Teacher.describe(r8, cpu);
  for (let i = 0; i < 3; i++) {
    assert.equal(R8.decode(cpu).command, command);
    cpu.clock();
  }
  const name = { 2: 'Store accumulator', 6: 'Add' }[at] ?? title;
  assert.deepEqual({
    instruction: `Byte ${at}  ·  ${command}  /  ${name}`, clocks: cpu.ticks,
    A: cpu.a, pc: cpu.pc, action: cpu.bus, output: [...cpu.log],
  }, row);
}
assert(cpu.halt);
assert.equal(cpu.mem[64], 5);
cpu.undo();
assert.equal(cpu.ticks, 17);
assert(!cpu.halt);
while (cpu.history.length) cpu.undo();
assert.equal(cpu.mem[64], 0);
assert.equal(cpu.pc, 0);
assert.equal(cpu.log.length, 0);

function run(c, limit = 500) {
  while (!c.halt && c.ticks < limit) c.step();
  assert(c.halt, `No halt after ${limit} clocks`);
  return [...c.log];
}
for (const chip of Object.values(Lab.chips)) {
  for (const lang of Object.keys(Lab.languages)) {
    const expected = [[8], [5, 4, 3, 2, 1, 0], [chip === rv ? 256 : 0], [42], [24], [chip === rv ? 4294967295 : 255]];
    assert.equal(expected.length, Lab.examples.length);
    expected.forEach((out, i) => {
      const machine = Lab.create(chip, lang, Lab.example(chip, lang, i));
      machine.clock();
      machine.step();
      assert.equal(machine.ticks, 3);
      assert.deepEqual(run(machine), out, `${chip.name} ${lang} ${Lab.examples[i]}`);
      assert.equal(Teacher.challenge(chip, i)[1], i === 1 ? machine.log.length : machine.a);
      const { frames, bytes } = Lab.trace(chip, lang, i);
      assert.equal(frames.at(-1).output, out.join(' '));
      assert.equal(frames.at(-1).halted, true);
      assert.equal(frames.at(-1).clocks, machine.ticks);
      assert.equal(frames[0].output, '');
      if (i === 0 || i === 2 || i === 5) {
        assert.equal(bytes, chip === rv ? 28 : 12);
        assert.equal(frames[4].clocks, 12);
        assert.equal(frames[4].value, chip === rv ? [3, null, 1, null, null, 0][i] : out[0]);
        assert.equal(frames[5].value, out[0]);
        assert.equal(frames[5].output, chip === rv ? '' : String(out[0]));
        assert.equal(frames.at(-1).clocks, chip === rv ? 21 : 18);
      }
      if (i === 4) {
        const rows = [102, 255, 255, 255, 255, 126, 60, 24];
        for (let row = 0; row < rows.length; row++) {
          assert.equal(machine.mem[224 + row * (chip === rv ? 4 : 1)], rows[row]);
        }
      }
    });
    const diagonal = [128, 64, 32, 16, 8, 4, 2, 1];
    const picture = Lab.create(chip, lang, Pixels.source(chip, lang, diagonal));
    picture.step();
    assert.equal(Pixels.read(chip, picture)[0], 0);
    picture.step();
    assert.equal(Pixels.read(chip, picture)[0], 128);
    picture.undo();
    assert.equal(Pixels.read(chip, picture)[0], 0);
    assert.deepEqual(run(picture), [1]);
    assert.deepEqual([...Pixels.read(chip, picture)], diagonal);
    const animation = Lab.create(chip, lang, Lab.lights(chip, lang, [129, 66, 36]));
    const sequence = [];
    for (let i = 0; i < 6; i++) {
      animation.step();
      sequence.push(animation.a);
    }
    assert.deepEqual(sequence, [129, 66, 36, 36, 129, 66]);
  }
}
for (const bad of ['', 'LDI -1', 'OUT 5', 'LDI 256', 'WHAT', 'LDI', 'LDI 0 1', 'HLT\n'.repeat(129)]) {
  assert.throws(() => R8.assemble(bad));
}
for (const bad of ['while a != 0:', 'import os', 'a = 900', 'print(a)\n  a = 2']) {
  assert.throws(() => Lab.create(r8, 'python', bad));
}
assert.throws(() => Lab.create(r8, 'basic', 'WHILE A <> 0\nPRINT A'));
assert.deepEqual(run(Lab.create(r8, 'python', 'a = 0\nwhile a != 0:\n    print(a)\nprint(a)')), [0]);
const modified = new R8.CPU('; note\n\nldi 6 ; OUT\nsta 4\nHLT\nHLT');
modified.step();
modified.step();
assert.equal(Lab.lineAt(r8, modified, 4), 4);
assert.equal(Teacher.describe(r8, modified).command, 'OUT');
assert(Teacher.describe(r8, modified).written);
assert.deepEqual(run(modified), [6]);
const badWrite = new R8.CPU('LDI 100\nSTA 4\nHLT');
run(badWrite);
assert.match(badWrite.bus, /invalid opcode 100/);
const wrap = new R8.CPU('JMP 255');
assert.match(Teacher.describe(r8, wrap).warning, /Odd/);
wrap.step();
wrap.clock();
assert.equal(wrap.pc, 0);
wrap.step();
assert.equal(wrap.pc, 1);
const loop = new R8.CPU('LDI 1\nSTA 64\nLDI 0\nSUB 64\nOUT\nJMP 8');
for (let i = 0; i < 1000; i++) loop.step();
assert.equal(loop.log.length, 64);
assert.equal(loop.log[63], 255);
assert.equal(loop.history.length, 768);
const rvProgram = new RV32.CPU('ADDI x1, x0, 3\nagain: ADDI x1, x1, -1\nBNE x1, x0, again\nECALL\nEBREAK');
assert.equal(rvProgram.read(0), 0x00300093);
assert.equal(rvProgram.read(4), 0xfff08093);
assert.equal(rvProgram.read(8), 0xfe009ee3);
assert.deepEqual(run(rvProgram), [0]);
const words = new RV32.CPU('ADDI x0, x0, 1\nADDI x1, x0, -1\nSW x1, 64(x0)\nLW x2, 64(x0)\nADD x1, x1, x2\nECALL\nEBREAK');
assert.deepEqual(run(words), [4294967294]);
assert.equal(words.x[0], 0);
assert.equal(words.mem[67], 255);
while (words.history.length) words.undo();
assert.equal(words.read(64), 0);
const misaligned = new RV32.CPU('LW x1, 5(x0)');
run(misaligned);
assert.match(misaligned.last.change, /Fault/);

// Check every pair against both ordinary integer addition and a real R8 ADD.
const adder = new R8.CPU('ADD 64');
for (let x = 0; x < 256; x++) {
  for (let y = 0; y < 256; y++) {
    const { value, carry } = R8.addBits(x, y);
    assert.equal(value + 256 * carry, x + y);
    adder.a = x;
    adder.mem[64] = y;
    adder.step();
    assert.equal(value, adder.a);
    adder.undo();
  }
}
console.log('Passed: oracle, 36 chip/language/lesson traces, display memory, loops, faults, undo, encoding, 65,536 additions.');
