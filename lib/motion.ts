/**
 * 运动参数的 JS 侧出口
 * ------------------------------------------------------------
 * 这个文件存在的唯一目的：让 JS 和 CSS 说同一套运动语言。
 *
 * 在 B0 之前，项目里有两套互不知情的数字：
 *   - CSS 侧：十几处写死的 cubic-bezier 和 duration（index.css）
 *   - JS 侧：CardStage 里四组写死的 spring 参数、RiverStrip 里一组
 * 调一次手感要翻遍全项目，而且很容易只改了一边 ——
 * 比如翻牌时长在 index.css（0.62s）和 DriftWall.tsx（FLIP_MS = 620）里各写一次。
 *
 * 曲线本身以 CSS 变量为准（index.css 的 @theme），CSS 用工具类引用；
 * JS 侧无法直接读 CSS 变量（motion 的 spring 要的是数字），所以：
 *   - 曲线值在这里保留一份，并在注释里标明它对应哪个 CSS 变量；
 *   - 时长这类纯数字直接引用同一档位，不再各自发明。
 *
 * 改动时请连同 index.css 的 @theme 一起改。
 */

/** 对应 --ease-reveal：进场/淡入 */
export const EASE_REVEAL = [0.16, 1, 0.3, 1] as const;

/** 对应 --ease-transform：通用变换（翻牌等） */
export const EASE_TRANSFORM = [0.38, 0.02, 0.3, 0.88] as const;

/** 对应 --ease-sheet：面板与抽屉 */
export const EASE_SHEET = [0.32, 0.72, 0, 1] as const;

/**
 * 舞台各阶段的手感。
 *
 * 原来的注释是"洗牌有力、成阵稳、展开轻快"，这几个数字保留原样 ——
 * B0 只做归位，不改手感。它们是 spring（不是 CSS easing），所以只能
 * 留在 JS 侧；但集中到这里之后，至少不会再散落在组件文件中间。
 */
export type StageSpring =
    | { type: 'spring'; stiffness: number; damping: number; mass: number }
    | { type: 'spring'; stiffness: number; damping: number };

export const STAGE_SPRING = {
    shuffle: { type: 'spring', stiffness: 300, damping: 24, mass: 0.9 },
    spread: { type: 'spring', stiffness: 250, damping: 28, mass: 0.85 },
    pick: { type: 'spring', stiffness: 360, damping: 32, mass: 0.8 },
    /** reading 及默认：最稳，不再有下一步动作要接 */
    settle: { type: 'spring', stiffness: 380, damping: 40 },
} as const satisfies Record<string, StageSpring>;

/** 卡带逐张错峰入场的 spring（RiverStrip） */
export const RIVER_SPRING: StageSpring = {
    type: 'spring',
    stiffness: 190,
    damping: 26,
    mass: 0.9,
};

/**
 * 时长（毫秒），与 index.css 的 --duration-* 一一对应。
 *
 * 翻牌那一档存在两处引用（CSS 的 animation 与 DriftWall 的兜底定时器），
 * 必须同源 —— 之前就是各写一次 620，改一处就会让兜底定时器和动画错位。
 */
export const DURATION = {
    instant: 120,
    fast: 180,
    quick: 240,
    base: 320,
    slow: 500,
    slower: 700,
    flip: 620,
    sheet: 420,
    sheetOut: 280,
} as const;
