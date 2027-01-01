import { expect, Page, test } from '@playwright/test';
import {
  BOARD_SHIFT_C,
  evaluateTroughLaunch,
  G_ACCEL,
  HEIGHT_APEX,
  R_M,
  T_C,
  T_D,
  T_TOTAL,
  V_C,
  V_C_SQUARED,
} from '../src/modules/exams/2027-t8-jm01-trough-launch/solver';

const MODULE_ID = '2027-t8-jm01-trough-launch';
const MODULE_URL = `/#/${MODULE_ID}`;
const PAPER_NAME = '2027届高三T8联考（八省12月联考）物理试卷（JM01）';

function collectPageErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  return errors;
}

async function openModule(page: Page): Promise<void> {
  await page.goto(MODULE_URL);
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByTestId('trough-live-card')).toBeVisible();
}

test.describe('2027 T8 JM01 Q14 L形滑板凹弧与小球斜抛', () => {
  test('求解器满足水平动量守恒、机械能守恒与三问标准答案', () => {
    for (let i = 0; i <= 1200; i += 1) {
      const t = (T_TOTAL * i) / 1200;
      const state = evaluateTroughLaunch(t);

      // m = 2M, M normalized to 1: horizontal momentum must stay zero.
      expect(Math.abs(2 * state.vx + state.boardVx)).toBeLessThan(1e-9);

      // Initial energy at A is zero; potential is measured from A's height.
      const kinetic =
        state.ballSpeed * state.ballSpeed +
        0.5 * state.boardVx * state.boardVx;
      const potential = 2 * G_ACCEL * (state.ballY - R_M);
      expect(Math.abs(kinetic + potential)).toBeLessThan(1e-6);
    }

    const atC = evaluateTroughLaunch(T_C);
    expect(atC.ballSpeed).toBeCloseTo(V_C, 8);
    expect(atC.vx * atC.vx).toBeCloseTo(V_C_SQUARED, 8);
    expect(atC.boardX).toBeCloseTo(-BOARD_SHIFT_C, 8);
    expect(atC.vy).toBeCloseTo(0, 8);

    const atD = evaluateTroughLaunch(T_D);
    expect(
      Math.atan2(atD.relativeVy, atD.relativeVx)
    ).toBeCloseTo(Math.PI / 4, 8);

    const atApex = evaluateTroughLaunch(T_TOTAL);
    expect(atApex.vy).toBeCloseTo(0, 8);
    expect(atApex.heightAboveD).toBeCloseTo(HEIGHT_APEX, 8);
    expect(atApex.heightAboveD).toBeCloseTo(1.2803300859, 8);
  });

  test('首页搜索可找到该题并进入 3D 模块', async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto('/');

    const search = page.getByPlaceholder('搜索卷名、题号或模型');
    await search.fill('L形滑板');

    const card = page.getByRole('button', {
      name: /L形滑板凹弧与小球斜抛/,
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText(PAPER_NAME);
    await expect(card).toContainText('第14题');

    await card.click();
    await expect(page).toHaveURL(new RegExp(`#/${MODULE_ID}$`));
    await expect(page.locator('canvas')).toBeVisible();
    await expect(page.getByTestId('trough-live-chart')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('3D 场景与关键节点读数符合标准答案', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openModule(page);

    const canvas = page.locator('canvas');
    const canvasInfo = await canvas.evaluate((element: HTMLCanvasElement) => {
      const context =
        element.getContext('webgl2') ?? element.getContext('webgl');
      return {
        width: element.width,
        height: element.height,
        hasWebGL: Boolean(context),
      };
    });
    expect(canvasInfo.hasWebGL).toBe(true);
    expect(canvasInfo.width).toBeGreaterThan(1000);
    expect(canvasInfo.height).toBeGreaterThan(700);

    await expect(page.getByTestId('ball-speed')).toHaveText('0.00');
    await expect(page.getByTestId('board-speed')).toHaveText('0.00');
    await expect(page.getByTestId('height-above-d')).toHaveText('—');

    await page.getByRole('button', { name: 'C 最低点', exact: true }).click();
    await expect(page.getByTestId('ball-speed')).toHaveText('1.15');
    await expect(page.getByTestId('board-speed')).toHaveText('2.31');
    await expect(page.getByTestId('height-above-d')).toHaveText('—');
    await expect(page.getByTestId('stage-label')).toContainText('C 点（最低点）');

    await page.getByRole('button', { name: 'D 飞出', exact: true }).click();
    await expect(page.getByTestId('ball-speed')).toHaveText('1.69');
    await expect(page.getByTestId('board-speed')).toHaveText('1.07');
    await expect(page.getByTestId('height-above-d')).toHaveText('0.00');
    await expect(page.getByTestId('stage-label')).toContainText('D 点');
    await expect(page.getByText('D 点相对速度与水平成 45°')).toBeVisible();

    await page.getByRole('button', { name: '最高点', exact: true }).click();
    await expect(page.getByTestId('ball-speed')).toHaveText('0.53');
    await expect(page.getByTestId('board-speed')).toHaveText('1.07');
    await expect(page.getByTestId('height-above-d')).toHaveText('1.28');
    await expect(page.getByTestId('stage-label')).toContainText('最高点');
    await expect(page.getByText('h = (6+3√2)R/8')).toBeVisible();

    for (const id of ['chart-ball-vx', 'chart-ball-vy', 'chart-board-vx']) {
      const points = await page.getByTestId(id).getAttribute('points');
      expect(points?.split(' ').length).toBeGreaterThan(100);
    }
    expect(errors).toEqual([]);
  });

  test('时间轴播放、暂停、慢放、矢量与聚焦模式可用', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openModule(page);

    const range = page.locator('input[type="range"]').first();
    await expect(range).toHaveValue('0');

    await page.getByRole('button', { name: '播放', exact: true }).click();
    await expect(
      page.getByRole('button', { name: '暂停', exact: true })
    ).toBeVisible();
    await expect
      .poll(
        async () => Number.parseFloat(await range.inputValue()),
        { timeout: 8_000 }
      )
      .toBeGreaterThan(0.05);

    await page.getByRole('button', { name: '暂停', exact: true }).click();
    const pausedTime = await range.inputValue();
    await page.waitForTimeout(350);
    expect(await range.inputValue()).toBe(pausedTime);

    await page.getByRole('button', { name: '1/4', exact: true }).click();
    await expect(page.getByRole('button', { name: '1/4', exact: true })).toHaveClass(
      /bg-slate-900/
    );

    const vectorButton = page.getByRole('button', {
      name: '显示或隐藏速度矢量',
    });
    await expect(vectorButton).toHaveAttribute('aria-pressed', 'true');
    await vectorButton.click();
    await expect(vectorButton).toHaveAttribute('aria-pressed', 'false');
    await vectorButton.click();
    await expect(vectorButton).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: '隐藏模型标注', exact: true }).click();
    await expect(page.getByTestId('trough-3d-labels')).toHaveClass(/opacity-0/);
    await expect
      .poll(async () =>
        page
          .getByTestId('trough-3d-labels')
          .evaluate((element) => getComputedStyle(element).opacity)
      )
      .toBe('0');
    await expect(page.getByRole('button', { name: '题目', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '播放', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '显示模型标注', exact: true }).click();
    await expect(page.getByTestId('trough-3d-labels')).toHaveClass(/opacity-100/);
    await expect
      .poll(async () =>
        page
          .getByTestId('trough-3d-labels')
          .evaluate((element) => getComputedStyle(element).opacity)
      )
      .toBe('1');

    await page.getByRole('button', { name: '圆弧凹坑', exact: true }).click();
    await expect(page.getByRole('button', { name: '圆弧凹坑', exact: true })).toHaveClass(
      /liquid-glass-active/
    );
    await page.getByRole('button', { name: '正视全程', exact: true }).click();
    await expect(page.getByRole('button', { name: '正视全程', exact: true })).toHaveClass(
      /liquid-glass-active/
    );

    expect(errors).toEqual([]);
  });

  test('原题、分步解析与笔记浮层内容完整且可关闭', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openModule(page);

    await page.getByRole('button', { name: '题目', exact: true }).click();
    await expect(page.getByText('原题', { exact: true })).toBeVisible();
    await expect(page.getByText(`${PAPER_NAME} 第14题`).first()).toBeVisible();
    await expect(
      page.getByText(/水平面上放有一个带有凹坑的“L”型滑板/)
    ).toBeVisible();
    await expect(
      page.getByText('(1) 求小球运动到 C 点时的速度大小；', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText(
        '(3) 求小球从 D 点飞出后上升到最高点时距离 D 点的竖直高度。',
        { exact: true }
      )
    ).toBeVisible();
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.getByTestId('trough-live-card')).toBeVisible();

    await page.getByRole('button', { name: '解析', exact: true }).click();
    await expect(page.getByText('分步解析', { exact: true })).toBeVisible();
    await expect(
      page.getByText('(1) C 点速度 vC = 2√(gR/3)', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('(2) 滑板位移 x板 = 2R/3，方向向左', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('(3) 最高点距 D 的高度 h = (6+3√2)R/8', { exact: true })
    ).toBeVisible();
    await expect(
      page.getByText('h = vy²/(2g) = (6+3√2)R/8', { exact: true })
    ).toBeVisible();
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.getByTestId('trough-live-card')).toBeVisible();

    await page.getByRole('button', { name: '笔记', exact: true }).click();
    await expect(page.getByText('标准答案汇总', { exact: true })).toBeVisible();
    await expect(page.getByText(/\(3\) 最高点距 D 点高度/)).toBeVisible();
    await page.getByRole('button', { name: '关闭', exact: true }).click();
    await expect(page.getByTestId('trough-live-card')).toBeVisible();

    expect(errors).toEqual([]);
  });

  test('重置恢复初始状态与默认参数', async ({ page }) => {
    const errors = collectPageErrors(page);
    await openModule(page);

    await page.getByRole('button', { name: '最高点', exact: true }).click();
    await page.getByRole('button', { name: '1/2', exact: true }).click();
    await page.getByRole('button', { name: '重置', exact: true }).click();

    await expect(page.getByTestId('ball-speed')).toHaveText('0.00');
    await expect(page.getByTestId('board-speed')).toHaveText('0.00');
    await expect(page.getByTestId('stage-label')).toContainText('A→B');
    await expect(page.locator('input[type="range"]').first()).toHaveValue('0');
    await expect(page.getByRole('button', { name: '1/4', exact: true })).toHaveClass(
      /bg-slate-900/
    );
    await expect(page.getByRole('button', { name: '正视全程', exact: true })).toHaveClass(
      /liquid-glass-active/
    );
    expect(errors).toEqual([]);
  });
});
