const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const base = process.env.MEETRIX_QA_URL ?? 'http://localhost:3000';
const cdp = process.env.MEETRIX_QA_CDP ?? 'http://127.0.0.1:9337';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const [page] = (await (await fetch(cdp + '/json')).json()).filter(t => t.type === 'page');
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  const pending = new Map();
  const errors = [];
  let id = 0;
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map(a => a.value ?? a.description).join(' '));
    if (message.id) pending.get(message.id)?.(message);
  };
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const key = ++id;
      pending.set(key, message => { pending.delete(key); message.error ? reject(Error(message.error.message)) : resolve(message.result); });
      socket.send(JSON.stringify({ id: key, method, params }));
    });
  }
  async function run(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  }
  async function until(expression) {
    for (let i = 0; i < 80; i++) { if (await run(expression).catch(() => false)) return; await sleep(250); }
    throw Error(JSON.stringify(errors) + ' Timed out: ' + expression + '\n' + await run('document.body.innerText.slice(0,500)'));
  }
  const click = text => run(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().includes(${JSON.stringify(text)})).click()`);
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: base + '/' });
  await until("!!document.querySelector('.hero-atmosphere[data-visible=true]')");
  assert.equal(await run("document.querySelectorAll('.feature-graphic').length"), 6);
  await click('Who is assigned');
  await until("document.body.innerText.includes('Searching sample transcript embeddings')");
  await until("document.body.innerText.includes('Sarah Chen: Slack SLA Escalation Webhooks')");
  await click('Meeting 3');
  await until("document.body.innerText.includes('100% VERIFIED CLOSED')");
  await click('Speaker 1');
  await until("document.body.innerText.includes('check that the Slack webhooks fire')");
  await click('Step ');
  await until("document.body.innerText.includes('Due Friday')");
  await click('Pause');
  await until("document.querySelector('.motion-waveform').dataset.playing === 'false'");
  await click('Create Account');
  await until("document.querySelector('.motion-auth-tabs').dataset.mode === 'signup'");
  await run("document.querySelector('#capabilities').scrollIntoView({block:'start'})");
  await until("document.querySelector('#capabilities').dataset.motionEntered === 'true'");
  await sleep(700);
  const cards = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(tmpdir() + '/meetrix-motion-cards.png', Buffer.from(cards.data,'base64'));
  await run('scrollTo(0,0)');
  await sleep(950);
  assert.equal(await run("getComputedStyle(document.querySelector('h1')).clipPath"), 'none');
  const desktop = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(tmpdir() + '/meetrix-motion-desktop.png', Buffer.from(desktop.data,'base64'));
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(250);
  assert.equal(await run('document.documentElement.scrollWidth <= innerWidth'), true);
  const mobile = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(tmpdir() + '/meetrix-motion-mobile.png', Buffer.from(mobile.data,'base64'));
  for (const width of [1920, 1440, 1024, 768, 390, 320]) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 768 });
    assert.equal(await run('document.documentElement.scrollWidth <= innerWidth'), true, 'horizontal overflow at ' + width);
  }
  await run("document.querySelector('button[title^=\"Open Meetrix\"]').click()");
  await until("document.body.innerText.includes('Meetrix AI Assistant')");
  await run("document.querySelector('nav details summary').click()");
  assert.equal(await run("document.querySelector('nav details').open"), true);
  await run("document.querySelector('nav details a[href=\"#demo\"]').click()");
  assert.equal(await run("document.querySelector('nav details').open"), false);
  await until("location.hash === '#demo'");
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await run("getComputedStyle(document.querySelector('.hero-aurora')).animationName"), 'none');
  assert.deepEqual(errors, []);
  const evidence = { passed: ['hero mounted', 'six feature graphics', 'sample query', 'meeting switch', 'speaker switch', 'pipeline step', 'pause', 'signup tab', 'scroll reveal', 'six viewport widths', 'assistant opens', 'mobile menu', 'reduced motion'], errors, screenshots: tmpdir() };
  fs.writeFileSync(tmpdir() + '/meetrix-qa-browser.json', JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence));
  socket.close();
})().catch(error => { console.error(error); process.exit(1); });
