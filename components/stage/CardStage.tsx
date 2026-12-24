import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { STAGE_SPRING, type StageSpring } from '@/lib/motion';
import { useTilt } from '@/lib/tilt';
import type { CardInstance, Spread } from '../../types';
import {
    CARD_H,
    CARD_W,
    Pose,
    Vp,
    fanMetrics,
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
    onPick: (card: CardInstance) => void;
    /** 从卡带飞入时的起始位置（视口坐标，按卡的 id 索引） */
    entryRects?: Record<string, EntryRect> | null;
    /** 整体水平位移（reading 阶段给右侧面板让位） */
    shiftX?: number;
    /** 整体垂直位移（移动端 reading 阶段给底部抽屉让位） */
    shiftY?: number;
    /** 选牌阶段牌阵空位的上边界（屏幕 y） */
    slotTopBound?: number;
    /** 解读阶段当前选中的牌 uuid，用于在舞台上高亮对应牌面与牌位 */
    selectedUuid?: string | null;
}

const springFor = (phase: Phase) => {
    switch (phase) {
        case 'shuffle':
            return STAGE_SPRING.shuffle;
        case 'spread':
            return STAGE_SPRING.spread;
        case 'pick':
            return STAGE_SPRING.pick;
        default:
            return STAGE_SPRING.settle;
    }
};

interface Slot {
    pose: Pose;
    faceUp: boolean;
    interactive: boolean;
    dimmed: boolean;
}

interface StageCardItemProps {
    card: CardInstance;
    pose: Pose;
    faceUp: boolean;
    interactive: boolean;
    dimmed: boolean;
    /** 是否响应指针倾斜（只有解读阶段翻开的那几张值得） */
    tiltable?: boolean;
    /** 解读阶段是否处于当前选中态 */
    selected?: boolean;
    index: number;
    phase: Phase;
    spring: StageSpring;
    shiftX: number;
    shiftY: number;
    entry?: EntryRect;
    vp: Vp;
    onPick: (card: CardInstance) => void;
    onFocusCard?: (index: number) => void;
}

const TiltLayer: React.FC<{ enabled: boolean; children: React.ReactNode }> = ({
    enabled,
    children,
}) => {
    if (!enabled) return <>{children}</>;
    return <TiltActive>{children}</TiltActive>;
};

const TiltActive: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { ref, style } = useTilt({ max: 5, enabled: true });
    return (
        <div ref={ref} style={style} className="w-full h-full">
            {children}
        </div>
    );
};

/**
 * 舞台上单张牌（React.memo 精细字段比对 + 仅可见牌开启合成层）
 */
