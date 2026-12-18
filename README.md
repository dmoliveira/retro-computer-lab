# [![Retro Computer Lab — a green CRT prints 8 beside an R8 board showing 00001000](assets/hero.svg)](https://dmoliveira.github.io/retro-computer-lab/)

[![Open the live lab][live-badge]][lab] [![GitHub Pages deployment][pages-badge]][pages] [![Latest release][release-badge]][releases] [![Download the offline ZIP][zip-badge]][zip]

[lab]: https://dmoliveira.github.io/retro-computer-lab/
[pages]: https://github.com/dmoliveira/retro-computer-lab/actions/workflows/pages/pages-build-deployment
[releases]: https://github.com/dmoliveira/retro-computer-lab/releases
[zip]: https://github.com/dmoliveira/retro-computer-lab/releases/latest/download/retro-computer-lab-pages.zip
[live-badge]: https://img.shields.io/badge/play-live%20lab-146352?style=flat-square&labelColor=142e2a
[pages-badge]: https://img.shields.io/github/actions/workflow/status/dmoliveira/retro-computer-lab/dynamic%2Fpages%2Fpages-build-deployment?branch=main&style=flat-square&label=pages&labelColor=142e2a&color=197457
[release-badge]: https://img.shields.io/github/v/release/dmoliveira/retro-computer-lab?style=flat-square&label=release&labelColor=142e2a&color=ffbb55
[zip-badge]: https://img.shields.io/badge/offline-ZIP-f4833f?style=flat-square&labelColor=142e2a

Step through a program on two processors and watch the registers, memory and eight lights change. **Retro Computer Lab** runs in your browser with no setup or account.

