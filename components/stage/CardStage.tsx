import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { CardInstance, Spread } from '../../types';
import {
    CARD_H,
    CARD_W,
    Pose,
    Vp,
    fanHoverPose,
    fanPose,
    placedPose,
    rand,
    retreatPose,
    shufflePose,
    slotHintPose,
    spreadPose,
} from './layouts';
import { StageCard } from './StageCard';

export type Phase = 'river' | 'shuffle' | 'spread' | 'pick' | 'reading';

export interface EntryRect {
    x: number;
    y: number;
    w: number;
    h: number;
    /** 卡带上的倾角，交接第一帧就对齐，避免"突然摆正"的跳变 */
    rotate?: number;
}

interface CardStageProps {
    deck: CardInstance[];
    phase: Phase;
    spread: Spread;
    vp: Vp;
    /** spread 阶段摆上牌阵的牌（洗牌时确定，之后保持不变） */
    reserved: string[];
    /** pick / reading 阶段已经抽中的牌 */
    chosen: CardInstance[];
    hoverId: string | null;
    onPick: (card: CardInstance) => void;
    onHover: (uuid: string | null) => void;
    /** 从卡带飞入时的起始位置（视口坐标，按卡的 id 索引） */
    entryRects?: Record<string, EntryRect> | null;
    /** 整体水平位移（reading 阶段给右侧面板让位） */
    shiftX?: number;
    /** 整体垂直位移（移动端 reading 阶段给底部抽屉让位） */
    shiftY?: number;
}

/** 各阶段的手感：洗牌有力、成阵稳、展开轻快 */
const springFor = (phase: Phase) => {
    switch (phase) {
        case 'shuffle':
            return { type: 'spring' as const, stiffness: 300, damping: 24, mass: 0.9 };
        case 'spread':
            return { type: 'spring' as const, stiffness: 250, damping: 28, mass: 0.85 };
        case 'pick':
            return { type: 'spring' as const, stiffness: 360, damping: 32, mass: 0.8 };
        default:
            return { type: 'spring' as const, stiffness: 380, damping: 40 };
    }
};

interface Slot {
    pose: Pose;
    faceUp: boolean;
    interactive: boolean;
    dimmed: boolean;
}

