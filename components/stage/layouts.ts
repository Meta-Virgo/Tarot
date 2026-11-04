/**
 * 卡片舞台的布局坐标系统
 *
 * 坐标系：以舞台中心为原点，x 向右为正，y 向下为正，单位 px。
 * 每张卡在任意阶段都会得到一个 Pose，由 motion 补间，因此任意两个布局之间都能平滑过渡。
 */

/** 基准卡尺寸（所有布局在此基础上做 scale） */
export const CARD_W = 120;
export const CARD_H = 188;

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

/* ------------------------------------------------------------------ */
/* 阶段一：斜向滚动卡带                                                */
/* ------------------------------------------------------------------ */

/**
 * 卡带排布：多行「砖墙」（桌面三行、手机五行）
 *
 * 一行放不下整副牌，也不该让牌互相压住，所以摊成几行；
 * 牌与牌之间留出实打实的空隙（gapX / gapY），任何方向都不重叠。
 * 隔行错开半格，形成砌砖那种有规律的错位，而不是一层层对齐。
 */
export interface RiverMetrics {
    rows: number;
    cols: number;
    /** 缩放 */
    scale: number;
    /** 列步进 = 牌宽 + 横向空隙 */
    step: number;
    /** 行步进 = 牌高 + 纵向空隙 */
    pitch: number;
    gapX: number;
    gapY: number;
}

/** 卡带整体的倾斜角（度） */
export const RIVER_TILT = -10;

export const riverMetrics = (vp: Vp, deckLen = 22): RiverMetrics => {
    const rows = vp.mobile ? 5 : 3;
    const scale = vp.mobile ? 0.62 : 1;
    const gapX = vp.mobile ? 16 : 38;
    const gapY = vp.mobile ? 18 : 30;

    const cardW = CARD_W * scale;
    const deckCols = Math.max(1, Math.ceil(deckLen / rows));

    /*
     * 卡带要「无缝」滚，一条带子的宽度（周期）必须够长，
     * 否则滚到一半，右边界就会退进屏幕里，露出一块空白再弹回去。
     *
     * 带子整体转了 θ 角，它的两端并不是整齐地停在屏幕边：
     * 同一端最上、最下的牌会各往外/往里偏 |sinθ| × 带子半高，
     * 所以端点要退到「屏宽一半 + 这段偏移」再除以 cosθ 的位置之外。
     *
     * 撑长度优先「拉开列距」，因为多铺列会让牌序提前重来；
     * 但列距也不能无限拉——宽屏上 22 张摊三行只有 8 列，
     * 按屏宽算下来空隙会大到半张牌，整面墙就散了。
     * 所以空隙超过 3/4 张牌宽时就退回「补一列」。
     */
    const pitch = CARD_H * scale + gapY;
    const rad = (Math.abs(RIVER_TILT) * Math.PI) / 180;
    const bandHalf = (CARD_H * scale) / 2 + ((rows - 1) * pitch) / 2;
    const needHalf = (vp.w / 2 + Math.sin(rad) * bandHalf) / Math.cos(rad) + 24;

    const minPeriod = needHalf * 2;
    const maxStep = cardW * 1.75;
    const cols = Math.max(deckCols, Math.ceil(minPeriod / maxStep));
    const step = Math.max(cardW + gapX, minPeriod / cols);

    return {
        rows,
        scale,
        gapX: step - cardW,
        gapY,
        step,
        pitch,
        cols,
    };
};

/** 一条带子铺几列：整副牌摊开，除不尽的那几格接着牌序补满，砖墙的格子才是齐的 */
export const riverCols = (deckLen: number, vp: Vp): number => riverMetrics(vp, deckLen).cols;

/**
 * 卡带上"哪张牌正面朝上"的节奏。
 *
 * 周期取 13，与行数（桌面 3、手机 5）都互质，所以正反不会按行排队，
 * 也不会出现"一行全正面、一行全背面"的呆板感。7 正 6 反。
 */
