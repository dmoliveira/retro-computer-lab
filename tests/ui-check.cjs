// Browser checks use a fresh profile and only the files in the Pages root.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium, webkit } = require('playwright');
const oracle = require('./first-sum.json');

const docs = path.resolve(__dirname, '../docs');
const shots = path.resolve(__dirname, '../artifacts/verification');
const prefix = '/retro-computer-lab/';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const filename = path.resolve(docs, req.url.slice(prefix.length) || 'index.html');
  if (!req.url.startsWith(prefix) || !filename.startsWith(docs + path.sep) || !fs.statSync(filename, { throwIfNoEntry: false })?.isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(filename)] });
  fs.createReadStream(filename).pipe(res);
});

async function test(browser, mobile, url, capture) {
  const width = mobile ? 390 : 1440, height = mobile ? 844 : 900;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile,
    hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference' });
  const errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (!r.ok()) errors.push(`${r.status()} ${r.url()}`); });
  await page.route('**/*', route => {
    if (route.request().url().startsWith(url)) return route.continue();
    errors.push(`Unexpected URL ${route.request().url()}`);
    return route.abort();
  });
  const get = id => page.locator('#' + id);
  const press = locator => mobile ? locator.tap() : locator.click();
  const hit = id => press(get(id));
  const value = id => get(id).textContent();
  const take = async name => {
    if (!capture) return;
    await page.screenshot({ path: path.join(shots, `${name}-${mobile ? 'mobile' : 'desktop'}.png`), fullPage: true, animations: 'disabled' });
  };
  const step = async () => {
    if (mobile) await hit('step');
    else { await get('step').focus(); await page.keyboard.press('Enter'); }
  };
  async function layout() {
    const report = await page.evaluate(() => {
      const box = selector => document.querySelector(selector).getBoundingClientRect();
      const crt = box('.monitor'), board = box('.pcb'), deck = box('.deck');
      return {
        width: document.documentElement.scrollWidth <= innerWidth,
        panels: crt.right <= board.left || crt.bottom <= board.top,
        deck: deck.bottom <= innerHeight + 1 && deck.top >= 0,
        buttons: ['step', 'clock', 'run', 'undo', 'reset'].every(id => {
          const b = box('#' + id);
          return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('button')?.id === id;
        }),
      };
    });
    assert.deepEqual(report, { width: true, panels: true, deck: true, buttons: true });
  }
  async function checkFrame(index) {
    const expected = oracle[index];
    const registers = (await page.locator('#registers dd').allTextContents()).map(Number);
    assert.deepEqual(registers.slice(0, 2), [expected.pc, expected.A]);
    assert.equal(await value('ticks'), `${expected.clocks} clocks`);
    assert.equal(await value('out'), expected.output.join(' '));
    const bits = expected.A.toString(2).padStart(8, '0');
    assert.equal(await value('bits'), bits);
    const lights = await page.locator('#lights span').evaluateAll(items => items.map(i => Number(i.classList.contains('on'))).join(''));
    assert.equal(lights, bits);
    assert.equal(await value('value'), index > 0 ? '5' : '0');
    const command = (oracle[index + 1] ?? oracle[index]).instruction.split('·  ')[1].split('  /')[0];
    assert.equal(await value('instruction'), command);
    assert.equal(await page.locator('#listing [aria-current=true] .src').textContent(), command);
  }
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  assert.deepEqual(errors, []);
  await layout();
  const repository = 'https://github.com/dmoliveira/retro-computer-lab';
  assert.equal(await get('github').getAttribute('href'), repository);
  assert.equal(await get('version').getAttribute('href'), `${repository}/releases/tag/${await value('version')}`);
  await checkFrame(2);
  assert.equal(await value('flow'), 'RAM[64]AdderA');
  assert.match(await value('effect'), /A changed from 5 to 3/);
  await take('01-before-add');
  await hit('compareChips');
  const registers = () => page.locator('#machines .register b').allTextContents();
  const outputs = () => page.locator('#machines dl div:last-child dd').allTextContents();
  assert.equal(await value('stepLabel'), 'Step 3 of 7');
  await hit('stepBoth');
  assert.deepEqual(await registers(), ['8', '3']);
  await hit('backBoth');
  assert.deepEqual(await registers(), ['3', '3']);
  await get('compareLesson').selectOption('5');
  await get('compareLanguage').selectOption('python');
  await hit('keyStep');
  assert.deepEqual(await registers(), ['255', '4294967295']);
  assert.deepEqual(await outputs(), ['255', 'Blank']);
  await hit('backBoth');
  const sources = () => page.locator('#machines .next-source').allTextContents();
  assert.deepEqual(await sources(), ['print(a)', 'a = a - ram[64]']);
  assert.match(await get('compare-rv').innerText(), /SUB x1, x1, x2/);
  await hit('backBoth');
  assert.deepEqual(await sources(), ['a = a - ram[64]', 'a = a - ram[64]']);
  assert.match(await get('compare-rv').innerText(), /LW x2, 64\(x0\)/);
  await hit('finishBoth');
  assert.deepEqual(await outputs(), ['255', '4294967295']);
  await press(page.getByRole('button', { name: 'Signed', exact: true }));
  assert.deepEqual(await registers(), ['-1', '-1']);
  assert.deepEqual(await outputs(), ['255', '4294967295']);
  if (capture) await page.screenshot({ path: path.join(shots, `06-compare-${mobile ? 'mobile' : 'desktop'}.png`) });
  // Exercise both clipboard flows without touching the host's clipboard.
  await page.evaluate(touch => Object.defineProperty(navigator, 'clipboard', {
    value: touch ? undefined : { writeText: async text => { window.copied = text; } },
  }), mobile);
  await hit('copyStep');
  if (mobile) assert(await get('shareUrl').isVisible());
  else assert.equal(await value('copyLabel'), 'Copied!');
  const shared = mobile ? await get('shareUrl').inputValue() : await page.evaluate(() => window.copied);
  assert.equal(shared, url + '#compare/below-zero/python/7/signed');
  await press(page.getByRole('button', { name: 'Hex', exact: true }));
  assert(await get('shareUrl').isHidden());
  assert.deepEqual(await registers(), ['0xFF', '0xFFFFFFFF']);
  await get('position').focus();
  await page.keyboard.press('Home');
  assert.deepEqual(await registers(), ['0x00', '0x00000000']);
  await hit('dismiss');
  await checkFrame(2);
  await hit('chipPicker');
  await hit('sideBySide');
  await get('compareLesson').selectOption('5');
  await hit('keyStep');
  await press(page.locator('#compare-rv button'));
  assert.equal(await value('ticks'), '15 clocks');
  assert.equal(await value('instruction'), 'ECALL');
  await hit('undo');
  assert.equal(await value('instruction'), 'SUB x1, x1, x2');
  await get('guess').fill('-1');
  await press(page.getByRole('button', { name: 'Check', exact: true }));
  assert.match(await value('answer'), /right for signed arithmetic/);
  await get('guess').fill('4294967295');
  await press(page.getByRole('button', { name: 'Check', exact: true }));
  assert.match(await value('answer'), /Correct/);
  await page.goto(shared);
  await get('comparison').waitFor({ state: 'visible' });
  assert.equal(await get('compareLanguage').inputValue(), 'python');
  assert.equal(await value('stepLabel'), 'Step 7 of 7');
  assert.deepEqual(await registers(), ['-1', '-1']);
  await press(page.locator('#compare-r8 button'));
  await page.waitForURL(url);
  assert.equal(await value('ticks'), '18 clocks');
  assert.equal(await value('out'), '255');
  await hit('undo');
  assert.equal(await value('ticks'), '15 clocks');
  assert.equal(await value('instruction'), 'HLT');
  await page.reload();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => window.scrollTo(0, 0));
  await step();
  await checkFrame(3);
  assert.match(await value('effect'), /3 \+ 5 → 8/);
  await take('02-after-add');
  await step();
  await checkFrame(4);
  await step();
  await checkFrame(5);
  assert.equal(await value('status'), 'Halted');
  await take('03-halted');
  await hit('undo');
  await checkFrame(4);
  await hit('reset');
  await hit('clock');
  assert.equal(await value('ticks'), '1 clock');
  assert.match(await value('flow'), /IR \(1\)/);
  await hit('clock');
  assert.match(await value('flow'), /Arg \(5\)/);
  await step();
  await checkFrame(0);
  await step();
  await checkFrame(1);
  await step();
  await checkFrame(2);
  await press(page.locator('.line').first());
  assert.equal(await value('instruction'), 'LDI 5');
  assert.equal(await value('mode'), 'Preview');
  assert.equal(await value('ticks'), '9 clocks');
  await hit('live');
  await hit('instruction');
  assert.match(await value('decoded'), /00000100 01000000/);
  await hit('circuit');
  assert.match(await value('addResult'), /R8 ADD: 8/);
  await hit('dismiss');
  await hit('history');
  assert.equal(await page.locator('#events li').count(), 3);
  await hit('fetches');
  assert.equal(await page.locator('#events li').count(), 9);
  await hit('dismiss');
  await hit('ram');
  assert.match(await value('memoryInfo'), /RAM\[64\] = 5/);
  await hit('hex');
  await press(page.locator('#grid button').nth(2));
  assert.equal(await value('address'), '[2]');
  await hit('follow');
  assert.equal(await value('address'), '[64]');
  await hit('dismiss');
  for (const [guess, answer] of [['67', /address/], ['5', /LDA/], ['8', /Correct/]]) {
    await get('guess').fill(guess);
    await press(page.getByRole('button', { name: 'Check', exact: true }));
    assert.match(await value('answer'), answer);
  }
  await hit('reset');
  assert.equal(await value('answer'), '');
  assert.equal(await get('guess').inputValue(), '');
  await hit('try');
  assert.equal(await get('source').evaluate(e => e.value.slice(e.selectionStart, e.selectionEnd)), '3');
  await get('source').fill('OUT 3');
  await hit('compareChips');
  assert(await get('customNotice').isVisible());
  page.once('dialog', d => d.dismiss());
  await press(page.locator('#compare-r8 button'));
  await hit('dismiss');
  assert.equal(await get('source').inputValue(), 'OUT 3');
  await hit('step');
  assert.match(await value('screenMessage'), /Line 1/);
  await get('source').fill('; comment\n\nldi 13\nout\nhlt');
  await hit('edit');
  await step();
  assert.equal(await value('bits'), '00001101');
  await hit('inspectButton');
  assert.match(await value('decoded'), /Line 4/);
  await hit('dismiss');
  await hit('edit');
  await get('source').fill('JMP 0');
  await hit('run');
  await get('speed').selectOption('30');
  await page.waitForFunction(() => parseInt(document.getElementById('ticks').textContent) >= 6);
  await hit('run');
  assert.equal(await value('status'), 'Paused');
  const paused = await value('ticks');
  await hit('lessonPicker');
  page.once('dialog', d => d.dismiss());
  await press(page.locator('#lessonList button').nth(1));
  assert.equal(await value('ticks'), paused);
  page.once('dialog', d => d.accept());
  await press(page.locator('#lessonList button').nth(1));
  await hit('run');
  await page.waitForFunction(() => document.getElementById('status').textContent === 'Halted');
  assert.equal(await value('out'), '5 4 3 2 1 0');
  await hit('lessonPicker');
  await press(page.locator('#lessonList button').nth(2));
  await get('language').selectOption('python');
  await hit('chipPicker');
  await press(page.locator('#chipList button').last());
  await hit('run');
  await page.waitForFunction(() => document.getElementById('status').textContent === 'Halted');
  assert.equal(await value('out'), '256');
  assert.equal(await value('bits'), '00000000');
  await take('04-modern');
  await hit('lessonPicker');
  await press(page.getByRole('button', { name: /Pixel heart/ }));
  await step();
  assert.equal(await page.locator('#videoGrid .lit').count(), 0);
  assert.equal(await value('meaning'), 'Draw a row');
  await step();
  assert.equal(await page.locator('#videoGrid .lit').count(), 4);
  await hit('undo');
  assert.equal(await page.locator('#videoGrid .lit').count(), 0);
  await hit('run');
  await page.waitForFunction(() => document.getElementById('status').textContent === 'Halted');
  assert.equal(await value('out'), '24');
  assert.equal(await value('address'), '[252]');
  assert.equal(await page.locator('#videoGrid .lit').count(), 48);
  await take('05-pixel-heart');
  await hit('pixelStudio');
  await hit('clearDrawing');
  const first = page.locator('#pixelPad button').first();
  await press(first);
  assert.match(await value('pixelMath'), /128 = 128/);
  if (!mobile) {
    await first.focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    assert.match(await value('pixelMath'), /128 \+ 64 = 192/);
    await hit('undoDrawing');
  }
  await hit('loadDrawing');
  await get('language').selectOption('asm');
  await hit('chipPicker');
  await press(page.locator('#chipList button').first());
  await step();
  await step();
  assert.equal(await page.locator('#videoGrid .lit').count(), 1);
  assert.equal(await page.locator('#videoGrid i').first().getAttribute('class'), 'lit');
  await hit('lessonPicker');
  page.once('dialog', d => d.accept());
  await press(page.locator('#lessonList button').first());
  await get('language').selectOption('basic');
  await hit('ledPanel');
  await press(page.getByRole('button', { name: 'Toggle 8', exact: true }));
  await hit('addFrame');
  await hit('loadLights');
  await step();
  assert.equal(await value('bits'), '00001000');
  if (mobile) {
    assert.equal(await get('motion').isChecked(), false);
    // Reflow and scroll with the usable height reduced by a software keyboard.
    await page.setViewportSize({ width: 390, height: 460 });
    await hit('edit');
    await get('source').fill('LET A = 9\nPRINT A\nEND');
    await hit('step');
    assert.equal(await value('bits'), '00001001');
  } else {
    await page.setViewportSize({ width: 720, height: 450 });
    await page.evaluate(() => window.scrollTo(0, 0));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await get('reset').focus();
    await page.keyboard.press('Enter');
    // With macOS keyboard navigation off, WebKit uses Option+Tab for buttons.
    const optionTab = process.platform === 'darwin' && browser.browserType() === webkit;
    await page.keyboard.press(optionTab ? 'Alt+Tab' : 'Tab');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'run');
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => document.getElementById('ticks').textContent !== '0 clocks');
    await page.keyboard.press('Enter');
    assert.equal(await value('status'), 'Paused');
  }
  assert.deepEqual(errors, []);
  await page.close();
}

async function main() {
  fs.mkdirSync(shots, { recursive: true });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${server.address().port}${prefix}`;
  for (const engine of [chromium, webkit]) {
    const browser = await engine.launch();
    try {
      for (const mobile of [false, true]) {
        await test(browser, mobile, url, engine === chromium);
        console.log(`${engine.name()} ${browser.version()} · ${mobile ? 'touch' : 'desktop'} passed`);
      }
    } finally { await browser.close(); }
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => server.close());
