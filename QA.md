# Verification and reference comparison

## Reference

The source archive was unpacked in an isolated temporary directory. Its original `node checks.cjs` and `node ui-check.cjs` passed. `node checks.cjs --trace` matched the supplied `first-sum.json` byte for byte. The reference HTML was also stepped in Chromium. The trace fixture is retained in `tests/first-sum.json`.

The new console opens at clock 9, the checkpoint in `guided.svg`. Reset or selecting First sum reloads byte zero. All six instruction boundaries agree with the reference; the comparison requires exact integer, action and output matches. The teaching titles for STA and ADD are phrased as “Store in memory” and “Add from memory”.

| Clock | PC | A | RAM[64] | Screen | State | Screenshots |
| ---: | ---: | ---: | ---: | --- | --- | --- |
| 9 | 6 | 3 | 5 | blank | Next: `ADD 64` | [Desktop](artifacts/verification/01-before-add-desktop.png) · [Mobile](artifacts/verification/01-before-add-mobile.png) |
| 12 | 8 | 8 | 5 | blank | Next: `OUT` | [Desktop](artifacts/verification/02-after-add-desktop.png) · [Mobile](artifacts/verification/02-after-add-mobile.png) |
| 18 | 12 | 8 | 5 | 8 | Halted | [Desktop](artifacts/verification/03-halted-desktop.png) · [Mobile](artifacts/verification/03-halted-mobile.png) |

The console and bottom-left board artwork informed the materials, wiring, controls and screen. The parts are CSS and original SVG; the walnut surface is a separate local texture. The board uses actual CPU state rather than the decorative 6502 label or LED pattern. At A = 8 only the fifth light is on. The execution strip sits directly under the hardware; the lesson follows it. On narrow screens the panels stack and the execution keys stay in reach. Visual review led to quieter textures, clearer illuminated traces, a compact mobile status, better spacing for long registers and editor errors inside the screen.

## Results

- **Model:** passed 36 combinations of two chips, three languages and six lessons. First sum prints `8`; Countdown prints `5 4 3 2 1 0`; Memory echo prints `42`. Wrap around prints `0` on R8 and `256` on RV32I ([desktop](artifacts/verification/04-modern-desktop.png), [mobile](artifacts/verification/04-modern-mobile.png)).
- **Compare chips:** checked stepping, rewinding, keyboard seeking and jumping to the key instruction. At step 4 of Below zero, R8 has completed `SUB 64` and RV32I has loaded `x2`. At step 5, the registers read `255` and `4294967295`, or `-1` and `-1` in signed mode. R8 halts at 18 clocks and RV32I at 21. Switching formats leaves both outputs unsigned ([desktop](artifacts/verification/06-compare-desktop.png), [mobile](artifacts/verification/06-compare-mobile.png)).
- **Sharing and resuming:** opened an exact Python comparison checkpoint from a link. Checked source lines across the RV32I load and subtraction, the signed-answer hint, both chip handoffs, Undo, and cancelling replacement of edited code. The browser suite uses a stand-in clipboard on desktop and tests the selectable link fallback on touch. Also checked offline links, the 320 px layout, the Countdown and Memory echo results, and resuming and undoing the last Pixel heart store.
- **Pixel studio:** Pixel heart sets 48 pixels, writes the final row to 231 on R8 or 252 on RV32I, and prints `24` ([desktop](artifacts/verification/05-pixel-heart-desktop.png), [mobile](artifacts/verification/05-pixel-heart-mobile.png)). Verified first-store timing and undo, a diagonal pattern in all six chip/language pairs, drawing by touch, keyboard input, switching languages and chips with a custom drawing, and undoing a dragged stroke. Checked the footer destinations against the displayed version and repository.
- **Circuit:** all 65,536 byte pairs matched integer addition including carry, and the low byte matched a real R8 `ADD`. Maximum error: zero.
- **Edge cases:** passed partial steps, undo across stores and halts, PC wrap, odd targets, overwritten instructions, illegal opcodes, invalid programs, bounded history and output, RV32I encoding fixtures, backward branches, x0 and alignment faults.
- **Browser:** Playwright 1.66.0 using isolated Chromium 160.0.8195.19 and WebKit 27.2 contexts. Desktop 1440 × 900 and emulated touch 390 × 844 passed. The test server mounted just `docs/` at `/retro-computer-lab/`; no external requests or failed resources occurred.
- **Interaction:** verified keyboard step/run/pause and focus traversal, touch, reset, speed changes, interruptible `JMP 0`, preview without moving PC, binary lights, history, memory watch, hints for 67 and 5, cleared predictions, edited code, discard/cancel, language and chip switches, and a generated light loop. Checked reduced motion, 720 × 450 reflow and a 390 × 460 keyboard-height viewport. The browser suite saves Chromium screenshots.
- **Accessibility:** automated axe-core scans reported no WCAG A/AA violations on the initial console, quick start, binary lab, inspector, RAM, Pixel studio, loaded drawing, comparison or resumed Below zero views. Manual clock/step announcements and slow auto-run use a polite live region.

**Still manual:** Safari WebDriver was blocked by Safari’s disabled remote-automation setting. WebKit is a separate test, not a Safari result. Physical phone keyboards, actual browser zoom at 200%, listening with a screen reader and observing a first-time learner remain unverified. A useful learner check is to ask what `64` means before and after stepping `ADD 64`.

## Repeat

Run from the project root. The model checks support Node 18 or newer. The browser tests need Node 20 or newer, Playwright and its browsers.

```sh
node tests/checks.cjs
npm install --no-save --package-lock=false playwright@1.66.0
npx playwright install chromium webkit
node tests/ui-check.cjs
```

The browser test starts and closes its own loopback server. To refresh the runtime archive after editing the site, create a new ZIP from the contents of `docs/` including `.nojekyll`.
