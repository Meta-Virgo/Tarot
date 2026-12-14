import type { CardInstance } from '../types';
import { spreadStats } from './spread-stats.ts';

/**
 * 内置塔罗占卜技能规范（基于 breeze-kiss/skill-tarot-divination）
 * ------------------------------------------------------------
 * 遵循古典韦特塔罗（Rider-Waite-Smith）体系：
 *   1. 古典传统：以韦特体系传统牌义为核心，不做泛心理学或空洞鸡汤解读
 *   2. 坦诚直接：如实传达警示，不回避逆位与宝剑/高塔/恶魔等牌面的阻力
 *   3. 建议导向：落脚到具体可执行的建议，而非"命运注定"的宿命论
 *   4. 尊重边界：塔罗仅作觉察与参考，不代替医疗、法律、投资等重大决策
 */

export const COURT_ARCHETYPES: Record<string, string> = {
    Page: 'learning, fresh messages, curious exploration',
    Knight: 'movement, pursuit, active change',
    Queen: 'inner maturity, receptivity, quiet mastery',
    King: 'outer authority, structure, seasoned stewardship',
};

export const ELEMENT_THEMES: Record<string, string> = {
    Fire: 'Wands / Fire — action, drive, career, creative will',
    Water: 'Cups / Water — emotion, relationships, intuition',
    Air: 'Swords / Air — thought, communication, conflict, truth',
    Earth: 'Pentacles / Earth — material reality, craft, health, finances',
};

export const TAROT_SKILL_PRINCIPLES = `Classical Rider-Waite-Smith (RWS) divination principles:
- Ground every interpretation in traditional Rider-Waite-Smith symbolism rather than vague modern self-help clichés.
- Be candid and direct: name warnings, friction, reversed blockages, or difficult Swords/Major cards honestly without sugarcoating.
- Stay advice-oriented: never claim fate is fixed; point toward concrete, grounded actions the querent can actually take.
- Respect boundaries: treat tarot as a reflective mirror, never a substitute for medical, legal, or financial counsel; final agency always belongs to the querent.
- Language matching: if the querent's question is written in Chinese, respond in natural, concise Chinese; otherwise respond in English.`;

/**
 * 为 AI 综合解读构造结构化背景（整体能量、大/小阿卡纳比重、元素分布、宫廷牌提示）
 */
export const buildSkillContext = (cards: CardInstance[]): string => {
    const stats = spreadStats(cards);
    const lines: string[] = [];

    lines.push(
        `Orientation balance: ${stats.upright} upright, ${stats.reversed} reversed.`
    );
    lines.push(
        `Arcana weight: ${stats.major} Major Arcana (pivotal life themes), ${stats.minor} Minor Arcana (everyday circumstances).`
    );

    if (stats.elements.length > 0) {
        const elemSummary = stats.elements
            .map((e) => `${e.name} (${e.count})`)
            .join(', ');
        lines.push(`Elemental distribution: ${elemSummary}.`);
    }

    const courts = cards
        .filter((c) => c.rank && COURT_ARCHETYPES[c.rank])
        .map((c) => `${c.name} (${COURT_ARCHETYPES[c.rank!]})`);
    if (courts.length > 0) {
        lines.push(`Court cards present: ${courts.join('; ')}.`);
    }

    return lines.join('\n');
};
