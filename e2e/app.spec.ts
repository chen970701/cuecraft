import { expect, test } from '@playwright/test';

test.describe('REAL BILLIARDS 3D 端到端', () => {
  test('大厅 → 自由练习 → 击球 → 球停后计杆', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await page.goto('/');
    await expect(page.getByText('REAL BILLIARDS 3D')).toBeVisible();

    await page.getByRole('button', { name: '单人自由练习' }).click();
    await page.getByRole('button', { name: '开始' }).click();

    await expect(page.locator('canvas')).toBeVisible();
    await page.waitForTimeout(2000);

    // 移动鼠标设定瞄准方向（鼠标位置决定瞄准角度）
    const box = await page.locator('canvas').boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.5);
    }

    await page.getByRole('button', { name: /击\s*球/ }).click();
    // 等待出杆动画 + 物理模拟结束（无头浏览器使用软件渲染，帧率较低）
    await expect(page.getByText(/共 1 杆/)).toBeVisible({ timeout: 60000 });
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('双人对战：认输后进入结果页，并写入可持久化的历史', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await page.goto('/');
    await page.getByRole('button', { name: '双人本地对战' }).click();
    await page.getByPlaceholder('玩家一名字').fill('张三');
    await page.getByPlaceholder('玩家二名字').fill('李四');
    await page.getByRole('button', { name: '开始' }).click();

    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByText('张三')).toBeVisible();
    await page.waitForTimeout(1500);

    await page.getByRole('button', { name: '认输' }).click();
    await expect(page.getByRole('heading', { name: /获胜/ })).toBeVisible({ timeout: 15000 });

    // 返回大厅 → 历史页应能看到刚才的比赛
    await page.getByRole('button', { name: '返回大厅' }).click();
    await page.getByRole('button', { name: '比赛历史' }).click();
    await expect(page.getByText('张三 / 李四')).toBeVisible();

    // 刷新页面后记录仍然存在（IndexedDB 持久化）
    await page.reload();
    await page.getByRole('button', { name: '比赛历史' }).click();
    await expect(page.getByText('张三 / 李四')).toBeVisible();
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('规则与设置页面可用', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '玩法规则' }).click();
    await expect(page.getByText('玩法规则')).toBeVisible();
    await expect(page.getByText(/WPA/)).toBeVisible();

    await page.getByRole('button', { name: '返回大厅' }).click();
    await page.getByRole('button', { name: '设置' }).click();
    await expect(page.getByText('音量', { exact: true })).toBeVisible();
  });
});
