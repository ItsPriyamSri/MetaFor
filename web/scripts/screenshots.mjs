// Captures README screenshots by playing the real flow against the Firebase emulators + real AI.
// Run from repo root:
//   firebase emulators:exec --only auth,firestore,functions --project metafor-101 "node web/scripts/screenshots.mjs"
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const OUT = 'docs/screenshots';
const URL = 'http://localhost:5173';
mkdirSync(OUT, { recursive: true });

const vite = spawn('npm', ['--prefix', 'web', 'run', 'dev:emu'], { shell: true, stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(URL)).ok) return;
    } catch {}
    await sleep(1000);
  }
  throw new Error('vite did not start');
}

const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).then(() => console.log('shot', name));

/** Signs the page in with an emulator Google account (test-only path, emulator never contacts Google). */
async function signIn(page, sub, name) {
  await page.evaluate(async ({ sub, name }) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => n.includes('/deps/firebase_auth.js'));
    const mod = await import(url);
    const fb = await import('/src/lib/firebase.ts');
    const auth = await fb.getAuthClient();
    await mod.signInWithCredential(auth, mod.GoogleAuthProvider.credential(JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true, name })));
  }, { sub, name });
}

async function setVal(page, selector, value) {
  await page.locator(selector).first().fill(value);
}

const click = (page, name) => page.getByRole('button', { name, exact: false }).first().click();
const waitText = (page, text, timeout = 120_000) => page.getByText(text, { exact: false }).first().waitFor({ timeout });

try {
  await waitForServer();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 760 }, deviceScaleFactor: 2 });
  const kid = await ctx.newPage();

  // Splash + sign-in
  await kid.goto(URL);
  await sleep(2600);
  await shot(kid, '01-splash');
  await waitText(kid, 'Sign in with Google', 15_000);
  await shot(kid, '02-sign-in');

  // Student, under 18 → QR for a parent
  await signIn(kid, 'kid-aarav', 'Aarav Sharma');
  await waitText(kid, "Who's playing");
  await shot(kid, '03-role');
  await click(kid, "I'm a student");
  await waitText(kid, 'Before we start');
  await setVal(kid, 'input[inputmode=numeric]', String(new Date().getFullYear() - 13));
  await click(kid, 'I agree');
  await waitText(kid, 'Ask a parent to unlock');
  await kid.locator('img[alt*="QR"]').waitFor();
  await shot(kid, '04-parent-qr');
  const link = (await kid.locator('p.break-all').first().textContent()).trim();

  // Parent scans the QR (second browser profile) and approves
  const parentCtx = await browser.newContext({ viewport: { width: 400, height: 760 }, deviceScaleFactor: 2 });
  const parent = await parentCtx.newPage();
  await parent.goto(URL);
  await waitText(parent, 'Sign in with Google', 20_000);
  await signIn(parent, 'parent-ravi', 'Ravi Sharma');
  await parent.goto(link);
  await waitText(parent, 'Approve your child', 30_000);
  await shot(parent, '05-parent-approve');
  await click(parent, "I'm the parent");
  await waitText(parent, 'All set');

  // Kid unlocks automatically → profile → menu
  await waitText(kid, 'Set up your player', 30_000);
  await click(kid, 'Cricket');
  await setVal(kid, 'input[placeholder^="Add your own"]', 'One Piece');
  await click(kid, 'Add');
  await shot(kid, '06-profile');
  await click(kid, "Let's go!");
  await waitText(kid, 'NEW TOPIC');
  await shot(kid, '07-menu');

  // New topic → plan map
  await kid.getByRole('link', { name: /NEW TOPIC/ }).click();
  await setVal(kid, 'input.field', "Newton's third law");
  await click(kid, 'Build my plan');
  await waitText(kid, 'Looks good');
  await shot(kid, '08-plan-map');
  await click(kid, 'Looks good');
  await shot(kid, '09-self-rating');
  await click(kid, 'Start lesson 1');

  // Lesson: wizard explains
  await waitText(kid, 'The analogy');
  await sleep(500);
  await shot(kid, '10-lesson-wizard');
  for (let i = 0; i < 4; i++) await click(kid, 'Next');
  await shot(kid, '11-flashcards');
  await click(kid, 'Take the test');

  // Battle with a wizard hint, weak answer → defeat with weak-link villains
  await setVal(kid, 'textarea', 'Forces happen when things move.');
  await click(kid, 'Ask the wizard');
  await kid.locator('p.wizard').first().waitFor({ timeout: 60_000 });
  await shot(kid, '12-battle-hint');
  await click(kid, 'Next');
  const q = await kid.locator('main button.chip').count();
  for (let i = 0; i < 6; i++) {
    const opts = kid.locator('main button.chip');
    await opts.nth((await opts.count()) - 1).click();
    if (await kid.getByRole('button', { name: 'Submit' }).count()) break;
    await click(kid, 'Next');
  }
  await click(kid, 'Submit');
  await waitText(kid, 'Almost there');
  await sleep(500);
  await shot(kid, '13-defeat-villains');

  // Reteach → strong answer → victory
  await click(kid, 'Review the weak part');
  await waitText(kid, 'Reteach');
  await sleep(500);
  await shot(kid, '14-reteach');
  const explanation = (await kid.locator('main article').first().textContent()) ?? '';
  for (let i = 0; i < 4; i++) await click(kid, 'Next');
  await click(kid, 'Take the test');
  await setVal(kid, 'textarea', `${explanation} Forces always come in equal and opposite pairs that act on two different objects at the same time, so they never cancel each other.`.slice(0, 3800));
  await click(kid, 'Next');
  // Pick the option that best matches the lesson's wording (screenshot run only).
  const lessonWords = new Set(explanation.toLowerCase().match(/[a-z]{4,}/g) ?? []);
  for (let i = 0; i < 6; i++) {
    const opts = kid.locator('main button.chip');
    const texts = await opts.allTextContents();
    const scores = texts.map((t) => (t.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter((w) => lessonWords.has(w)).length + (/different objects|equal and opposite|same time/i.test(t) ? 5 : 0));
    await opts.nth(scores.indexOf(Math.max(...scores))).click();
    if (await kid.getByRole('button', { name: 'Submit' }).count()) break;
    await click(kid, 'Next');
  }
  await click(kid, 'Submit');
  await kid.getByText(/You've got it|Almost there/).first().waitFor({ timeout: 120_000 });
  await sleep(500);
  await shot(kid, '15-result');

  // World map
  await kid.getByRole('link', { name: 'Mind map' }).click();
  await waitText(kid, 'conquered');
  await sleep(500);
  await shot(kid, '16-world-map');

  // Parent dashboard with the activity log
  await parent.goto(URL);
  await waitText(parent, 'Your children', 30_000);
  await waitText(parent, 'Activity log');
  await shot(parent, '17-parent-dashboard');

  // Hindi
  await kid.goto(URL);
  await waitText(kid, 'NEW TOPIC', 30_000);
  await kid.locator('select').first().selectOption('hi');
  await sleep(500);
  await shot(kid, '18-menu-hindi');

  // Desktop view: the 9:16 frame on the cloud sky
  const wide = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const w = await wide.newPage();
  await w.goto(URL);
  await waitText(w, 'Sign in with Google', 20_000);
  await shot(w, '00-desktop-frame');

  await browser.close();
  console.log('done', q);
} catch (err) {
  console.error('SCREENSHOT RUN FAILED:', err.message);
  process.exitCode = 1;
} finally {
  vite.kill();
  spawn('taskkill', ['/pid', String(vite.pid), '/T', '/F'], { shell: true, stdio: 'ignore' });
}
