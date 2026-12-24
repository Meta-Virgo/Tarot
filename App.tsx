import { trackCompletion } from './businessEvent';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import {
    Eye,
    KeyRound,
    Trash2,
    Check,
    SendHorizontal,
    Layers,
    ArrowLeft,
    Clock,
    ExternalLink,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    ChevronUp,
    RotateCcw,
    SlidersHorizontal,
    Sparkles,
} from 'lucide-react';
import { SPREADS, DECKS } from './constants';
import type { CardInstance, Spread } from './types';
import {
    getPerCardReading,
    getWholeReading,
    splitSegments,
    hasAvailableGateway,
    getProxyEndpoint,
    getDefaultModel,
    DEFAULT_DIRECT_ENDPOINT,
    MAX_QUESTION_LENGTH,
    isValidApiKeyFormat,
    validateEndpointUrl,
    saveApiKey,
    clearApiKey,
    getStoredApiKey,
    getStoredEndpoint,
    saveEndpoint,
    clearEndpoint,
    getStoredModel,
    saveModel,
    clearModel,
    maskApiKey,
    READING_ERROR_HINT,
    toReadingError,
    humanizeErrorDetail,
    type ReadingErrorCode,
} from './services/deepseekService';
import { CardStage, type EntryRect, type Phase } from './components/stage/CardStage';
import { DriftWall } from './components/stage/DriftWall';
import type { Vp } from './components/stage/layouts';
import { AutoHeightTextarea } from '@/components/ui/auto-height-textarea';
import { Toaster, notify } from '@/components/ui/toast';
import { TextShimmer } from '@/components/ui/text-effect';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    BottomSheet,
    BottomSheetContent,
    BottomSheetTitle,
} from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { SealButton } from '@/components/reading/SealButton';
import { StarwheelBackdrop } from '@/components/reading/StarwheelBackdrop';
import { WholeReading } from '@/components/reading/WholeReading';
import { withViewTransition } from '@/lib/view-transition';
import { spreadStats, statsLine, localSynthesisNote } from '@/lib/spread-stats';
import { shuffleArray } from '@/lib/shuffle';
import {
    loadHistory,
    createHistoryEntry,
    appendHistory,
    updateHistoryEntry,
    removeHistoryEntry,
    clearHistory,
    type ReadingHistoryEntry,
} from '@/lib/history';

/**
 * 逐张解读段落对齐牌阵位置：
 * 段数 ≥ 牌数时多出部分并入最后一段；段数 < 牌数时缺失位置留空，防止错位。
 */
const alignSegments = (text: string, count: number): string[] => {
    const raw = splitSegments(text);
    const out: string[] = [];

    for (let i = 0; i < count; i++) {
        if (i < count - 1) {
            out.push(raw[i] ?? '');
        } else {
            out.push(raw.slice(i).join(' '));
        }
    }

    return out;
};

const PRESET_QUESTIONS = [
    'What should I focus on now?',
    'Where is this bond heading?',
    'What am I not seeing?',
];

