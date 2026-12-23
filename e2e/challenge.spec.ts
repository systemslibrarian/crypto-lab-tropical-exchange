import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const program = (path: string): string =>
  readFileSync(new URL(`../python/${path}`, import.meta.url), 'utf8');

/* ---------- This lab ---------- */

const LAB = {
  kind: 'Recover',
  level: 'Advanced',
  kit: 'tropical-exchange-python-kit.zip',
  reading: '#further-reading',
  readingItems: 1,
  define: 'def recover(oracle) -> tuple[list, list, list]:',
  /** Programs that break a rule of the game, and words the error must contain. */
  misuse: [
    { body: 'return oracle.info("please")', says: /nothing between the parentheses/ },
    { body: 'return [oracle.info() for _ in range(9)][0]', says: /at most 8 calls/ },
    { body: 'return oracle.info()["U"]', says: /must return three matrices, as in return key, X, Y .* but it returned a list of 10 items/ },
    { body: 'return {"key": oracle.info()["U"]}', says: /must return three matrices.*a dictionary/ },
    { body: 'U = oracle.info()["U"]\n    return U, U, U[:9]', says: /Y must be a list of 10 rows/ },
    { body: 'U = oracle.info()["U"]\n    return U, U, [[0.5] * 10] * 10', says: /Y\[0\]\[0\] must be a whole number/ },
    { body: 'U = oracle.info()["U"]\n    return U, U, [[10**15 + 1] * 10] * 10', says: /Y\[0\]\[0\] is too large/ },
    { body: 'U = oracle.info()["U"]\n    return U, U, [[float("inf")] * 10] * 10', says: /must be finite/ },
  ],
};

/**
 * The control is the worked program without its key idea, so it must never win.
 *
 * Scan: the control skips the test for a constant difference and the split, and splits U as U ⊗ I
 * (10**15 stands in for the tropical infinity). X = U would have to commute with A; at the designers'
 * parameters that did not happen in 1,500 independent exchanges.
 * General attack: the control drops the equalities on the cover, so nothing pulls X ⊗ Y down to U
 * (0 of 1,500 independent exchanges at non-negative entries).
 *
 * `atLeast` is the fewest wins in 10 games that theory allows for the worked program. The scan finds
 * the split in about 97 exchanges of 100 (the lab lists 97% from the paper and measured 96.9%), so
 * P(5 or fewer wins in 10) is about 1e-5. The general attack has a solution in every exchange.
 */
const EXERCISES = [
  {
    id: 'tropical-heuristic',
    starter: program('starters/heuristic.py'),
    solution: program('solutions/heuristic.py'),
    control: program('solutions/heuristic.py')
      .replace('if len(differences) == 1:', 'if True:')
      .replace(
        'X = [[c + value for value in row] for row in A_pow[i - 1]]\n                Y = B_pow[j - 1]',
        'X = U\n                Y = [[0 if r == s else 10**15 for s in range(len(U))] for r in range(len(U))]',
      ),
    controlSays: 'X does not commute with A',
    atLeast: 6,
  },
  {
    id: 'tropical-general',
    starter: program('starters/general.py'),
    solution: program('solutions/general.py'),
    control: program('solutions/general.py').replace(
      'edges += [(D + 1 + j, i, -m) for i, j, m, _ in cover]',
      'edges += []',
    ),
    controlSays: 'X ⊗ Y is not U',
    atLeast: 10,
  },
];

test('each control really differs from its worked program in the lines it names', () => {
  for (const exercise of EXERCISES) {
    expect(exercise.control).not.toBe(exercise.solution);
  }
  expect(EXERCISES[0]!.control).toContain('if True:');
  expect(EXERCISES[0]!.control).toContain('X = U\n');
  expect(EXERCISES[1]!.control).toContain('edges += []');
});

test('the starters and the worked programs raise no warning in the editor', async ({ page }) => {
  await page.goto('./#challenge');
  for (const exercise of EXERCISES) {
    await page.locator('#student-exercise').selectOption(exercise.id);
    for (const source of [exercise.starter, exercise.solution]) {
      await page.locator('#student-code').fill(source);
      await expect(page.locator('#student-lint p')).toHaveCount(0);
    }
  }
});

test('the quick reference names the return type of this exercise', async ({ page }) => {
  await page.goto('./#challenge');
  await page.locator('#student-python-reference summary').click();
  const reference = page.locator('#student-python-reference ul');
  await expect(reference).toContainText('recover(oracle) returns three matrices');
  await expect(reference).not.toContainText('recover returns bytes');
  await expect(reference).not.toContainText('byte format on the card');
});

test('the scan from the first exercise almost never wins at non-negative entries', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('./#challenge');
  await page.locator('#student-exercise').selectOption('tropical-general');
  // The lab lists 2% from the paper and measured 2.3%: three or more wins in 10 games has P < 0.002.
  expect(await wins(page, EXERCISES[0]!.solution)).toBeLessThanOrEqual(2);
});