const StageCardItem = React.memo(function StageCardItem({
    card,
    pose,
    faceUp,
    interactive,
    dimmed,
    tiltable,
    selected = false,
    index,
    phase,
    spring,
    shiftX,
    shiftY,
    entry,
    vp,
    onPick,
    onFocusCard,
}: StageCardItemProps) {
    const isVisible = !dimmed && pose.opacity > 0;

    return (
        <motion.div
            key={card.uuid}
            data-stage-card={card.uuid}
            className={cn(
                'absolute left-1/2 top-1/2',
                'rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'
            )}
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-pressed={interactive && phase === 'reading' ? selected : undefined}
            aria-label={
                interactive ? (faceUp ? `Read ${card.name}` : `Draw card ${index + 1}`) : undefined
            }
            aria-hidden={interactive ? undefined : true}
            style={{
                width: CARD_W,
                height: CARD_H,
                marginLeft: -CARD_W / 2,
                marginTop: -CARD_H / 2,
                pointerEvents: interactive ? 'auto' : 'none',
                cursor: interactive ? 'pointer' : 'default',
            }}
            initial={
                entry
                    ? {
                          x: entry.x + entry.w / 2 - vp.w / 2,
                          y: entry.y + entry.h / 2 - vp.h / 2,
                          rotate: entry.rotate ?? 0,
                          opacity: 1,
                      }
                    : {
                          x: (index % 2 === 0 ? -1 : 1) * Math.min(220, 48 + (index % 7) * 28),
                          y: vp.h * 0.42 + (index % 5) * 14,
                          rotate: (index % 2 === 0 ? -16 : 16),
                          opacity: 0,
                      }
            }
            animate={{
                x: pose.x + shiftX,
                y: pose.y + shiftY,
                rotate: pose.rotate,
                opacity: pose.opacity,
                zIndex: pose.z,
            }}
            transition={{
                ...spring,
                delay:
                    phase === 'shuffle'
                        ? Math.min(index, 22) * 0.014
                        : phase === 'pick'
                          ? Math.min(index, 20) * 0.008
                          : 0,
            }}
            onClick={() => interactive && onPick(card)}
            onFocus={() => {
                if (interactive && phase === 'pick') {
                    onFocusCard?.(index);
                }
            }}
            onKeyDown={(e: React.KeyboardEvent<HTMLDivElement>) => {
                if (!interactive) return;
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onPick(card);
            }}
        >
            <TiltLayer enabled={Boolean(tiltable)}>
                <motion.div
                    className="w-full h-full"
                    initial={entry ? { scale: entry.w / CARD_W } : false}
                    animate={{ scale: pose.scale }}
                    transition={spring}
                    // 仅对可见卡牌保留 willChange，退场/隐藏暗牌释放 GPU 合成层占用
                    style={isVisible ? { willChange: 'transform' } : undefined}
                >
                    <div className="stage-hover-lift">
                        <StageCard card={card} faceUp={faceUp} selected={selected} />
                    </div>
                </motion.div>
            </TiltLayer>
        </motion.div>
    );
}, areStageCardPropsEqual);

function areStageCardPropsEqual(a: StageCardItemProps, b: StageCardItemProps): boolean {
    return (
        a.card === b.card &&
        a.faceUp === b.faceUp &&
        a.interactive === b.interactive &&
        a.dimmed === b.dimmed &&
        a.tiltable === b.tiltable &&
        a.selected === b.selected &&
        a.index === b.index &&
        a.phase === b.phase &&
        a.shiftX === b.shiftX &&
        a.shiftY === b.shiftY &&
        a.entry === b.entry &&
        a.vp === b.vp &&
        a.spring === b.spring &&
        a.onPick === b.onPick &&
        a.onFocusCard === b.onFocusCard &&
        a.pose.x === b.pose.x &&
        a.pose.y === b.pose.y &&
        a.pose.rotate === b.pose.rotate &&
        a.pose.scale === b.pose.scale &&
        a.pose.z === b.pose.z &&
        a.pose.opacity === b.pose.opacity
    );
}

