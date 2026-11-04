import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
    Sparkles, Loader2, Minimize2, Info, Eye, KeyRound, Trash2, Check, Shuffle, Layers
} from 'lucide-react';
import { SPREADS, DECKS } from './constants';
import { CardInstance, Spread } from './types';
import {
    getTarotReading, hasApiKey, saveApiKey, clearApiKey, getStoredApiKey, maskApiKey
} from './services/deepseekService';
import { CardStage, EntryRect, Phase } from './components/stage/CardStage';
import { DriftWall } from './components/stage/DriftWall';
import { Vp } from './components/stage/layouts';

/**
 * 把解读文本拆成句子，用于逐句渐显。
 *
 * 句末符号中英都要认：界面换成英文之后，DeepSeek 回的是 "… . " 而不是 "。"，
 * 只按中文标点切的话，一整段会被当成一句，一次性糊上来。
 */
const splitReading = (text: string): string[] => {
    if (!text) return [];
    return text
        .split(/\n+/)
        .flatMap((paragraph) => paragraph.match(/[^。！？!?；;.]+[。！？!?；;.]?/g) ?? [paragraph])
        .map((s) => s.trim())
        .filter(Boolean);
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
    const [hoverId, setHoverId] = useState<string | null>(null);
    const [entryRects, setEntryRects] = useState<Record<string, EntryRect> | null>(null);
    const [revealedCards, setRevealedCards] = useState<boolean[]>([]);
    const [currentReading, setCurrentReading] = useState<number | null>(null);

    /* ---------------- 输入与解读 ---------------- */
    const [userQuestion, setUserQuestion] = useState('');
    const [aiReading, setAiReading] = useState('');
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);

    /* ---------------- API Key ---------------- */
    const [showKeyModal, setShowKeyModal] = useState(false);
    const [keyInput, setKeyInput] = useState('');
    const [keyError, setKeyError] = useState('');
    const [savedKey, setSavedKey] = useState('');
    const [pendingReading, setPendingReading] = useState(false);

    /* ---------------- 其它 ---------------- */
    const [useFullDeck, setUseFullDeck] = useState(false);
    const [showDeckInfo, setShowDeckInfo] = useState(false);
    const [vp, setVp] = useState<Vp>({ w: 1280, h: 800, mobile: false });

    const timerRef = useRef<number | null>(null);
    const questionRef = useRef<HTMLTextAreaElement | null>(null);
    const readingSentences = useMemo(() => splitReading(aiReading), [aiReading]);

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
     * 提问框跟着字长自己长高。
     *
     * 先用 auto 把高度归零再读 scrollHeight —— 不这么做，textarea 只会保留
     * 上一次撑开的高度，删字时不会缩回去。
     * 上限 120px（约五行）：再多就让框自己滚，否则一块纸会长满半个屏。
     */
    useEffect(() => {
        const el = questionRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
    }, [userQuestion, phase]);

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
        setRevealedCards([]);
        setCurrentReading(null);
        setAiReading('');
        setShowAiModal(false);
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
        setRevealedCards(new Array(spread.cardCount).fill(false));
        setCurrentReading(null);
        setHoverId(null);
        setPhase('pick');
    };

    const handleStageClick = (card: CardInstance) => {
        if (phase === 'reading') {
            const idx = chosen.findIndex((c) => c.uuid === card.uuid);
            if (idx < 0) return;
            setRevealedCards((prev) => {
                if (prev[idx]) return prev;
                const next = [...prev];
                next[idx] = true;
                return next;
            });
            setCurrentReading(idx);
            return;
        }

        if (phase !== 'pick') return;
        if (chosen.length >= spread.cardCount) return;
        if (chosen.some((c) => c.uuid === card.uuid)) return;

        const next = [...chosen, card];
        setChosen(next);
        // 抽走后原来的悬停卡片已经换人，清掉高亮避免留下抬起的一张
        setHoverId(null);
        if (next.length === spread.cardCount) {
            if (timerRef.current) window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => setPhase('reading'), 900);
        }
    };

    const resetGame = () => {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setPhase('river');
        setDeck([]);
        setReserved([]);
        setChosen([]);
        setRevealedCards([]);
        setCurrentReading(null);
        setAiReading('');
        setShowAiModal(false);
        setHoverId(null);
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

    const requestReading = async () => {
        if (isAiLoading) return;
        setIsAiLoading(true);
        setShowAiModal(true);
        try {
            const text = await getTarotReading(userQuestion, spread, chosen);
            setAiReading(text);
        } catch (e) {
            console.error(e);
            setAiReading('The connection dropped. Try again.');
        } finally {
            setIsAiLoading(false);
        }
    };

    const handleActionClick = () => {
        if (aiReading) { setShowAiModal(true); return; }
        if (isAiLoading) return;
        if (!hasApiKey()) { openKeyModal(true); return; }
        requestReading();
    };

    /* ---------------- 布局辅助 ---------------- */

    const stageShiftX = phase === 'reading' && !vp.mobile ? -168 : 0;
    const stageShiftY = phase === 'reading' && vp.mobile ? -140 : 0;
    const activeReading = currentReading !== null ? chosen[currentReading] : null;

    return (
        <div className="relative min-h-screen bg-[#f3f4f8] text-slate-800 font-sans overflow-hidden">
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
                                'radial-gradient(120% 92% at 50% 42%, #e8ecf7 0%, #dbe0ee 62%, #cfd6e6 100%)',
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
                    <div className="absolute inset-x-0 top-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-b from-[#e8ecf7] to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-t from-[#e8ecf7] to-transparent" />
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
                    hoverId={hoverId}
                    onPick={handleStageClick}
                    onHover={setHoverId}
                    entryRects={entryRects}
                    shiftX={stageShiftX}
                    shiftY={stageShiftY}
                />
            )}

            {/* 顶栏 */}
            <header className="fixed top-0 inset-x-0 z-40 px-4 md:px-6 py-5 flex items-center justify-between">
                <div className="w-9" aria-hidden="true" />
                <button onClick={resetGame} className="flex flex-col items-center group">
                    <h1 className="text-base md:text-lg font-serif text-slate-700 tracking-[0.34em] font-light">ORACLE</h1>
                    <div className="w-0 group-hover:w-full h-[1px] bg-indigo-300 mt-1.5 transition-all duration-500" />
                </button>
                <button
                    onClick={() => openKeyModal(false)}
                    title={savedKey ? `DeepSeek key set (${maskApiKey(savedKey)})` : 'Set your DeepSeek API key'}
                    className={`w-9 h-9 flex items-center justify-center rounded-full border transition-all duration-300 backdrop-blur-sm ${savedKey ? 'text-indigo-500 bg-indigo-50/70 border-indigo-100 hover:bg-indigo-100/70' : 'text-slate-400 bg-white/60 border-white hover:text-indigo-500 hover:bg-white'}`}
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
                        <p className="relative text-[9px] tracking-[0.45em] md:tracking-[0.55em] text-slate-400 uppercase mb-4">Tarot Oracle</p>
                        <h2
                            className="relative font-serif text-[22px] md:text-[30px] text-slate-800 tracking-[0.14em] md:tracking-[0.18em] font-light"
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
                            <textarea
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
                                className="custom-scrollbar block w-full resize-none overflow-y-auto border-none bg-transparent font-serif text-[14px] leading-6 tracking-wide text-slate-700 outline-none placeholder:text-slate-400 focus:outline-none focus:ring-0"
                                style={{ height: 24 }}
                            />

                            <div className="mt-2.5 flex items-center justify-between">
                                <div className="flex items-center gap-0.5">
                                    <button
                                        onClick={() => setUseFullDeck((v) => !v)}
                                        className="flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[10.5px] tracking-wide text-slate-500 transition-colors hover:bg-indigo-50/70 hover:text-indigo-600"
                                    >
                                        <Layers size={12} strokeWidth={1.6} />
                                        {useFullDeck ? 'Full deck · 78 cards' : 'Major Arcana · 22 cards'}
                                    </button>
                                    <button
                                        onClick={() => setShowDeckInfo(true)}
                                        title="About the decks"
                                        className="rounded-full p-1.5 text-slate-300 transition-colors hover:bg-indigo-50/70 hover:text-indigo-500"
                                    >
                                        <Info size={11} />
                                    </button>
                                </div>

                                {/*
                                 * 按钮一直能点（有人就想不写问题直接抽），
                                 * 只是没写字时压淡一档 —— 写完字它会沉下去，
                                 * 那一瞬间就是"可以开始了"的提示。
                                 */}
                                <button
                                    onClick={startShuffle}
                                    title="Begin the shuffle"
                                    aria-label="Begin the shuffle"
                                    className={`group flex h-9 w-9 items-center justify-center rounded-full text-white transition-all duration-500 active:scale-95 ${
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
                    <p className="text-[10px] tracking-[0.45em] text-slate-400 uppercase animate-pulse">Shuffling</p>
                </div>
            )}

            {/* ================= 阶段三 UI：选牌阵 ================= */}
            {phase === 'spread' && (
                <>
                    <div className="fixed top-24 inset-x-0 z-30 text-center pointer-events-none px-6">
                        <h2 className="font-serif text-lg md:text-xl text-slate-700 tracking-[0.26em]">Choose a spread</h2>
                        <p className="mt-2 text-[10px] text-slate-400 tracking-[0.18em]">Switch the spread and the cards rearrange</p>
                    </div>

                    <div className="fixed inset-x-0 bottom-0 z-30 pb-7 pt-20 bg-gradient-to-t from-[#f3f4f8] via-[#f3f4f8]/92 to-transparent">
                        <div className="flex flex-col items-center gap-5 px-4">
                            <div className="flex flex-wrap justify-center gap-2">
                                {SPREADS.map((s) => {
                                    const active = s.id === spread.id;
                                    const Icon = s.icon;
                                    return (
                                        <button
                                            key={s.id}
                                            onClick={() => changeSpread(s)}
                                            className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-[11px] border transition-all duration-300 active:scale-95 ${
                                                active
                                                    ? 'bg-white border-indigo-200 text-indigo-700 shadow-[0_10px_26px_-12px_rgba(99,102,241,0.5)]'
                                                    : 'bg-white/55 border-white text-slate-500 hover:bg-white hover:text-slate-700'
                                            }`}
                                        >
                                            <Icon size={14} strokeWidth={1.6} className={active ? 'text-indigo-500' : 'text-slate-400'} />
                                            <span className="tracking-wide">{s.name}</span>
                                            <span className={`text-[9px] ${active ? 'text-indigo-400' : 'text-slate-400'}`}>{s.cardCount}</span>
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                onClick={startPicking}
                                className="px-11 py-3.5 rounded-full bg-slate-800 text-white text-[11px] tracking-[0.32em] hover:bg-indigo-600 transition-all duration-500 active:scale-95 shadow-[0_16px_40px_-16px_rgba(30,41,59,0.6)]"
                            >
                                CONFIRM SPREAD
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* ================= 阶段四 UI：展开选牌 ================= */}
            {phase === 'pick' && (
                <>
                    <div className="fixed top-24 inset-x-0 z-30 text-center pointer-events-none px-6">
                        <h2 className="font-serif text-lg md:text-xl text-slate-700 tracking-[0.26em]">
                            Draw {spread.cardCount} {spread.cardCount === 1 ? 'card' : 'cards'}
                        </h2>
                        <p className="mt-2 text-[10px] text-slate-400 tracking-[0.18em]">
                            Picked {chosen.length} / {spread.cardCount}
                        </p>
                    </div>

                    <div className="fixed inset-x-0 bottom-0 z-30 pb-8 pt-16 bg-gradient-to-t from-[#f3f4f8] via-[#f3f4f8]/90 to-transparent pointer-events-none">
                        <div className="flex items-center justify-center gap-2.5">
                            {Array.from({ length: spread.cardCount }).map((_, i) => (
                                <div
                                    key={i}
                                    className={`w-2 h-2 rounded-full transition-all duration-500 ${i < chosen.length ? 'bg-indigo-500 scale-125' : 'bg-slate-300/70'}`}
                                />
                            ))}
                        </div>
                    </div>
                </>
            )}

            {/* ================= 阶段五 UI：解读 ================= */}
            {phase === 'reading' && (
                <div className={`fixed z-30 ${vp.mobile ? 'inset-x-0 bottom-0 px-3 pb-3' : 'right-0 top-0 bottom-0 w-[408px] p-6 flex flex-col justify-center'}`}>
                    <div className={`bg-white/95 backdrop-blur-xl border border-white rounded-3xl shadow-[0_24px_70px_-30px_rgba(15,23,42,0.3)] flex flex-col ${vp.mobile ? 'max-h-[46vh] p-5' : 'h-[600px] p-7'}`}>
                        {vp.mobile && <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-3" />}

                        {!showAiModal ? (
                            <div className="flex-1 flex flex-col min-h-0">
                                <div className="text-center pb-4 border-b border-slate-100">
                                    <h3 className="font-serif text-base md:text-lg text-slate-800 tracking-wide font-medium">INSIGHT</h3>
                                    <p className="text-[9px] text-slate-400 mt-1 uppercase tracking-[0.2em]">Mystic Interpretation</p>
                                </div>

                                <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
                                    <div className="min-h-full flex flex-col justify-center py-4">
                                        {activeReading ? (
                                            <div className="animate-fade-in flex flex-col items-center text-center">
                                                <div className="text-[10px] text-indigo-400 uppercase tracking-[0.3em] font-bold mb-3">
                                                    {spread.positions[currentReading!]?.name}
                                                </div>
                                                <h2 className="text-xl md:text-2xl font-serif text-slate-800 font-medium mb-2">
                                                    {activeReading.name}
                                                </h2>
                                                <div className={`px-3 py-1 rounded-full text-[9px] uppercase tracking-widest font-medium mb-5 ${activeReading.isReversed ? 'bg-rose-50 text-rose-500' : 'bg-emerald-50 text-emerald-600'}`}>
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
                                                <p className="text-[11px] tracking-wide">Tap a card to read it</p>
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
                                    <span className="text-[10px] tracking-[0.22em] font-bold">
                                        {isAiLoading ? 'CONNECTING...' : aiReading ? 'READ AGAIN' : 'REVEAL PROPHECY'}
                                    </span>
                                </button>
                            </div>
                        ) : (
                            <div className="flex-1 flex flex-col min-h-0 animate-fade-in">
                                <div className="flex justify-between items-center pb-4 border-b border-slate-100">
                                    <span className="text-[10px] font-serif text-indigo-600 tracking-[0.2em] uppercase font-bold">The Prophecy</span>
                                    <button onClick={() => setShowAiModal(false)} className="text-slate-400 hover:text-slate-800 transition-colors">
                                        <Minimize2 size={17} />
                                    </button>
                                </div>
                                <div className="flex-1 relative min-h-0">
                                    {isAiLoading && (
                                        <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/70 backdrop-blur-sm">
                                            <SakuraMagicCircle />
                                        </div>
                                    )}
                                    <div className={`absolute inset-0 overflow-y-auto custom-scrollbar pr-2 -mr-2 ${isAiLoading ? 'opacity-0' : 'opacity-100'}`}>
                                        <div className="space-y-2 pt-4" data-reading>
                                            {readingSentences.map((sentence, i) => (
                                                <p
                                                    key={i}
                                                    className="text-xs md:text-sm text-slate-600 leading-7 font-serif font-light opacity-0 animate-fade-in-up"
                                                    style={{ animationDelay: `${i * 0.12}s`, animationFillMode: 'forwards' }}
                                                >
                                                    {sentence}
                                                </p>
                                            ))}
                                            <div className="pt-6 flex justify-center"><Sparkles className="text-indigo-200" size={16} /></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ================= 弹窗 ================= */}
            {showDeckInfo && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-white/20 backdrop-blur-sm p-6" onClick={() => setShowDeckInfo(false)}>
                    <div className="bg-white/90 backdrop-blur-xl rounded-2xl p-6 shadow-2xl border border-white max-w-xs animate-fade-in text-center">
                        <h3 className="text-sm font-serif text-slate-800 mb-4 tracking-widest">DECK INFO</h3>
                        <div className="space-y-4 text-xs text-slate-600 leading-relaxed text-left">
                            <p><strong className="text-indigo-600">Major Arcana (22)</strong> — the large themes and archetypes of a life. Best for the wider direction.</p>
                            <p><strong className="text-indigo-600">Full deck (78)</strong> — adds the 56 minor cards (Wands, Cups, Swords, Pentacles) for the everyday and the emotional.</p>
                        </div>
                    </div>
                </div>
            )}

            {showKeyModal && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/10 backdrop-blur-md p-6" onClick={closeKeyModal}>
                    <div className="w-full max-w-sm bg-white/95 backdrop-blur-xl rounded-2xl p-7 shadow-2xl border border-white animate-fade-in" onClick={(e) => e.stopPropagation()}>
                        <div className="flex flex-col items-center text-center mb-6">
                            <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mb-4">
                                <KeyRound size={20} strokeWidth={1.5} />
                            </div>
                            <h3 className="font-serif text-base text-slate-800 tracking-[0.2em]">DEEPSEEK API</h3>
                            <p className="mt-3 text-xs text-slate-400 leading-relaxed font-light">
                                Your own key, your own account — the reading is billed to you.
                                <br />
                                It is kept in this browser only.
                            </p>
                        </div>

                        {savedKey && (
                            <div className="mb-4 flex items-center justify-between gap-2 bg-indigo-50/60 border border-indigo-100/60 rounded-xl px-3 py-2">
                                <span className="flex items-center gap-1.5 text-[11px] text-indigo-600 font-medium">
                                    <Check size={12} /> Saved {maskApiKey(savedKey)}
                                </span>
                                <button onClick={handleClearKey} title="Remove the key" className="text-slate-400 hover:text-rose-500 transition-colors">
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
                            className="w-full bg-slate-50 border border-slate-100 focus:border-indigo-200 focus:bg-white rounded-xl px-4 py-3 text-xs text-slate-700 placeholder:text-slate-300 outline-none transition-all font-mono"
                        />
                        {keyError && <p className="mt-2 text-[11px] text-rose-500">{keyError}</p>}

                        <button onClick={handleSaveKey} className="w-full mt-4 py-3 rounded-xl bg-slate-800 text-white text-[11px] tracking-[0.2em] font-bold hover:bg-indigo-600 transition-all active:scale-[0.98]">
                            SAVE
                        </button>

                        <p className="mt-4 text-center text-[10px] text-slate-300 leading-relaxed">
                            No key yet? Get one at platform.deepseek.com
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}
