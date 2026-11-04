import React, { useEffect, useMemo, useRef, useState } from 'react';
import { DURATION } from '@/lib/motion';
import { CardDefinition, CardInstance } from '../../types';
import { CardBack, CardFront } from '../Card';
import { CARD_H, CARD_W, Vp, WALL_TILT, wallExtra, wallMetrics } from './layouts';

interface DriftWallProps {
    deck: CardDefinition[];
    vp: Vp;
    /** 值一变，整面墙翻一次面（首页切换大 / 小阿卡纳） */
    flipKey?: unknown;
}

/**
 * 翻面时长，必须跟 index.css 里 .card-flip 的动画时长对上。
 *
 * 这个值现在两处引用（CSS 的 animation 与下面那个兜底定时器）。
 * B0 之前它是各写一次的 0.62s / 620 —— 改一处就会让兜底定时器
 * 和动画错位，所以统一从 lib/motion.ts 的 DURATION.flip 取。
 *
 * 260ms 那版快的不是"利落"，是"慌" —— 牌还没看清就翻完了。
 * 620ms 是一口气的长度：来得及看到牌立起来转过去、换了张脸。
 * 苹果的视图变换动画也大致在这条量级（0.5~0.7s）。
 */
const FLIP_MS = DURATION.flip;

/**
 * 哪张牌正面朝上。
 *
 * 不用顺序循环 —— 每隔固定的张数翻一张，会在墙上排出一条斜着重复的花纹。
 * 这里拿 37 乘一下再对 97 取模（两个质数），散得开，又完全确定：
 * 每次刷新都是同一张牌露脸，不会闪。
 *
 * 正面牌只占 24%：留白方案里，露出的牌面是点缀，不是主体。
 * 全是牌背太闷，露太多又吵 —— 大约每四张亮一张，扫一眼能看见几张，够了。
 */
const faceUp = (i: number, ratio: number): boolean => (((i * 37 + 11) % 97) / 97) < ratio;

/**
 * 每列的速度倍率。
 *
 * ±2% 的差异，肉眼几乎看不出哪列快 —— 只觉得整面墙在一起极缓地升起。
 * 差异再大一点，"一面墙"就散成"十几条各自跑的带子"了。
 */
const columnMotion = (c: number): number => 1 + (((c * 7) % 5) - 2) * 0.015;

/**
 * 留白牌墙
 *
 * 牌按列排，每列各自平移。整面墙绕中心转 WALL_TILT，所以列的走向是一条
 * 从右上到左下的斜带 —— 竖着的列在屏幕上就是一条条竖线，太像表格。
 *
 * 这一版刻意不做随机：每张牌大小一致、角度一致、间距一致。
 * 高级感来自"所有变量都被控制住"，掺一张歪的、留一道宽的，就掉档了。
 *
 * 性能上有两条硬规矩，都是拿帧率换来的：
 *
 * 1. 漂移交给 CSS animation，不写 JS。transform 动画跑在合成线程上，
 *    主线程一帧都不用管；之前用 rAF 每帧改十几条 track，每帧多花 18ms。
 * 2. 不碰 3D。旋转一改就要重建合成上下文，几十张牌跟着重算。
 *
 * 整面墙是"死"在屏幕上的：不跟鼠标、不跟滚动、不跟设备倾斜。
 * 背景是给人静下来提问的地方，它在动（漂移 + 翻面）就够了，
 * 再追着指针跑，注意力会被抢走 —— 一块会呼吸的布，不是一块会被推的板。
 */
