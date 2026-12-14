import React from 'react';
import { CardInstance } from '../types';

/** 大阿卡纳罗马数字 */
const ROMAN = [
    '0', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X',
    'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI',
];

/** 宫廷牌缩写：牌面左上角只有一线宽，放不下整个词 */
const COURT: Record<string, string> = {
    Page: 'Pg',
    Knight: 'Kn',
    Queen: 'Q',
    King: 'K',
};

/**
 * 卡面配色
 *
 * 只用一个颜色：墨色。原先把四种元素分别做成饱和的玫红 / 天蓝 / 靛 / 翠绿，
 * 还描在整张牌的外框上 —— 一张牌看着还行，一百多张铺开就是一片花花绿绿的边框，
 * 既吵又廉价。现在彩色只出现在两个地方：顶部那道细线和中间的图形。
 */
type Theme = {
    /** 元素墨色，低饱和，像印刷用的专色 */
    ink: string;
};

const THEMES: Record<string, Theme> = {
    Fire: { ink: 'var(--color-ink-elem-fire)' },
    Water: { ink: 'var(--color-ink-elem-water)' },
    Air: { ink: 'var(--color-ink-elem-air)' },
    Earth: { ink: 'var(--color-ink-elem-earth)' },
};

const FALLBACK: Theme = { ink: 'var(--color-ink-elem-fallback)' };

/*
 * 纸色：冷白，带一丝极淡的紫，和页面背景（canvas，冷蓝紫）同一条色路。
 *
 * 之前用的是暖白 #fffdf9，理由是"像印刷纸"。但背景是冷调淡紫，
 * 暖白摆上去会整体发黄、显脏，像旧纸贴在玻璃上 —— 色调统一比"纸感"重要。
 * 明度仍要比背景高一级，牌才会从背景上浮起来。
 *
 * 值现在住在 index.css 的 @theme（--color-paper / --color-paper-back）。
 * 这里保留常量是为了让调用点读起来仍然像"纸色"而不是一长串 var()；
 * 真正的调色板只有一处，改纸色不必翻组件。
 */
const PAPER = 'var(--color-paper)';
const PAPER_BACK = 'var(--color-paper-back)';

/**
 * 纸纹。用 3px 的极细网点，替代外链纹理图：
 * 只有 3% 的浓度，远看是纸，近看才有颗粒。
 * 不能太重 —— 一百多张牌叠起来，每一点脏都会被放大成一堵墙的灰。
 */
const PAPER_GRAIN: React.CSSProperties = {
    backgroundImage: 'radial-gradient(circle at 1px 1px, rgba(56,54,80,0.045) 0.5px, transparent 0)',
    backgroundSize: '3px 3px',
};

interface CardBackProps {
    /** 是否渲染 3px 纸纹网点（背景漂移墙可关闭以降低光栅化开销） */
    grain?: boolean;
}

/** 卡牌背面：纸色 + 中性双线 + 一枚克制的线纹 */
export const CardBack: React.FC<CardBackProps> = React.memo(({ grain = true }) => (
    <div
        className="w-full h-full rounded-[8px] relative overflow-hidden"
        style={{ background: PAPER_BACK }}
    >
        {grain && <div className="absolute inset-0 opacity-70" style={PAPER_GRAIN} />}

        {/*
         * 最外圈那道 1px 描边去掉了。
         *
         * 牌墙铺开一百多张，每张都描一圈，屏幕就成了一张密密的方格纸 ——
         * 牌反而显闷，也显薄。纸色（#f5f4fb）本来就比背景深一档，
         * 裁切的边缘自己就在，不需要再压一条线。
         * 保留里面的双线：那是牌背的纹样，不是"框"。
         */}
        <div
            className="absolute inset-[6px] rounded-[6px]"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(40,40,60,0.12)' }}
        />
        <div
            className="absolute inset-[10px] rounded-[4px]"
            style={{ boxShadow: 'inset 0 0 0 1px rgba(40,40,60,0.06)' }}
        />

        {/* 中心纹样：圆 + 内接菱形，纯线条，没有星芒也没有发光 */}
        <div className="absolute inset-0 flex items-center justify-center">
            <svg viewBox="0 0 100 100" className="w-[64%] h-[64%]" style={{ color: 'rgba(40,40,60,0.45)' }}>
                <circle cx="50" cy="50" r="44" fill="none" stroke="currentColor" strokeWidth="1.1" />
                <circle cx="50" cy="50" r="33" fill="none" stroke="currentColor" strokeWidth="0.7" />
                <rect
                    x="26" y="26" width="48" height="48"
                    fill="none" stroke="currentColor" strokeWidth="0.8"
                    transform="rotate(45 50 50)"
                />
                <circle cx="50" cy="50" r="2.4" fill="currentColor" />
            </svg>
        </div>
    </div>
));
CardBack.displayName = 'CardBack';