export default function TarotApp() {
    /* ---------------- 流程状态 ---------------- */
    const [phase, setPhase] = useState<Phase>('river');
    const [spread, setSpread] = useState<Spread>(SPREADS[1]);
    const [deck, setDeck] = useState<CardInstance[]>([]);
    const [reserved, setReserved] = useState<string[]>([]);
    const [chosen, setChosen] = useState<CardInstance[]>([]);
    const [entryRects, setEntryRects] = useState<Record<string, EntryRect> | null>(null);
    const [currentReading, setCurrentReading] = useState<number | null>(null);
    /** 移动端 reading 阶段底部抽屉显式受控状态，避免锁死舞台与顶栏 */
    const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

    /* ---------------- 输入与解读 ---------------- */
    const [userQuestion, setUserQuestion] = useState('');
    const [questionFocused, setQuestionFocused] = useState(false);
    const [aiReading, setAiReading] = useState('');
    const [aiError, setAiError] = useState<ReadingErrorCode | null>(null);
    const [isAiLoading, setIsAiLoading] = useState(false);
    const [showAiModal, setShowAiModal] = useState(false);

    const [wholeReading, setWholeReading] = useState('');
    const [wholeError, setWholeError] = useState<ReadingErrorCode | null>(null);
    const [isWholeLoading, setIsWholeLoading] = useState(false);
    const [showWhole, setShowWhole] = useState(false);
    const [loadingStage, setLoadingStage] = useState<'idle' | 'cards' | 'whole'>('idle');

    /* ---------------- API 设置（BYOK + 自定义端点/模型） ---------------- */
    const [showKeyModal, setShowKeyModal] = useState(false);
    const [keyInput, setKeyInput] = useState('');
    const [endpointInput, setEndpointInput] = useState('');
    const [modelInput, setModelInput] = useState('');
    const [showAdvancedApi, setShowAdvancedApi] = useState(false);
    const [keyError, setKeyError] = useState('');
    const [savedKey, setSavedKey] = useState('');
    const [savedEndpoint, setSavedEndpoint] = useState('');
    const [savedModel, setSavedModel] = useState('');
    const [pendingReading, setPendingReading] = useState(false);

    /* ---------------- 占卜历史 ---------------- */
    const [history, setHistory] = useState<ReadingHistoryEntry[]>([]);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
    const activeHistoryIdRef = useRef<string | null>(null);

    /* ---------------- 其它 ---------------- */
    const [useFullDeck, setUseFullDeck] = useState(false);
    const [vp, setVp] = useState<Vp>({ w: 1280, h: 800, mobile: false });
    const [spreadHoverId, setSpreadHoverId] = useState<string | null>(null);

    const timerRef = useRef<number | null>(null);
    const readingAbortRef = useRef<AbortController | null>(null);
    const questionRef = useRef<HTMLTextAreaElement | null>(null);
    const topBarRef = useRef<HTMLElement | null>(null);
    const [topBarBottom, setTopBarBottom] = useState<number | undefined>(undefined);

    const proxyEndpoint = useMemo(() => getProxyEndpoint(), []);
    const defaultModel = useMemo(() => getDefaultModel(), []);

    const readingSegments = useMemo(
        () => alignSegments(aiReading, spread.cardCount),
        [aiReading, spread.cardCount]
    );

    const abortActiveReading = useCallback(() => {
        if (readingAbortRef.current) {
            readingAbortRef.current.abort();
            readingAbortRef.current = null;
        }
        setIsAiLoading(false);
        setIsWholeLoading(false);
        setLoadingStage('idle');
    }, []);

    useEffect(() => {
        if (phase !== 'pick') return;
        const el = topBarRef.current;
        if (!el) return;
        const measure = () => setTopBarBottom(el.getBoundingClientRect().bottom);
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [phase, spread.cardCount]);

    useEffect(() => {
        setSavedKey(getStoredApiKey());
        setSavedEndpoint(getStoredEndpoint());
        setSavedModel(getStoredModel());
        setHistory(loadHistory());

        let resizeRaf: number | null = null;
        const applyVp = () => {
            resizeRaf = null;
            const w = window.innerWidth;
            const h = window.innerHeight;
            const mobile = w < 768;
            setVp((prev) =>
                prev.w === w && prev.h === h && prev.mobile === mobile
                    ? prev
                    : { w, h, mobile }
            );
        };
        const onResize = () => {
            if (resizeRaf !== null) return;
            resizeRaf = window.requestAnimationFrame(applyVp);
        };

        applyVp();
        window.addEventListener('resize', onResize, { passive: true });
        return () => {
            window.removeEventListener('resize', onResize);
            if (resizeRaf !== null) window.cancelAnimationFrame(resizeRaf);
            if (timerRef.current) window.clearTimeout(timerRef.current);
            if (readingAbortRef.current) {
                readingAbortRef.current.abort();
                readingAbortRef.current = null;
            }
        };
    }, []);

    /* ---------------- 流程动作 ---------------- */

    /** 卡带 → 洗牌：拍下当前可见牌坐标 + Fisher-Yates 均匀洗牌 */
    const startShuffle = useCallback(() => {
        abortActiveReading();

        const rects: Record<string, EntryRect> = {};
        const nearest: Record<string, number> = {};
        const cx = vp.w / 2;
        const cy = vp.h / 2;

        document.querySelectorAll<HTMLElement>('[data-river-id]').forEach((el) => {
            const r = el.getBoundingClientRect();
            if (r.right < -80 || r.left > vp.w + 80 || r.bottom < -80 || r.top > vp.h + 80) return;
            const id = el.dataset.riverId;
            if (!id || !el.offsetWidth || !el.offsetHeight) return;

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
        const shuffled: CardInstance[] = shuffleArray(source).map((c) => ({
            ...c,
            isReversed: Math.random() < 0.32,
            uuid: `${c.id}-${Math.random().toString(36).slice(2, 9)}`,
        }));

        setDeck(shuffled);
        setReserved(shuffled.slice(0, spread.cardCount).map((c) => c.uuid));
        setEntryRects(rects);
        setChosen([]);
        setCurrentReading(null);
        setMobileSheetOpen(false);
        setAiReading('');
        setAiError(null);
        setShowAiModal(false);
        setWholeReading('');
        setWholeError(null);
        setShowWhole(false);
        activeHistoryIdRef.current = null;
        setPhase('shuffle');

        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setPhase('spread'), 1200);
    }, [useFullDeck, spread.cardCount, vp.w, vp.h, abortActiveReading]);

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
            setShowAiModal(false);
            if (vp.mobile) {
                setMobileSheetOpen(true);
            }
            return;
        }

        if (phase !== 'pick') return;
        if (chosen.length >= spread.cardCount) return;
        if (chosen.some((c) => c.uuid === card.uuid)) return;

        const next = [...chosen, card];
        setChosen(next);

        if (next.length === spread.cardCount) {
            if (timerRef.current) window.clearTimeout(timerRef.current);
            timerRef.current = window.setTimeout(() => {
                const entry = createHistoryEntry(userQuestion, spread, next);
                activeHistoryIdRef.current = entry.id;
                setHistory(appendHistory(entry));
                trackCompletion();
                withViewTransition(() => {
                    setCurrentReading(0);
                    setMobileSheetOpen(true);
                    setPhase('reading');
                });
            }, 900);
        }
    };

    const resetGame = useCallback(() => {
        abortActiveReading();
        if (timerRef.current) window.clearTimeout(timerRef.current);
        setPhase('river');
        setDeck([]);
        setReserved([]);
        setChosen([]);
        setCurrentReading(null);
        setMobileSheetOpen(false);
        setAiReading('');
        setAiError(null);
        setShowAiModal(false);
        setWholeReading('');
        setWholeError(null);
        setShowWhole(false);
        activeHistoryIdRef.current = null;
        setEntryRects(null);
    }, [abortActiveReading]);

    const handleBack = () => {
        abortActiveReading();
        if (timerRef.current) window.clearTimeout(timerRef.current);
        if (phase === 'pick') {
            setChosen([]);
            setCurrentReading(null);
            setPhase('spread');
            return;
        }
        if (phase === 'spread') {
            resetGame();
        }
    };

    /* ---------------- Key 与网关设置 ---------------- */

    const openKeyModal = (continueReading = false) => {
        const currentKey = getStoredApiKey();
        const currentEndpoint = getStoredEndpoint();
        const currentModel = getStoredModel();
        setPendingReading(continueReading);
        setKeyInput('');
        setEndpointInput(currentEndpoint);
        setModelInput(currentModel);
        setShowAdvancedApi(Boolean(currentEndpoint || currentModel));
        setKeyError('');
        setSavedKey(currentKey);
        setSavedEndpoint(currentEndpoint);
        setSavedModel(currentModel);
        setShowKeyModal(true);
    };

    const closeKeyModal = () => {
        setShowKeyModal(false);
        setPendingReading(false);
        setKeyError('');
        setKeyInput('');
    };

    const handleSaveKey = () => {
        const rawKey = keyInput.trim();
        const endpointCheck = validateEndpointUrl(endpointInput);
        if (!endpointCheck.ok) {
            setKeyError(endpointCheck.reason);
            return;
        }

        if (rawKey && !isValidApiKeyFormat(rawKey)) {
            setKeyError('Key must be at least 8 printable characters without spaces');
            return;
        }

        if (!rawKey && !savedKey && pendingReading && !proxyEndpoint) {
            setKeyError('Paste your API key first');
            return;
        }

        if (rawKey) {
            saveApiKey(rawKey);
        }
        saveEndpoint(endpointCheck.value);
        saveModel(modelInput.trim());

        const nextKey = getStoredApiKey();
        const nextEndpoint = getStoredEndpoint();
        const nextModel = getStoredModel();
        setSavedKey(nextKey);
        setSavedEndpoint(nextEndpoint);
        setSavedModel(nextModel);
        setKeyInput('');
        setKeyError('');
        setShowKeyModal(false);

        if (pendingReading) {
            setPendingReading(false);
            if (aiReading && !wholeReading) {
                void requestWholeOnly(aiReading);
            } else {
                void requestFullProphecy();
            }
        }
    };

    const handleClearKey = () => {
        clearApiKey();
        setSavedKey('');
        setKeyInput('');
        setKeyError('');
    };

    const handleResetAdvanced = () => {
        clearEndpoint();
        clearModel();
        setSavedEndpoint('');
        setSavedModel('');
        setEndpointInput('');
        setModelInput('');
        setKeyError('');
    };

    /* ---------------- AI 流式解读（两阶段渐进解锁 + 取消防串台） ---------------- */

    const reportReadingError = (e: unknown, retry: () => void) => {
        const err = toReadingError(e);
        if (err.code === 'ABORTED') return;
        setAiError(err.code);

        const hint = READING_ERROR_HINT[err.code];
        notify.error(hint.message, {
            description: humanizeErrorDetail(err.detail),
            action: hint.action
                ? {
                      label: hint.action.label,
                      onClick: () =>
                          hint.action!.kind === 'key' ? openKeyModal(true) : retry(),
                  }
                : undefined,
        });
    };

    /** 单独重试第 2 阶段终章总结（不丢弃已生成的逐张解读） */
    const requestWholeOnly = async (perCardSource?: string) => {
        const sourceNotes = perCardSource ?? aiReading;
        if (!sourceNotes.trim()) {
            await requestFullProphecy();
            return;
        }

        abortActiveReading();
        const controller = new AbortController();
        readingAbortRef.current = controller;
        const historyId = activeHistoryIdRef.current;

        setShowWhole(true);
        setWholeError(null);
        setWholeReading('');
        setIsWholeLoading(true);
        setLoadingStage('whole');

        try {
            const wholeText = await getWholeReading(
                userQuestion,
                spread,
                chosen,
                sourceNotes,
                {
                    signal: controller.signal,
                    onChunk: (partial) => {
                        if (!controller.signal.aborted) {
                            setWholeReading(partial);
                        }
                    },
                }
            );
            if (controller.signal.aborted) return;

            setWholeReading(wholeText);
            if (historyId) {
                setHistory(updateHistoryEntry(historyId, { wholeReading: wholeText }));
            }
        } catch (e) {
            const err = toReadingError(e);
            if (err.code === 'ABORTED') return;
            setWholeReading('');
            setWholeError(err.code);
            reportReadingError(err, () => {
                void requestWholeOnly(sourceNotes);
            });
        } finally {
            if (readingAbortRef.current === controller) {
                readingAbortRef.current = null;
            }
            setIsWholeLoading(false);
            setLoadingStage('idle');
        }
    };

    /**
     * 一键全屏神谕推演（SSE 流式 + 渐进解锁）：
     * - 第 1 阶段首个 chunk 到达即解锁逐张阅读界面，不再干等 15~45s；
     * - 第 1 阶段完成后立即保存并在后台流式生成第 2 阶段终章总结；
     * - 若第 2 阶段失败，保留第 1 阶段成果与阅读视图，并在终章页提供独立重试入口。
     */
    const requestFullProphecy = async () => {
        if (isAiLoading || isWholeLoading) {
            setShowWhole(true);
            return;
        }

        if (wholeReading && aiReading) {
            setShowWhole(true);
            return;
        }

        if (aiReading && !wholeReading) {
            await requestWholeOnly(aiReading);
            return;
        }

        abortActiveReading();
        const controller = new AbortController();
        readingAbortRef.current = controller;
        const historyId = activeHistoryIdRef.current;

        setShowWhole(true);
        setAiError(null);
        setWholeError(null);
        setAiReading('');
        setWholeReading('');
        setIsAiLoading(true);
        setLoadingStage('cards');

        let completedPerCard = '';

        try {
            completedPerCard = await getPerCardReading(userQuestion, spread, chosen, {
                signal: controller.signal,
                onChunk: (partial) => {
                    if (!controller.signal.aborted) {
                        setAiReading(partial);
                    }
                },
            });

            if (controller.signal.aborted) return;

            setAiReading(completedPerCard);
            setIsAiLoading(false);
            if (historyId) {
                setHistory(updateHistoryEntry(historyId, { aiReading: completedPerCard }));
            }
        } catch (e) {
            const err = toReadingError(e);
            if (readingAbortRef.current === controller) {
                readingAbortRef.current = null;
            }
            setIsAiLoading(false);
            setLoadingStage('idle');

            if (err.code === 'ABORTED') return;

            setAiReading('');
            setShowWhole(false);

            if (err.code === 'PROXY_UNAVAILABLE' || err.code === 'API_KEY_MISSING') {
                setAiError(err.code);
                notify.info(READING_ERROR_HINT[err.code].message);
                openKeyModal(true);
                return;
            }

            reportReadingError(err, () => {
                void requestFullProphecy();
            });
            return;
        }

        // 第 2 阶段：后台流式生成整体总结，失败不丢弃第 1 阶段逐张解读
        setLoadingStage('whole');
        setIsWholeLoading(true);

        try {
            const wholeText = await getWholeReading(
                userQuestion,
                spread,
                chosen,
                completedPerCard,
                {
                    signal: controller.signal,
                    onChunk: (partial) => {
                        if (!controller.signal.aborted) {
                            setWholeReading(partial);
                        }
                    },
                }
            );

            if (controller.signal.aborted) return;

            setWholeReading(wholeText);
            if (historyId) {
                setHistory(updateHistoryEntry(historyId, { wholeReading: wholeText }));
            }
        } catch (e) {
            const err = toReadingError(e);
            if (err.code === 'ABORTED') return;
            setWholeReading('');
            setWholeError(err.code);
            reportReadingError(err, () => {
                void requestWholeOnly(completedPerCard);
            });
        } finally {
            if (readingAbortRef.current === controller) {
                readingAbortRef.current = null;
            }
            setIsWholeLoading(false);
            setLoadingStage('idle');
        }
    };

    const handleSealClick = () => {
        if (isAiLoading || isWholeLoading) {
            setShowWhole(true);
            return;
        }
        if (wholeReading && aiReading) {
            setShowWhole(true);
            return;
        }
        if (aiReading && wholeError) {
            setShowWhole(true);
            return;
        }
        if (!hasAvailableGateway()) {
            openKeyModal(true);
            return;
        }
        void requestFullProphecy();
    };

    /* ---------------- 布局辅助 ---------------- */

    const stageShiftX = phase === 'reading' && !vp.mobile ? -168 : 0;
    const stageShiftY =
        phase === 'reading' && vp.mobile ? (mobileSheetOpen ? -140 : -24) : 0;
    const activeReading = currentReading !== null ? chosen[currentReading] : null;
    const localStats = useMemo(() => spreadStats(chosen), [chosen]);
    const localStatsSummary = useMemo(() => statsLine(localStats), [localStats]);
    const localOverviewNote = useMemo(() => localSynthesisNote(localStats), [localStats]);
    const selectedHistory = useMemo(
        () => history.find((item) => item.id === selectedHistoryId) ?? null,
        [history, selectedHistoryId]
    );
    const selectedHistorySegments = useMemo(
        () =>
            selectedHistory?.aiReading
                ? alignSegments(selectedHistory.aiReading, selectedHistory.cards.length)
                : [],
        [selectedHistory]
    );

    const hasCustomSettings = Boolean(savedKey || savedEndpoint || savedModel);
    const questionCharCount = Array.from(userQuestion).length;

    const selectAdjacentCard = (delta: -1 | 1) => {
        if (chosen.length <= 1) return;
        setCurrentReading((prev) => {
            const base = prev ?? 0;
            return Math.max(0, Math.min(chosen.length - 1, base + delta));
        });
    };

    return (
        <>
        <div className="relative min-h-dvh bg-canvas text-slate-800 font-sans overflow-hidden">
            {/* 背景氛围 */}
            <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] left-[10%] w-[120vw] md:w-[70vw] h-[120vw] md:h-[70vw] bg-indigo-100/40 rounded-full blur-[80px] md:blur-[120px]" />
                <div className="absolute bottom-[-10%] right-[5%] w-[100vw] md:w-[60vw] h-[100vw] md:h-[60vw] bg-violet-100/40 rounded-full blur-[60px] md:blur-[100px]" />
            </div>

            {/* 阶段一：平面牌墙 */}
            {phase === 'river' && (
                <>
                    <div
                        className="absolute inset-0 z-0 pointer-events-none"
                        style={{
                            background:
                                'radial-gradient(120% 92% at 50% 42%, var(--color-canvas-deep) 0%, var(--color-canvas-mid) 62%, var(--color-canvas-edge) 100%)',
                        }}
                    />
                    <DriftWall deck={DECKS.full} vp={vp} flipKey={useFullDeck} />
                    <div className="absolute inset-x-0 top-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-b from-canvas-deep to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 h-[13vh] z-10 pointer-events-none bg-gradient-to-t from-canvas-deep to-transparent" />
                </>
            )}

            {/* 阶段二~五：卡片舞台（底层辅以冷白雾靛星轮呼吸背景） */}
            {phase !== 'river' && (
                <>
                    <div
                        className={`fixed inset-0 z-0 pointer-events-none overflow-hidden transition-all duration-[1800ms] ease-out ${
                            phase === 'shuffle' || isAiLoading
                                ? 'opacity-65 scale-[1.03]'
                                : 'opacity-40 scale-100'
                        }`}
                    >
                        <StarwheelBackdrop />
                    </div>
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
                        selectedUuid={activeReading?.uuid ?? null}
                    />
                </>
            )}

            {/* 顶栏 */}
            <header ref={topBarRef} className="fixed top-0 inset-x-0 z-40 px-4 md:px-6 py-5 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-[80px]">
                    {(phase === 'spread' || phase === 'pick') && (
                        <button
                            onClick={handleBack}
                            aria-label={phase === 'pick' ? 'Back to spread selection' : 'Back to question'}
                            className="w-9 h-9 flex items-center justify-center rounded-full border border-white bg-white/60 text-slate-500 hover:text-indigo-600 hover:bg-white transition-all duration-300 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60"
                        >
                            <ArrowLeft size={16} />
                        </button>
                    )}
                </div>
                <button onClick={resetGame} className="flex flex-col items-center group">
                    <h1 className="text-base md:text-lg font-serif text-slate-700 tracking-[0.34em] font-light">ORACLE</h1>
                    <div className="w-0 group-hover:w-full h-[1px] bg-indigo-300 mt-1.5 transition-all duration-500" />
                </button>
                <div className="flex items-center justify-end gap-2 min-w-[80px]">
                    <button
                        onClick={() => {
                            setSelectedHistoryId(null);
                            setShowHistoryModal(true);
                        }}
                        aria-label={`Reading history (${history.length})`}
                        className="relative w-9 h-9 flex items-center justify-center rounded-full border border-white bg-white/60 text-slate-500 hover:text-indigo-600 hover:bg-white transition-all duration-300 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60"
                    >
                        <Clock size={15} />
                        {history.length > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-1 rounded-full bg-indigo-500/90 text-white text-[8px] font-medium flex items-center justify-center">
                                {history.length}
                            </span>
                        )}
                    </button>
                    <button
                        onClick={() => openKeyModal(false)}
                        aria-label={
                            savedKey
                                ? `API key configured (${maskApiKey(savedKey)})`
                                : 'Configure AI gateway & API key'
                        }
                        className={`w-9 h-9 flex items-center justify-center rounded-full border transition-all duration-300 backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 ${
                            hasCustomSettings
                                ? 'text-indigo-600 bg-indigo-50/75 border-indigo-100 hover:bg-indigo-100/70'
                                : 'text-slate-500 bg-white/60 border-white hover:text-indigo-600 hover:bg-white'
                        }`}
                    >
                        <KeyRound size={16} />
                    </button>
                </div>
            </header>

            {/* ================= 阶段一 UI ================= */}
            {phase === 'river' && (
                <div className="relative z-20 min-h-dvh flex flex-col items-center justify-end px-6 pb-16 md:pb-20">
                    <div className="relative mt-[24vh] mb-auto text-center">
                        <div
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[560px] h-[300px] md:w-[900px] md:h-[420px] pointer-events-none"
                            style={{
                                background:
                                    'radial-gradient(closest-side, rgba(238,242,251,0.99) 0%, rgba(238,242,251,0.97) 52%, rgba(238,242,251,0.72) 76%, rgba(238,242,251,0) 100%)',
                            }}
                        />
                        <p className="relative text-micro tracking-[0.45em] md:tracking-[0.55em] text-slate-500 uppercase mb-4">Tarot Oracle</p>
                        <h2
                            className="relative font-serif text-display md:text-display-lg text-slate-800 tracking-[0.14em] md:tracking-[0.18em] font-light"
                            style={{ textShadow: '0 0 26px rgba(238,242,251,0.95)' }}
                        >
                            WHAT DO YOU SEEK?
                        </h2>
                    </div>

                    <div className="relative w-full max-w-[476px]">
                        <div
                            className={`absolute bottom-full left-0 right-0 mb-3 flex flex-col items-start gap-1.5 ${
                                questionFocused && !userQuestion.trim()
                                    ? 'pointer-events-auto'
                                    : 'pointer-events-none'
                            }`}
                        >
                            {PRESET_QUESTIONS.map((q, idx) => (
                                <button
                                    key={q}
                                    type="button"
                                    tabIndex={questionFocused && !userQuestion.trim() ? 0 : -1}
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                        setUserQuestion(q);
                                        questionRef.current?.focus();
                                    }}
                                    style={{
                                        transitionDelay:
                                            questionFocused && !userQuestion.trim() ? `${idx * 45}ms` : '0ms',
                                    }}
                                    className={`rounded-full border border-white/90 bg-white/78 px-3.5 py-1.5 font-serif text-mini tracking-wide text-slate-600 backdrop-blur-md shadow-[0_8px_22px_-14px_rgba(30,41,59,0.22)] transition-all duration-300 ease-[var(--ease-reveal)] hover:bg-white hover:border-indigo-200/80 hover:text-indigo-600 hover:-translate-y-0.5 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 ${
                                        questionFocused && !userQuestion.trim()
                                            ? 'opacity-100 translate-y-0'
                                            : 'opacity-0 translate-y-2'
                                    }`}
                                >
                                    {q}
                                </button>
                            ))}
                        </div>

                        {/* 带柔和冷紫光晕的提问框 */}
                        <div className="relative">
                            <div className="absolute -inset-1.5 rounded-[30px] bg-gradient-to-r from-indigo-200/75 via-violet-100/45 to-white/10 blur-xl pointer-events-none" />
                            <div className="relative rounded-[22px] border border-white bg-white/92 px-5 pt-[18px] pb-3 backdrop-blur-xl shadow-[0_18px_46px_-24px_rgba(15,23,42,0.3)] transition-colors duration-300 focus-within:border-indigo-100">
                                <AutoHeightTextarea
                                    ref={questionRef}
                                    rows={1}
                                    maxLength={MAX_QUESTION_LENGTH}
                                    value={userQuestion}
                                    onFocus={() => setQuestionFocused(true)}
                                    onBlur={() => setQuestionFocused(false)}
                                    onChange={(e) =>
                                        setUserQuestion(
                                            Array.from(e.target.value)
                                                .slice(0, MAX_QUESTION_LENGTH)
                                                .join('')
                                        )
                                    }
                                    onKeyDown={(e) => {
                                        if (e.key !== 'Enter' || e.shiftKey) return;
                                        if (e.nativeEvent.isComposing) return;
                                        e.preventDefault();
                                        startShuffle();
                                    }}
                                    placeholder="Write what you want to ask…"
                                    aria-label="Your tarot question"
                                    className="font-serif text-sm leading-6 tracking-wide text-ink placeholder:text-ink-soft/75"
                                    style={{ height: 24 }}
                                />

                                <div className="mt-2.5 flex items-center justify-between gap-2">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={() => setUseFullDeck((v) => !v)}
                                        className="h-7 px-2 text-mini font-normal text-slate-600"
                                    >
                                        <Layers size={12} strokeWidth={1.6} />
                                        {useFullDeck ? 'Full deck · 78 cards' : 'Major Arcana · 22 cards'}
                                    </Button>

                                    <div className="flex items-center gap-2.5">
                                        {questionCharCount > 0 && (
                                            <span
                                                aria-live="polite"
                                                className={`text-tiny tabular-nums transition-colors ${
                                                    questionCharCount >= MAX_QUESTION_LENGTH
                                                        ? 'text-rose-500 font-medium'
                                                        : questionCharCount >= MAX_QUESTION_LENGTH - 40
                                                          ? 'text-amber-600'
                                                          : 'text-slate-400'
                                                }`}
                                            >
                                                {questionCharCount} / {MAX_QUESTION_LENGTH}
                                            </span>
                                        )}

                                        <Button
                                            size="icon"
                                            onClick={startShuffle}
                                            aria-label="Send question and begin"
                                            className={`group h-9 w-9 ${
                                                userQuestion.trim()
                                                    ? 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700'
                                                    : 'bg-indigo-500/75 text-white border-transparent shadow-none hover:bg-indigo-600'
                                            }`}
                                        >
                                            <SendHorizontal size={14} strokeWidth={1.8} className="translate-x-[0.5px] transition-transform duration-300 group-hover:translate-x-[2px]" />
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ================= 洗牌提示 ================= */}
            {phase === 'shuffle' && (
                <div className="fixed inset-x-0 bottom-24 z-30 text-center pointer-events-none">
                    <TextShimmer className="text-tiny tracking-[0.45em] text-slate-500 uppercase">
                        Shuffling
                    </TextShimmer>
                </div>
            )}

            {/* ================= 阶段三 UI：选牌阵 ================= */}
            {phase === 'spread' && (
                <div className="fixed inset-x-0 bottom-0 z-30 pb-7 pt-20 bg-gradient-to-t from-canvas via-canvas/92 to-transparent">
                    <div className="flex flex-col items-center gap-4 px-4">
                        <div
                            className="flex flex-wrap justify-center gap-1.5 max-w-3xl"
                            onMouseLeave={() => setSpreadHoverId(null)}
                        >
                            {SPREADS.map((s) => {
                                const active = s.id === spread.id;
                                const highlighted = (spreadHoverId ?? spread.id) === s.id;
                                const Icon = s.icon;
                                return (
                                    <button
                                        key={s.id}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => changeSpread(s)}
                                        onMouseEnter={() => setSpreadHoverId(s.id)}
                                        className={`relative flex items-center gap-2 rounded-full px-4 py-2 text-xs-plus transition-colors duration-300 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60 ${
                                            highlighted
                                                ? 'text-indigo-700'
                                                : 'text-slate-600 hover:text-slate-800'
                                        }`}
                                    >
                                        {highlighted && (
                                            <motion.span
                                                layoutId="spread-active-pill"
                                                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                                                className="absolute inset-0 rounded-full bg-white border border-indigo-200/85 shadow-[0_10px_26px_-12px_rgba(99,102,241,0.5)]"
                                            />
                                        )}
                                        <Icon
                                            size={14}
                                            strokeWidth={1.6}
                                            className={`relative z-10 transition-colors duration-300 ${highlighted ? 'text-indigo-500' : 'text-slate-400'}`}
                                        />
                                        <span className="relative z-10 tracking-wide">{s.name}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <Button
                            size="lg"
                            onClick={startPicking}
                            className="px-11 tracking-[0.28em] text-[11px] uppercase"
                        >
                            Confirm Spread
                        </Button>
                    </div>
                </div>
            )}

            {/* ================= 阶段五 UI：解读 ================= */}
            {phase === 'reading' && (() => {
                const activeIdx = currentReading ?? 0;

                const ReadingPanel = (
                    <div
                        className={`vt-reading-panel bg-white/92 backdrop-blur-2xl border border-white shadow-[0_24px_70px_-30px_rgba(15,23,42,0.3)] flex flex-col ${
                            vp.mobile
                                ? 'h-[66dvh] rounded-t-3xl rounded-b-none p-5 pb-[max(1.1rem,env(safe-area-inset-bottom))]'
                                : 'h-[620px] rounded-3xl p-6'
                        }`}
                    >
                        {/* 顶部双标签 + 移动端一键收起按钮 */}
                        <div className="shrink-0 space-y-2.5 pb-3.5">
                            <div className="flex items-center gap-2">
                                <Tabs
                                    value={showAiModal ? 'overview' : 'card'}
                                    onValueChange={(v: string) => setShowAiModal(v === 'overview')}
                                    className="flex-1"
                                >
                                    <TabsList className="w-full">
                                        <TabsTrigger value="card">Card</TabsTrigger>
                                        <TabsTrigger value="overview">Overview</TabsTrigger>
                                    </TabsList>
                                </Tabs>

                                {vp.mobile && (
                                    <button
                                        type="button"
                                        onClick={() => setMobileSheetOpen(false)}
                                        aria-label="Hide reading drawer and view spread"
                                        className="shrink-0 h-8 w-8 flex items-center justify-center rounded-full border border-slate-200/70 bg-canvas/85 text-slate-500 hover:text-indigo-600 hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60"
                                    >
                                        <ChevronDown size={15} />
                                    </button>
                                )}
                            </div>

                            {userQuestion.trim() && (
                                <p className="px-1 text-center font-serif text-xs text-slate-600 italic line-clamp-2">
                                    “{userQuestion.trim()}”
                                </p>
                            )}
                        </div>

                        <Separator />

                        {!showAiModal ? (
                            <div className="flex-1 flex flex-col min-h-0">
                                <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0">
                                    <div className="min-h-full flex flex-col justify-center py-4">
                                        {activeReading && currentReading !== null ? (
                                            <div className="animate-fade-in flex flex-col items-center text-center">
                                                <Badge variant="outline" className="mb-3 border-indigo-200/80 text-indigo-600 bg-indigo-50/40">
                                                    {spread.positions[currentReading]?.name ?? `Card ${currentReading + 1}`}
                                                </Badge>
                                                <h2 className="text-xl md:text-2xl font-serif text-slate-900 font-medium mb-2.5">
                                                    {activeReading.name}
                                                </h2>
                                                <div className="flex items-center gap-1.5 mb-4">
                                                    <Badge variant={activeReading.isReversed ? 'reversed' : 'upright'}>
                                                        {activeReading.isReversed ? 'Reversed' : 'Upright'}
                                                    </Badge>
                                                    <Badge variant="secondary">
                                                        {activeReading.element}
                                                    </Badge>
                                                </div>
                                                <Separator className="w-10 mb-4" />
                                                <p className="text-[14.5px] text-slate-600 leading-[1.85] font-light italic max-w-[18rem]">
                                                    “{activeReading.isReversed ? activeReading.reversed : activeReading.upright}”
                                                </p>
                                            </div>
                                        ) : (
                                            <div className="flex flex-col items-center justify-center gap-3 text-slate-500 py-10">
                                                <Eye size={18} strokeWidth={1.2} />
                                                <p className="text-xs tracking-wide">Tap a card to read it</p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* 便捷切牌导航（上一张 / i+1 / N / 下一张），移动端单手轻松翻阅全阵 */}
                                {chosen.length > 1 && (
                                    <div className="shrink-0 flex items-center justify-between gap-2 pt-2 pb-1.5">
                                        <button
                                            type="button"
                                            disabled={activeIdx <= 0}
                                            onClick={() => selectAdjacentCard(-1)}
                                            aria-label="Previous card"
                                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs-plus text-slate-600 hover:bg-indigo-50/70 hover:text-indigo-600 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60"
                                        >
                                            <ChevronLeft size={14} />
                                            <span>Prev</span>
                                        </button>

                                        <span className="text-tiny font-medium tracking-[0.2em] text-slate-500 tabular-nums">
                                            {activeIdx + 1} / {chosen.length}
                                        </span>

                                        <button
                                            type="button"
                                            disabled={activeIdx >= chosen.length - 1}
                                            onClick={() => selectAdjacentCard(1)}
                                            aria-label="Next card"
                                            className="inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs-plus text-slate-600 hover:bg-indigo-50/70 hover:text-indigo-600 disabled:opacity-35 disabled:pointer-events-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/60"
                                        >
                                            <span>Next</span>
                                            <ChevronRight size={14} />
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="flex-1 overflow-y-auto custom-scrollbar min-h-0 pr-1.5 -mr-1.5 animate-fade-in">
                                <div className="py-4 space-y-4">
                                    <div className="space-y-3.5">
                                        {chosen.map((card, i) => {
                                            const active = currentReading === i;
                                            return (
                                                <button
                                                    key={card.uuid}
                                                    type="button"
                                                    onClick={() => {
                                                        setCurrentReading(i);
                                                        if (vp.mobile) setShowAiModal(false);
                                                    }}
                                                    className={`w-full text-left pl-3 py-0.5 border-l-2 transition-colors duration-200 focus-visible:outline-none ${
                                                        active
                                                            ? 'border-indigo-500'
                                                            : 'border-slate-200/80 hover:border-slate-300'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div className="flex items-baseline gap-2 min-w-0">
                                                            <span className={`text-[10px] uppercase tracking-[0.18em] font-semibold shrink-0 transition-colors ${active ? 'text-indigo-600' : 'text-slate-500'}`}>
                                                                {spread.positions[i]?.name ?? `Card ${i + 1}`}
                                                            </span>
                                                            <span className="font-serif text-[14.5px] text-slate-900 truncate">
                                                                {card.name}
                                                            </span>
                                                        </div>
                                                        {card.isReversed && (
                                                            <Badge variant="reversed" className="px-1.5 py-0 text-[8.5px]">
                                                                Rev
                                                            </Badge>
                                                        )}
                                                    </div>
                                                    <p className="text-[13px] leading-[1.7] text-slate-600 font-light italic mt-0.5">
                                                        “{card.isReversed ? card.reversed : card.upright}”
                                                    </p>
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {localOverviewNote && (
                                        <>
                                            <Separator />
                                            <div className="space-y-3">
                                                <p className="text-[13.5px] leading-[1.85] text-slate-600 font-light">
                                                    {localOverviewNote}
                                                </p>
                                                {localStatsSummary.length > 0 && (
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        {localStatsSummary.map((part) => (
                                                            <Badge key={part} variant="secondary" className="text-[9.5px] px-2.5 py-0.5 font-normal">
                                                                {part}
                                                            </Badge>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* 底部常驻小魔法阵封印 + 移动端快捷新占卜入口 */}
                        <div className="pt-2.5 border-t border-slate-100/90 shrink-0">
                            <SealButton
                                compact
                                label={
                                    isAiLoading || isWholeLoading
                                        ? 'Divining…'
                                        : wholeReading || aiReading
                                          ? 'Open Full Prophecy'
                                          : 'Reveal Full Prophecy'
                                }
                                hint={
                                    aiError && !aiReading
                                        ? 'Previous attempt failed · Tap to retry'
                                        : savedKey
                                          ? 'Custom API · Immersive reading'
                                          : proxyEndpoint
                                            ? 'Immersive full-screen reading'
                                            : 'Connect API key'
                                }
                                loading={isAiLoading && !aiReading.trim()}
                                onClick={handleSealClick}
                            />

                            {vp.mobile && (
                                <div className="mt-1 flex justify-center">
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={resetGame}
                                        className="h-7 px-3 text-mini text-slate-500 hover:text-indigo-600"
                                    >
                                        <RotateCcw size={12} />
                                        <span>New Reading</span>
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>
                );

                return vp.mobile ? (
                    <>
                        {/* 移动端受控抽屉：打开全屏神谕/Key/历史弹窗时自动让出焦点层，绝不锁死 UI */}
                        <BottomSheet
                            open={
                                mobileSheetOpen &&
                                !showWhole &&
                                !showKeyModal &&
                                !showHistoryModal
                            }
                            onOpenChange={setMobileSheetOpen}
                        >
                            <BottomSheetContent aria-describedby={undefined}>
                                <BottomSheetTitle className="sr-only">
                                    {spread.name} Reading
                                </BottomSheetTitle>
                                {ReadingPanel}
                            </BottomSheetContent>
                        </BottomSheet>

                        {/* 抽屉收起态：底部精致悬浮触发胶囊，舞台卡牌与顶栏完全无遮挡 */}
                        {!mobileSheetOpen && !showWhole && (
                            <div className="fixed inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-center gap-2.5 px-4 pointer-events-none animate-fade-in-up">
                                <button
                                    type="button"
                                    onClick={() => setMobileSheetOpen(true)}
                                    className="pointer-events-auto inline-flex items-center gap-2.5 rounded-full border border-white/95 bg-white/92 backdrop-blur-xl px-5 py-2.5 text-indigo-700 shadow-[0_14px_34px_-14px_rgba(30,41,59,0.38)] transition-all duration-300 hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/70"
                                >
                                    <ChevronUp size={15} strokeWidth={1.8} className="text-indigo-500" />
                                    <span className="tracking-[0.14em] uppercase text-[11px] font-semibold">
                                        Read Spread
                                    </span>
                                    {activeReading && currentReading !== null && (
                                        <span className="text-[11px] font-serif text-slate-500 border-l border-slate-200/80 pl-2.5 max-w-[130px] truncate">
                                            {currentReading + 1}/{chosen.length} · {activeReading.name}
                                        </span>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={resetGame}
                                    aria-label="Start new reading"
                                    className="pointer-events-auto h-10 w-10 flex items-center justify-center rounded-full border border-white/95 bg-white/88 backdrop-blur-xl text-slate-600 shadow-[0_14px_34px_-14px_rgba(30,41,59,0.32)] transition-all duration-300 hover:text-indigo-600 hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300/70"
                                >
                                    <RotateCcw size={15} strokeWidth={1.7} />
                                </button>
                            </div>
                        )}
                    </>
                ) : (
                    <div className="fixed z-30 right-0 top-0 bottom-0 w-[408px] p-6 flex flex-col justify-center">
                        {ReadingPanel}
                    </div>
                );
            })()}

            {/* ================= API 网关与密钥弹窗（同源代理 + BYOK 自定义端点/模型） ================= */}
            <Dialog open={showKeyModal} onOpenChange={(open: boolean) => { if (!open) closeKeyModal(); }}>
                <DialogContent showClose={true} className="max-w-sm p-7 max-h-[90dvh] overflow-y-auto custom-scrollbar">
                    <div className="flex flex-col items-center text-center mb-5">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50 text-indigo-500 flex items-center justify-center mb-4">
                            <KeyRound size={20} strokeWidth={1.5} />
                        </div>
                        <DialogTitle className="text-base">AI GATEWAY</DialogTitle>
                        <DialogDescription className="mt-2.5">
                            Connect your own OpenAI-compatible API key (DeepSeek, New API, etc.).
                            <br />
                            Stored locally in this browser only.
                        </DialogDescription>
                    </div>

                    {!savedKey && proxyEndpoint && (
                        <div className="mb-4 rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-center text-tiny text-slate-600">
                            Site gateway enabled ({proxyEndpoint}). Add your own key below to override.
                        </div>
                    )}

                    {savedKey && (
                        <div className="mb-4 flex items-center justify-between gap-2 bg-indigo-50/70 border border-indigo-100/70 rounded-xl px-3 py-2">
                            <span className="flex items-center gap-1.5 text-xs-plus text-indigo-700 font-medium">
                                <Check size={12} /> Saved {maskApiKey(savedKey)}
                            </span>
                            <button
                                type="button"
                                onClick={handleClearKey}
                                aria-label="Remove the saved key"
                                className="text-slate-500 hover:text-rose-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-300/60 rounded"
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
                        placeholder={savedKey ? 'Paste a new key to replace it' : 'Paste API key (e.g. sk-...)'}
                        autoComplete="off"
                        spellCheck={false}
                        aria-label="API key"
                        aria-invalid={Boolean(keyError)}
                        className="w-full bg-slate-50 border border-slate-200/70 focus:border-indigo-300 focus:bg-white rounded-xl px-4 py-3 text-xs text-slate-700 placeholder:text-slate-400 outline-none transition-all font-mono"
                    />

                    {/* 高级设置：自定义 Endpoint 与 Model */}
                    <div className="mt-3">
                        <button
                            type="button"
                            onClick={() => setShowAdvancedApi((v) => !v)}
                            className="inline-flex items-center gap-1.5 text-tiny text-slate-500 hover:text-indigo-600 transition-colors"
                        >
                            <SlidersHorizontal size={11} />
                            <span>{showAdvancedApi ? 'Hide custom endpoint & model' : 'Custom endpoint & model'}</span>
                        </button>

                        {showAdvancedApi && (
                            <div className="mt-2.5 space-y-2.5 rounded-xl bg-slate-50/80 border border-slate-200/60 p-3">
                                <div>
                                    <label
                                        htmlFor="tarot-endpoint-input"
                                        className="block text-micro uppercase tracking-[0.16em] text-slate-500 font-medium mb-1"
                                    >
                                        Endpoint URL
                                    </label>
                                    <input
                                        id="tarot-endpoint-input"
                                        type="url"
                                        value={endpointInput}
                                        onChange={(e) => { setEndpointInput(e.target.value); setKeyError(''); }}
                                        placeholder={DEFAULT_DIRECT_ENDPOINT}
                                        autoComplete="off"
                                        spellCheck={false}
                                        className="w-full bg-white border border-slate-200/80 focus:border-indigo-300 rounded-lg px-3 py-2 text-tiny text-slate-700 placeholder:text-slate-400 outline-none font-mono"
                                    />
                                </div>
                                <div>
                                    <label
                                        htmlFor="tarot-model-input"
                                        className="block text-micro uppercase tracking-[0.16em] text-slate-500 font-medium mb-1"
                                    >
                                        Model
                                    </label>
                                    <input
                                        id="tarot-model-input"
                                        type="text"
                                        value={modelInput}
                                        onChange={(e) => { setModelInput(e.target.value); setKeyError(''); }}
                                        placeholder={defaultModel}
                                        autoComplete="off"
                                        spellCheck={false}
                                        className="w-full bg-white border border-slate-200/80 focus:border-indigo-300 rounded-lg px-3 py-2 text-tiny text-slate-700 placeholder:text-slate-400 outline-none font-mono"
                                    />
                                </div>
                                {(savedEndpoint || savedModel || endpointInput || modelInput) && (
                                    <div className="flex justify-end">
                                        <button
                                            type="button"
                                            onClick={handleResetAdvanced}
                                            className="text-micro uppercase tracking-[0.14em] text-slate-500 hover:text-indigo-600"
                                        >
                                            Reset to defaults
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {keyError && (
                        <p role="alert" className="mt-2 text-xs-plus text-rose-500">{keyError}</p>
                    )}

                    <Button onClick={handleSaveKey} className="w-full mt-4 h-10 tracking-[0.22em] text-[11px] font-semibold uppercase">
                        Save
                    </Button>

                    <div className="mt-5 pt-4 border-t border-slate-100">
                        <div className="flex items-center justify-between gap-2 mb-2.5">
                            <span className="text-micro uppercase tracking-[0.2em] text-slate-500 font-semibold">
                                How to get a key
                            </span>
                            <a
                                href="https://platform.deepseek.com/api_keys"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-tiny text-indigo-600 hover:text-indigo-700 font-medium transition-colors"
                            >
                                <span>Open DeepSeek API</span>
                                <ExternalLink size={11} strokeWidth={1.8} />
                            </a>
                        </div>
                        <ol className="space-y-1 text-tiny text-slate-500 leading-relaxed list-decimal list-inside">
                            <li>Sign in to DeepSeek (or any OpenAI-compatible gateway)</li>
                            <li>Create a token under <span className="text-slate-700">API Keys</span></li>
                            <li>Paste it above; customize endpoint/model if needed</li>
                        </ol>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ================= 占卜历史（完整展示逐张 AI 解读与整体神谕） ================= */}
            <Sheet open={showHistoryModal} onOpenChange={setShowHistoryModal}>
                <SheetContent>
                    <SheetHeader>
                        <SheetTitle>
                            {selectedHistory ? selectedHistory.spreadName.toUpperCase() : 'READING ARCHIVE'}
                        </SheetTitle>
                        <SheetDescription>
                            {selectedHistory
                                ? new Date(selectedHistory.createdAt).toLocaleString()
                                : 'Saved locally in this browser.'}
                        </SheetDescription>
                    </SheetHeader>

                    {selectedHistory ? (
                        <div className="flex-1 flex flex-col min-h-0">
                            <div className="flex-1 overflow-y-auto custom-scrollbar px-6 py-5 space-y-4">
                                {selectedHistory.question && (
                                    <p className="font-serif text-sm text-slate-700 italic">
                                        “{selectedHistory.question}”
                                    </p>
                                )}
                                <div className="space-y-2.5">
                                    {selectedHistory.cards.map((c, idx) => {
                                        const cardAiText = selectedHistorySegments[idx];
                                        return (
                                            <div key={`${c.id}-${idx}`} className="rounded-xl bg-slate-50/90 ring-1 ring-slate-900/[0.05] px-3.5 py-2.5">
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <span className="text-micro uppercase tracking-[0.18em] text-indigo-600 font-semibold">
                                                        {c.position}
                                                    </span>
                                                    <Badge variant={c.isReversed ? 'reversed' : 'upright'} className="px-1.5 py-0 text-[8px]">
                                                        {c.isReversed ? 'Reversed' : 'Upright'}
                                                    </Badge>
                                                </div>
                                                <div className="font-serif text-xs-plus text-slate-900 font-medium">{c.name}</div>
                                                <p className="text-mini text-slate-500 italic mt-0.5 leading-relaxed">“{c.meaning}”</p>
                                                {cardAiText && (
                                                    <p className="mt-2 pt-2 border-t border-slate-200/70 font-serif text-xs-plus leading-relaxed text-slate-700">
                                                        {cardAiText}
                                                    </p>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                                {selectedHistory.wholeReading && (
                                    <>
                                        <Separator />
                                        <div>
                                            <div className="text-micro uppercase tracking-[0.2em] text-indigo-600 font-semibold mb-1.5">
                                                The Reading · Together
                                            </div>
                                            <p className="font-serif text-xs-plus leading-relaxed text-slate-700 whitespace-pre-line">
                                                {selectedHistory.wholeReading}
                                            </p>
                                        </div>
                                    </>
                                )}
                            </div>
                            <div className="px-6 py-3.5 border-t border-slate-100 flex items-center justify-between shrink-0">
                                <Button variant="ghost" size="sm" onClick={() => setSelectedHistoryId(null)}>
                                    ← All readings
                                </Button>
                                <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => {
                                        setHistory(removeHistoryEntry(selectedHistory.id));
                                        setSelectedHistoryId(null);
                                    }}
                                >
                                    <Trash2 size={12} />
                                    <span>Delete</span>
                                </Button>
                            </div>
                        </div>
                    ) : history.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center px-6 text-center text-xs-plus text-slate-500">
                            No saved readings yet. Complete a draw to archive it here.
                        </div>
                    ) : (
                        <div className="flex-1 flex flex-col min-h-0">
                            <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-4 space-y-2.5">
                                {history.map((item) => (
                                    <button
                                        key={item.id}
                                        type="button"
                                        onClick={() => setSelectedHistoryId(item.id)}
                                        className="w-full text-left rounded-xl bg-slate-50/80 hover:bg-slate-100/80 ring-1 ring-slate-900/[0.05] px-3.5 py-3 transition-colors"
                                    >
                                        <div className="flex items-center justify-between gap-2 text-micro uppercase tracking-[0.16em] text-slate-500 mb-1">
                                            <span className="inline-flex items-center gap-1.5 text-indigo-600 font-semibold">
                                                <span>{item.spreadName}</span>
                                                {(item.aiReading || item.wholeReading) && (
                                                    <Sparkles size={10} className="text-indigo-500" aria-label="Includes AI prophecy" />
                                                )}
                                            </span>
                                            <span>{new Date(item.createdAt).toLocaleDateString()}</span>
                                        </div>
                                        <div className="font-serif text-xs-plus text-slate-800 truncate">
                                            {item.question ? `“${item.question}”` : 'Silent draw'}
                                        </div>
                                        <div className="mt-2 flex flex-wrap gap-1">
                                            {item.cards.map((c, idx) => (
                                                <Badge
                                                    key={`${c.id}-${idx}`}
                                                    variant={c.isReversed ? 'reversed' : 'outline'}
                                                    className="px-1.5 py-0 text-[8.5px] font-normal tracking-normal normal-case"
                                                >
                                                    {c.name}
                                                </Badge>
                                            ))}
                                        </div>
                                    </button>
                                ))}
                            </div>
                            <div className="px-6 py-3.5 border-t border-slate-100 flex justify-end shrink-0">
                                <Button variant="destructive" size="sm" onClick={() => setHistory(clearHistory())}>
                                    Clear all
                                </Button>
                            </div>
                        </div>
                    )}
                </SheetContent>
            </Sheet>
        </div>

        {/* 整体解读 · 全屏渐进式神谕剧场 */}
        <WholeReading
            open={showWhole}
            onClose={() => setShowWhole(false)}
            wholeText={wholeReading}
            perCardSegments={readingSegments}
            spread={spread}
            cards={chosen}
            question={userQuestion}
            loading={isAiLoading && !aiReading.trim()}
            loadingLabel={
                loadingStage === 'whole'
                    ? 'Weaving the spread together…'
                    : 'Reading each card…'
            }
            isPerCardStreaming={isAiLoading}
            isWholeLoading={isWholeLoading}
            wholeError={wholeError}
            onRetryWhole={() => {
                void requestWholeOnly();
            }}
        />

        <Toaster />
        </>
    );
}