const RIVER_FACE_CYCLE = '1110110111011'.split('').map((c) => c === '1');

export const riverFaceUp = (index: number): boolean =>
    RIVER_FACE_CYCLE[index % RIVER_FACE_CYCLE.length];

/** 第 index 个位置在砖墙里的坐标（列优先：同一列从上到下依次排） */
export const riverPose = (index: number, deckLen: number, vp: Vp): Pose => {
    const { rows, step, pitch, scale } = riverMetrics(vp, deckLen);
    const row = index % rows;
    const col = Math.floor(index / rows);
    // 隔行错半格：砖缝才对得上，也不会看成一条条竖线
    const brick = row % 2 === 1 ? step / 2 : 0;

    return base({
        x: col * step + brick,
        y: (row - (rows - 1) / 2) * pitch,
        rotate: 0,
        scale,
    });
};

/* ------------------------------------------------------------------ */
/* 阶段一：留白牌墙                                                    */
/* ------------------------------------------------------------------ */

/**
 * 一面斜着铺开、留白很足的牌墙 —— 平面，不做透视。
 *
 * 牌按列排，每列各自上下漂移；相邻两列方向相反、速度略有差异，
 * 起始位置也各错开一截，所以永远不会排成整齐的横排。
 *
 * 这一版的三件事都是"少"：牌少（大留白）、变化少（等宽等距）、动得慢。
 * 牌一样大、缝一样宽、角度同一个值 —— 变量攥得越死，画面越安静。
 * 想显得"贵"，靠的从来不是加变量；一旦某张牌比旁边歪两度、
 * 某个缝比旁边宽十像素，眼睛立刻读出来"这是排的"，高级感当场就没了。
 */

/**
 * 牌墙的倾角（度）。
 *
 * 正值 = 整面墙顺时针转，列的上端向右倒，牌沿「/」的方向往下淌。
 */
export const WALL_TILT = 11;

/** 牌宽占屏宽的比例：桌面 12.5%，手机 24%（屏窄，牌得占大些才看得清） */
const SEED_W = { desktop: 0.125, mobile: 0.24 };

/**
 * 缝隙占牌宽的比例。
 *
 * 留白就是靠这个值撑起来的。0.42 意味着缝有牌宽的近一半 ——
 * 一面墙上只放七八列，其余全是空的。再收到 0.2 就成"密铺"了，
 * 牌挤在一起反而显不出牌面。
 */
const GAP_RATIO = 0.42;

export interface WallColumn {
    /** 该列牌的缩放 */
    scale: number;
    /** 该列牌的宽 / 高（牌本身按 120×188 画，再整体缩放） */
    w: number;
    h: number;
    /** 该列左边缘在墙里的 x */
    x: number;
    /** 该列的纵向步进 = 牌高 + 空隙 */
    pitch: number;
}

