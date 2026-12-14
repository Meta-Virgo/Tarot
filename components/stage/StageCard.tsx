import React from 'react';
import { CardInstance } from '../../types';
import { CardBack, CardFront } from '../Card';

interface StageCardProps {
    card: CardInstance;
    /** 是否正面朝上 */
    faceUp: boolean;
    /** 翻转是否带过渡（首次挂载时不需要） */
    animated?: boolean;
    /** 解读阶段是否处于当前选中态 */
    selected?: boolean;
}

/**
 * 舞台上的单张卡：负责正反面与翻转动效。
 * 位置、缩放、旋转全部交给外层的 motion 容器，这里只管内容。
 */
export const StageCard: React.FC<StageCardProps> = ({
    card,
    faceUp,
    animated = true,
    selected = false,
}) => (
    <div
        className={`relative w-full h-full rounded-[8px] transition-shadow duration-300 ${
            selected
                ? 'ring-1 ring-indigo-300/90 shadow-[0_6px_24px_-8px_rgba(99,102,241,0.45),0_14px_30px_-16px_rgba(40,42,66,0.32)]'
                : 'shadow-[0_2px_6px_-2px_rgba(40,42,66,0.16),0_14px_30px_-16px_rgba(40,42,66,0.32)]'
        }`}
        style={{ perspective: 1200 }}
    >
        <div
            className={`relative w-full h-full transform-style-3d ${animated ? 'transition-transform duration-[var(--duration-slower)] ease-[var(--ease-sheet)]' : ''} ${faceUp ? '' : 'rotate-y-180'}`}
        >
            <div className="absolute inset-0 backface-hidden">
                {/* 暗牌阶段不挂载正面内容，避免 DOM 与无障碍树提前剧透牌名 */}
                {faceUp && <CardFront card={card} isReversed={card.isReversed} />}
            </div>
            <div className="absolute inset-0 backface-hidden rotate-y-180">
                <CardBack />
            </div>
        </div>
    </div>
);
