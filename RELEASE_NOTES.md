# Retro Computer Lab releases

## v1.2.0 · Compare chips

**[Try Below zero at step 4](https://dmoliveira.github.io/retro-computer-lab/#compare/below-zero/python/4/unsigned)**. R8 has subtracted `1` from `0`. RV32I still needs one more instruction. Press **Step both**, then switch to **Signed**. How can `255` and `4294967295` both mean `-1`?

- **🔬 Compare chips.** Run any of the six guided lessons side by side. Rewind, drag the timeline or jump to a key instruction. Open either processor in the main lab to continue with its history and Undo.
- **🔢 Below zero.** Read the same bits as unsigned decimal, signed two’s complement and hexadecimal. Watch the printed output stay unsigned.
- **🧩 Follow the compiler.** See the next BASIC or Python line beside its machine instruction. Find out why one subtraction needs a load and a subtract on RV32I.
- **🔗 Share a step.** Copy a link to the lesson, language, step and format. Try [Wrap around](https://dmoliveira.github.io/retro-computer-lab/#compare/wrap-around/asm/7/unsigned) and look for the ninth bit.

All 36 chip, language and lesson combinations passed. Desktop and touch flows passed in Chromium and WebKit. [Verification and screenshots](https://github.com/dmoliveira/retro-computer-lab/blob/v1.2.0/QA.md).

**Offline:** download `retro-computer-lab-pages.zip` from the release assets, extract it and open `index.html`. Links copied from the offline edition open the public lab.

**ZIP SHA-256:** `2ba07b72e57251fd9ab8c2a7cc2258132d39823eac5516b62afa7b8cbde3957c`

## v1.1.0 · Pixel studio

**[Open the lab](https://dmoliveira.github.io/retro-computer-lab/)** and choose **Pixel studio** below the console. Draw an 8 × 8 picture, select **Load drawing** and step through the generated program. Every store paints a row on the CRT. Undo the store and the row disappears.

- **👾 Pixel heart** is the fifth guided lesson. It connects the eight lights to eight pixels in a row. Why does the tip of the heart print `24`?
- **🎨 Draw your own** with touch, mouse or the arrow keys and Space. Start from a heart, a smile, a rocket or the current display. Undo a whole stroke at once.
- **🔁 Take the picture across chips.** Switch between assembly, BASIC and Python or change processor. The studio regenerates the drawing program for the selected machine, including the RV32I word spacing.
- **🔗 Find the source.** The footer links to the GitHub repository and the release notes for the version you are running.

All 30 combinations of processor, language and lesson passed. Desktop and touch flows passed in Chromium and WebKit. [Verification and screenshots](https://github.com/dmoliveira/retro-computer-lab/blob/v1.1.0/QA.md).

**Offline:** download `retro-computer-lab-pages.zip` from the release assets, extract it and open `index.html`.

**ZIP SHA-256:** `8196c217480abe18a4c6b284fc6fcc64831287e896a9cde94d87e34e8ba72566`

## v1.0.0 · First sum

**[▶ Open the lab](https://dmoliveira.github.io/retro-computer-lab/)** and press **Step**. The fifth light turns on, but the screen stays blank. Press **Step** again to see why the CPU needs a separate command to print `8`.

## 🧪 What you can try

- **Four guided lessons.** Predict the result of *First sum*, follow a branch in *Countdown*, test the register limit in *Wrap around* and retrieve a saved value in *Memory echo*.
- **Two processors.** Run `255 + 1` on the 8-bit R8 and the 32-bit RISC-V teaching core. Compare `0` and `256` in the inspector.
- **Three ways to write a program.** Switch between assembly and the BASIC or Python teaching subsets. Inspect the machine instructions generated for each source line.
- **A clock you control.** Pause, advance one stage, finish an instruction or undo a change. Follow the data bus, inspect RAM and review the last 768 clocks.
- **A binary workshop.** Build a light-show loop with eight switches, then follow a carry through eight full adders.

## 💾 Offline edition

Download `retro-computer-lab-pages.zip` from the release assets, extract it and open `index.html`. No build step or internet connection is required. The examples run locally using the lab's instruction sets and integer rules.

**ZIP SHA-256:** `3f629e451dca2e2267c89a54a1436eddecca60cd9fb9a79165d8228333ebc8f2`

## ✅ Verification

All 24 chip, language and lesson combinations passed. All 65,536 byte pairs matched the R8 adder. Desktop and touch flows passed in Chromium and WebKit. [View the checks, screenshots and remaining manual checks](https://github.com/dmoliveira/retro-computer-lab/blob/v1.0.0/QA.md).
