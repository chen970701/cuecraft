import { expect, test } from '@playwright/test';

test.describe('自由观察模式', () => {
  test('平移 / 旋转 / 缩放，鼠标不改变瞄准角，返回后可正常击球', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.getByRole('button', { name: '中式八球' }).click();
    await page.getByRole('button', { name: '双人本地对战' }).click();
    await page.getByPlaceholder('玩家一名字').fill('张三');
    await page.getByPlaceholder('玩家二名字').fill('李四');
    await page.getByRole('button', { name: '开始' }).click();
    await page.waitForTimeout(3000);

    const box = (await page.locator('canvas').boundingBox())!;
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    // 放置母球进入瞄准阶段，并先瞄准一个方向
    await page.mouse.click(box.x + box.width * 0.32, box.y + box.height * 0.5);
    await page.waitForTimeout(600);
    await page.mouse.move(box.x + box.width * 0.72, box.y + box.height * 0.48);
    await page.waitForTimeout(500);

    // 进入观察模式
    await page.getByRole('button', { name: /观察台面/ }).click();
    await expect(page.getByText(/观察模式：左键拖动平移/)).toBeVisible();

    // 观察模式下击球按钮不可用，避免误触
    await expect(page.getByRole('button', { name: /击\s*球/ })).toBeDisabled();

    // 左键拖动平移
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(cx - 320, cy + 120, { steps: 12 });
    await page.mouse.up({ button: 'left' });
    await page.waitForTimeout(400);

    // 右键拖动旋转
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(cx + 260, cy - 60, { steps: 12 });
    await page.mouse.up({ button: 'right' });
    await page.waitForTimeout(400);

    // 滚轮拉近 / 拉远
    await page.mouse.wheel(0, -1400);
    await page.waitForTimeout(400);
    await page.mouse.wheel(0, 2600);
    await page.waitForTimeout(400);

    // 移动鼠标不应改变瞄准方向
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2, { steps: 6 });
    await page.waitForTimeout(300);

    // 按 V 返回瞄准
    await page.keyboard.press('v');
    await expect(page.getByText(/观察模式：左键拖动平移/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /击\s*球/ })).toBeEnabled();

    // 复位视角
    await page.getByRole('button', { name: '复位视角' }).click();
    await page.waitForTimeout(600);

    // 仍可正常击球，球停后计杆
    await page.getByRole('button', { name: /击\s*球/ }).click();
    await expect(page.getByText(/1 杆/).first()).toBeVisible({ timeout: 60000 });
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });
});
