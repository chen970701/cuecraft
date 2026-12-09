import { expect, test, type Page } from '@playwright/test';

interface Perf {
  environment: string;
  fps: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  shadowLights: number;
  shadowCasters: number;
  shadowMapSize: number;
  pixelRatio: number;
  frames: number;
  textureBytes: number;
  textureList: { name: string; width: number; height: number; bytes: number }[];
}

/** 调试钩子（仅在 ?debug 下挂载，见 src/debug.ts） */
interface DebugApi {
  store: {
    getState: () => {
      match: { phase: string } | null;
      setPower: (v: number) => void;
      setTip: (x: number, y: number) => void;
      requestShot: () => void;
    };
  };
  liveRefs: { aimAngle: number; strike: unknown };
  perf: () => Perf;
  balls: () => { balls: unknown };
}

declare global {
  interface Window {
    __billiards: DebugApi;
  }
}

const readPerf = (page: Page): Promise<Perf> => page.evaluate(() => window.__billiards.perf());

const readBalls = (page: Page): Promise<string> =>
  page.evaluate(() => JSON.stringify(window.__billiards.balls().balls));

/** 进入自由练习并摆好母球 */
const startPractice = async (page: Page): Promise<void> => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?debug');
  await page.getByRole('button', { name: '单人自由练习' }).click();
  await page.getByRole('button', { name: '开始' }).click();
  await page.waitForTimeout(2500);
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.32, box.y + box.height * 0.5);
  await page.waitForTimeout(600);
};

/** 用固定的击球意图打一杆，等球停后返回全部球的物理状态 */
const shootFixedShot = async (page: Page): Promise<string> => {
  await page.evaluate(() => {
    const api = window.__billiards;
    const s = api.store.getState();
    api.liveRefs.aimAngle = 0.05;
    s.setPower(92);
    s.setTip(0.15, -0.25);
    s.requestShot();
  });
  await page.waitForFunction(
    () => {
      const api = window.__billiards;
      const st = api.store.getState();
      return !!st.match && st.match.phase === 'aiming' && !api.liveRefs.strike;
    },
    null,
    { timeout: 180_000 },
  );
  return readBalls(page);
};

test.describe('室内环境', () => {
  test('三种环境都是可运行的 3D 场景，资源占用在预算内', async ({ page }) => {
    test.setTimeout(300_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });

    await startPractice(page);

    for (const id of ['modern', 'club', 'venue']) {
      await page.getByTestId('env-select').selectOption(id);
      // 等性能探针完成一次汇总（软件渲染下帧率很低，固定等待时间不够稳）
      await page.waitForFunction((want) => window.__billiards.perf().environment === want, id, {
        timeout: 60_000,
      });
      const perf = await readPerf(page);

      expect(perf.environment, `${id} 环境已生效`).toBe(id);
      expect(perf.frames, `${id} 正在渲染`).toBeGreaterThan(5);
      // 场景确实是三维内容：有一定数量的绘制调用与三角形
      expect(perf.calls, `${id} draw call`).toBeGreaterThan(30);
      expect(perf.triangles, `${id} 三角形`).toBeGreaterThan(5000);
      // 资源预算
      expect(perf.calls, `${id} draw call 上限`).toBeLessThanOrEqual(400);
      expect(perf.triangles, `${id} 三角形上限`).toBeLessThanOrEqual(300_000);
      expect(perf.textureBytes, `${id} 贴图显存上限`).toBeLessThanOrEqual(48 * 1024 * 1024);
      expect(perf.shadowLights, '只有主光投射阴影').toBe(1);
      expect(perf.shadowMapSize, '阴影贴图尺寸').toBeLessThanOrEqual(2048);
      expect(perf.pixelRatio, '渲染像素比').toBeLessThanOrEqual(2);
      for (const t of perf.textureList) {
        // 环境贴图一律不超过 1024；唯一例外是整张台呢的颜色图（覆盖整张台面，含开球线 / 置球点），
        // 它需要 2048 的长边才能在近景下保持标记线清晰，上限单独放宽到 2048。
        const limit = t.name === 'table-felt-color' ? 2048 : 1024;
        expect(Math.max(t.width, t.height), `${t.name} 贴图尺寸`).toBeLessThanOrEqual(limit);
      }
      console.log(
        `[${id}] fps=${perf.fps.toFixed(1)} calls=${perf.calls} tris=${perf.triangles} tex=${perf.textures} ` +
          `texMem=${(perf.textureBytes / 1048576).toFixed(1)}MB programs=${perf.programs} ` +
          `shadow=${perf.shadowLights}@${perf.shadowMapSize} casters=${perf.shadowCasters}`,
      );
    }

    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('切换环境不影响当前球局的物理状态', async ({ page }) => {
    test.setTimeout(180_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    await startPractice(page);
    const before = await readBalls(page);
    for (const id of ['club', 'venue', 'modern']) {
      await page.getByTestId('env-select').selectOption(id);
      await page.waitForTimeout(800);
    }
    const after = await readBalls(page);
    expect(after).toBe(before);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });

  test('同一杆在不同环境下结果逐位一致', async ({ page }) => {
    test.setTimeout(400_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(String(e)));

    // 两次都从完全相同的初始状态开始（不摆放母球，直接用默认位置），只换环境
    const run = async (env: string): Promise<string> => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/?debug');
      await page.getByRole('button', { name: '单人自由练习' }).click();
      await page.getByRole('button', { name: '开始' }).click();
      await page.waitForTimeout(2500);
      await page.getByTestId('env-select').selectOption(env);
      await page.waitForTimeout(1000);
      return shootFixedShot(page);
    };

    const modern = await run('modern');
    const venue = await run('venue');

    expect(venue).toBe(modern);
    expect(errors, `页面错误：${errors.join(' | ')}`).toEqual([]);
  });
});
