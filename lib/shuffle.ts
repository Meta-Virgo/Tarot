/**
 * 标准 Fisher-Yates (Knuth) 洗牌算法
 * ------------------------------------------------------------
 * 替代 `.sort(() => Math.random() - 0.5)`：
 * Array.prototype.sort 的比较器需要传递性，随机比较器在 V8 TimSort 下
 * 会导致严重的排列分布偏差，且时间复杂度为 O(n log n)。
 * Fisher-Yates 为均匀等概率分布（O(n)），不修改原数组。
 */
export function shuffleArray<T>(
    items: readonly T[],
    rng: () => number = Math.random
): T[] {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
        const rand = rng();
        const clamped = Number.isFinite(rand) ? Math.min(Math.max(rand, 0), 1 - Number.EPSILON) : 0;
        const j = Math.floor(clamped * (i + 1));
        const tmp = result[i];
        result[i] = result[j];
        result[j] = tmp;
    }
    return result;
}