interface CardFrontProps {
    card: CardInstance;
    isReversed: boolean;
    /** 是否渲染 3px 纸纹网点（背景漂移墙可关闭以降低光栅化开销） */
    grain?: boolean;
}

/**
 * 卡牌正面
 *
 * 扁平印刷风：一块纸色底、一圈中性细边、一个单色图形、两行字。
 * 没有渐变、没有反光、没有彩色边框 —— 牌与牌叠在一起时，
 * 读到的是一整片安静的纸，而不是一百多个彩色小广告。
 */
export const CardFront: React.FC<CardFrontProps> = React.memo(({ card, isReversed, grain = true }) => {
    const Icon = card.icon;
    const theme = THEMES[card.element] ?? FALLBACK;

    const isMajor = card.id <= 21;
    // 牌名本身就是英文（The Fool / Queen of Wands），不再需要从括号里拆
    const label = card.name;
    const subLabel = card.type === 'Minor' ? (card.suit ?? '').toUpperCase() : 'MAJOR ARCANA';

    // 顶部标记：大牌用罗马数字，小牌用点数或宫廷缩写
    let topMark = '';
    if (isMajor) {
        topMark = ROMAN[card.id] ?? '';
    } else if (card.rank) {
        topMark = COURT[card.rank] ?? (card.rank === 'Ace' ? 'A' : card.rank);
    }

    return (
        <div
            className="w-full h-full rounded-[8px] relative overflow-hidden"
            style={{ background: PAPER }}
        >
            {/* 纸纹不随逆位翻转，翻的是牌面内容 */}
            {grain && <div className="absolute inset-0 opacity-70" style={PAPER_GRAIN} />}

            <div
                className={`absolute inset-0 transition-transform duration-700 ${
                    isReversed ? 'rotate-180' : ''
                }`}
            >
                {/* 内框：中性细线，不描元素色；外圈留白，不压边 */}
                <div
                    className="absolute inset-[6px] rounded-[6px]"
                    style={{ boxShadow: 'inset 0 0 0 1px rgba(40,40,60,0.09)' }}
                />

                <div className="absolute inset-0 flex flex-col items-center justify-between py-[10px] px-[8px]">
                    {/* 顶部：一道短墨线 + 编号 */}
                    <div className="flex flex-col items-center gap-[4px]">
                        <span
                            className="block h-[2px] w-[26px] rounded-full"
                            style={{ background: theme.ink, opacity: 0.9 }}
                        />
                        <span
                            className="font-serif text-card leading-none tabular-nums font-medium"
                            style={{ color: theme.ink, letterSpacing: '0.12em', marginRight: '-0.12em' }}
                        >
                            {topMark}
                        </span>
                    </div>

                    {/* 中央图形：单色细线，不描边不发亮 */}
                    <div className="flex items-center justify-center">
                        <Icon size={54} strokeWidth={1.1} style={{ color: theme.ink }} />
                    </div>

                    {/* 底部牌名：一行衬线 + 一行极小的花色；长牌名自适应微缩避免省略号截断 */}
                    <div className="text-center leading-none w-full px-[2px]">
                        <div
                            className={`font-serif tracking-[0.03em] font-medium leading-[1.15] whitespace-nowrap ${
                                label.length > 16
                                    ? 'text-[8.5px]'
                                    : label.length > 13
                                      ? 'text-[9.5px]'
                                      : 'text-mini'
                            }`}
                            style={{ color: 'var(--color-ink-strong)' }}
                        >
                            {label}
                        </div>
                        <div
                            className="text-nano uppercase tracking-[0.16em] mt-[3px] truncate"
                            style={{ color: 'var(--color-ink-muted)' }}
                        >
                            {subLabel}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
});
CardFront.displayName = 'CardFront';
