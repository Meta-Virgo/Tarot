/**
 * 卡片舞台的布局坐标系统
 *
 * 坐标系：以舞台中心为原点，x 向右为正，y 向下为正，单位 px。
 * 每张卡在任意阶段都会得到一个 Pose，由 motion 补间，因此任意两个布局之间都能平滑过渡。
 */

/** 基准卡尺寸（所有布局在此基础上做 scale） */
export const CARD_W = 120;
export const CARD_H = 188;

const PLACED_LIFT = 1.03;

export interface Pose {
    x: number;
    y: number;
    rotate: number;
    scale: number;
    z: number;
    opacity: number;
}

export interface Vp {
    w: number;
    h: number;
    mobile: boolean;
}

/** 稳定的伪随机，同一个种子每次结果一致，避免每帧抖动 */
export const rand = (seed: number): number => {
    const s = Math.sin(seed * 127.1) * 43758.5453;
    return s - Math.floor(s);
};

const base = (over: Partial<Pose> = {}): Pose => ({
    x: 0,
    y: 0,
    rotate: 0,
    scale: 1,
    z: 0,
    opacity: 1,
    ...over,
});

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------------ */
/* 阶段一：留白牌墙                                                    */
/* ------------------------------------------------------------------ */

export const WALL_TILT = 11;
const SEED_W = { desktop: 0.125, mobile: 0.24 };
const GAP_RATIO = 0.42;

export interface WallColumn {
    scale: number;
    w: number;
    h: number;
    x: number;
    pitch: number;
}

export interface WallMetrics {
    cols: WallColumn[];
    gap: number;
    wallW: number;
    wallH: number;
    speed: number;
    face: number;
}

const CARD_RATIO = CARD_H / CARD_W;

