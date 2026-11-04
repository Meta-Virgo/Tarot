import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { STAGE_SPRING, type StageSpring } from '@/lib/motion';
import { useTilt } from '@/lib/tilt';
import { CardInstance, Spread } from '../../types';
import {
    CARD_H,
    CARD_W,
    Pose,
    Vp,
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
    /**
     * 选牌阶段牌阵空位的上边界（屏幕 y）
     *
     * 由 App 传入标题下沿的实测位置。空位布局要躲开它，但又不能写死一个
     * 数字 —— 标题字号、行数、移动端断点都会让它变。测出来传进来最稳。
     */
    slotTopBound?: number;
}

/**
 * 各阶段的手感：洗牌有力、成阵稳、展开轻快。
 *
 * 参数本身搬到了 lib/motion.ts —— 之前它们写在这个文件中间，
 * 和 CSS 侧的时长是两套互不知情的数字。搬过去之后，"整场的手感"
 * 有一个统一的落点，而不是散在组件里。
 */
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
    /** 是否响应指针倾斜（只有解读阶段翻开的那几张值得） */
    tiltable?: boolean;
    index: number;
    phase: Phase;
    spring: StageSpring;
    shiftX: number;
    shiftY: number;
    entry?: EntryRect;
    vp: Vp;
    onPick: (card: CardInstance) => void;
}

/**
 * 倾斜层
 *
 * 位置/旋转在外层（motion 接管 transform），倾斜在内层，缩放再内层，
 * 悬停抬起最内层。四层各管一个 transform 属性 —— 不能合并成一层，
 * 因为 transform 是单值属性，后写的会整个覆盖前面（连一个 rotate 都不剩）。
 *
 * 关闭时**不渲染这一层**，直接透传 children。
 *
 * 这一点是踩出来的：原来无论开不开都渲染一个带 perspective 的 div，
 * 结果牌面自己那个翻牌用的 matrix3d 被透视投影，扇面里旋转角度最大的
 * 三张牌被放大了约 1.6 倍（207px vs 130px）。perspective 的存在本身
 * 就会影响子层的 3D 变换，跟 tiltable 无关。
 *
 * 所以倾斜是"加一层"，不是"常驻一层再置零"。
 */
const TiltLayer: React.FC<{ enabled: boolean; children: React.ReactNode }> = ({
    enabled,
    children,
}) => {
    if (!enabled) return <>{children}</>;
    return <TiltActive>{children}</TiltActive>;
};

/** 只有真的要倾斜时才挂 hook —— 关闭路径上连监听器都不注册 */
const TiltActive: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { ref, style } = useTilt({ max: 5, enabled: true });
    return (
        <div ref={ref} style={style} className="w-full h-full">
            {children}
        </div>
    );
};

/**
 * 舞台上单张牌
 * ------------------------------------------------------------
 * 悬停抬起完全由 CSS 负责（.stage-hover-lift），不经过 React 状态。
 *
 * 这是 A 阶段审计时量出来的问题：原来 hoverId 存在 App 里，一路传给
 * CardStage，而它是 slots 那个 useMemo 的依赖 —— 鼠标每划过一张牌，
 * 78 张牌的 pose 全部重算、78 个 motion.div 一起 re-render。
 * 抬起本质是单卡行为，却让整盘布局跟着重算，还额外引发一次 App 级渲染。
 *
 * 现在鼠标进出只改一个 CSS transform，React 一次都不渲染。
 *
 * 仍然抽成 memo 组件：slots 在 pick 阶段之外的任何真实状态变化
 * （抽牌、翻面、换阶段）都不该让没变的牌重建子树。
 * 为了让 memo 真的生效，比较函数按 pose 的**字段**比而不是对象引用 ——
 * 每次 render 都会新建 pose 对象，按引用比等于永远不等，memo 就白加了。
 */
