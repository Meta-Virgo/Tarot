import * as React from 'react';

/**
 * 视图过渡（View Transitions API）
 * ------------------------------------------------------------
 * B2 的第二项，也是最后一项。
 *
 * ── 为什么只用在解读面板，而不是所有阶段切换 ──
 *
 * 一开始的想法是"给每个阶段切换加过渡"，但想过之后收窄了：
 *
 * 阶段切换的主体是那 22~78 张牌，它们**本来就有 spring 补间**
 * （CardStage 的 springFor）。再包一层 View Transitions，浏览器会把
 * 牌的位置变化再补一次 —— 两套补间叠在同一批元素上，不是更丝滑，
 * 是"动画套动画"，看起来会发飘、落点变糊。
 *
 * 真正缺动画的地方是 UI 本体：
 *   - 移动端的解读面板有 sheetUp 滑入（A 阶段做的）
 *   - **桌面端的解读面板是硬 popping 进来的**，没有任何过渡
 * 这才是 View Transitions 该补的位置。
 *
 * ── 代价 ──
 *
 * startViewTransition 会快照整页。实测这个应用 872 个节点、回调 6ms，
 * 代价可接受（本来担心 78 张牌在动画会拖慢快照，实测不是问题）。
 *
 * ── 兼容 ──
 *
 * Chrome / Edge 111+、Safari 18+ 支持；Firefox 尚未默认开启。
 * 不支持时直接执行状态更新 —— 功能不受影响，只是没有那一段过渡。
 */

/** 浏览器是否支持（且用户没有要求减少动效） */
const canTransition = (): boolean => {
    if (typeof document === 'undefined') return false;
    if (!('startViewTransition' in document)) return false;
    // 关掉动效的人不该看到额外过渡；CSS 里也有一条兜底
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    return true;
};

/**
 * 这里不需要自己声明 startViewTransition 的类型。
 *
 * TypeScript 5.8 的 lib.dom 已经内置了 View Transition API 的类型
 * （ViewTransitionUpdateCallback / ViewTransition）。一开始我写了一份
 * 全局声明，结果和内置的冲突（TS2687 / TS2717）——
 * 而且 vite build 不跑 tsc，构建照样绿，只有 typecheck 会拦下来。
 */

/**
 * 在一个视图过渡里执行状态更新。
 *
 * 用法上它就是个"包了一层"的 setState：
 *   withViewTransition(() => setPhase('reading'))
 *
 * 注意回调必须是同步的状态更新（或返回 Promise）—— React 的 setState
 * 是同步调用、异步渲染，所以浏览器会在回调返回后才抓新快照，
 * 这时 React 已经把新 DOM 提交上去了。这个顺序是它能工作的前提。
 */
export const withViewTransition = (update: () => void): void => {
    if (!canTransition()) {
        update();
        return;
    }

    const transition = document.startViewTransition!(update);

    /*
     * 失败必须被吞掉，不能让整条流程挂掉。
     *
     * skipTransition 或浏览器内部出错时 finished 会 reject；这里不处理的话
     * 就是一个 unhandled rejection —— 界面看起来没事，控制台里红一片。
     */
    transition.finished.catch(() => {
        /* 过渡被跳过或中断：状态更新已经完成，不需要补救 */
    });
};

/**
 * 需要过渡的元素要有一个唯一名字（view-transition-name）。
 *
 * 默认名字，页面里同一时刻只能有一个元素用它。
 * 名字写在这里而不是散在组件里，是为了能一眼看全"哪些东西参与了过渡"。
 */
export const VT = {
    readingPanel: 'reading-panel',
} as const;

/**
 * 取一个 DOM 引用并调用它，用于需要比较前后状态的场景。
 * 目前只是给上面的常量留个类型出口，避免调用方自己拼字符串。
 */
export type ViewTransitionName = (typeof VT)[keyof typeof VT];