test('Challenge is the last tab, keeps the program across tabs and puts #challenge in the address', async ({ page }) => {
  await page.goto('.');
  const tabs = page.getByRole('tab');
  // The tab shows its strip number (07, aria-hidden) above the title; its name is the title alone.
  await expect(tabs.last()).toHaveAccessibleName('Challenge');
  await expect(tabs.last()).toHaveAttribute('aria-controls', 'panel-challenge');
  await expect(page.locator('#panel-challenge')).toHaveAttribute('aria-labelledby', 'tab-challenge');
  await expect(page.locator('#panel-challenge #challenge')).toHaveCount(1);

  await page.getByRole('tab', { name: 'Min-Plus Arithmetic' }).focus();
  await page.keyboard.press('End');
  await expect(page.locator('#tab-challenge')).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#challenge$/);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-algebra')).toHaveAttribute('aria-selected', 'true');
  await expect(page).not.toHaveURL(/#/);
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#tab-challenge')).toBeFocused();
  await expect(page).toHaveURL(/#challenge$/);

  await page.locator('#student-code').fill(`${EXERCISES[0]!.starter}\n# my own line\n`);
  await page.getByRole('tab', { name: 'Many Trials' }).click();
  await expect(page).not.toHaveURL(/#challenge/);
  await expect(page.locator('#panel-challenge')).toBeHidden();
  await page.getByRole('tab', { name: 'Challenge' }).click();
  await expect(page).toHaveURL(/#challenge$/);
  await expect(page.locator('#student-code')).toHaveValue(/# my own line/);
  await expect(page.locator('#challenge .challenge-title-row')).toHaveCount(1);
});

test('a link to #challenge opens the tab when the page is already open', async ({ page }) => {
  await page.goto('.');
  await expect(page.locator('#panel-challenge')).toBeHidden();
  await page.evaluate(() => { location.hash = '#challenge'; });
  await expect(page.locator('#tab-challenge')).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#challenge h2').first()).toBeInViewport();
  // The heading clears the sticky top bar.
  const gap = await page.evaluate(() =>
    document.querySelector('#challenge')!.getBoundingClientRect().top - document.querySelector('.cl-topbar')!.getBoundingClientRect().bottom,
  );
  expect(gap).toBeGreaterThanOrEqual(0);
});

/* ---------- The same in every lab ---------- */

const FIRST = EXERCISES[0]!;
const RUNTIME = { timeout: 120_000 };

/** Start a run and wait for that run, not an earlier one, to finish. */
async function run(page: Page, source: string, trials = 10): Promise<string> {
  const state = page.locator('#student-state');
  const previous = await state.getAttribute('data-run-id');
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(state).not.toHaveAttribute('data-run-id', previous ?? '', RUNTIME);
  await expect(state).toHaveAttribute('data-state', /^(complete|error)$/, RUNTIME);
  return (await state.getAttribute('data-state'))!;
}

async function wins(page: Page, source: string, trials = 10): Promise<number> {
  const state = await run(page, source, trials);
  expect(state, await page.locator('#student-state').innerText()).toBe('complete');
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

async function expectError(page: Page, source: string, says: string | RegExp): Promise<void> {
  expect(await run(page, source)).toBe('error');
  await expect(page.locator('#student-state')).toContainText(says);
  await expect(page.locator('#student-wins')).toHaveText('0');
}

test.describe('Python Challenge', () => {
  test.describe.configure({ timeout: 180_000 });

  test('the panel has the shared layout and loads no Python before the first run', async ({ page }) => {
    const runtimeRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) runtimeRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await page.locator('.challenge-callout a').click();
    await expect(page).toHaveURL(/#challenge$/);
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('#challenge h2').first()).toBeInViewport();
    await expect(page.locator('.challenge-kind')).toHaveText(LAB.kind);
    await expect(page.locator('.challenge-level')).toHaveText(LAB.level);
    // The panel stands after every exhibit and before the page's footer and its reading list.
    expect(await page.evaluate((reading) => {
      const panel = document.querySelector('#challenge')!;
      const before = (selector: string) =>
        Boolean(panel.compareDocumentPosition(document.querySelector(selector)!) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { count: document.querySelectorAll('#challenge').length, footer: before('footer'), reading: before(reading) };
    }, LAB.reading)).toEqual({ count: 1, footer: true, reading: true });
    // The reading list keeps every entry that it had. Later additions are welcome.
    expect(await page.locator(`${LAB.reading} li`).count()).toBeGreaterThanOrEqual(LAB.readingItems);
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    await expect(page.locator('#challenge')).toHaveAttribute('data-pyodide-version', '314.0.8');
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);

    for (const exercise of EXERCISES) {
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      await expect(page.locator('#student-code')).toHaveValue(exercise.starter);
      expect(exercise.starter).toContain(LAB.define);
    }
    const kit = page.locator('#student-python-kit a');
    await expect(kit).toHaveAttribute('href', LAB.kit);
    const file = await page.request.get(new URL(LAB.kit, page.url()).href);
    expect(file.status()).toBe(200);
    expect((await file.body()).subarray(0, 2).toString()).toBe('PK');
    expect(runtimeRequests).toEqual([]);
  });

  test('earlier Challenge links open the same panel', async ({ page }) => {
    for (const anchor of ['student-adversary', 'attack-challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.locator('#challenge h2').first()).toBeInViewport();
    }
    await page.evaluate(() => { location.hash = '#attack-challenge'; });
    await expect(page).toHaveURL(/#challenge$/);
  });

  for (const exercise of EXERCISES) {
    test(`${exercise.id}: the solution wins every game, the starter and the control win none`, async ({ page }) => {
      await page.goto('./#challenge');
      if (EXERCISES.length > 1) await page.locator('#student-exercise').selectOption(exercise.id);
      expect(await wins(page, exercise.starter)).toBe(0);
      expect(await wins(page, exercise.control)).toBe(0);
      await expect(page.locator('#student-trial')).toContainText(exercise.controlSays);
      const solved = await wins(page, exercise.solution);
      expect(solved).toBeGreaterThanOrEqual(exercise.atLeast);
      if (solved === 10) await expect(page.locator('#student-success')).toHaveText(/100/);

      // The solution on the page is the program that was just measured.
      await page.locator('#student-worked summary').click();
      await expect(page.locator('#student-worked-code')).toHaveText(exercise.solution);
      await page.locator('#student-load-worked').click();
      await expect(page.locator('#student-code')).toHaveValue(exercise.solution);
    });
  }

  test('a result stays until the program really changes, and every run is new', async ({ page }) => {
    await page.goto('./#challenge');
    const state = page.locator('#student-state');
    expect(await wins(page, FIRST.solution)).toBeGreaterThanOrEqual(FIRST.atLeast);
    const first = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(state).toHaveAttribute('data-state', 'complete');
    await expect(state).toHaveAttribute('data-run-id', first);

    await page.locator('#student-code').fill(`${FIRST.solution}\n# a real change\n`);
    await expect(state).toHaveAttribute('data-state', 'retired');
    await expect(state).toContainText('Run again');

    await page.locator('#student-run').click();
    await expect(state).not.toHaveAttribute('data-run-id', first);
    const second = (await state.getAttribute('data-run-id'))!;
    await page.locator('#student-run').dispatchEvent('click');
    await expect(state).toHaveAttribute('data-state', 'complete', RUNTIME);
    await expect(state).toHaveAttribute('data-run-id', second);
  });

  test('breaking a rule of the game is an error, never a win, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    for (const { body, says } of LAB.misuse) {
      await expectError(page, `${LAB.define}\n    ${body}\n`, says);
    }
    expect(await wins(page, FIRST.solution)).toBeGreaterThanOrEqual(FIRST.atLeast);
  });

  test('exceptions, missing answers and endless loops are named, and the next run is clean', async ({ page }) => {
    await page.goto('./#challenge');
    await expectError(page, `${LAB.define}\n    raise RuntimeError("student marker")\n`, 'student marker');
    await expectError(page, `${LAB.define}\n    pass\n`, 'finished without returning anything');
    await expectError(page, `${LAB.define}\n    while True:\n        pass\n`, 'exceeded its 4000 ms time limit');
    expect(await wins(page, FIRST.solution)).toBeGreaterThanOrEqual(FIRST.atLeast);
  });

  test('when Python cannot load, the page says so and still offers the kit', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.abort());
    await page.goto('./#challenge');
    await expectError(page, FIRST.solution, 'Python could not be loaded');
    await expect(page.locator('#student-python-kit a')).toBeVisible();
  });

  test('shared links carry the program without running it, and bad links are refused', async ({ page, context }) => {
    await page.goto('./#challenge');
    await page.locator('#student-code').fill(FIRST.control);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').evaluate((node) =>
      (node as HTMLInputElement).value || (node as HTMLAnchorElement).href || node.textContent || '',
    );
    expect(link).toContain('#share=');

    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${FIRST.control}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');
    await expect(page.locator('#student-share-link')).toBeHidden();

    for (const [url, opened] of [[link, true], [`${page.url().split('#')[0]}#share=not-really-base64!!`, false]] as const) {
      const other = await context.newPage();
      const requested: string[] = [];
      other.on('request', (request) => requested.push(request.url()));
      await other.goto(url);
      if (opened) await expect(other.locator('#student-code')).toHaveValue(FIRST.control);
      else await expect(other.locator('#student-share-status')).toContainText('damaged');
      await expect(other.locator('#student-completed')).toHaveText('0');
      expect(requested.some((request) => request.includes('/pyodide/'))).toBe(false);
      await other.close();
    }
  });

  for (const [name, width] of [['desktop', 1280], ['phone', 380], ['small phone', 320]] as const) {
    test(`the finished panel passes axe and fits a ${name} screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('./#challenge');
      expect(await wins(page, FIRST.solution)).toBeGreaterThanOrEqual(FIRST.atLeast);
      await page.locator('#student-worked summary').click();
      const results = await new AxeBuilder({ page }).include('#challenge').include(LAB.reading).analyze();
      expect(results.violations).toEqual([]);
      const tooWide = await page.locator(`#challenge, ${LAB.reading}`).evaluateAll((nodes) =>
        nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).map((node) => node.id),
      );
      expect(tooWide).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    });
  }
});