const StageCardItem = React.memo(function StageCardItem({
    card,
    pose,
    faceUp,
    interactive,
    tiltable,
    index,
    phase,
    spring,
    shiftX,
    shiftY,
    entry,
    vp,
    onPick,
}: StageCardItemProps) {
    return (
        <motion.div
            key={card.uuid}
            data-stage-card={card.uuid}
            className={cn(
                'absolute left-1/2 top-1/2',
                /*
                 * 键盘聚焦要看得见。
                 *
                 * 悬停抬起现在由 CSS 的 :hover 负责，而键盘用户没有鼠标 ——
                 * 原来 hoverId 同时承担了"悬停"和"聚焦"两种反馈，拆开之后
                 * 必须给 focus-visible 单独一条，否则 Tab 选牌时屏幕上
                 * 完全看不出焦点在哪张牌上。
                 *
                 * 用 ring 而不是 outline：牌本身带 3D 变换，outline 在
                 * 某些浏览器里会跟着 transform 一起被裁掉。
                 */
                'rounded-[8px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas'
            )}
            /*
             * 键盘可达性。
             *
             * 原来这里是纯 onClick 的 div：鼠标能点，键盘完全进不来 ——
             * 选牌是整条流程的主交互，用不了 Tab/Enter 就等于这个应用
             * 对键盘用户是坏的。
             *
             * interactive 为真时才挂 role/tabIndex：其他阶段的牌只是动画元素，
             * 不该出现在 Tab 序列里，也不该被屏幕阅读器当成按钮念出来
             * （那会是一百多个无效节点）。
             */
            role={interactive ? 'button' : undefined}
            tabIndex={interactive ? 0 : undefined}
            aria-label={
                interactive ? (faceUp ? `Read ${card.name}` : 'Draw this card') : undefined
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
                          /*
                           * 这里**不能**再写 scale。
                           *
                           * 这是踩过的坑：A 阶段把 scale 下移到内层之后，
                           * 外层的 animate 就不再声明 scale 了，但 initial
                           * 里这行忘了删 —— motion 会保留 initial 的值而不会
                           * 把它补间回默认，于是凡是有 entry 的牌（从卡带飞入
                           * 的那一批）永久停在入场缩放 1.48 倍上，比旁边的牌
                           * 大出近一半。表现就是"扇面里有几张明显偏大"。
                           *
                           * 缩放的唯一归属是内层（见下面 inner 的 initial/animate），
                           * 两边都写就等于两套真相。
                           */
                      }
                    : false
            }
            /*
             * 位置/旋转/不透明度交给外层。
             *
             * 缩放刻意不在这里：悬停要同时做到"抬起 + 放大"，而两者必须在
             * 同一个 transform 里按「先平移、后缩放」的次序相加，拆到两层
             * 会因为外层缩放把位移一起放大，抬起距离就不对了。所以缩放下移
             * 到内层，和悬停位移合成一个 transform（见下面 style 里的注释）。
             */
            animate={{
                x: pose.x + shiftX,
                y: pose.y + shiftY,
                rotate: pose.rotate,
                opacity: pose.opacity,
                zIndex: pose.z,
            }}
            transition={{
                ...spring,
                delay: phase === 'pick' ? Math.min(index, 20) * 0.006 : 0,
            }}
            onClick={() => interactive && onPick(card)}
            onKeyDown={(e) => {
                if (!interactive) return;
                // 只认 Enter/Space，否则方向键、Tab 会被 preventDefault 掉
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onPick(card);
            }}
        >
            {/*
             * 倾斜层夹在"位置/旋转"和"缩放"之间。
             *
             * 不能挂在最外层：motion 通过 animate 的 rotate 写 transform，
             * 会覆盖掉倾斜层设的 transform（两者是同一个 CSS 属性），
             * 那个 rotate 会整个消失。所以必须分层。
             */}
            <TiltLayer enabled={Boolean(tiltable)}>
                <motion.div
                    className="w-full h-full"
                    /*
                     * 缩放的唯一归属层。
                     *
                     * initial 承接"从卡带飞入"的起始尺寸（entry 有值时才给），
                     * animate 是当前姿态的 scale —— 两者都在这一层，所以入场
                     * 缩放会被正常补间掉。外层只负责位置/旋转，绝不碰 scale。
                     */
                    initial={entry ? { scale: entry.w / CARD_W } : false}
                    animate={{ scale: pose.scale }}
                    transition={spring}
                    style={{ willChange: 'transform' }}
                >
                    {/* 抬起层：只认 hover，静止时是 none，不干扰缩放 */}
                    <div className="stage-hover-lift">
                        <StageCard card={card} faceUp={faceUp} />
                    </div>
                </motion.div>
            </TiltLayer>
        </motion.div>
    );
}, areStageCardPropsEqual);