**[▶ Open Retro Computer Lab][lab]** · [Compare chips](https://dmoliveira.github.io/retro-computer-lab/#compare/below-zero/python/4/unsigned) · [Release notes](RELEASE_NOTES.md) · [Download for offline use][zip]

## 🕹️ Can you make it print 8?

The lab opens halfway through **First sum**. Register `A` holds 3. Memory drawer 64 holds 5. The next command is `ADD 64`. Will it add 64 or 5?

1. **Predict** the new value of `A`, then press **Step**. The fifth light from the left turns on. The output is still blank.
2. **Step** again. `OUT` prints `8`. One more step executes `HLT` and stops the processor.
3. **Reset** to start at byte zero. Try **Clock** three times to see the CPU read the command, read its operand and execute it.

[![First sum at clock 9: the green screen highlights ADD 64, A holds 3, and RAM at address 64 holds 5.](artifacts/verification/01-before-add-desktop.png)][lab]

## 🔬 How can two different numbers both mean −1?

[Open **Below zero** at step 4](https://dmoliveira.github.io/retro-computer-lab/#compare/below-zero/python/4/unsigned). Both chips are running `a = a - ram[64]` with `a` at zero and `1` in memory. R8 has finished the subtraction. RV32I has only loaded the `1` into `x2`.

1. Press **Step both**. R8 holds `255` and RV32I holds `4294967295`. Count the ones in each register.
2. Choose **Signed**. Both registers now read `-1`. Which bits changed?
3. Press **Finish**. The screens print unsigned numbers. Try **Hex** to see how many digits each chip needs.

Open **Compare chips** below the console for any of the six lessons. Drag the timeline, jump to the **Key step** or open either chip in the main lab with its execution history. **Copy link** shares the lesson, language, step and number format. Your own code stays in the editor.

## 🧪 Why do both chips show eight dark lights?

Choose **Wrap around** and run `255 + 1`, or [compare the results side by side](https://dmoliveira.github.io/retro-computer-lab/#compare/wrap-around/asm/7/unsigned).

| Processor | Printed value | What the lights show |
| --- | ---: | --- |
| R8 · 8-bit | `0` | The ninth bit falls outside the register. |
| RV32I · 32-bit | `256` | The ninth bit fits, but the lights show only the lowest eight. |

Open **Inspect** on RV32I to find that ninth bit. Then switch **ASM** to **BASIC** or **Python** and open **Inspect → Machine instructions**. A single memory addition becomes two instructions on RV32I: a load and an add.

## 👾 Draw a picture in RAM

Open **Pixel studio** below the console. Try a heart, a smile or a rocket, or draw your own with a mouse, touch or the arrow keys and Space. Each row becomes a number. **Load drawing** turns the picture into code in the selected language.

Press **Step** twice. The first instruction loads a number, and the second writes it to `RAM[224]`. Watch the top row appear on the CRT. **Undo** removes it. **Run** paints the whole picture.

Try **Pixel heart** in the lesson menu. Can you explain why the last row prints `24`? [See the finished picture](artifacts/verification/05-pixel-heart-desktop.png).

## 💡 Make a light show

Click the LEDs to open **Binary lab**. Set the switches to `10000001`, add a frame, then try `01000010`, `00100100` and `00011000`. Choose **Load loop**, select **2 Hz** and press **Run**. The two lights move toward the middle. **Pause** freezes the pattern.

**Edit** opens the program. **Reset** reloads your edits. **Restore lesson** brings back the original example. Predictions and light-show frames last for the current session.

## 💾 Run offline

[Download the ZIP][zip], unzip it and open `index.html`. The lab, lessons, fonts and guide are included. If you cloned the repository, open [`docs/index.html`](docs/index.html) instead.

GitHub Pages serves `docs/` on `main`. The site uses relative URLs and deferred classic scripts so it works over both `file:` and HTTPS. See [test results and screenshots](QA.md) for the processor traces and browser checks.

## 🧩 Extend the lab

| File in `docs/` | Responsibility |
| --- | --- |
| `r8.js` | R8 assembler, decoder, clock, undo, example programs and ripple-carry circuit. |
| `rv32.js` | Separate RV32I subset, assembler with labels, little-endian memory, register file and execution. |
| `languages.js` | Chip and language registries, parsers, source maps, program translation, lesson traces and light-show code generation. |
| `teaching.js` | Descriptions and predictions derived from the live registers and RAM. |
| `lab.js` | The editor, board, lesson sheet and single execution timer. |
| `tools.js` | Chip and lesson pickers, memory, inspector, guide, history and binary experiments. |
| `studio.js` | Drawing tools, pattern presets and keyboard, pointer and touch input for Pixel studio. |
| `compare.js` | Synchronized timeline, register formats, links to lesson steps and resuming on one processor. |

### Add a chip

Provide `ops`, `decode(cpu, address)` and a `CPU` class with `clock()`, `step()` and `undo()`. Both implementations expose `program`, `mem`, `pc`, `address`, `a`, `phase`, `ticks`, `log`, `halt`, `last` and bounded `history`. The `a` field holds the working value, even on a chip with a different register name.

Register the model in `Lab.chips`, including instruction size, register labels, memory reads, stages and `emit(op, operand)`. Add its command descriptions, transfer paths, stage display and guide examples. Keep architecture-specific execution out of the renderer.

### Add a language

Register a parser and an example for each lesson in `Lab.languages`. Leave the Pixel heart slot `null` and supply its drawing template in `Pixels.source`. A parser returns `{ op, n, line }` operations, using R8 operation numbers, zero-based source lines and instruction indices for branch targets. `lower` computes byte addresses after instruction expansion. Provide a frame-loop template in `Lab.lights`, document the grammar and add cases to the [chip/language tests](tests/checks.cjs).

### Model limits

The BASIC and Python teaching subsets support the integer, RAM, print and loop forms shown in the guide. They compile to the selected machine and use its integer width.

R8 has a wrapping 8-bit program counter. The RV32I teaching core implements `ADDI`, `LW`, `SW`, `ADD`, `SUB`, `JAL`, `BNE`, `ECALL` and `EBREAK` in 256 bytes. It uses aligned words, unsigned decimal display, `x1` for output, and a lab-specific print and stop convention. Both chips use three visible teaching stages per instruction.

Compare chips advances one machine instruction per active chip. When one chip halts first, its display freezes while the other finishes. These counts describe the teaching models, not the speed of physical processors. Comparison is limited to built-in lessons that halt within 256 instructions.

The display reads the low byte of each of eight memory locations. R8 uses addresses 224–231. RV32I uses 224, 228, …, 252 to keep its words aligned. The leftmost pixel is bit 7. A display write is an ordinary store, so the same clock and undo rules apply.