export const CardStage: React.FC<CardStageProps> = ({
    deck,
    phase,
    spread,
    vp,
    reserved,
    chosen,
    onPick,
    entryRects,
    shiftX = 0,
    shiftY = 0,
    slotTopBound,
    selectedUuid = null,
}) => {
    const slotContext = useMemo(
        () => ({
            deckSize: deck.length,
            topBound: (slotTopBound ?? vp.h * 0.09) - vp.h / 2,
        }),
        [deck.length, slotTopBound, vp.h]
    );

    /* ---------------- 洗牌两段式切牌节拍（分叠切牌 → 合拢） ---------------- */
    const [shuffleSplit, setShuffleSplit] = useState(false);

    useEffect(() => {
        if (phase !== 'shuffle') {
            setShuffleSplit(false);
            return;
        }
        const t1 = window.setTimeout(() => setShuffleSplit(true), 240);
        const t2 = window.setTimeout(() => setShuffleSplit(false), 740);
        return () => {
            window.clearTimeout(t1);
            window.clearTimeout(t2);
        };
    }, [phase]);

    /* ---------------- 选牌扇面左右拖拽状态（rAF 节流 + Pointer Capture） ---------------- */
    const [fanOffset, setFanOffset] = useState(0);
    const [isDraggingFan, setIsDraggingFan] = useState(false);
    const fanOffsetRef = useRef(0);
    const pendingOffsetRef = useRef<number | null>(null);
    const rafRef = useRef<number | null>(null);
    const dragResetTimerRef = useRef<number | null>(null);

    const dragRef = useRef<{
        active: boolean;
        captured: boolean;
        pointerId: number | null;
        startX: number;
        startOffset: number;
        moved: number;
    }>({
        active: false,
        captured: false,
        pointerId: null,
        startX: 0,
        startOffset: 0,
        moved: 0,
    });

    const onPickRef = useRef(onPick);
    onPickRef.current = onPick;
    const phaseRef = useRef(phase);
    phaseRef.current = phase;

    const metrics = useMemo(() => fanMetrics(deck.length, vp), [deck.length, vp]);
    const fanRange = metrics.maxOffset;

    const clampOffset = useCallback(
        (next: number) => Math.max(-fanRange, Math.min(fanRange, next)),
        [fanRange]
    );

    const commitFanOffset = useCallback((next: number) => {
        fanOffsetRef.current = next;
        setFanOffset(next);
    }, []);

    const scheduleFanOffset = useCallback(
        (next: number) => {
            const clamped = clampOffset(next);
            fanOffsetRef.current = clamped;
            pendingOffsetRef.current = clamped;
            if (rafRef.current !== null) return;
            rafRef.current = window.requestAnimationFrame(() => {
                rafRef.current = null;
                if (pendingOffsetRef.current !== null) {
                    const target = pendingOffsetRef.current;
                    pendingOffsetRef.current = null;
                    setFanOffset(target);
                }
            });
        },
        [clampOffset]
    );

    // 每次进入 pick 阶段时复位扇面中心
    useEffect(() => {
        if (phase === 'pick') {
            commitFanOffset(0);
        }
    }, [phase, deck.length, commitFanOffset]);

    // 窗口失焦时兜底释放拖拽状态，避免 dragRef.active 卡死
    useEffect(() => {
        if (phase !== 'pick') return;
        const onBlur = () => {
            dragRef.current.active = false;
            dragRef.current.captured = false;
            dragRef.current.pointerId = null;
            dragRef.current.moved = 0;
            setIsDraggingFan(false);
        };
        window.addEventListener('blur', onBlur);
        return () => window.removeEventListener('blur', onBlur);
    }, [phase]);

    // 组件卸载时清理所有 rAF 与 setTimeout
    useEffect(
        () => () => {
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
            if (dragResetTimerRef.current !== null) {
                window.clearTimeout(dragResetTimerRef.current);
                dragResetTimerRef.current = null;
            }
        },
        []
    );

    const handleFanPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
        if (phase !== 'pick') return;
        if (dragResetTimerRef.current !== null) {
            window.clearTimeout(dragResetTimerRef.current);
            dragResetTimerRef.current = null;
        }
        dragRef.current = {
            active: true,
            captured: false,
            pointerId: e.pointerId,
            startX: e.clientX,
            startOffset: fanOffsetRef.current,
            moved: 0,
        };
    };

    const handleFanPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        dragRef.current.moved = Math.max(dragRef.current.moved, Math.abs(dx));

        if (dragRef.current.moved > 5) {
            if (!dragRef.current.captured) {
                dragRef.current.captured = true;
                try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                } catch {
                    /* 忽略不支持 pointer capture 的环境 */
                }
                setIsDraggingFan(true);
            }
            scheduleFanOffset(dragRef.current.startOffset + dx);
        }
    };

    const handleFanPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
        if (!dragRef.current.active) return;
        const wasCaptured = dragRef.current.captured;
        dragRef.current.active = false;
        dragRef.current.captured = false;
        dragRef.current.pointerId = null;

        if (wasCaptured) {
            try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                }
            } catch {
                /* 忽略 */
            }
        }

        if (pendingOffsetRef.current !== null) {
            const target = pendingOffsetRef.current;
            pendingOffsetRef.current = null;
            if (rafRef.current !== null) {
                window.cancelAnimationFrame(rafRef.current);
                rafRef.current = null;
            }
            setFanOffset(target);
        }

        if (isDraggingFan || wasCaptured) {
            if (dragResetTimerRef.current !== null) {
                window.clearTimeout(dragResetTimerRef.current);
            }
            dragResetTimerRef.current = window.setTimeout(() => {
                dragResetTimerRef.current = null;
                dragRef.current.moved = 0;
                setIsDraggingFan(false);
            }, 60);
        } else {
            dragRef.current.moved = 0;
        }
    };

    const handleFanWheel = (e: React.WheelEvent<HTMLDivElement>) => {
        if (phase !== 'pick' || fanRange <= 0) return;
        const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
        scheduleFanOffset(fanOffsetRef.current - delta * 0.85);
    };

    /** 引用稳定，保证 StageCardItem 的 React.memo 真实生效 */
    const handleCardClick = useCallback((card: CardInstance) => {
        if (phaseRef.current === 'pick' && dragRef.current.moved > 6) return;
        onPickRef.current(card);
    }, []);

    /** 键盘 Tab 聚焦扇面边缘牌时，自动滑动扇面将其移入可视区 */
    const handleCardFocus = useCallback(
        (index: number) => {
            if (phaseRef.current !== 'pick' || fanRange <= 0) return;
            const mid = (deck.length - 1) / 2;
            const baseX = (index - mid) * metrics.step;
            const currentX = baseX + fanOffsetRef.current;
            const safeHalf = Math.max(100, vp.w * 0.42 - (CARD_W * metrics.scale) / 2);

            if (Math.abs(currentX) > safeHalf) {
                scheduleFanOffset(-baseX);
            }
        },
        [deck.length, fanRange, metrics.scale, metrics.step, scheduleFanOffset, vp.w]
    );

    const slots = useMemo(() => {
        const map = new Map<string, Slot>();

        deck.forEach((card, index) => {
            const uuid = card.uuid;

            /* --- 已抽中的牌：落在牌阵位上并翻开 --- */
            if (phase === 'pick' || phase === 'reading') {
                const slot = chosen.findIndex((c) => c.uuid === uuid);
                if (slot >= 0) {
                    map.set(uuid, {
                        pose:
                            phase === 'pick'
                                ? slotHintPose(slot, spread.layout, vp, slotContext)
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
                        y: (vp.mobile ? 180 : 260) + rand(index + 7) * 12,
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
                    faceUp: false,
                    interactive: false,
                    dimmed: true,
                });
                return;
            }

            /* --- pick：单排可左右拖动的弧形牌扇 --- */
            if (phase === 'pick') {
                const pose = fanPose(index, deck.length, vp, fanOffset);
                map.set(uuid, {
                    pose,
                    faceUp: false,
                    interactive: true,
                    dimmed: pose.opacity === 0,
                });
                return;
            }

            /* --- shuffle：两段式左右切牌 → 合拢 --- */
            if (phase === 'shuffle') {
                map.set(uuid, {
                    pose: shufflePose(index, vp, shuffleSplit),
                    faceUp: false,
                    interactive: false,
                    dimmed: false,
                });
                return;
            }

            /* --- river：待机 --- */
            map.set(uuid, {
                pose: shufflePose(index, vp, false),
                faceUp: true,
                interactive: false,
                dimmed: false,
            });
        });

        return map;
    }, [deck, phase, spread.layout, vp, reserved, chosen, slotContext, fanOffset, shuffleSplit]);

    const dragSpring = useMemo<StageSpring>(
        () => ({ type: 'spring', stiffness: 900, damping: 60 }),
        []
    );
    const spring = isDraggingFan ? dragSpring : springFor(phase);

    return (
        <div
            data-phase={phase}
            className={`absolute inset-0 z-20 ${phase === 'pick' ? 'pointer-events-auto select-none' : 'pointer-events-none'} ${isDraggingFan ? 'cursor-grabbing' : phase === 'pick' ? 'cursor-grab' : ''}`}
            style={{ touchAction: phase === 'pick' ? 'none' : undefined }}
            onPointerDown={handleFanPointerDown}
            onPointerMove={handleFanPointerMove}
            onPointerUp={handleFanPointerUp}
            onPointerCancel={handleFanPointerUp}
            onWheel={handleFanWheel}
        >
            {/* pick 阶段的牌阵空位（当前待抽位柔和呼吸高亮） */}
            {phase === 'pick' &&
                Array.from({ length: spread.cardCount }).map((_, i) => {
                    const p = slotHintPose(i, spread.layout, vp, slotContext);
                    const filled = chosen.length > i;
                    const isNext = chosen.length === i;
                    return (
                        <div
                            key={`slot-${i}`}
                            className="absolute left-1/2 top-1/2 pointer-events-none transition-all duration-300"
                            style={{
                                width: CARD_W,
                                height: CARD_H,
                                marginLeft: -CARD_W / 2,
                                marginTop: -CARD_H / 2,
                                transform: `translate(${p.x + shiftX}px, ${p.y + shiftY}px) rotate(${p.rotate}deg) scale(${p.scale})`,
                                opacity: filled ? 0 : 1,
                            }}
                        >
                            <div
                                className={`w-full h-full rounded-xl border border-dashed backdrop-blur-sm flex flex-col items-center justify-center gap-1.5 px-2 text-center transition-colors duration-300 ${
                                    isNext
                                        ? 'border-[#4b5d9e]/75 bg-[#fdfcff]/72 shadow-[0_12px_28px_-14px_rgba(75,93,158,0.42)]'
                                        : 'border-[#8a98c4]/45 bg-[#fdfcff]/42'
                                }`}
                            >
                                <span className="text-[9px] font-mono tabular-nums text-[#636ca8]/75">
                                    0{i + 1}
                                </span>
                                <span className="text-tiny tracking-[0.14em] text-[#4b5d9e] font-serif leading-snug">
                                    {spread.positions[i]?.name}
                                </span>
                            </div>
                        </div>
                    );
                })}

            {deck.map((card, index) => {
                const slot = slots.get(card.uuid);
                if (!slot) return null;

                return (
                    <StageCardItem
                        key={card.uuid}
                        card={card}
                        pose={slot.pose}
                        faceUp={slot.faceUp}
                        interactive={slot.interactive}
                        dimmed={slot.dimmed}
                        tiltable={
                            phase === 'reading' &&
                            !slot.dimmed &&
                            chosen.some((c) => c.uuid === card.uuid)
                        }
                        selected={phase === 'reading' && selectedUuid === card.uuid}
                        index={index}
                        phase={phase}
                        spring={spring}
                        shiftX={shiftX}
                        shiftY={shiftY}
                        entry={entryRects?.[String(card.id)]}
                        vp={vp}
                        onPick={handleCardClick}
                        onFocusCard={handleCardFocus}
                    />
                );
            })}

            {/* pick 阶段底部轻提示 */}
            {phase === 'pick' && fanRange > 10 && (
                <div className="fixed inset-x-0 bottom-4 z-40 pointer-events-none flex justify-center">
                    <span className="rounded-full border border-[#d5dced]/80 bg-[#fdfcff]/78 px-4 py-1 text-micro uppercase tracking-[0.26em] text-[#556199] backdrop-blur-md">
                        ← Drag or scroll to fan the deck →
                    </span>
                </div>
            )}
        </div>
    );
};
