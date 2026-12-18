# Retro Computer Lab

**[Open the live lab](https://dmoliveira.github.io/retro-computer-lab/)**

For offline use, download the [standalone archive](artifacts/retro-computer-lab-pages.zip), unzip it and open `index.html`. The lab, examples, fonts and guide run locally. No build step or account is needed.

## One-minute experiment

1. Start at **First sum**, just before `ADD 64`. A holds 3. What does 64 mean: the number to add, or the address of a drawer? Enter a prediction.
2. Press **Step**. A becomes 8 and the fifth light turns on. Why is the screen still blank? Step once for `OUT` and again for `HLT`. Use **Reset** to start from byte zero.
3. Select **Wrap around**. Run it on R8, then use the chip selector to swap to RV32I and run it again. Both show eight dark lights. One prints 0 and the other prints 256. Inspect the 32 bits to find the difference.
4. Change **ASM** to **BASIC** or **Python**. Use **Inspect → Machine instructions** to see what one line becomes on each chip. Click the LEDs to draw a light-show loop in the selected language.

The first four lessons are guided. **Edit** switches to free exploration. **Reset** reloads your code. **Restore lesson** returns to the example. Predictions and light-show frames last for the current session.

## GitHub Pages

GitHub Pages serves **`docs/`** on `main`. All URLs are relative, including the font and SVG assets.

Source references, tests, screenshots and the uncompressed desk texture live outside that directory. See [verification results](QA.md) for the reference comparison and browser coverage.

## How the modules fit together

The scripts use ordered, deferred classic scripts so the project works on both `file:` and HTTPS.

| File in `docs/` | Responsibility |
| --- | --- |
| `r8.js` | R8 assembler, decoder, clock, undo, example programs and ripple-carry circuit. |
| `rv32.js` | Separate RV32I subset, assembler with labels, little-endian memory, register file and execution. |
| `languages.js` | Chip and language registries, parsers, source maps, program translation and light-show code generation. |
| `teaching.js` | Descriptions and predictions derived from the live registers and RAM. |
| `lab.js` | The editor, board, lesson sheet and single execution timer. |
| `tools.js` | Chip and lesson pickers, memory, inspector, guide, history and binary experiments. |

**Add a chip.** Provide `ops`, `decode(cpu, address)` and a `CPU` class with `clock()`, `step()` and `undo()`. Both implementations expose `program`, `mem`, `pc`, `address`, `a`, `phase`, `ticks`, `log`, `halt`, `last` and bounded `history`. `a` is the working value, not necessarily a hardware register named A. Register the model in `Lab.chips`, including instruction size, register labels, memory reads, stages and `emit(op, operand)`. Add its command descriptions, transfer paths, stage display and guide examples. Keep architecture-specific execution out of the renderer.

**Add a language.** Register a parser and four example sources in `Lab.languages`. A parser returns `{ op, n, line }` operations, using the R8 operation numbers as the common vocabulary, zero-based source lines and instruction indices for branch targets. `lower` computes byte addresses after instruction expansion. A memory add becomes one R8 instruction or an RV32I load and register add. Provide a frame-loop template in `Lab.lights` and document the grammar in the language guide. Add cases to the chip/language matrix.

**Model limits.** The BASIC and Python parsers accept the small integer, RAM, print and loop forms shown in the guide. They compile to the selected machine and use its integer width. They do not run a host interpreter. R8 has a wrapping 8-bit PC. The RV32I lesson core implements `ADDI`, `LW`, `SW`, `ADD`, `SUB`, `JAL`, `BNE`, `ECALL` and `EBREAK` in 256 bytes. It uses aligned words, unsigned decimal display, `x1` for output, and a lab-specific print and stop convention. Three visible phases are a teaching model on both chips.
