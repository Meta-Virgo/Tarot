import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CardDefinition } from '../../types';
import { CARD_H, CARD_W, RIVER_TILT, Vp, riverCols, riverFaceUp, riverMetrics, riverPose } from './layouts';
import { StageCard } from './StageCard';

interface RiverStripProps {
    deck: CardDefinition[];
    vp: Vp;
}

/**
 * 斜向滚动卡带
 *
 * 整条带子倾斜 -10°，多行砖墙式排布：牌与牌之间留空隙、互不重叠，隔行错半格。
 * 内部两份内容首尾相接，匀速左移一个周期，形成无缝滚动。
 *
 * 无缝的关键在"怎么摆"：
 *   旋转的支点固定在视口中心，但内容的左边缘要往左退**半个周期**。
 *   这样滚满一个周期时，内容的右边界刚好还在 `中心 + 半个周期`，
 *   始终盖住屏幕；如果按常规把内容居中（左右各一个周期），
 *   滚到后半程右边界就会退到屏幕中线，右边露出大片空白再弹回去。
 *
 * 牌数除不尽行数时，末尾几个空位接着牌序往下排（同一张牌会再出现一次），
 * 砖墙的格子才是齐的；这两个位置离起点隔着大半个周期，不会和一屏里的本体撞见。
 */
export const RiverStrip: React.FC<RiverStripProps> = ({ deck, vp }) => {
    const { rows, step } = riverMetrics(vp, deck.length);
    const cols = riverCols(deck.length, vp);
    const slots = cols * rows;
    /** 一条带子的宽度，也就是滚动循环的周期 */
    const stripW = cols * step;

    // 补位格：只有末尾两三格时用背面——它们紧挨着下一轮的开头，
    // 正面朝上就会和隔壁那张一模一样；但宽屏上补位会多到一整片，
    // 背面连成一块反而像墙上破了个洞，那时就让它们照常露正面。
    const fillFaceUp = slots - deck.length > rows + 1;

    // 展示用的实例（正位、稳定 uuid）
    const cells = useMemo(
        () =>
            Array.from({ length: slots }, (_, i) => {
                const card = deck[i % deck.length];
                const first = i < deck.length;
                return {
                    // 补位的格子接着牌序往下排，key 要带上下标，否则会和前面的同一张牌撞车
                    key: first ? `river-${card.id}` : `river-fill-${i}-${card.id}`,
                    card: { ...card, uuid: `river-${i}`, isReversed: false },
                    faceUp: first ? riverFaceUp(i) : fillFaceUp,
                    riverId: card.id,
                };
            }),
        [deck, slots, fillFaceUp]
    );

    // 按视觉速度换算时长，牌多牌少手感一致
    const duration = Math.max(18, stripW / 150);

    return (
        <div className="absolute inset-0 overflow-hidden pointer-events-none select-none">
            {/* 支点：定位在视口正中、尺寸为 0，旋转就以屏幕中心为圆心 */}
            <div
                className="absolute left-1/2 top-1/2"
                data-river-tilt={RIVER_TILT}
                style={{ transform: `rotate(${RIVER_TILT}deg)` }}
            >
                <motion.div
                    className="absolute flex items-center"
                    style={{ left: -stripW / 2, top: 0, width: stripW * 2 }}
                    animate={{ x: [0, -stripW] }}
                    transition={{ duration, repeat: Infinity, ease: 'linear' }}
                >
                    {[0, 1].map((copy) => (
                        <div key={copy} className="relative flex items-center shrink-0" style={{ width: stripW }}>
                            <AnimatePresence initial={false}>
                                {cells.map((cell, i) => {
                                    const p = riverPose(i, deck.length, vp);
                                    return (
                                        <motion.div
                                            key={cell.key}
                                            data-river-card=""
                                            data-river-id={cell.riverId}
                                            className="absolute top-1/2 left-0"
                                            style={{
                                                width: CARD_W,
                                                height: CARD_H,
                                                marginTop: -CARD_H / 2,
                                            }}
                                            initial={{ x: p.x, y: p.y + 120, opacity: 0, rotate: 10, scale: p.scale * 0.9 }}
                                            animate={{ x: p.x, y: p.y, opacity: 1, rotate: p.rotate, scale: p.scale }}
                                            exit={{ y: p.y + 96, opacity: 0, transition: { duration: 0.32 } }}
                                            transition={{
                                                type: 'spring',
                                                stiffness: 190,
                                                damping: 26,
                                                mass: 0.9,
                                                delay: Math.min((i % 30) * 0.02, 0.4),
                                            }}
                                        >
                                            <StageCard card={cell.card} faceUp={cell.faceUp} animated={false} />
                                        </motion.div>
                                    );
                                })}
                            </AnimatePresence>
                        </div>
                    ))}
                </motion.div>
            </div>
        </div>
    );
};
