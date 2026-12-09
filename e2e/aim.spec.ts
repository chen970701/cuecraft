import { expect, test, type Page } from '@playwright/test';

/** 读取 HUD 上的实时瞄准方向（度） */
const readAngle = async (page: Page): Promise<number> =>
  Number(await page.getByTestId('aim-angle').textContent());

/** 角度差（度），处理 0/360 回绕 */
const angleDiff = (a: number, b: number): number => ((((a - b) % 360) + 540) % 360) - 180;

/** 进入自由练习并摆好母球（开局是自由球阶段，点击台面是放球而不是锁定瞄准） */
const startPractice = async (page: Page) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '单人自由练习' }).click();
  await page.getByRole('button', { name: '开始' }).click();
  await page.waitForTimeout(2500);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.32, box.y + box.height * 0.5);
  await page.waitForTimeout(600);
  await expect(page.getByText(/自由球：点击台面/)).toHaveCount(0);
  return box;
};

test.describe('瞄准锁定与视角保持', () => {
  test('点击台面锁定瞄准后鼠标不再改变方向，方向键可微调，解锁后恢复', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    const box = await startPractice(page);

    // 未锁定：鼠标移动决定瞄准方向
    await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5, { steps: 5 });
    await page.waitForTimeout(300);
    const a1 = await readAngle(page);
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.35, { steps: 5 });
    await page.waitForTimeout(300);
    const a2 = await readAngle(page);
    expect(Math.abs(angleDiff(a2, a1))).toBeGreaterThan(1);

    // 点击台面 → 锁定瞄准
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(page.getByRole('button', { name: /已锁定瞄准/ })).toBeVisible();
    const locked = await readAngle(page);

    // 锁定后移动鼠标：方向不变
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.7, { steps: 6 });
    await page.waitForTimeout(400);
    expect(await readAngle(page)).toBeCloseTo(locked, 5);

    // 方向键微调：0.002 rad ≈ 0.1146°
    await page.keyboard.press('ArrowLeft');
    await page.waitForTimeout(300);
    const afterFine = await readAngle(page);
    expect(Math.abs(angleDiff(afterFine, locked))).toBeCloseTo(0.1146, 2);

    // Shift + 方向键：0.02 rad ≈ 1.1459°
    await page.keyboard.press('Shift+ArrowLeft');
    await page.waitForTimeout(300);
    const afterCoarse = await readAngle(page);
    expect(Math.abs(angleDiff(afterCoarse, afterFine))).toBeCloseTo(1.1459, 2);

    // 再次点击台面 → 解锁，鼠标重新决定方向
    await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5);
    await expect(page.getByRole('button', { name: /^锁定瞄准/ })).toBeVisible();
    await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.6, { steps: 6 });
    await page.waitForTimeout(400);
    expect(Math.abs(angleDiff(await readAngle(page), afterCoarse))).toBeGreaterThan(1);

    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('观察模式调整视角后返回瞄准，再次进入观察时视角完全不变', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    const box = await startPractice(page);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;

    await page.getByRole('button', { name: /观察台面/ }).click();
    await page.waitForTimeout(400);

    // 平移
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'left' });
    await page.mouse.move(cx - 300, cy + 110, { steps: 10 });
    await page.mouse.up({ button: 'left' });
    // 旋转
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(cx + 220, cy - 60, { steps: 10 });
    await page.mouse.up({ button: 'right' });
    // 缩放
    await page.mouse.wheel(0, -900);
    await page.waitForTimeout(900);

    // 只比对 3D 画面区域（避开 HUD 上的计时文字与按钮焦点框）
    const clip = { x: box.x + 40, y: box.y + 330, width: 380, height: 190 };
    const before = await page.screenshot({ clip });

    // 返回瞄准 → 再次进入观察：切换本身不应改动任何视角参数
    await page.keyboard.press('v');
    await page.waitForTimeout(500);
    await expect(page.getByRole('button', { name: /击\s*球/ })).toBeEnabled();
    await page.keyboard.press('v');
    await page.waitForTimeout(900);

    const after = await page.screenshot({ clip });
    expect(after.equals(before), '往返观察模式后 3D 画面应逐像素一致').toBe(true);

    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('提示文字位于屏幕顶部，不遮挡台面；击球后自动进入观察模式', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await startPractice(page);

    // 裁判 / 目标提示必须在上方区域，不能压在台面中间
    const tipBox = (await page.getByTestId('hud-message').boundingBox())!;
    expect(tipBox.y + tipBox.height).toBeLessThan(220);

    // 满力开球，保证球滚动时间足够长
    await page.getByRole('button', { name: '100', exact: true }).click();
    const size = page.viewportSize()!;
    await page.mouse.move(size.width * 0.52, size.height * 0.47, { steps: 4 });
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /击\s*球/ }).click();

    // 出杆动画结束后应自动进入观察模式，且此时球仍在滚动
    await page.waitForTimeout(1400);
    await expect(page.getByText(/观察模式：左键拖动平移/)).toBeVisible();
    await expect(page.getByRole('button', { name: /返回瞄准/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /击\s*球/ })).toBeDisabled();

    // 球滚动期间按 V 可回到瞄准，球停后可以直接击球
    await page.keyboard.press('v');
    await expect(page.getByText(/观察模式：左键拖动平移/)).toHaveCount(0);
    await expect(page.getByRole('button', { name: /击\s*球/ })).toBeEnabled({ timeout: 60000 });

    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });
});
