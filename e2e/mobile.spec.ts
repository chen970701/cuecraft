import { expect, test, type Page } from '@playwright/test';

// 手机视口 + 真实触摸事件（不是把鼠标事件当成触摸）
test.use({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
});

type Pt = { x: number; y: number };

const state = (page: Page) =>
  page.evaluate(() => {
    const w = window as any;
    return {
      observing: w.__billiards.store.getState().observing,
      aimLocked: w.__billiards.store.getState().aimLocked,
      placing: w.__billiards.store.getState().placing,
      aim: w.__billiards.liveRefs.aimAngle,
      strike: Boolean(w.__billiards.liveRefs.strike),
      camera: w.__billiards.cameraState(),
      balls: w.__billiards.balls(),
    };
  });

/** 通过 CDP 派发真正的触摸事件（Playwright 的 mouse 事件 pointerType 是 mouse） */
async function touchGesture(page: Page, points: Pt[][], holdMs = 60) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: Pt[]) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })),
    });
  await send('touchStart', points[0]);
  for (const pts of points.slice(1)) {
    await send('touchMove', pts);
    await page.waitForTimeout(holdMs);
  }
  await send('touchEnd', []);
  await cdp.detach();
}

/** 进入自由练习并完成开球线后的自由球摆放 */
async function startMobile(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('/?debug');
  await page.getByRole('button', { name: '开始' }).click();
  await expect(page.getByTestId('mobile-hud')).toBeVisible();
  // 等竖屏取景（球台长边转到屏幕纵向）生效后再点击台面
  await expect
    .poll(() => state(page).then((s) => s.camera.azimuth), { timeout: 30_000 })
    .toBeGreaterThan(1.5);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.touchscreen.tap(box.x + box.width * 0.5, box.y + box.height * 0.28);
  await expect
    .poll(() => state(page).then((s) => s.placing), { timeout: 30_000 })
    .toBe(false);
  return { box, errors };
}

test.describe('移动端界面与触摸交互', () => {
  test('专用界面可见，桌面控制区不渲染，控制按钮都在视口内', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors } = await startMobile(page);
    await expect(page.getByTestId('mobile-shoot')).toBeVisible();
    await expect(page.getByTestId('mobile-observe')).toBeVisible();
    await expect(page.getByTestId('mobile-power')).toBeVisible();
    await expect(page.getByText('鼠标移动：瞄准方向')).toHaveCount(0);

    const shoot = (await page.getByTestId('mobile-shoot').boundingBox())!;
    expect(shoot.y + shoot.height).toBeLessThanOrEqual(844);
    expect(shoot.x).toBeGreaterThanOrEqual(0);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('单指拖动瞄准、轻点锁定；屏幕 − / ＋ 微调与键盘同样精度', async ({ page }) => {
    test.setTimeout(180_000);
    const { box, errors } = await startMobile(page);
    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;

    const before = (await state(page)).aim;
    await touchGesture(page, [
      [{ x: cx, y: cy }],
      [{ x: cx + 30, y: cy }],
      [{ x: cx + 60, y: cy }],
      [{ x: cx + 90, y: cy }],
    ]);
    const dragged = (await state(page)).aim;
    expect(Math.abs(dragged - before)).toBeGreaterThan(0.01);

    // 拖动之后不应误触发「点击台面锁定」（touchMoved 抑制）
    expect((await state(page)).aimLocked).toBe(false);
    await page.touchscreen.tap(cx, cy);
    await expect.poll(() => state(page).then((s) => s.aimLocked)).toBe(true);

    const a1 = (await state(page)).aim;
    await page.getByTestId('mobile-aim-right').click();
    expect((await state(page)).aim - a1).toBeCloseTo(0.002, 6);
    await page.getByTestId('mobile-step').click();
    await page.getByTestId('mobile-aim-left').click();
    expect((await state(page)).aim - a1).toBeCloseTo(0.002 - 0.02, 6);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('观察模式：单指旋转 / 双指平移 / 捏合缩放彼此独立，且不改动瞄准方向', async ({ page }) => {
    test.setTimeout(300_000);
    const { box, errors } = await startMobile(page);
    await page.getByTestId('mobile-observe').click();
    await expect.poll(() => state(page).then((s) => s.observing)).toBe(true);

    const cx = box.x + box.width * 0.5;
    const cy = box.y + box.height * 0.5;
    const before = await state(page);

    // 1) 单指拖动 = 旋转：只有方位角变化，视距与平移中心保持不动
    await touchGesture(page, [
      [{ x: cx, y: cy }],
      [{ x: cx + 30, y: cy }],
      [{ x: cx + 60, y: cy }],
      [{ x: cx + 90, y: cy }],
    ]);
    const rotated = await state(page);
    expect(Math.abs(rotated.camera.azimuth - before.camera.azimuth)).toBeGreaterThan(0.05);
    expect(rotated.camera.distance).toBeCloseTo(before.camera.distance, 6);
    expect(rotated.camera.tx).toBeCloseTo(before.camera.tx, 6);
    expect(rotated.camera.tz).toBeCloseTo(before.camera.tz, 6);

    // 2) 双指捏合 = 纯缩放：视距变近，方位角不被带着转
    await touchGesture(
      page,
      [
        [
          { x: cx - 35, y: cy },
          { x: cx + 35, y: cy },
        ],
        [
          { x: cx - 60, y: cy },
          { x: cx + 60, y: cy },
        ],
        [
          { x: cx - 100, y: cy },
          { x: cx + 100, y: cy },
        ],
      ],
      120,
    );
    const zoomed = await state(page);
    expect(zoomed.camera.distance).toBeLessThan(rotated.camera.distance - 0.05);
    expect(zoomed.camera.azimuth).toBeCloseTo(rotated.camera.azimuth, 6);

    // 3) 双指整体移动 = 平移：间距保持 80px，只有中心下移
    await touchGesture(
      page,
      [
        [
          { x: cx - 40, y: cy - 40 },
          { x: cx + 40, y: cy - 40 },
        ],
        [
          { x: cx - 40, y: cy },
          { x: cx + 40, y: cy },
        ],
        [
          { x: cx - 40, y: cy + 40 },
          { x: cx + 40, y: cy + 40 },
        ],
      ],
      120,
    );
    const panned = await state(page);
    expect(
      Math.abs(panned.camera.tx - zoomed.camera.tx) + Math.abs(panned.camera.tz - zoomed.camera.tz),
    ).toBeGreaterThan(0.01);
    expect(panned.camera.azimuth).toBeCloseTo(zoomed.camera.azimuth, 6);
    expect(panned.camera.distance).toBeCloseTo(zoomed.camera.distance, 6);

    // 观察模式下瞄准角不受任何手势影响
    expect(panned.aim).toBeCloseTo(before.aim, 9);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('移动端击球按钮走完整出杆流程，球局随动画推进', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors } = await startMobile(page);
    await page.getByTestId('mobile-power').fill('55');
    await page.getByTestId('mobile-shoot').click();
    await expect.poll(() => state(page).then((s) => s.strike)).toBe(true);
    await expect
      .poll(() => state(page).then((s) => s.balls?.phase), { timeout: 60_000 })
      .toBe('simulating');
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('视口在移动端与桌面端之间切换，不改动任何物理状态', async ({ page }) => {
    test.setTimeout(180_000);
    const { errors } = await startMobile(page);
    const before = (await state(page)).balls;
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByTestId('mobile-hud')).toHaveCount(0);
    await expect(page.getByText('鼠标移动：瞄准方向')).toBeVisible();
    const after = (await state(page)).balls;
    expect(after).toEqual(before);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });
});
