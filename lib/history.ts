import type { CardInstance, Spread } from '../types';

export interface ReadingHistoryCard {
    id: number;
    name: string;
    position: string;
    isReversed: boolean;
    element: string;
    meaning: string;
}

export interface ReadingHistoryEntry {
    id: string;
    createdAt: number;
    question: string;
    spreadId: string;
    spreadName: string;
    cards: ReadingHistoryCard[];
    aiReading?: string;
    wholeReading?: string;
}

const STORAGE_KEY = 'tarot_oracle_history_v1';
const MAX_ENTRIES = 20;

const getStorage = (): Storage | null => {
    try {
        return typeof globalThis.localStorage !== 'undefined' ? globalThis.localStorage : null;
    } catch {
        return null;
    }
};

export const loadHistory = (): ReadingHistoryEntry[] => {
    try {
        const storage = getStorage();
        const raw = storage?.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as ReadingHistoryEntry[]) : [];
    } catch {
        return [];
    }
};

const persistHistory = (entries: ReadingHistoryEntry[]) => {
    try {
        const storage = getStorage();
        storage?.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
    } catch {
        // 隐私模式或存储空间满时静默忽略，不影响主流程
    }
};

export const createHistoryEntry = (
    question: string,
    spread: Spread,
    cards: CardInstance[]
): ReadingHistoryEntry => ({
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: Date.now(),
    question: question.trim(),
    spreadId: spread.id,
    spreadName: spread.name,
    cards: cards.map((card, i) => ({
        id: card.id,
        name: card.name,
        position: spread.positions[i]?.name ?? `Card ${i + 1}`,
        isReversed: card.isReversed,
        element: card.element,
        meaning: card.isReversed ? card.reversed : card.upright,
    })),
});

export const appendHistory = (entry: ReadingHistoryEntry): ReadingHistoryEntry[] => {
    const next = [entry, ...loadHistory().filter((e) => e.id !== entry.id)].slice(0, MAX_ENTRIES);
    persistHistory(next);
    return next;
};

export const updateHistoryEntry = (
    id: string,
    patch: Partial<Pick<ReadingHistoryEntry, 'aiReading' | 'wholeReading'>>
): ReadingHistoryEntry[] => {
    const next = loadHistory().map((item) => (item.id === id ? { ...item, ...patch } : item));
    persistHistory(next);
    return next;
};

export const removeHistoryEntry = (id: string): ReadingHistoryEntry[] => {
    const next = loadHistory().filter((item) => item.id !== id);
    persistHistory(next);
    return next;
};

export const clearHistory = (): ReadingHistoryEntry[] => {
    try {
        const storage = getStorage();
        storage?.removeItem(STORAGE_KEY);
    } catch {
        // ignore
    }
    return [];
};