/** pose 按字段比；函数在父组件里是 useCallback 稳定的，所以按引用比即可 */
function areStageCardPropsEqual(a: StageCardItemProps, b: StageCardItemProps): boolean {
    return (
        a.card === b.card &&
        a.faceUp === b.faceUp &&
        a.interactive === b.interactive &&
        a.tiltable === b.tiltable &&
        a.index === b.index &&
        a.phase === b.phase &&
        a.shiftX === b.shiftX &&
        a.shiftY === b.shiftY &&
        a.entry === b.entry &&
        a.vp === b.vp &&
        a.spring === b.spring &&
        a.onPick === b.onPick &&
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
}) => {
    /**
     * 选牌阶段空位与落位共用同一份参数
     *
     * 这两处必须完全一致 —— 注释里写的是"落在虚线框里，尺寸与框完全一致"，
     * 各算各的就会让落位的牌和虚线框错开几个像素，看着像没对齐。
     * 所以合成一个函数，谁都不许自己再调一遍 slotHintPose。
     */
    const slotContext = useMemo(
        () => ({
            deckSize: deck.length,
            // 屏幕坐标 → 舞台中心坐标
            topBound: (slotTopBound ?? vp.h * 0.22) - vp.h / 2,
        }),
        [deck.length, slotTopBound, vp.h]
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
                        // 选牌阶段落在虚线框里，尺寸与框完全一致；进入解读再放大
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
                /*
                 * 这里只算静止姿态。
                 *
                 * 悬停抬起不走这里，也不是 React 状态 —— 它由 CSS 类
                 * .stage-hover-lift 直接改 transform（见 index.css）。
                 * 原来把 hoverId 当参数算 fanHoverPose 的代价是：hoverId 是
                 * App 级 state，鼠标每划过一张牌都会重算全部 pose、重渲染
                 * 全部 78 张牌，还会连带一次 App 渲染。
                 */
                map.set(uuid, {
                    pose: fanPose(index, deck.length, vp),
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
        // 悬停已不在依赖里：鼠标进出不触发任何布局重算
    }, [deck, phase, spread.layout, vp, reserved, chosen, slotContext]);

    const spring = springFor(phase);

    return (
        <div className="absolute inset-0 z-20 pointer-events-none">
            {/* pick 阶段的牌阵空位 */}
            {phase === 'pick' &&
                Array.from({ length: spread.cardCount }).map((_, i) => {
                    // 和落位的牌共用 slotContext，两边永远对齐
                    const p = slotHintPose(i, spread.layout, vp, slotContext);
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
                                <span className="text-tiny tracking-[0.18em] text-indigo-500/70 font-serif">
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
                        /*
                         * 只有解读阶段翻开的那几张响应倾斜。
                         *
                         * 选牌阶段的牌互相叠压（每张只露 16px），倾斜只会
                         * 变成视觉噪音；牌阵阶段牌是背面且静态，倾斜读不出
                         * 意义。解读阶段那三张在画面中央、彼此不重叠，
                         * 是唯一"倾斜能看出是响应你"的位置。
                         */
                        tiltable={phase === 'reading' && !slot.dimmed && chosen.some((c) => c.uuid === card.uuid)}
                        index={index}
                        phase={phase}
                        spring={spring}
                        shiftX={shiftX}
                        shiftY={shiftY}
                        entry={entryRects?.[String(card.id)]}
                        vp={vp}
                        onPick={onPick}
                    />
                );
            })}
        </div>
    );
};