export const DriftWall: React.FC<DriftWallProps> = ({ deck, vp, flipKey }) => {
    const m = useMemo(() => wallMetrics(vp, deck.length), [vp, deck.length]);

    /* ---------------- 切换牌组：整面墙翻一次面 ---------------- */

    const [flipping, setFlipping] = useState(false);
    /** 翻过来之后，原来的正面变背面、背面变正面 */
    const [invert, setInvert] = useState(false);
    /**
     * 上一次的 flipKey。
     *
     * 不能只用「是不是首次渲染」来判断 —— 开发模式开着 StrictMode，
     * 挂载时 effect 会跑两遍，第二遍就会把首屏当成一次切换，一进页面
     * 整墙自己翻一圈。比对上一次的值才稳：值没变就什么都不做。
     */
    const lastFlip = useRef(flipKey);
    /** 翻面期间再点没有意义：一次只翻一面，等它落定 */
    const busy = useRef(false);
    /** 兜底定时器：万一时序被浏览器吞了，也得把账翻过来 */
    const fallback = useRef(0);

    /**
     * 收尾：把账翻过来，同时让容器回到 0°。
     *
     * 这两件事必须同帧做 —— 撤掉 180° 的瞬间内容正好换了面，
     * 屏幕上看到的那张牌没有变化，所以不会闪。
     * busy 保证只执行一次：一百多张牌会同时抛 animationend 上来。
     */
    const settle = React.useCallback(() => {
        if (!busy.current) return;
        busy.current = false;
        window.clearTimeout(fallback.current);
        setInvert((v) => !v);
        setFlipping(false);
    }, []);

    useEffect(() => {
        if (lastFlip.current === flipKey) return;
        lastFlip.current = flipKey;

        // 关掉动效的人：不转，直接换脸
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            setInvert((v) => !v);
            return;
        }

        // 上一趟还没落定，这一下丢掉 —— 否则连点会让牌停在 180° 等计时器
        if (busy.current) return;
        busy.current = true;
        setFlipping(true);

        /*
         * 主路径是动画的 animationend（见 JSX），这里只是兜底。
         *
         * 用事件而不是纯定时器，是因为定时器和动画不在同一个时钟上：
         * 动画由合成线程跑，620ms 一到就停在 180°；定时器却在主线程排队，
         * 忙的时候会晚几十毫秒。这几十毫秒里牌一直停在 180°，
         * 若这时又点了一下，定时器被重置，牌就"钉"在那儿了。
         * 改成动画一结束立刻收尾，连点也不会有残留。
         */
        fallback.current = window.setTimeout(settle, FLIP_MS + 220);
    }, [flipKey, settle]);

    // 卸载时清掉兜底定时器
    useEffect(() => () => window.clearTimeout(fallback.current), []);

    /*
     * 按列分牌：每列张数完全相同。
     *
     * 各列张数一旦不同，循环周期就长短不一，走起来会互相错开得越来越远。
     * 78 张除不尽列数，多出来的位置从牌头绕回来补，背景墙看不出来。
     */
    const buckets = useMemo(() => {
        const n = m.cols.length;
        const perCol = Math.max(1, Math.ceil(deck.length / n));
        return m.cols.map((_, c) =>
            Array.from({ length: perCol }, (_, j) => {
                const idx = c * perCol + j;
                const card = deck[idx % deck.length];
                return {
                    card: { ...card, uuid: `wall-${c}-${j}`, isReversed: false } as CardInstance,
                    faceUp: faceUp(idx, m.face),
                };
            })
        );
    }, [deck, m.cols.length, m.face]);

    /* ---------------- 渲染 ---------------- */

    return (
        <div
            className={`absolute inset-0 overflow-hidden pointer-events-none select-none${
                flipping ? ' wall-flipping' : ''
            }`}
            /*
             * 一百多张牌同时翻完，会有一百多个 animationend 冒泡上来，
             * settle 内部靠 busy 去重，只认第一个。
             */
            onAnimationEnd={(e) => {
                if (e.animationName === 'cardFlip') settle();
            }}
        >
            <div
                key={`${deck.length}-${m.cols.length}`}
                className="absolute left-1/2 top-1/2 origin-center animate-wall-in"
                style={{
                    width: m.wallW,
                    height: m.wallH,
                    transform: `translate3d(-50%, -50%, 0) rotate(${WALL_TILT}deg)`,
                }}
            >
                {m.cols.map((col, c) => {
                    const cards = buckets[c];
                    const n = cards.length;
                    const loop = n * col.pitch;
                    const extra = wallExtra(n, m.wallH, col.pitch);
                    const cells = [...cards, ...cards.slice(0, extra)];

                    const motion = columnMotion(c);
                    // 速度决定一遍跑多久；相位用负延迟直接错开，不必再算初始偏移
                    const duration = loop / (m.speed * motion);

                    return (
                        <div
                            key={c}
                            className="absolute"
                            style={{ left: col.x, top: 0, width: col.w, height: m.wallH }}
                        >
                            <div
                                className="wall-track"
                                style={
                                    {
                                        '--loop': `${loop}px`,
                                        animationDuration: `${duration.toFixed(2)}s`,
                                        // 起始位置按列序错开七分之几，一进页面就不是一条直线
                                        animationDelay: `${(-duration * ((c * 0.37) % 1)).toFixed(2)}s`,
                                    } as React.CSSProperties
                                }
                            >
                                {cells.map((cell, i) => {
                                    const s = col.scale;

                                    return (
                                        <div
                                            key={i}
                                            data-river-card=""
                                            data-river-id={cell.card.id}
                                            className="relative"
                                            style={{
                                                width: col.w,
                                                height: col.h,
                                                marginBottom: col.pitch - col.h,
                                            }}
                                        >
                                            {/*
                                                 * 牌底什么都不挂：没有投影，也没有一圈描边。
                                                 *
                                                 * 先删的是 0 14px 28px -16px / 36% 的深层柔影 —— 它在浅色背景上
                                                 * 从牌底往下拖出近 30px 的灰带，像每张牌底下垫了一块板子。
                                                 * 后来只剩一圈 1px 轮廓，看着"至少有个边"，可铺开一百多张，
                                                 * 满屏仍是密密的小方框，牌反而更闷。
                                                 *
                                                 * 现在外层容器纯定位，不画任何东西。牌边靠它自己的纸色（#fdfcff）
                                                 * 和背景（#e8ecf7）的明度差分开 —— 干净，也更像印在纸上。
                                                 */}
                                            <div
                                                className="absolute"
                                                style={
                                                    {
                                                        // 缩放以牌心为原点，所以往左上各退半个缩差，牌就落在格子正中
                                                        left: (CARD_W * (s - 1)) / 2,
                                                        top: (CARD_H * (s - 1)) / 2,
                                                        width: CARD_W,
                                                        height: CARD_H,
                                                        // 牌跟着墙一起斜，不扭回来 —— 整面墙是一张纸
                                                        transform: `scale(${s})`,
                                                        // 透视放在牌外框上（不是会转的那个内层），
                                                        // 值按牌宽 169px 取 1000，翻转时是浅透视，
                                                        // 牌像绕竖轴转，不会被拉成梯形。
                                                        perspective: '1000px',
                                                    } as React.CSSProperties
                                                }
                                            >
                                                {/*
                                                 * 两面都真实挂在 DOM 上，背靠背。
                                                 *
                                                 * 上面一层放"当前朝上的那面"，下面一层预先
                                                 * rotateY(180deg) 放另一面。转到 90° 时
                                                 * backface-visibility 自动换掉朝向观众的那层，
                                                 * 全程不需要 JS 插手，也就没有"空一段"的可能。
                                                 */}
                                                <div className="card-3d">
                                                    <div className="card-face">
                                                        {cell.faceUp !== invert ? (
                                                            <CardFront card={cell.card} isReversed={false} />
                                                        ) : (
                                                            <CardBack />
                                                        )}
                                                    </div>
                                                    <div className="card-face card-face-back">
                                                        {cell.faceUp !== invert ? (
                                                            <CardBack />
                                                        ) : (
                                                            <CardFront card={cell.card} isReversed={false} />
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};
