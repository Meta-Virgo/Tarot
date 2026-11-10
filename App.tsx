import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    Sparkles, Loader2, Minimize2, Eye, KeyRound, Trash2, Check, Shuffle, Layers
} from 'lucide-react';
import { SPREADS, DECKS } from './constants';
import { CardInstance, Spread } from './types';
import {
    getPerCardReading, getWholeReading, splitSegments,
    hasApiKey, saveApiKey, clearApiKey, getStoredApiKey, maskApiKey,
    READING_ERROR_HINT, toReadingError, humanizeErrorDetail, type ReadingErrorCode
} from './services/deepseekService';
import { CardStage, EntryRect, Phase } from './components/stage/CardStage';
import { DriftWall } from './components/stage/DriftWall';
import { Vp } from './components/stage/layouts';
import { AutoHeightTextarea } from '@/components/ui/auto-height-textarea';
import { Toaster, notify } from '@/components/ui/toast';
import { TextReveal, TextShimmer } from '@/components/ui/text-effect';
import { Highlight, useHighlightSlots } from '@/components/ui/highlight';
import {
    Dialog, DialogContent, DialogDescription, DialogTitle,
} from '@/components/ui/dialog';
import { BottomSheet, BottomSheetContent } from '@/components/ui/bottom-sheet';
import { SealButton } from '@/components/reading/SealButton';
import { WholeReading } from '@/components/reading/WholeReading';
import { withViewTransition } from '@/lib/view-transition';

/*
 * 逐张解读的段落 → 五个位置
 *
 * 模型被要求在每段之间写一行 ###（见 services 的 SEGMENT_RULE），
 * 但它偶尔会多写一段、少写一段，或者在某段中间又插了一个分隔符。
 * 这里按位置数对齐，而不是直接相信返回值：
 *
 *   段数 ≥ 牌数  → 多出来的并进最后一段（宁可多读一句，不要丢内容）
 *   段数 < 牌数  → 缺的位置留空，界面上那一格显示"待解读"，
 *                  而不是把后面几段往前挤、让位置与牌错配
 *
 * 位置错配比缺一段更糟：读者会以为第三张牌说的是第二张的事。
 */
const alignSegments = (text: string, count: number): string[] => {
    const raw = splitSegments(text);
    const out: string[] = [];

    for (let i = 0; i < count; i++) {
        if (i < count - 1) {
            out.push(raw[i] ?? '');
        } else {
            // 最后一段吃掉所有剩余，避免"多出来的一段凭空消失"
            out.push(raw.slice(i).join(' '));
        }
    }

    return out;
};

// --- Celestial Clockwork Magic Circle ---
const SakuraMagicCircle = () => (
    <div className="relative w-72 h-72 md:w-[420px] md:h-[420px] flex items-center justify-center pointer-events-none select-none">
        <div className="absolute inset-0 animate-spin-ultra-slow opacity-60">
            <svg viewBox="0 0 400 400" className="w-full h-full text-indigo-400 overflow-visible">
                <circle cx="200" cy="200" r="195" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.5" />
                <circle cx="200" cy="200" r="150" fill="none" stroke="currentColor" strokeWidth="0.8" opacity="0.8" />
                {Array.from({ length: 60 }).map((_, i) => (
                    <line key={i} x1="200" y1="5" x2="200" y2={i % 5 === 0 ? '25' : '15'} stroke="currentColor" strokeWidth={i % 5 === 0 ? '1' : '0.5'} transform={`rotate(${i * 6} 200 200)`} opacity={i % 5 === 0 ? '0.8' : '0.3'} />
                ))}
            </svg>
        </div>
        <div className="absolute inset-[-10%] animate-spin-reverse-slower opacity-70">
            <svg viewBox="0 0 500 500" className="w-full h-full text-indigo-300 overflow-visible">
                {[0, 90, 180, 270].map((deg, i) => (
                    <g key={i} transform={`rotate(${deg} 250 250) translate(0, -200)`}>
                        <g className="animate-spin-slow origin-center">
                            <circle cx="0" cy="0" r="35" fill="none" stroke="currentColor" strokeWidth="0.8" />
                            <circle cx="0" cy="0" r="28" fill="none" stroke="currentColor" strokeWidth="0.5" strokeDasharray="3 2" />
                            <path d="M0 -35 L0 35 M-35 0 L35 0" stroke="currentColor" strokeWidth="0.5" opacity="0.5" />
                        </g>
                    </g>
                ))}
            </svg>
        </div>
        <div className="absolute inset-[25%] animate-breathing">
            <svg viewBox="0 0 200 200" className="w-full h-full text-indigo-600 overflow-visible">
                <polygon points="100,10 125,80 195,80 140,125 160,190 100,150 40,190 60,125 5,80 75,80" fill="none" stroke="currentColor" strokeWidth="1.2" />
            </svg>
        </div>
    </div>
);