export const wallMetrics = (vp: Vp): WallMetrics => {
    const rad = (Math.abs(WALL_TILT) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const wallW = vp.w * cos + vp.h * sin + 96;
    const wallH = vp.w * sin + vp.h * cos + 96;

    const seed = clamp(vp.w * (vp.mobile ? SEED_W.mobile : SEED_W.desktop), 92, 215);
    const n = clamp(Math.round(wallW / (seed * (1 + GAP_RATIO))), 4, 12);
    const step = wallW / n;
    const w = step / (1 + GAP_RATIO);
    const h = w * CARD_RATIO;
    const pitch = h + w * GAP_RATIO;

    const cols = Array.from({ length: n }, (_, c) => ({
        scale: w / CARD_W,
        w,
        h,
        x: c * step,
        pitch,
    }));

    return {
        cols,
        gap: w * GAP_RATIO,
        wallW,
        wallH,
        speed: 12,
        face: 0.24,
    };
};

export const wallExtra = (colLen: number, wallH: number, pitch: number): number =>
    Math.min(colLen, Math.ceil(wallH / pitch) + 1);

/* ------------------------------------------------------------------ */
/* 阶段二：洗牌聚拢                                                    */
/* ------------------------------------------------------------------ */

export const shufflePose = (index: number, vp: Vp, split = false): Pose => {
    const spread = vp.mobile ? 20 : 30;
    const riffleX = split ? (index % 2 === 0 ? -(vp.mobile ? 56 : 92) : (vp.mobile ? 56 : 92)) : 0;
    const riffleRot = split ? (index % 2 === 0 ? -7 : 7) : 0;
    return base({
        x: riffleX + (rand(index + 1) - 0.5) * spread,
        y: (rand(index + 11) - 0.5) * spread * 0.65 - (vp.mobile ? 12 : 18),
        rotate: riffleRot + (rand(index + 31) - 0.5) * 18,
        scale: vp.mobile ? 0.84 : 1.02,
        z: index,
    });
};

/* ------------------------------------------------------------------ */
/* 阶段三：6 套古典牌阵几何（选阵 / 抽牌空位 / 解牌 共用同一几何关系）    */
/* ------------------------------------------------------------------ */

export type SpreadLayout = 'single' | 'row' | 'triad' | 'quad' | 'fork' | 'celtic';

/**
 * 凯尔特十字（10 张）的统一几何函数：
 * 左侧 6 张十字 + 右侧 4 张自下而上权杖纵列，所有牌之间留足呼吸间距。
 * 无论在 spread、pick 还是 reading 阶段都严格保持这个古典阵型。
 */
const celticPoseAt = (index: number, scale: number, centerX: number, centerY: number): Pose => {
    const w = CARD_W * scale;
    const h = CARD_H * scale;
    const gapX = w + Math.max(10, Math.round(w * 0.28));
    const gapY = h + Math.max(10, Math.round(h * 0.16));
    const staffStep = h + Math.max(8, Math.round(h * 0.12));

    const cx = centerX - gapX * 0.65;
    const staffX = centerX + gapX * 1.55;

    const at: Record<number, [number, number, number, number]> = {
        0: [cx, centerY, 0, 12],                                           // Present
        1: [cx + Math.round(w * 0.24), centerY + Math.round(h * 0.08), 11, 16], // Crossing
        2: [cx, centerY + gapY, 0, 11],                                    // Subconscious
        3: [cx - gapX, centerY, -1.5, 11],                                 // Recent Past
        4: [cx, centerY - gapY, 0, 11],                                    // Best Potential
        5: [cx + gapX, centerY, 1.5, 11],                                  // Near Future
        6: [staffX, centerY + staffStep * 1.5, 0, 10],                     // Self Attitude
        7: [staffX, centerY + staffStep * 0.5, 0, 10],                     // Environment
        8: [staffX, centerY - staffStep * 0.5, 0, 10],                     // Hopes & Fears
        9: [staffX, centerY - staffStep * 1.5, 0, 10],                     // Final Outcome
    };

    const [x, y, rotate, z] = at[index] ?? [centerX, centerY, 0, 10];
    return base({ x, y, rotate, scale, z });
};

/** 牌阵中各位置的坐标。index 与 SPREADS 里的 positions 一一对应 */
export const spreadPose = (index: number, layout: SpreadLayout, vp: Vp): Pose => {
    const gx = vp.mobile ? 92 : 156;

    if (layout === 'single') {
        return base({ x: 0, y: -14, scale: vp.mobile ? 0.98 : 1.24, z: 10 });
    }

    if (layout === 'row') {
        return base({
            x: (index - 1) * gx,
            y: -14 + Math.abs(index - 1) * (vp.mobile ? 6 : 10),
            rotate: (index - 1) * 2.2,
            scale: vp.mobile ? 0.84 : 1,
            z: 10,
        });
    }

    // triad（圣三角）：0 左下(Body) / 1 右下(Mind) / 2 顶中(Spirit)
    if (layout === 'triad') {
        const scale = vp.mobile ? 0.74 : 0.88;
        const dx = vp.mobile ? 80 : 128;
        const dy = vp.mobile ? 76 : 104;
        const offsetY = vp.mobile ? -16 : -26;
        const at: Record<number, [number, number, number]> = {
            0: [-dx, dy + offsetY, -2.2],
            1: [dx, dy + offsetY, 2.2],
            2: [0, -dy + offsetY, 0],
        };
        const [x, y, rotate] = at[index] ?? [0, 0, 0];
        return base({ x, y, rotate, scale, z: 10 + index });
    }

    // quad（关系牌阵 2×2）：0 左上(You) / 1 右上(Them) / 2 左下(Bond) / 3 右下(Trajectory)
    if (layout === 'quad') {
        const scale = vp.mobile ? 0.66 : 0.8;
        const dx = vp.mobile ? 66 : 98;
        const dy = vp.mobile ? 78 : 104;
        const offsetY = vp.mobile ? -14 : -26;
        const at: Record<number, [number, number, number]> = {
            0: [-dx, -dy + offsetY, -1.5],
            1: [dx, -dy + offsetY, 1.5],
            2: [-dx, dy + offsetY, -1.2],
            3: [dx, dy + offsetY, 1.2],
        };
        const [x, y, rotate] = at[index] ?? [0, 0, 0];
        return base({ x, y, rotate, scale, z: 10 + index });
    }

    // fork（决策分叉）：0 左中(Core) / 1 中上(Path A) / 2 中下(Path B) / 3 右中(Advice)
    if (layout === 'fork') {
        const scale = vp.mobile ? 0.64 : 0.78;
        const dx = vp.mobile ? 92 : 148;
        const dy = vp.mobile ? 78 : 104;
        const offsetY = vp.mobile ? -14 : -26;
        const at: Record<number, [number, number, number]> = {
            0: [-dx, offsetY, -1.8],
            1: [0, -dy + offsetY, 0],
            2: [0, dy + offsetY, 0],
            3: [dx, offsetY, 1.8],
        };
        const [x, y, rotate] = at[index] ?? [0, 0, 0];
        return base({ x, y, rotate, scale, z: 10 + index });
    }

    // celtic（凯尔特十字 10 张）：按视口高度自适应缩放，确保 4 张纵列彼此清晰分离
    const maxStaffH = vp.mobile ? vp.h * 0.52 : Math.min(540, vp.h * 0.68);
    const scale = clamp(maxStaffH / (CARD_H * 4.45), vp.mobile ? 0.36 : 0.48, vp.mobile ? 0.44 : 0.6);
    const offsetY = vp.mobile ? -26 : -28;
    return celticPoseAt(index, scale, 0, offsetY);
};

/* ------------------------------------------------------------------ */
/* 阶段四：可左右拖动的单排弧形牌扇                                      */
/* ------------------------------------------------------------------ */

export const fanMetrics = (total: number, vp: Vp) => {
    const scale = vp.mobile ? 0.58 : 0.72;
    const step = vp.mobile ? 40 : 54;
    const baseY = vp.mobile ? vp.h * 0.31 : Math.min(242, vp.h * 0.3);
    const totalW = Math.max(0, (total - 1) * step);
    const visibleW = Math.max(200, vp.w - CARD_W * scale - (vp.mobile ? 48 : 120));
    const maxOffset = Math.max(0, (totalW - visibleW) / 2);
    return { scale, step, baseY, maxOffset };
};

export const fanTopEdge = (total: number, vp: Vp): number => {
    const { scale, baseY } = fanMetrics(total, vp);
    return vp.h / 2 + baseY - (CARD_H * scale) / 2 - 14;
};

/** 单排可拖动弧形牌扇：根据拖拽偏移 fanOffset 平滑滑动 */
export const fanPose = (index: number, total: number, vp: Vp, fanOffset = 0): Pose => {
    const { scale, step, baseY } = fanMetrics(total, vp);
    const mid = (total - 1) / 2;
    const x = (index - mid) * step + fanOffset;
    const halfSpan = Math.max(240, vp.w * 0.52);
    const u = clamp(x / halfSpan, -1.6, 1.6);

    const curveY = u * u * (vp.mobile ? 30 : 42);
    const rotate = u * (vp.mobile ? 11 : 13);
    const offscreen = Math.abs(x) > vp.w * 0.62;

    return base({
        x,
        y: baseY + curveY,
        rotate,
        scale,
        z: index + 20,
        opacity: offscreen ? 0 : 1,
    });
};

/* ------------------------------------------------------------------ */
/* 选牌阶段的空位坐标（严格保留牌阵原本的几何阵型，仅按可用高度等比缩放）    */
/* ------------------------------------------------------------------ */

export const slotHintPose = (
    index: number,
    layout: SpreadLayout,
    vp: Vp,
    ctx?: { deckSize: number; topBound: number }
): Pose => {
    const stageCenterY = vp.h / 2;
    const pad = vp.mobile ? 10 : 16;
    const bandTop = (ctx?.topBound ?? -vp.h * 0.4) + pad;
    const bandBottom = fanTopEdge(ctx?.deckSize ?? 22, vp) - stageCenterY - pad;
    const band = Math.max(120, bandBottom - bandTop);
    const centerY = (bandTop + bandBottom) / 2;

    if (layout === 'celtic') {
        // 严格保持凯尔特十字原本阵型（左6十字 + 右4纵列），按可用带高自适应缩放
        const scale = clamp(band / (CARD_H * 4.45), vp.mobile ? 0.24 : 0.34, vp.mobile ? 0.34 : 0.46);
        return celticPoseAt(index, scale, 0, centerY);
    }

    if (layout === 'triad' || layout === 'quad' || layout === 'fork') {
        const minGap = vp.mobile ? 12 : 16;
        const cardH = Math.min(CARD_H * (vp.mobile ? 0.56 : 0.66), Math.max(CARD_H * 0.32, (band - minGap) / 2));
        const hintScale = cardH / CARD_H;
        const halfY = (cardH + minGap) / 2;
        const dx = CARD_W * hintScale + (vp.mobile ? 18 : 34);

        if (layout === 'triad') {
            const at: Record<number, [number, number]> = {
                0: [-dx * 0.68, centerY + halfY],
                1: [dx * 0.68, centerY + halfY],
                2: [0, centerY - halfY],
            };
            const [x, y] = at[index] ?? [0, centerY];
            return base({ x, y, rotate: 0, scale: hintScale, z: 1 });
        }

        if (layout === 'quad') {
            const at: Record<number, [number, number]> = {
                0: [-dx * 0.6, centerY - halfY],
                1: [dx * 0.6, centerY - halfY],
                2: [-dx * 0.6, centerY + halfY],
                3: [dx * 0.6, centerY + halfY],
            };
            const [x, y] = at[index] ?? [0, centerY];
            return base({ x, y, rotate: 0, scale: hintScale, z: 1 });
        }

        const at: Record<number, [number, number]> = {
            0: [-dx * 1.05, centerY],
            1: [0, centerY - halfY],
            2: [0, centerY + halfY],
            3: [dx * 1.05, centerY],
        };
        const [x, y] = at[index] ?? [0, centerY];
        return base({ x, y, rotate: 0, scale: hintScale, z: 1 });
    }

    const p = spreadPose(index, layout, vp);
    const maxScale = Math.min(p.scale * 0.78, (band * 0.82) / CARD_H);
    return base({ ...p, y: centerY, scale: maxScale, z: 1 });
};

/** 抽中的牌落到牌阵位上时的"填充感"抬起 */
export const placedPose = (index: number, layout: SpreadLayout, vp: Vp): Pose => {
    const p = spreadPose(index, layout, vp);
    if (layout === 'celtic') {
        // 凯尔特十字保持原缩放避免纵列拥挤
        return base({ ...p, z: p.z + 20 });
    }
    return base({ ...p, scale: p.scale * PLACED_LIFT, z: 30 });
};

/** 未被需要的牌退到后方 */
export const retreatPose = (index: number, vp: Vp): Pose =>
    base({
        x: (rand(index + 5) - 0.5) * (vp.mobile ? 60 : 140),
        y: (vp.mobile ? 180 : 260) + rand(index + 9) * 40,
        rotate: (rand(index + 3) - 0.5) * 30,
        scale: 0.5,
        z: 0,
        opacity: 0,
    });