export const CardStage: React.FC<CardStageProps> = ({
    deck,
    phase,
    spread,
    vp,
    reserved,
    chosen,
    hoverId,
    onPick,
    onHover,
    entryRects,
    shiftX = 0,
    shiftY = 0,
}) => {
    const slots = useMemo(() => {
        const map = new Map<string, Slot>();

        deck.forEach((card, index) => {
            const uuid = card.uuid;

            /* --- 已抽中的牌：落在牌阵位上并翻开 --- */
            if (phase === 'pick' || phase === 'reading') {
                const slot = chosen.findIndex((c) => c.uuid === uuid);
                if (slot >= 0) {
                    map.set(uuid, {
                        // 选牌阶段落在虚线框里，尺寸与框完全一致；进入解读再放大
                        pose:
                            phase === 'pick'
                                ? slotHintPose(slot, spread.layout, vp)
                                : placedPose(slot, spread.layout, vp),
                        faceUp: true,
                        interactive: phase === 'reading',
                        dimmed: false,
                    });
                    return;
                }
            }

            /* --- spread：预留的牌摆成阵型，其余收回中心牌堆 --- */
            if (phase === 'spread') {
                const slot = reserved.indexOf(uuid);
                if (slot >= 0) {
                    map.set(uuid, {
                        pose: spreadPose(slot, spread.layout, vp),
                        faceUp: false,
                        interactive: false,
                        dimmed: false,
                    });
                    return;
                }
                map.set(uuid, {
                    pose: {
                        x: (rand(index + 1) - 0.5) * 14,
                        y:
                            (spread.layout === 'diamond'
                                ? vp.mobile
                                    ? 224
                                    : 298
                                : vp.mobile
                                  ? 152
                                  : 236) + rand(index + 7) * 12,
                        rotate: (rand(index + 13) - 0.5) * 10,
                        scale: vp.mobile ? 0.28 : 0.34,
                        z: index,
                        opacity: 0,
                    },
                    faceUp: false,
                    interactive: false,
                    dimmed: true,
                });
                return;
            }

            /* --- reading：没被抽中的牌退场，避免压住牌阵 --- */
            if (phase === 'reading') {
                map.set(uuid, {
                    pose: { ...retreatPose(index, vp), opacity: 0 },
                    faceUp: true,
                    interactive: false,
                    dimmed: true,
                });
                return;
            }

            /* --- pick：整副牌展开成扇面 --- */
            if (phase === 'pick') {
                const isHover = hoverId === uuid;
                // 用牌在整副牌里的固定序号，避免抽走一张后整个扇面重新编号跳动
                const pose = isHover
                    ? fanHoverPose(index, deck.length, vp)
                    : fanPose(index, deck.length, vp);
                map.set(uuid, {
                    pose,
                    faceUp: false,
                    interactive: true,
                    dimmed: false,
                });
                return;
            }

            /* --- shuffle：全部收拢 --- */
            if (phase === 'shuffle') {
                map.set(uuid, {
                    pose: shufflePose(index, vp),
                    faceUp: false,
                    interactive: false,
                    dimmed: false,
                });
                return;
            }

            /* --- river：由外层卡带负责，这里不渲染 --- */
            map.set(uuid, {
                pose: shufflePose(index, vp),
                faceUp: true,
                interactive: false,
                dimmed: false,
            });
        });

        return map;
    }, [deck, phase, spread.layout, vp, reserved, chosen, hoverId]);

    const spring = springFor(phase);

    return (
        <div className="absolute inset-0 z-20 pointer-events-none">
            {/* pick 阶段的牌阵空位 */}
            {phase === 'pick' &&
                Array.from({ length: spread.cardCount }).map((_, i) => {
                    const p = slotHintPose(i, spread.layout, vp);
                    const filled = chosen.length > i;
                    return (
                        <div
                            key={`slot-${i}`}
                            className="absolute left-1/2 top-1/2 pointer-events-none"
                            style={{
                                width: CARD_W,
                                height: CARD_H,
                                marginLeft: -CARD_W / 2,
                                marginTop: -CARD_H / 2,
                                transform: `translate(${p.x + shiftX}px, ${p.y + shiftY}px) rotate(${p.rotate}deg) scale(${p.scale})`,
                                opacity: filled ? 0 : 1,
                            }}
                        >
                            <div className="w-full h-full rounded-xl border border-dashed border-indigo-400/45 bg-indigo-50/30 flex flex-col items-center justify-center gap-1.5">
                                <span className="text-[10px] tracking-[0.18em] text-indigo-500/70 font-serif">
                                    {spread.positions[i]?.name}
                                </span>
                            </div>
                        </div>
                    );
                })}

            {deck.map((card, index) => {
                const slot = slots.get(card.uuid);
                if (!slot) return null;

                const entry = entryRects?.[String(card.id)];

                return (
                    <motion.div
                        key={card.uuid}
                        data-stage-card={card.uuid}
                        className="absolute left-1/2 top-1/2"
                        /*
                         * 键盘可达性。
                         *
                         * 原来这里是纯 onClick 的 div：鼠标能点，键盘完全进不来 ——
                         * 牌阵阶段选牌是整条流程的主交互，用不了 Tab/Enter
                         * 就等于这个应用对键盘用户是坏的。
                         *
                         * interactive 为真时才挂 role/tabIndex：牌阵以外的阶段
                         * 这些牌只是动画元素，不该出现在 Tab 序列里，也不该被
                         * 屏幕阅读器当成按钮念出来（那会是一百多个无效节点）。
                         */
                        role={slot.interactive ? 'button' : undefined}
                        tabIndex={slot.interactive ? 0 : undefined}
                        aria-label={
                            slot.interactive
                                ? slot.faceUp
                                    ? `Read ${card.name}`
                                    : 'Draw this card'
                                : undefined
                        }
                        aria-hidden={slot.interactive ? undefined : true}
                        style={{
                            width: CARD_W,
                            height: CARD_H,
                            marginLeft: -CARD_W / 2,
                            marginTop: -CARD_H / 2,
                            pointerEvents: slot.interactive ? 'auto' : 'none',
                            cursor: slot.interactive ? 'pointer' : 'default',
                        }}
                        initial={
                            entry
                                ? {
                                      x: entry.x + entry.w / 2 - vp.w / 2,
                                      y: entry.y + entry.h / 2 - vp.h / 2,
                                      rotate: entry.rotate ?? 0,
                                      scale: entry.w / CARD_W,
                                      opacity: 1,
                                  }
                                : false
                        }
                        animate={{
                            x: slot.pose.x + shiftX,
                            y: slot.pose.y + shiftY,
                            rotate: slot.pose.rotate,
                            scale: slot.pose.scale,
                            opacity: slot.pose.opacity,
                            zIndex: slot.pose.z,
                        }}
                        transition={{
                            ...spring,
                            delay: phase === 'pick' ? Math.min(index, 20) * 0.006 : 0,
                        }}
                        onClick={() => slot.interactive && onPick(card)}
                        onMouseEnter={() => slot.interactive && onHover(card.uuid)}
                        onMouseLeave={() => slot.interactive && onHover(null)}
                        onKeyDown={(e) => {
                            if (!slot.interactive) return;
                            // 只认 Enter/Space，否则方向键、Tab 会被 preventDefault 掉
                            if (e.key !== 'Enter' && e.key !== ' ') return;
                            e.preventDefault();
                            onPick(card);
                        }}
                    >
                        <StageCard card={card} faceUp={slot.faceUp} />
                    </motion.div>
                );
            })}
        </div>
    );
};