export default function TarotApp() {
    /* ---------------- 流程状态 ---------------- */
    const [phase, setPhase] = useState<Phase>('river');
    const [spread, setSpread] = useState<Spread>(SPREADS[1]);
    const [deck, setDeck] = useState<CardInstance[]>([]);
    const [reserved, setReserved] = useState<string[]>([]);
    const [chosen, setChosen] = useState<CardInstance[]>([]);
    /*
     * 这里原来有一个 hoverId state。
     *
     * 它的唯一用途是让悬停的那张牌抬起，但代价是：鼠标每划过一张牌都要
     * 更新 App 级 state、连带重算舞台上全部 78 张牌的 pose 并整盘重渲染。
     * 抬起现在由 CSS（.stage-hover-lift 改 transform）完成，React 一次都不参与，
     * 这个 state 连同它的两条清理逻辑一起删掉。
     */
    const [entryRects, setEntryRects] = useState<Record<string, EntryRect> | null>(null);
    const [currentReading, setCurrentReading] = useState<number | null>(null);

    /* ---------------- 输入与解读 ---------------- */
    const [userQuestion, setUserQuestion] = useState('');
    const [aiReading, setAiReading] = useState('');
    /**
     * 上一次解读失败的原因。
     *
     * 和 aiReading 分开存，是因为它们是两件不同的事：
     * aiReading 是"牌说了什么"，这个是"这次为什么没说成"。
     * 原来两者共用一个字符串变量，于是一次网络失败会占住正文位置，
     * 用户既看不到牌义、又以为那是解读内容。
     */
    const [aiError, setAiError] = useState<ReadingErrorCode | null>(null);
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);

    /*
     * 整体解读：与逐张分开存。
     *
     * 拆成两个 state 而不是一个字符串加一个 mode，是因为它们在时间上
     * 真的可以同时存在：用户按下封印、整体还在路上时，逐张那五段必须
     * 原样留在面板里 —— 那是他已经读过的内容，不该因为再要一份而消失。
     */
    const [wholeReading, setWholeReading] = useState('');
    const [isWholeLoading, setIsWholeLoading] = useState(false);
    const [showWhole, setShowWhole] = useState(false);

    /* ---------------- API Key ---------------- */
    const [showKeyModal, setShowKeyModal] = useState(false);
    const [keyInput, setKeyInput] = useState('');
    const [keyError, setKeyError] = useState('');
    const [savedKey, setSavedKey] = useState('');
    const [pendingReading, setPendingReading] = useState(false);

    /* ---------------- 其它 ---------------- */
    const [useFullDeck, setUseFullDeck] = useState(false);
    const [vp, setVp] = useState<Vp>({ w: 1280, h: 800, mobile: false });

    /**
     * 牌阵选择器的高亮块
     *
     * hover 单独存一份状态：高亮要同时响应"悬停"和"选中"两种意图，
     * 而且悬停优先 —— 鼠标停在 B 上时，高亮应该在 B 而不是仍停在选中的 A。
     * 这也是 Animate UI 那个 Highlight 描述的 "on click, on hover or with a
     * controlled value" 里的受控用法。
     */
    const [spreadHover, setSpreadHover] = useState<number | null>(null);
    const { setNode: setSpreadNode, style: spreadSlots } = useHighlightSlots(SPREADS.length);

    const timerRef = useRef<number | null>(null);
    const questionRef = useRef<HTMLTextAreaElement | null>(null);
    /*
     * 顶栏的下沿，实测后传给 CardStage。
     *
     * 牌阵空位不能顶到顶栏上去，但顶栏高度取决于字号、内边距和断点，
     * 写死一个数字迟早对不上。所以量出来。
     *
     * 这里原来量的是选牌标题（"Draw 5 cards / Picked 0 / 5"）。
     * 那行标题删掉之后，屏幕上方就只剩顶栏了，于是改量顶栏 ——
     * 空位因此能用上整块空出来的高度，而不是继续给一行不存在的标题让位。
     */
    const topBarRef = useRef<HTMLElement | null>(null);
    const [topBarBottom, setTopBarBottom] = useState<number | undefined>(undefined);
    const readingSegments = useMemo(
        () => alignSegments(aiReading, spread.cardCount),
        [aiReading, spread.cardCount]
    );

    useEffect(() => {
        if (phase !== 'pick') return;
        const el = topBarRef.current;
        if (!el) return;
        const measure = () => setTopBarBottom(el.getBoundingClientRect().bottom);
        measure();
        // 字体加载完、或断点切换都可能改变顶栏高度
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [phase, spread.cardCount]);

    useEffect(() => {
        setSavedKey(getStoredApiKey());
        const update = () =>
            setVp({ w: window.innerWidth, h: window.innerHeight, mobile: window.innerWidth < 768 });
        update();
        window.addEventListener('resize', update);
        return () => {
            window.removeEventListener('resize', update);
            if (timerRef.current) window.clearTimeout(timerRef.current);
        };
    }, []);

    /**
     * 提问框跟着字长自己长高这一步，已经搬进 components/ui/auto-height-textarea。
     *
     * 逻辑一字未改（先归零再读 scrollHeight、上限 120px），只是从这里挪走了：
     * 让 App 少挂一个副作用，也让它能被别处复用。
     */

    /* ---------------- 流程动作 ---------------- */

    /** 卡带 → 洗牌：先拍下每张牌此刻在屏幕上的位置，再让舞台从那里接手 */
    const startShuffle = useCallback(() => {
        const rects: Record<string, EntryRect> = {};
        const nearest: Record<string, number> = {};
        const cx = vp.w / 2;
        const cy = vp.h / 2;

        document.querySelectorAll<HTMLElement>('[data-river-id]').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.right < -80 || r.left > vp.w + 80 || r.bottom < -80 || r.top > vp.h + 80) return;
            const id = el.dataset.riverId;
            if (!id || !el.offsetWidth || !el.offsetHeight) return;

            /*
             * 墙是 3D 透视的：同一张牌在左右两侧投影出来大小并不一样，
             * 整副牌又在墙上重复铺了几遍。所以这里取「离屏幕中心最近的那一份」，
             * 并用投影尺寸反推缩放 —— 舞台上的牌第一帧就落在它刚刚的位置。
             * 透视下牌是梯形，宽高比会略有出入，取两者平均最稳。
             */
            const k = (r.width / el.offsetWidth + r.height / el.offsetHeight) / 2;
            const dist = Math.hypot(r.left + r.width / 2 - cx, r.top + r.height / 2 - cy);
            if (nearest[id] !== undefined && nearest[id] <= dist) return;
            nearest[id] = dist;

            rects[id] = {
                x: r.left + r.width / 2 - (el.offsetWidth * k) / 2,
                y: r.top + r.height / 2 - (el.offsetHeight * k) / 2,
                w: el.offsetWidth * k,
                h: el.offsetHeight * k,
                rotate: 0,
            };
        });

                const source = useFullDeck ? DECKS.full : DECKS.majors;
        const shuffled: CardInstance[] = [...source]
            .sort(() => Math.random() - 0.5)
            .map((c) => ({
                ...c,
                isReversed: Math.random() < 0.32,
                uuid: `${c.id}-${Math.random().toString(36).slice(2, 9)}`,
            }));

        setDeck(shuffled);
        setReserved(shuffled.slice(0, spread.cardCount).map((c) => c.uuid));
        setEntryRects(rects);
        setChosen([]);
        setCurrentReading(null);
        setAiReading('');
        setAiError(null);
        setShowAiModal(false);
        // 整体解读属于上一副牌，一并清掉
        setWholeReading('');
        setShowWhole(false);
        setPhase('shuffle');

        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setPhase('spread'), 1200);
    }, [useFullDeck, spread.cardCount, vp.w]);

    /** 切换牌阵：只换目标坐标，卡片自己滑过去 */
    const changeSpread = (next: Spread) => {
        setSpread(next);
        if (deck.length) {
            setReserved(deck.slice(0, next.cardCount).map((c) => c.uuid));
        }
    };

    /** 确认牌阵 → 整副牌展开 */
    const startPicking = () => {
        setChosen([]);
        setCurrentReading(null);
        setPhase('pick');
    };

    const handleStageClick = (card: CardInstance) => {
        if (phase === 'reading') {
            const idx = chosen.findIndex((c) => c.uuid === card.uuid);
            if (idx < 0) return;
            setCurrentReading(idx);
            return;
        }

        if (phase !== 'pick') return;
        if (chosen.length >= spread.cardCount) return;
        if (chosen.some((c) => c.uuid === card.uuid)) return;

        const next = [...chosen, card];
        setChosen(next);
        /*
         * 原来这里要清一次 hoverId："抽走后原来的悬停卡片已经换人，
         * 清掉高亮避免留下抬起的一张"。
         *
         * 现在不需要了，而且行为更正确：抬起是 CSS 的 :hover 状态，
         * 鼠标还停在原处、牌飞走了，那张牌的 :hover 自然失效；
         * 新落位的那张由鼠标位置决定，不存在"残留一张抬着"的可能。
         */
        if (next.length === spread.cardCount) {
            if (timerRef.current) window.clearTimeout(timerRef.current);
            /*
             * 只有这一步走视图过渡。
             *
             * 这里恰好是 UI 真正缺动画的一刻：牌飞到位之后，解读面板
             * 是硬 popping 进来的（桌面端尤其明显）。前一阶段那种
             * "整面牌墙飞过去"的切换不加 —— 牌本身有 spring 补间，
             * 再叠一层会是动画套动画。理由写在 lib/view-transition.ts。
             */
            timerRef.current = window.setTimeout(
                () => withViewTransition(() => setPhase('reading')),
                900
            );
        }
    };

    const resetGame = () => {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setPhase('river');
        setDeck([]);
        setReserved([]);
        setChosen([]);
        setCurrentReading(null);
        setAiReading('');
        setAiError(null);
        setShowAiModal(false);
        setWholeReading('');
        setShowWhole(false);
        setEntryRects(null);
    };

    /* ---------------- Key 管理 ---------------- */

    const openKeyModal = (continueReading = false) => {
        setPendingReading(continueReading);
        setKeyInput('');
        setKeyError('');
        setSavedKey(getStoredApiKey());
        setShowKeyModal(true);
    };

    const closeKeyModal = () => {
        setShowKeyModal(false);
        setPendingReading(false);
        setKeyError('');
        setKeyInput('');
    };

    const handleSaveKey = () => {
        const value = keyInput.trim();
        if (!value) { setKeyError('Paste your API key first'); return; }
        if (!/^sk-[A-Za-z0-9_-]{10,}$/.test(value)) {
            setKeyError('That does not look right — DeepSeek keys start with sk-');
            return;
        }
        saveApiKey(value);
        setSavedKey(getStoredApiKey());
        setKeyInput('');
        setKeyError('');
        setShowKeyModal(false);

        if (pendingReading) {
            setPendingReading(false);
            requestReading();
        }
    };

    const handleClearKey = () => {
        clearApiKey();
        setSavedKey('');
        setKeyInput('');
        setKeyError('');
    };

    /* ---------------- 解读 ---------------- */

    /*
     * 错误处理抽出来共用。
     *
     * 两次请求会遇到同一批故障（Key 失效、余额不足、429），
     * 原先这段逻辑内嵌在 requestReading 里，加第二次请求时就会被复制一遍，
     * 然后两边慢慢长歪 —— 一边改了文案另一边没改。
     */
    const reportReadingError = (e: unknown, retry: () => void) => {
        const err = toReadingError(e);
        setAiError(err.code);

        const hint = READING_ERROR_HINT[err.code];
        notify.error(hint.message, {
            description: humanizeErrorDetail(err.detail),
            action: hint.action
                ? {
                      label: hint.action.label,
                      onClick: () =>
                          hint.action!.kind === 'key'
                              ? openKeyModal(true)
                              : retry(),
                  }
                : undefined,
        });
    };

    const requestReading = async () => {
        if (isAiLoading) return;
        setIsAiLoading(true);
        setShowAiModal(true);
        // 重新抽一次之前先把上一次的失败清掉，否则用户会看到旧报错
        setAiError(null);
        /*
         * 重抽时把整体解读一并作废。
         *
         * 不清的话，用户重抽之后按下封印，看到的会是上一副牌的整体解读 ——
         * 而那五段文字对应的是已经不存在的牌阵，指涉全错。
         */
        setWholeReading('');
        setShowWhole(false);
        try {
            const text = await getPerCardReading(userQuestion, spread, chosen);
            setAiReading(text);
        } catch (e) {
            /*
             * 失败不再写进 aiReading。
             *
             * 正文位置留给牌义，错误交给 toast —— 这样"牌在说话"和
             * "这次没说成"在视觉上是两件事，而不是挤在同一块纸上。
             */
            reportReadingError(e, requestReading);
        } finally {
            setIsAiLoading(false);
        }
    };

    /**
     * 第二次请求：整体
     *
     * 由封印触发。已经有结果就直接开屏，不重复请 —— 用户点开又关掉
     * 再点开是很自然的动作，每次都重新请求既慢又费钱。
     */
    const requestWhole = async () => {
        if (isWholeLoading) return;

        if (wholeReading) {
            setShowWhole(true);
            return;
        }

        setShowWhole(true);
        setIsWholeLoading(true);
        setAiError(null);
        try {
            const text = await getWholeReading(userQuestion, spread, chosen, aiReading);
            setWholeReading(text);
        } catch (e) {
            /*
             * 失败时把整屏收掉。
             *
             * 留一个一直转圈的全屏层是最糟的结果：它盖住了用户刚读过的
             * 五段，又没有给出任何东西。收回去之后，封印还在原地，
             * 点一次就能重来。
             */
            setShowWhole(false);
            reportReadingError(e, requestWhole);
        } finally {
            setIsWholeLoading(false);
        }
    };

    const handleActionClick = () => {
        if (aiReading) { setShowAiModal(true); return; }
        /*
         * 上一次失败了：这次点击直接重来。
         *
         * 不能落到下面那句 `if (!hasApiKey())` —— 401（Key 失效）的情况下
         * hasApiKey() 仍然是 true，会一路走到 requestReading 用同一个坏 Key
         * 再失败一次，用户看着像"点了没反应"。重试由这里明确接住。
         */
        if (aiError) { requestReading(); return; }
        if (isAiLoading) return;
        if (!hasApiKey()) { openKeyModal(true); return; }
        requestReading();
    };

    /* ---------------- 布局辅助 ---------------- */

    const stageShiftX = phase === 'reading' && !vp.mobile ? -168 : 0;
    const stageShiftY = phase === 'reading' && vp.mobile ? -140 : 0;
    const activeReading = currentReading !== null ? chosen[currentReading] : null;

    return (
        /*
         * 外层 fragment 只负责一件事：把 Toaster 留在主容器外面。
         * 主容器是 overflow-hidden 的且自带 isolation，toast 挂在它里面会被裁掉。
         */
        <>
        <div className="relative min-h-screen bg-canvas text-slate-800 font-sans overflow-hidden">
            {/* 背景氛围 */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] left-[10%] w-[120vw] md:w-[70vw] h-[120vw] md:h-[70vw] bg-indigo-100/40 rounded-full blur-[80px] md:blur-[120px]" />
                <div className="absolute bottom-[-10%] right-[5%] w-[100vw] md:w-[60vw] h-[100vw] md:h-[60vw] bg-violet-100/40 rounded-full blur-[60px] md:blur-[100px]" />
            </div>

            {/* 阶段一：平面牌墙 */}
            {phase === 'river' && (
                <>
                    {/*
                     * 牌墙永远用整副 78 张铺：22 张分不满列，同一张牌会在上下同时露脸。
                     */}
                    {/*
                     * 底色：冷调淡紫，比牌暗一档。
                     *
                     * 牌是冷白（#fdfcff），背景必须比它暗，牌才有轮廓。
                     * 原来背景中心是 #f2f4fa，只比牌暗 3% —— 牌几乎"贴"在背景上，
                     * 加上雾化就糊成一片灰。这里整体压深约 4%，色相不变。
                     */}
                    <div
                        className="absolute inset-0 z-0 pointer-events-none"
                        style={{
                            background:
                                'radial-gradient(120% 92% at 50% 42%, var(--color-canvas-deep) 0%, var(--color-canvas-mid) 62%, var(--color-canvas-edge) 100%)',
                        }}
                    />
                    <DriftWall deck={DECKS.full} vp={vp} flipKey={useFullDeck} />
                    {/*
                     * 上下两条贴边渐隐，等高、同色、互为镜像。
                     *
                     * 它们不是在"画一条边"，而是让牌从那道边里慢慢地淡出去 ——
                     * 牌墙一直向上漂，漂到顶边被截断会露出硬切口；
                     * 底部同理，牌从下方浮出来也需要一层过渡。
                     * 两条必须一样高（13vh）、一样深，少一条画面就一头重一头轻。
                     */}
                    <div className="absolute inset-x-0 top-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-b from-canvas-deep to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-t from-canvas-deep to-transparent" />
                </>
            )}

            {/* 阶段二~五：卡片舞台 */}
            {phase !== 'river' && (
                <CardStage
                    deck={deck}
                    phase={phase}
                    spread={spread}
                    vp={vp}
                    reserved={reserved}
                    chosen={chosen}
                    onPick={handleStageClick}
                    entryRects={entryRects}
                    shiftX={stageShiftX}
                    shiftY={stageShiftY}
                    slotTopBound={topBarBottom}
                />
            )}

            {/* 顶栏 */}
            <header ref={topBarRef} className="fixed top-0 inset-x-0 z-40 px-4 md:px-6 py-5 flex items-center justify-between">
                <div className="w-9" aria-hidden="true" />
                <button onClick={resetGame} className="flex flex-col items-center group">
                    <h1 className="text-base md:text-lg font-serif text-slate-700 tracking-[0.34em] font-light">ORACLE</h1>
                    <div className="w-0 group-hover:w-full h-[1px] bg-indigo-300 mt-1.5 transition-all duration-500" />
                </button>
                <button
                    onClick={() => openKeyModal(false)}
                    aria-label={savedKey ? `DeepSeek key set (${maskApiKey(savedKey)})` : 'Set your DeepSeek API key'}
                    className={`w-9 h-9 flex items-center justify-center rounded-full border transition-all duration-300 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 ${savedKey ? 'text-indigo-500 bg-indigo-50/70 border-indigo-100 hover:bg-indigo-100/70' : 'text-slate-400 bg-white/60 border-white hover:text-indigo-500 hover:bg-white'}`}
                >
                    <KeyRound size={16} />
                </button>
            </header>

            {/* ================= 阶段一 UI ================= */}
            {phase === 'river' && (
                <div className="relative z-20 min-h-screen flex flex-col items-center justify-end px-6 pb-16 md:pb-20">
                    {/*
                     * 标题在画面上半部，提问那块纸贴在底部。
                     *
                     * 标题是一句神谕式的问话，不是品牌名 —— 牌在问，你在下面答。
                     * 所以它必须回到画面中间、和底部的输入框拉成一条竖线，
                     * 中间那一大片空出来的牌墙就是"等待"本身。
                     *
                     * 标题背后垫一层很淡的雾：牌墙是深色的线稿，字直接压上去会糊。
                     * 雾只罩住这一块（420×220），整面墙的浓淡不受影响。
                     */}
                    <div className="relative mt-[24vh] mb-auto text-center">
                        {/*
                         * 这块雾要用很实的浓度（0.97 起）。
                         * 牌墙是深色线稿，0.8 上下的白只够把它"压淡"，
                         * 线还会从字缝里穿过去 —— 试过 0.92，标题左边那张牌的
                         * 边框和一根权杖清清楚楚地浮在 W 和 H 之间。
                         * 只能让中心这一段几乎不透明，靠外侧 20% 快速化开，
                         * 才不会看出"贴了一块白"。
                         */}
                        <div
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[300px] md:w-[900px] md:h-[420px] pointer-events-none"
                            style={{
                                background:
                                    'radial-gradient(closest-side, rgba(238,242,251,0.99) 0%, rgba(238,242,251,0.97) 52%, rgba(238,242,251,0.72) 76%, rgba(238,242,251,0) 100%)',
                            }}
                        />
                        <p className="relative text-micro tracking-[0.45em] md:tracking-[0.55em] text-slate-400 uppercase mb-4">Tarot Oracle</p>
                        <h2
                            className="relative font-serif text-display md:text-display-lg text-slate-800 tracking-[0.14em] md:tracking-[0.18em] font-light"
                            style={{ textShadow: '0 0 26px rgba(238,242,251,0.95)' }}
                        >
                            WHAT DO YOU SEEK?
                        </h2>
                    </div>

                    {/*
                     * 一块纸：写字、换牌组、开始洗牌，三件事收在同一个框里。
                     * 底边那道 13vh 的渐隐带正好接住它：纸浮在雾上，不是钉在墙上。
                     *
                     * Enter 直接开始，Shift+Enter 换行；中文输入法选词时按的那下 Enter
                     * 不算提交（isComposing），否则选个词就把牌洗了。
                     */}
                    <div className="relative w-full max-w-[476px]">
                        <div className="absolute -inset-1 rounded-[30px] bg-gradient-to-r from-indigo-100/80 to-white/0 blur-lg" />
                        <div className="relative rounded-[22px] border border-white bg-white/90 px-5 pt-[18px] pb-3 backdrop-blur-md shadow-[0_18px_46px_-24px_rgba(15,23,42,0.3)] transition-colors duration-300 focus-within:border-indigo-100">
                            <AutoHeightTextarea
                                ref={questionRef}
                                rows={1}
                                value={userQuestion}
                                onChange={(e) => setUserQuestion(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key !== 'Enter' || e.shiftKey) return;
                                    if (e.nativeEvent.isComposing) return;
                                    e.preventDefault();
                                    startShuffle();
                                }}
                                placeholder="Write what you want to ask…"
                                className="font-serif text-sm leading-6 tracking-wide text-ink placeholder:text-ink-soft/70"
                                style={{ height: 24 }}
                            />

                            <div className="mt-2.5 flex items-center justify-between">
                                <div className="flex items-center gap-0.5">
                                    <button
                                        onClick={() => setUseFullDeck((v) => !v)}
                                        className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-mini tracking-wide text-slate-500 transition-colors hover:bg-indigo-50/70 hover:text-indigo-600"
                                    >
                                        <Layers size={12} strokeWidth={1.6} />
                                        {useFullDeck ? 'Full deck · 78 cards' : 'Major Arcana · 22 cards'}
                                    </button>
                                </div>

                                {/*
                                 * 按钮一直能点（有人就想不写问题直接抽），
                                 * 只是没写字时压淡一档 —— 写完字它会沉下去，
                                 * 那一瞬间就是"可以开始了"的提示。
                                 */}
                                <button
                                    onClick={startShuffle}
                                    aria-label="Begin the shuffle"
                                    className={`group flex h-9 w-9 items-center justify-center rounded-full text-white transition-all duration-500 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 ${
                                        userQuestion.trim()
                                            ? 'bg-slate-800 shadow-[0_10px_24px_-12px_rgba(30,41,59,0.75)] hover:bg-indigo-600'
                                            : 'bg-slate-800/55 hover:bg-indigo-600'
                                    }`}
                                >
                                    <Shuffle size={14} className="transition-transform duration-700 group-hover:rotate-180" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= 洗牌提示 ================= */}
            {phase === 'shuffle' && (
                <div className="fixed inset-x-0 bottom-24 z-30 text-center pointer-events-none">
                    {/*
                     * animate-pulse 换成流光（B2）。
                     *
                     * pulse 只是在明暗之间呼吸，传达的是"这里有个东西"；
                     * 流光有方向、有周期，传达的是"正在往前走"。
                     * 等待的感知时长因此更短 —— 这是两者唯一的实质区别，
                     * 所以只用在"正在等待"的地方，不当装饰。
                     */}
                    <TextShimmer className="text-tiny tracking-[0.45em] text-slate-400 uppercase">
                        Shuffling
                    </TextShimmer>
                </div>
            )}

            {/* ================= 阶段三 UI：选牌阵 ================= */}
            {phase === 'spread' && (
                <>
                    <div className="fixed inset-x-0 bottom-0 z-30 pb-7 pt-20 bg-gradient-to-t from-canvas via-canvas/92 to-transparent">
                        <div className="flex flex-col items-center gap-5 px-4">
                            {/*
                             * 高亮块滑过去，而不是"旧项灭、新项亮"。
                             *
                             * 原来选中项靠自己换底色 + 边框 + 阴影来表达，
                             * 三项同时跳变，读起来是"这里重建了一次"；
                             * 高亮块滑过去读起来是"同一个东西移动到了这里"，
                             * 后者才是更高级的那一种（也解释了为什么
                             * Animate UI 专门为这个模式做了一个组件）。
                             *
                             * 父容器 relative 是高亮块定位的前提。
                             */}
                            <div
                                className="relative flex flex-wrap justify-center gap-2"
                                style={spreadSlots}
                                onMouseLeave={() => setSpreadHover(null)}
                            >
                                <Highlight
                                    groupId="spread-picker"
                                    activeIndex={SPREADS.findIndex((s) => s.id === spread.id)}
                                    hoverIndex={spreadHover}
                                    className="bg-white border border-indigo-200 shadow-[0_10px_26px_-12px_rgba(99,102,241,0.5)]"
                                />
                                {SPREADS.map((s, i) => {
                                    const active = s.id === spread.id;
                                    const Icon = s.icon;
                                    return (
                                        <button
                                            key={s.id}
                                            ref={setSpreadNode(i)}
                                            onClick={() => changeSpread(s)}
                                            onMouseEnter={() => setSpreadHover(i)}
                                            /*
                                             * 高亮块在底下，条目自己不再换底色/边框 ——
                                             * 只保留文字与图标的颜色变化，否则两层
                                             * 背景会叠在一起，边缘出现双线。
                                             */
                                            className={`relative z-10 flex items-center gap-2 rounded-full px-4 py-2.5 text-xs-plus border transition-colors duration-300 active:scale-95 ${
                                                active || spreadHover === i
                                                    ? 'border-transparent text-indigo-700'
                                                    : 'border-transparent text-slate-500 hover:text-slate-700'
                                            }`}
                                        >
                                            <Icon size={14} strokeWidth={1.6} className={active ? 'text-indigo-500' : 'text-slate-400'} />
                                            <span className="tracking-wide">{s.name}</span>
                                            <span className={`text-micro ${active ? 'text-indigo-400' : 'text-slate-400'}`}>{s.cardCount}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                onClick={startPicking}
                                className="px-11 py-3.5 rounded-full bg-slate-800 text-white text-xs-plus tracking-[0.32em] hover:bg-indigo-600 transition-all duration-500 active:scale-95 shadow-[0_16px_40px_-16px_rgba(30,41,59,0.6)]"
                            >
                                CONFIRM SPREAD
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* ================= 阶段四 UI：展开选牌 ================= */}
            {/*
             * 这里原来有一行 "Draw 5 cards / Picked 4 / 5"。
             *
             * 删掉之后，选牌阶段屏幕上方是空的 —— 空位布局因此不再需要
             * 躲开一行标题，上边界改由牌堆上沿和舞台顶部共同决定。
             */}

            {/*
             * 阶段五 UI：解读
             *
             * 用一个立即执行的箭头函数，是为了在 JSX 里先算出 ReadingPanel
             * 再决定把它放进抽屉还是固定栏 —— 面板本体只写一份，
             * 手机与桌面共用，避免两边各维护一套而慢慢长歪。
             */}
            {phase === 'reading' && (() => {
                const ReadingPanel = (
                    /*
                     * vt-reading-panel 给它一个 view-transition-name，
                     * 相位切到 reading 时浏览器就会拿新旧快照给它补一段入场。
                     * 名字必须全局唯一，所以只挂在这一处（手机与桌面共用
                     * 同一个元素，不会同时出现两份）。
                     */
                    /*
                     * 手机端是 h-[62vh] 而不是 max-h-[46vh]。
                     *
                     * max-h 只封顶不撑高 —— 面板缩到内容的最小高度，
                     * 而"标题 70px + 概览条 36px"恰好把 46vh 吃满，
                     * 剩下正文滚动区的实高是 0：实测 panel.h=112、
                     * scroller.clientHeight=0，正文一个字都看不到。
                     *
                     * 改成固定高度之后，flex-1 + min-h-0 才有意义 ——
                     * 中间那块会真的分到剩余空间并自己滚。
                     *
                     * 62vh 而不是 46vh：叙事是五段长文，46vh 一屏只放得下
                     * 一段半，读起来要不停滚。62vh 留住了牌阵的上半部分，
                     * 又给正文足够的高度。
                     */
                    <div className={`vt-reading-panel bg-white/95 backdrop-blur-xl border border-white shadow-[0_24px_70px_-30px_rgba(15,23,42,0.3)] flex flex-col ${vp.mobile ? 'h-[62vh] rounded-t-3xl rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]' : 'h-[600px] rounded-3xl p-7'}`}>
                        {!showAiModal ? (
                            <div className="flex-1 flex flex-col min-h-0">
                                <div className="text-center pb-4 border-b border-slate-100">
                                    <h3 className="font-serif text-base md:text-lg text-slate-800 tracking-wide font-medium">INSIGHT</h3>
                                    <p className="text-micro text-slate-400 mt-1 uppercase tracking-[0.2em]">Mystic Interpretation</p>
                                </div>

                                <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
                                    <div className="min-h-full flex flex-col justify-center py-4">
                                        {activeReading ? (
                                            <div className="animate-fade-in flex flex-col items-center text-center">
                                                <div className="text-tiny text-indigo-400 uppercase tracking-[0.3em] font-bold mb-3">
                                                    {spread.positions[currentReading!]?.name}
                                                </div>
                                                <h2 className="text-xl md:text-2xl font-serif text-slate-800 font-medium mb-2">
                                                    {activeReading.name}
                                                </h2>
                                                <div className={`px-3 py-1 rounded-full text-micro uppercase tracking-widest font-medium mb-5 ${activeReading.isReversed ? 'bg-rose-50 text-rose-500' : 'bg-emerald-50 text-emerald-600'}`}>
                                                    {activeReading.isReversed ? 'Reversed' : 'Upright'}
                                                </div>
                                                <div className="w-10 h-[1px] bg-slate-200 mb-5" />
                                                <p className="text-sm text-slate-600 leading-relaxed font-light italic max-w-[16rem]">
                                                    "{activeReading.isReversed ? activeReading.reversed : activeReading.upright}"
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center gap-3 text-slate-300 py-10">
                                                <Eye size={18} strokeWidth={1.2} />
                                                <p className="text-xs-plus tracking-wide">Tap a card to read it</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <button
                                    onClick={handleActionClick}
                                    disabled={chosen.length < spread.cardCount}
                                    className="w-full py-3 rounded-xl flex items-center justify-center gap-2.5 border transition-all duration-500 active:scale-95 bg-slate-800 text-white hover:bg-indigo-600 border-transparent shadow-[0_14px_34px_-18px_rgba(30,41,59,0.7)] disabled:bg-slate-50 disabled:text-slate-300 disabled:border-slate-100 disabled:shadow-none"
                                >
                                    {isAiLoading ? <Loader2 className="animate-spin" size={15} /> : <Sparkles size={15} />}
                                    <span className="text-tiny tracking-[0.22em] font-bold">
                                        {isAiLoading ? 'CONNECTING...' : aiReading ? 'READ AGAIN' : aiError ? 'TRY AGAIN' : 'REVEAL PROPHECY'}
                                    </span>
                                </button>
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col min-h-0 animate-fade-in">
                                <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                                    <span className="text-tiny font-serif text-indigo-600 tracking-[0.2em] uppercase font-bold">The Prophecy</span>
                                    <button
                                        onClick={() => setShowAiModal(false)}
                                        aria-label="Back to the cards"
                                        className="text-slate-400 hover:text-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 rounded"
                                    >
                                        <Minimize2 size={17} />
                                    </button>
                                </div>

                                {/*
                                 * 概览条
                                 *
                                 * 五个点，绿正红逆，点哪段跳哪段。
                                 *
                                 * 这里刻意不写位置名 —— 面板 460px 宽，五个名字
                                 * 每个只剩 80px，"Foundation" 这种词会折行，
                                 * 整条变成两行高矮不齐的标签。位置名在每段自己的
                                 * 标题里已经有了，这里只需要"现在在第几个"。
                                 */}
                                <div className="flex gap-1.5 pt-3 pb-2.5 border-b border-slate-100/70 shrink-0">
                                    {chosen.map((card, i) => (
                                        <button
                                            key={card.uuid}
                                            onClick={() => setCurrentReading(i)}
                                            aria-label={`Jump to ${spread.positions[i]?.name ?? `card ${i + 1}`}`}
                                            className={`flex-1 flex flex-col items-center gap-1.5 pb-1.5 border-b-2 transition-colors duration-300 focus-visible:outline-none ${
                                                currentReading === i
                                                    ? 'border-indigo-400'
                                                    : 'border-transparent hover:border-slate-200'
                                            }`}
                                        >
                                            <span
                                                className={`w-[5px] h-[5px] rounded-full ${card.isReversed ? 'bg-rose-400' : 'bg-emerald-400'}`}
                                            />
                                        </button>
                                    ))}
                                </div>

                                <div className="flex-1 relative min-h-0">
                                    {isAiLoading && (
                                        <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/70 backdrop-blur-sm">
                                            <SakuraMagicCircle />
                                        </div>
                                    )}
                                    <div className={`absolute inset-0 overflow-y-auto custom-scrollbar pr-2 -mr-2 ${isAiLoading ? 'opacity-0' : 'opacity-100'}`}>
                                        {/*
                                         * 滚动叙事：每张牌一段，段间有竖线串起来。
                                         *
                                         * 为什么是"叙事"而不是"五块卡片"：
                                         * 这个牌阵的意义在于五张牌连起来讲一件事
                                         * （prompt 第 4 条也这么要求模型）。
                                         * 五张各自独立的卡片会读成五条互不相干的批注，
                                         * 一条线串下来才读得成一个故事。
                                         */}
                                        <div className="pt-4" data-reading>
                                            {chosen.map((card, i) => {
                                                const segment = readingSegments[i];
                                                const isLast = i === chosen.length - 1;
                                                const Icon = card.icon;
                                                const active = currentReading === i;

                                                return (
                                                    <div key={card.uuid} className="flex gap-3">
                                                        {/*
                                                         * 左侧轨道：缩略牌 + 竖线。
                                                         *
                                                         * 缩略牌是这张牌在本段里的"锚"，
                                                         * 让读者不用回头核对上面那张牌
                                                         * 是哪个位置 —— 位置名就在它右边。
                                                         */}
                                                        <div className="flex flex-col items-center shrink-0">
                                                            <button
                                                                onClick={() => setCurrentReading(i)}
                                                                aria-label={`Read ${card.name}`}
                                                                className={`w-[26px] h-[40px] rounded-[4px] bg-paper border flex items-center justify-center transition-all duration-300 focus-visible:outline-none ${
                                                                    active
                                                                        ? 'border-indigo-300 ring-2 ring-indigo-300/40'
                                                                        : 'border-hairline/80 hover:border-indigo-200'
                                                                }`}
                                                            >
                                                                <Icon
                                                                    size={13}
                                                                    strokeWidth={1.4}
                                                                    className={
                                                                        card.isReversed
                                                                            ? 'text-rose-400/70 -rotate-180'
                                                                            : 'text-indigo-400/70'
                                                                    }
                                                                />
                                                            </button>
                                                            {!isLast && <div className="w-px flex-1 bg-slate-100 mt-1.5" />}
                                                        </div>

                                                        <div className="flex-1 min-w-0 pb-4">
                                                            <div className={`text-micro uppercase tracking-[0.22em] font-bold mb-0.5 transition-colors duration-300 ${active ? 'text-indigo-500' : 'text-indigo-300'}`}>
                                                                {spread.positions[i]?.name ?? `Card ${i + 1}`}
                                                            </div>
                                                            <div className="flex items-baseline gap-2 mb-1">
                                                                <span className="font-serif text-[12.5px] text-slate-800">
                                                                    {card.name}
                                                                </span>
                                                                <span
                                                                    className={`text-[7.5px] uppercase tracking-[0.12em] ${card.isReversed ? 'text-rose-500' : 'text-emerald-600'}`}
                                                                >
                                                                    {card.isReversed ? 'Reversed' : 'Upright'}
                                                                </span>
                                                            </div>

                                                            {/* 缺段不硬填：模型少写一段时这里是"待解读"，而不是空一块 */}
                                                            {segment ? (
                                                                <p className="text-mini leading-[1.8] text-slate-600 font-light">
                                                                    <TextReveal stagger={0.02}>{segment}</TextReveal>
                                                                </p>
                                                            ) : (
                                                                <p className="text-mini leading-[1.8] text-slate-300 font-light">
                                                                    No reading for this position.
                                                                </p>
                                                            )}
                                                        </div>
                                                    </div>
                                                );
                                            })}

                                            {/*
                                             * 封印：整个流程的转折点。
                                             *
                                             * 只在五段都到齐之后出现 —— 还有段落没来时
                                             * 按下去，模型总结的是一份被截断的材料。
                                             */}
                                            {!isAiLoading && (
                                                <SealButton
                                                    hint="The five, held together"
                                                    loading={isWholeLoading}
                                                    onClick={requestWhole}
                                                />
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                );

                /*
                 * 手机：抽屉。桌面：右侧固定栏，保持原样。
                 *
                 * 两者的差异只有"从哪进来"：抽屉自下而上滑入并允许点遮罩关闭，
                 * 固定栏就在那儿。面板本身是同一个 React 元素，不复制两份。
                 *
                 * 为什么手机端可以做成模态：进入 reading 阶段时牌已经全部抽完，
                 * 牌阵也已经放大翻开了，用户接下来要做的事就是读牌义、换一张读、
                 * 或点 REVEAL PROPHECY —— 都在面板里面，没有"必须点到底下的牌"
                 * 这个动作。所以锁住背景是安全的，还顺带拿到了滚动锁与焦点陷阱。
                 */
                return vp.mobile ? (
                    <BottomSheet open onOpenChange={(open) => { if (!open) setShowAiModal(false); }}>
                        <BottomSheetContent aria-describedby={undefined}>
                            {ReadingPanel}
                        </BottomSheetContent>
                    </BottomSheet>
                ) : (
                    <div className="fixed z-30 right-0 top-0 bottom-0 w-[408px] p-6 flex flex-col justify-center">
                        {ReadingPanel}
                    </div>
                );
            })()}

            {/* ================= 弹窗 ================= */}
            {/*
             * API Key
             *
             * showClose={false}：原设计里这个弹窗没有右上角关闭按钮 ——
             * 关掉它的方式是点遮罩、按 ESC，或存完自动关。给一个 X 会改变
             * 版面，A 阶段不做视觉改动，所以保留原样，只补上行为。
             */}
            <Dialog open={showKeyModal} onOpenChange={(open) => { if (!open) closeKeyModal(); }}>
                <DialogContent showClose={false} className="max-w-sm p-7">
                    <div className="flex flex-col items-center text-center mb-6">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mb-4">
                            <KeyRound size={20} strokeWidth={1.5} />
                        </div>
                        <DialogTitle className="text-base">DEEPSEEK API</DialogTitle>
                        <DialogDescription className="mt-3">
                            Your own key, your own account — the reading is billed to you.
                            <br />
                            It is kept in this browser only.
                        </DialogDescription>
                    </div>

                    {savedKey && (
                        <div className="mb-4 flex items-center justify-between gap-2 bg-indigo-50/60 border border-indigo-100/60 rounded-xl px-3 py-2">
                            <span className="flex items-center gap-1.5 text-xs-plus text-indigo-600 font-medium">
                                <Check size={12} /> Saved {maskApiKey(savedKey)}
                            </span>
                            {/*
                             * 原来用 title="Remove the key"（原生提示）。改成
                             * aria-label：这里的动作是明确的"删除"，屏幕阅读器
                             * 需要的是一个名字，而不是一个悬停提示。
                             */}
                            <button
                                onClick={handleClearKey}
                                aria-label="Remove the saved key"
                                className="text-slate-400 hover:text-rose-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60 rounded"
                            >
                                <Trash2 size={13} />
                            </button>
                        </div>
                    )}

                    <input
                        type="password"
                        value={keyInput}
                        onChange={(e) => { setKeyInput(e.target.value); setKeyError(''); }}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleSaveKey(); }}
                        placeholder={savedKey ? 'Paste a new key to replace it' : 'sk-...'}
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="DeepSeek API key"
                        aria-invalid={Boolean(keyError)}
                        className="w-full bg-slate-50 border border-slate-100 focus:border-indigo-200 focus:bg-white rounded-xl px-4 py-3 text-xs text-slate-700 placeholder:text-slate-300 outline-none transition-all font-mono"
                    />
                    {keyError && (
                        <p role="alert" className="mt-2 text-xs-plus text-rose-500">{keyError}</p>
                    )}

                    <button onClick={handleSaveKey} className="w-full mt-4 py-3 rounded-xl bg-slate-800 text-white text-xs-plus tracking-[0.2em] font-bold hover:bg-indigo-600 transition-all active:scale-[0.98]">
                        SAVE
                    </button>

                    <p className="mt-4 text-center text-tiny text-slate-300 leading-relaxed">
                        No key yet? Get one at platform.deepseek.com
                    </p>
                </DialogContent>
            </Dialog>
        </div>

        {/*
         * 整体解读 · 全屏层
         *
         * 挂在主容器外面，和 Toaster 同级。
         *
         * 放进去是不行的：主容器带 isolation:isolate，那会造出一个新的
         * 层叠上下文，里面有 z-[60] 也压不住主容器之外的任何东西 ——
         * 而这一层要盖住的恰恰是主容器里的牌阵与面板。
         */}
        <WholeReading
            open={showWhole}
            onClose={() => setShowWhole(false)}
            text={wholeReading}
            cards={chosen}
            loading={isWholeLoading}
        />

        {/*
         * 通知容器。挂在主容器外面：主容器是 overflow-hidden 的且自带 isolation，
         * toast 只有挂在它外面才不会被裁掉，也不必跟它的层叠上下文纠缠。
         */}
        <Toaster />
        </>
    );
}