export interface WallMetrics {
    cols: WallColumn[];
    /** 空隙：横竖用同一个像素值，视觉上才是同一个"档" */
    gap: number;
    wallW: number;
    wallH: number;
    /** 漂移速度（像素/秒） */
    speed: number;
    /** 正面朝上的牌占多少 */
    face: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** 牌高 / 牌宽 —— 牌面的画法是固定的 120×188 */
const CARD_RATIO = CARD_H / CARD_W;

export const wallMetrics = (vp: Vp, deckLen = 78): WallMetrics => {
    /*
     * 墙的尺寸不是「视口 × 1.06」。
     *
     * 墙绕中心转了 θ，要盖住视口，就得比「视口反向转 -θ 之后的包围盒」更大：
     * 宽 = w·cosθ + h·sinθ，高 = w·sinθ + h·cosθ。
     * 再各留 96px 余量 —— 少留这一圈，屏幕四角上的牌就会被斜着切掉半张。
     */
    const rad = (Math.abs(WALL_TILT) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const wallW = vp.w * cos + vp.h * sin + 96;
    const wallH = vp.w * sin + vp.h * cos + 96;

    const seed = clamp(vp.w * (vp.mobile ? SEED_W.mobile : SEED_W.desktop), 92, 215);

    /*
     * 列数先按「牌宽 + 缝」估一个整数，再把牌宽反过来算 ——
     * 这样横向空隙刚好等于 gap，和纵向是同一档，横竖看着才一样匀。
     * 直接拿 seed 当牌宽的话，墙宽除不尽，最后一道缝会宽出十几像素，
     * 一列一列扫过去，那一处特别扎眼。
     */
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
        // 12px/s：走过一张牌的高度要二十多秒，看久了像墙在自己呼吸
        speed: 12,
        face: 0.24,
    };
};

/**
 * 第二遍要重复几张。
 *
 * 循环滚动的做法是「整列往上平移，走完一列的高度就回到原点」，
 * 所以末端必须再铺一遍同样的内容接上。平移量最大等于一列的高度，
 * 而整列要盖满 [0, 墙高] 这段，所以补的份数只要够补满墙高就行。
 */
export const wallExtra = (colLen: number, wallH: number, pitch: number): number =>
    Math.min(colLen, Math.ceil(wallH / pitch) + 1);

/* ------------------------------------------------------------------ */
/* 阶段二：洗牌聚拢                                                    */
/* ------------------------------------------------------------------ */

/** 全部收拢成一副牌，带轻微随机错位，像一叠被按住又没完全对齐的牌 */
export const shufflePose = (index: number, vp: Vp): Pose => {
    const spread = vp.mobile ? 22 : 34;
    return base({
        x: (rand(index + 1) - 0.5) * spread,
        y: (rand(index + 11) - 0.5) * spread * 0.7,
        rotate: (rand(index + 31) - 0.5) * 26,
        scale: vp.mobile ? 0.8 : 1,
        z: index,
    });
};

/* ------------------------------------------------------------------ */
/* 阶段三：牌阵                                                        */
/* ------------------------------------------------------------------ */

const SPREAD_GAP_X = (vp: Vp) => (vp.mobile ? 88 : 152);

export type SpreadLayout = 'single' | 'row' | 'diamond';

/** 牌阵中各位置的坐标。index 与 SPREADS 里的 positions 一一对应 */
export const spreadPose = (index: number, layout: SpreadLayout, vp: Vp): Pose => {
    const gx = SPREAD_GAP_X(vp);

    if (layout === 'single') {
        return base({ x: 0, y: 0, scale: vp.mobile ? 0.9 : 1.08, z: 10 });
    }

    if (layout === 'row') {
        return base({
            x: (index - 1) * gx,
            y: Math.abs(index - 1) * (vp.mobile ? 6 : 10),
            rotate: (index - 1) * 2.2,
            scale: vp.mobile ? 0.85 : 1,
            z: 10,
        });
    }

    // diamond：0 中 / 1 左 / 2 右 / 3 下 / 4 上
    // 上下两张要完整露出来，所以纵向间距必须大于缩小后的牌高，
    // 同时给顶部的标题和底部的按钮留出空间，整体略微上移。
    const dGapX = vp.mobile ? 88 : 140;
    const dGapY = vp.mobile ? 128 : 139;
    const dScale = vp.mobile ? 0.66 : 0.74;
    const dOffsetY = vp.mobile ? 0 : -48;

    const at: Record<number, [number, number]> = {
        0: [0, 0],
        1: [-dGapX, 0],
        2: [dGapX, 0],
        3: [0, dGapY],
        4: [0, -dGapY],
    };
    const [x, y] = at[index] ?? [0, 0];
    return base({
        x,
        y: y + dOffsetY,
        rotate: index === 0 ? 0 : (index % 2 === 0 ? 1.6 : -1.6),
        scale: dScale,
        z: index === 0 ? 14 : 10,
    });
};

/* ------------------------------------------------------------------ */
/* 阶段四：展开选牌                                                    */
/* ------------------------------------------------------------------ */

/**
 * 扇面参数
 *
 * 牌多的时候单排会挤成一把梳子（每张只露几像素），所以按牌数自动分行：
 * 22 张一排够用，78 张分两排（手机三排），每张仍能露出可点击的一条边。
 */
export const fanMetrics = (total: number, vp: Vp) => {
    const rows = total > (vp.mobile ? 22 : 34) ? (vp.mobile ? 3 : 2) : 1;
    const perRow = Math.ceil(total / rows);
    const maxW = vp.w * (vp.mobile ? 0.88 : 0.82);
    const step = perRow > 1 ? Math.min(vp.mobile ? 16 : 26, maxW / (perRow - 1)) : 0;
    const scale = vp.mobile ? 0.44 : 0.56;
    const rowGap = CARD_H * scale * (vp.mobile ? 0.56 : 0.7);
    return { rows, perRow, step, scale, rowGap };
};

/** 整副牌展开：按行铺成略带弧度的牌面，行内大幅重叠 */
export const fanPose = (index: number, total: number, vp: Vp): Pose => {
    const { rows, perRow, step, scale, rowGap } = fanMetrics(total, vp);

    const row = Math.min(rows - 1, Math.floor(index / perRow));
    const col = index - row * perRow;
    const count = Math.min(perRow, total - row * perRow);

    const totalW = step * (count - 1);
    const mid = (count - 1) / 2;
    const t = mid === 0 ? 0 : (col - mid) / mid; // -1 ~ 1

    const baseY = vp.mobile ? 128 : 160;

    // 手工发牌的手感：每张牌略微歪一点、错一点，避免排成一块整齐的砖
    const jitterY = (rand(index * 3 + 11) - 0.5) * (vp.mobile ? 7 : 11);
    const jitterR = (rand(index * 7 + 5) - 0.5) * (vp.mobile ? 3.2 : 4.4);
    // 相邻两排错开半张，看起来更像摊开而不是堆叠
    const stagger = rows > 1 ? (row % 2) * step * 0.5 : 0;

    return base({
        x: -totalW / 2 + col * step + stagger - (rows > 1 ? step * 0.25 : 0),
        y: baseY + (row - (rows - 1) / 2) * rowGap + t * t * (vp.mobile ? 10 : 16) + jitterY,
        rotate: t * (vp.mobile ? 4 : 5) + jitterR,
        scale,
        z: index,
    });
};

/*
 * 这里原来有 fanHoverPose（悬停时把某张牌抬起 30px、放大 1.16 倍）。
 *
 * 它已经不在了：悬停抬起现在由 CSS 完成（index.css 的 .stage-hover-lift），
 * 因为走 React 状态意味着鼠标每划过一张牌都要重算全部 pose 并整盘重渲染。
 * 抬起效果本身没有变 —— CSS 那条是 translateY(-30px) scale(1.16)，
 * 和原来 pose 的净效果一致（内层缩放 0.56 × 1.16 = 0.6496）。
 *
 * 如果以后需要让"抬起幅度"跟着布局参数走（比如手机端 20px、桌面 30px），
 * 就把这个函数恢复出来，用它算出一个 CSS 变量传给 .stage-hover-lift，
 * 而不是把它接回 render 路径。
 */

/* ------------------------------------------------------------------ */
/* 其它                                                                */
/* ------------------------------------------------------------------ */

/** 选牌阶段牌阵空位的提示坐标：缩小并上移，给下方牌堆让出空间 */
export const slotHintPose = (index: number, layout: SpreadLayout, vp: Vp): Pose => {
    const p = spreadPose(index, layout, vp);
    return base({ ...p, y: p.y - (vp.mobile ? 12 : 18), scale: p.scale * 0.7, z: 1 });
};

/** 抽中的牌落到牌阵位上时的"填充感"抬起 */
export const placedPose = (index: number, layout: SpreadLayout, vp: Vp): Pose => {
    const p = spreadPose(index, layout, vp);
    return base({ ...p, scale: p.scale * 1.04, z: 30 });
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
