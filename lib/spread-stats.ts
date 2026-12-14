import type { CardInstance } from '../types';

/**
 * 牌阵的结构摘要
 *
 * 为什么要有这个文件
 * ------------------
 * "整体解读"其实有两层。叙事层（这些牌连起来讲什么）只能由 AI 给；
 * 但结构层（几张正位、什么元素占得多、几张主牌）是从 CardInstance
 * 直接数出来的事实，不该花一个 token 去问模型 —— 问了也只是让它复述
 * 一遍我们已经知道的东西，而且它还可能数错。
 *
 * 全屏那一屏上，180 词的正文放在 1280px 的宽度里会显得空。
 * 这一行摘要压在底部，既填住了版面，也给了读者一个可以核对的锚。
 */

/** 元素统计。顺序固定，避免每次渲染时元素跳来跳去。 */
const ELEMENTS = ['Fire', 'Water', 'Air', 'Earth'] as const;

export interface SpreadStats {
    total: number;
    upright: number;
    reversed: number;
    major: number;
    minor: number;
    /** 按 ELEMENTS 顺序排列，只保留出现过的 */
    elements: { name: string; count: number }[];
    /** 占主导的元素；平局或没有元素时为空 */
    dominant: string | null;
}

export const spreadStats = (cards: CardInstance[]): SpreadStats => {
    const counts = new Map<string, number>();
    let upright = 0;
    let reversed = 0;
    let major = 0;
    let minor = 0;

    for (const card of cards) {
        if (card.isReversed) reversed += 1;
        else upright += 1;

        if (card.type === 'Minor') minor += 1;
        else major += 1;

        if (card.element) {
            counts.set(card.element, (counts.get(card.element) ?? 0) + 1);
        }
    }

    const elements = ELEMENTS.filter((name) => counts.has(name)).map((name) => ({
        name,
        count: counts.get(name)!,
    }));

    /*
     * 主导元素只在"唯一最高"时给出。
     *
     * 平局时说"火为主导"是错的 —— 火和水各两张，这张牌阵的气质恰恰
     * 是两者的拉扯，硬挑一个反而抹掉了它真正想说的东西。
     */
    let dominant: string | null = null;
    if (elements.length > 0) {
        const top = Math.max(...elements.map((e) => e.count));
        const winners = elements.filter((e) => e.count === top);
        if (winners.length === 1 && top > 1) dominant = winners[0].name;
    }

    return {
        total: cards.length,
        upright,
        reversed,
        major,
        minor,
        elements,
        dominant,
    };
};

/**
 * 摘要的展示文本
 *
 * 拆成数组而不是直接拼字符串，是因为界面上它是几个独立的词块
 * （中间用 · 分隔，字距不同）；拼成一整句之后再切回来很别扭。
 *
 * 不列计数为零的项。
 *
 * 一开始是"正位 0 · 逆位 5 · 主牌 5"照单全收，实测读起来很怪：
 * 五张全逆的牌阵上，第一句是"0 Upright" —— 它不说任何关于这副牌的事，
 * 只强调了一个缺席。计数为零的项剔除之后，剩下的每一项都是实指。
 */
export const statsLine = (stats: SpreadStats): string[] => {
    const parts: string[] = [];

    if (stats.upright > 0) parts.push(`${stats.upright} Upright`);
    if (stats.reversed > 0) parts.push(`${stats.reversed} Reversed`);
    if (stats.major > 0) parts.push(`${stats.major} Major`);
    if (stats.minor > 0) parts.push(`${stats.minor} Minor`);

    for (const element of stats.elements) {
        parts.push(`${element.name} ${element.count}`);
    }

    return parts;
};

const ELEMENT_NOTE: Record<string, string> = {
    Fire: 'Fire leads this spread — momentum, will, and decisive action carry the most weight.',
    Water: 'Water leads this spread — intuition, emotional undercurrents, and honest feeling set the pace.',
    Air: 'Air leads this spread — clarity, perspective, and the choices you name aloud shape what happens next.',
    Earth: 'Earth leads this spread — patience, tangible craft, and steady boundaries anchor the outcome.',
};

/**
 * 无 AI Key 时的本地结构化总览。
 *
 * 基于牌阵统计（正逆位分布 + 主导元素 + 大阿卡纳占比）生成一句克制的总结，
 * 让未配置 DeepSeek Key 的访客也能完整走完"看单牌 → 看全局"的仪式。
 */
export const localSynthesisNote = (stats: SpreadStats): string => {
    const parts: string[] = [];

    if (stats.dominant && ELEMENT_NOTE[stats.dominant]) {
        parts.push(ELEMENT_NOTE[stats.dominant]);
    } else if (stats.elements.length > 1) {
        parts.push(
            `The spread balances ${stats.elements.map((e) => e.name).join(' and ')} — no single force dominates, so pacing matters more than pushing.`
        );
    }

    if (stats.reversed === 0 && stats.total > 0) {
        parts.push('All cards arrive upright, pointing to open movement with little hidden friction.');
    } else if (stats.upright === 0 && stats.total > 0) {
        parts.push('Every card turns inward (reversed), asking for quiet recalibration before acting.');
    } else if (stats.reversed > 0) {
        parts.push('Upright and reversed cards sit side by side: lean into what flows while naming what feels held back.');
    }

    if (stats.total >= 3 && stats.major / stats.total >= 0.6) {
        parts.push('With Major Arcana carrying most of the spread, this touches a deeper turning point rather than a passing detail.');
    } else if (stats.total >= 3 && stats.minor > 0 && stats.major === 0) {
        parts.push('All cards are Minor Arcana — the levers here are practical and well within your day-to-day reach.');
    }

    return parts.join(' ');
};
