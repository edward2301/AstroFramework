import { expect, test } from '@playwright/test';

/**
 * 核心页面 × 双视口的无障碍与结构契约：页面可达、唯一 h1 / main、skip link、
 * lang、图片 alt、表单控件标签、tabindex、无横向溢出。
 * 这些断言与视觉风格无关，不会因改版或换真实内容而失效。
 * 键盘 / 读屏 / 对比度 / 焦点顺序 / 触控目标 / 表格窄屏仍由
 * docs/a11y-checklist.md 人工走查；像素级截图回归待视觉定稿后再引入。
 */
const templates = [
  { name: 'home', path: '/' },
  { name: 'home-zh', path: '/zh/' },
  { name: 'products', path: '/products/' },
  { name: 'model', path: '/products/a1/' },
  { name: 'category', path: '/products/category-a/' },
  { name: 'quote', path: '/contact/quote/' },
  { name: 'quote-zh', path: '/zh/contact/quote/' },
  { name: 'section', path: '/about/' },
  { name: 'not-found', path: '/definitely-missing/' },
];

for (const template of templates) {
  test(`${template.name}：无障碍与结构契约`, async ({ page }) => {
    await page.goto(template.path, { waitUntil: 'networkidle' });

    await expect(page.locator('h1')).toHaveCount(1);
    await expect(page.locator('main')).toHaveCount(1);

    const lang = await page.locator('html').getAttribute('lang');
    expect(lang, `${template.name} 缺少 html lang`).toBeTruthy();

    await expect(page.locator('.skip-link')).toHaveCount(1);
    expect(await page.locator('.skip-link').getAttribute('href')).toBe('#main');
    await expect(page.locator('#main')).toHaveCount(1);

    expect(await page.locator('img:not([alt])').count(), `${template.name} 存在无 alt 的图片`).toBe(0);

    const unlabeled = await page.locator('input:not([type="hidden"]), select, textarea')
      .evaluateAll((els) => {
        const labelTargets = new Set(
          Array.from(document.querySelectorAll('label[for]'))
            .map((label) => label.getAttribute('for'))
            .filter((v): v is string => Boolean(v))
        );
        return els
          .filter((el) => {
            // honeypot 对读屏隐藏，不需要可见标签
            if (el.hasAttribute('aria-hidden') || el.hasAttribute('hidden')) return false;
            const id = el.getAttribute('id');
            return !el.getAttribute('aria-label')
              && !el.getAttribute('aria-labelledby')
              && !(id && labelTargets.has(id));
          })
          .map((el) => el.getAttribute('name') || el.tagName.toLowerCase());
      });
    expect(unlabeled, `${template.name} 存在无标签表单控件`).toEqual([]);

    const badTabindex = await page.locator('[tabindex]').evaluateAll(
      (els) => els.filter((el) => Number(el.getAttribute('tabindex')) > 0).length
    );
    expect(badTabindex, `${template.name} 存在 tabindex>0`).toBe(0);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    );
    expect(overflow, `${template.name} 出现横向溢出 ${overflow}px`).toBeLessThanOrEqual(1);

    // 以下为与视觉无关的结构可访问性断言：tabs 模式、表格 region、提交中 live region。
    // 静态存在性检查，不会因换真实内容或改版式失效；运行期行为见下方交互用例。
    if (template.name === 'category') {
      const tabs = page.locator('[role="tablist"] [role="tab"]');
      await expect(tabs, '分类页应有 2 个视图 tab').toHaveCount(2);
      const tabState = await tabs.evaluateAll((els) =>
        els.map((el) => ({
          controls: el.getAttribute('aria-controls'),
          selected: el.getAttribute('aria-selected'),
        }))
      );
      expect(tabState.filter((t) => t.selected === 'true').length, '恰好一个 tab 选中').toBe(1);
      for (const t of tabState) {
        expect(t.controls, 'tab 的 aria-controls 非空').toBeTruthy();
        await expect(page.locator(`#${t.controls}`), `tabpanel #${t.controls} 存在`).toHaveCount(1);
      }
      // 表格视图默认在隐藏 tabpanel 内，故只断言结构存在与可达名，不要求可见。
      const tableRegion = page.locator('.table-scroll[role="region"][tabindex="0"]');
      await expect(tableRegion.first(), '表格外层应是可聚焦 region').toHaveCount(1);
      expect(await tableRegion.first().getAttribute('aria-label'), '表格 region 应有可达名').toBeTruthy();
    }

    if (template.name === 'products') {
      const tableRegion = page.locator('.table-scroll[role="region"][tabindex="0"]');
      await expect(tableRegion.first(), '目录表格外层应是可聚焦 region').toHaveCount(1);
      expect(await tableRegion.first().getAttribute('aria-label'), '目录表格 region 应有可达名').toBeTruthy();
    }

    if (template.name === 'quote' || template.name === 'quote-zh') {
      await expect(page.locator('#quote-status[role="status"][aria-live="polite"]'),
        '询盘表单应有提交中 live region').toHaveCount(1);
    }
  });
}

// 交互型无障碍用例（CI 非阻断步骤内运行）：验证运行期的键盘同步与提交中播报。
// 只在 desktop project 跑一次，避免 mobile project 重复；不依赖真实后端（mock API）。
test.describe('运行期无障碍交互', () => {
  test('分类页 tabs：Home/End 与方向键切换时焦点和选中态同步', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', '交互用例只在 desktop 跑一次');
    await page.goto('/products/category-a/', { waitUntil: 'networkidle' });
    const tabs = page.locator('[role="tablist"] [role="tab"]');
    await tabs.first().focus();

    await page.keyboard.press('End');
    await expect(tabs.nth(1), 'End 应聚焦最后一个 tab').toBeFocused();
    expect(await tabs.nth(1).getAttribute('aria-selected')).toBe('true');

    await page.keyboard.press('Home');
    await expect(tabs.first(), 'Home 应聚焦第一个 tab').toBeFocused();
    expect(await tabs.first().getAttribute('aria-selected')).toBe('true');

    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1), 'ArrowRight 应循环到下一个 tab').toBeFocused();
    expect(await tabs.nth(1).getAttribute('aria-selected')).toBe('true');

    // 激活后 roving tabindex 应为 {0,-1}：当前聚焦的 tab 为 0，另一个为 -1
    const tabindexes = await tabs.evaluateAll((els) => els.map((el) => el.getAttribute('tabindex')));
    expect(tabindexes.sort(), 'roving tabindex 应为 {0,-1}').toEqual(['-1', '0']);
  });

  test('询盘提交中：按钮 aria-busy 与 live region 播报，结束后复位', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', '交互用例只在 desktop 跑一次');
    // mock 提交端点并延迟，制造可观测的「提交中」窗口；不连真实后端，也不受 Turnstile 影响。
    await page.route('**/api/inquiry', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 400));
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    });
    await page.goto('/contact/quote/', { waitUntil: 'networkidle' });
    await page.locator('#q-model').fill('A1');
    await page.locator('#q-qty').fill('100');
    await page.locator('#q-name').fill('Test');
    await page.locator('#q-email').fill('test@example.com');

    const submit = page.locator('.quote-form button[type="submit"]');
    await submit.click();
    await expect(submit, '提交中按钮应 aria-busy=true').toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#quote-status'), '提交中 live region 应有文案').not.toBeEmpty();
    await expect(submit, '提交结束后 aria-busy 复位为 false').toHaveAttribute('aria-busy', 'false', { timeout: 10_000 });
    await expect(page.locator('#quote-status'), '提交结束后 live region 清空').toBeEmpty();
  });
});
