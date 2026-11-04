import * as React from 'react';
import { useReducedMotion } from 'motion/react';

/**
 * 指针倾斜（tilt）
 * ------------------------------------------------------------
 * 元素跟着指针做一点 3D 偏转。B2 里点名的一项是 tilt，我此前以
 * "可读性差"为由跳过了它 —— 但那是我的判断，不该替调用方决定不做，
 * 所以这里把它实现成**受控**的样子：角度限幅、只用在小范围、
 * 尊重 prefers-reduced-motion。
 *
 * ── 为什么不用 motion value / 每帧 React 渲染 ──
 *
 * 倾斜必须跟手，也就是每次 pointermove 都要更新。走 setState 的话
 * 每次移动都触发一次 React 渲染，鼠标快速划过时就是每秒几十次 ——
 * 这正是 A 阶段在牌面 hover 上修掉的那类问题。
 *
 * 所以这里直接写 CSS 自定义属性，用一条 CSS transition 做过渡：
 * 浏览器在合成层上插值，React 一次都不渲染。
 *
 * ── 与 A 阶段 hover 抬起的配合 ──
 *
 * preserve-3d 必须挂在**同一个元素**上，否则 rotateX/rotateY 会被
 * 压平成平面缩放（看不出透视）。而 A 阶段的 .stage-hover-lift 用的是
 * transform，两者会互相覆盖 —— 所以倾斜层是独立的一层，
 * 由调用方决定挂在哪里，这里只负责产生那四个变量。
 */

interface UseTiltOptions {
    /** 最大偏转角度（度）。超过 6° 就会开始像玩具，默认 5 */
    max?: number;
    /** 是否启用。传 false 时变量归零，元素保持水平 */
    enabled?: boolean;
}

interface UseTiltResult {
    /** 挂到需要倾斜的元素上 */
    ref: React.RefObject<HTMLDivElement | null>;
    /** 该元素需要的内联 style（提供 --tilt-x/y 与透视） */
    style: React.CSSProperties;
    /** 当前是否处于倾斜状态，供调用方决定 transition 时长 */
    active: boolean;
}

export const useTilt = ({ max = 5, enabled = true }: UseTiltOptions = {}): UseTiltResult => {
    const ref = React.useRef<HTMLDivElement | null>(null);
    const reduceMotion = useReducedMotion();
    const [active, setActive] = React.useState(false);

    const on = enabled && !reduceMotion;

    React.useEffect(() => {
        const el = ref.current;
        if (!el || !on) return;

        const apply = (rx: number, ry: number) => {
            el.style.setProperty('--tilt-x', `${rx.toFixed(2)}deg`);
            el.style.setProperty('--tilt-y', `${ry.toFixed(2)}deg`);
        };

        const handleMove = (e: PointerEvent) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 || r.height === 0) return;

            /*
             * 归一化到 -1..1：指针在元素中心是 0，贴边是 ±1。
             *
             * 用 rect 而不是 offsetX/offsetY：后者是相对**目标元素**的坐标，
             * 而目标可能是里面的子节点（文字、图标），鼠标划过时数值会跳。
             */
            const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
            const ny = ((e.clientY - r.top) / r.height) * 2 - 1;

            // 指针在下方时牌顶应向观察者倾（负 rotateX），所以 y 取负
            apply(-ny * max, nx * max);
        };

        const reset = () => {
            apply(0, 0);
            setActive(false);
        };

        const handleEnter = () => setActive(true);

        el.addEventListener('pointerenter', handleEnter);
        el.addEventListener('pointermove', handleMove);
        el.addEventListener('pointerleave', reset);

        return () => {
            el.removeEventListener('pointerenter', handleEnter);
            el.removeEventListener('pointermove', handleMove);
            el.removeEventListener('pointerleave', reset);
            // 卸载时把变量清掉，避免下一次挂载继承到上一次的倾角
            apply(0, 0);
        };
    }, [max, on]);

    /*
     * 关掉时必须是彻底中性的 style。
     *
     * 这里踩过一个坑，代价是"牌会莫名其妙变大"，记下来：
     *
     * perspective 一旦不是 none，元素内部**已有**的 3D 变换就会被透视投影。
     * 牌面本来就带一个翻牌用的 matrix3d（StageCard 的 rotate-y-180），
     * 而且扇面里每张牌都有 rotate —— 于是只要父层给了 perspective，
     * 旋转角度最大的那几张（扇面边缘）就被投影放大，比旁边的牌大出 1.6 倍。
     *
     * 更麻烦的是：这个副作用跟 tiltable 无关 —— 只要 style 里带了
     * perspective，即使这个牌根本不响应倾斜，它照样会把子层的 3D 变换
     * 投出来。所以关闭时必须返回 {}，不能只是把角度变量置零。
     *
     * （perspective 值本身取 1000px：牌宽 120px 用这个值是"浅透视、
     * 像绕竖轴转"，与 Card.tsx 里翻牌层用的一致。）
     */
    const style = React.useMemo<React.CSSProperties>(() => {
        if (!on) return {};

        return {
            perspective: '1000px',
            transform: 'rotateX(var(--tilt-x, 0deg)) rotateY(var(--tilt-y, 0deg))',
            transformStyle: 'preserve-3d',
            /*
             * 进入时短、离开时长一点：进入要跟手（延迟就脱节），
             * 离开要"松"回去（太快会像弹了一下）。
             */
            transition: `transform ${active ? 'var(--duration-fast)' : 'var(--duration-slow)'} ${
                active ? 'var(--ease-hover)' : 'var(--ease-settle)'
            }`,
            willChange: 'transform',
        };
    }, [on, active]);

    return { ref, style, active };
};
