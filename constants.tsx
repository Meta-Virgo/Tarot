import {
    Sparkles, Moon, Sun, Star, Heart, Skull,
    Scale, Sword, Crown, Zap, Anchor,
    Feather, BookOpen, Flower2, KeyRound, Shield,
    Flame, Lamp, RefreshCw, Hourglass, Link2, Bell,
    Circle, Layout, Triangle, Users, GitFork, Compass,
    Wand2, Coins, Globe
} from 'lucide-react';
import { CardDefinition, Spread } from './types';

/**
 * 牌面文字全部英文。
 *
 * 这一版把界面语言整体换成英文，牌名不再写成"愚者 (The Fool)"这种
 * 中文加括号的形式 —— 括号里的英文本来就是它，主次要倒过来了。
 * 牌义也一并换成英文短语：它们是印在牌上的话，不是给开发者看的中文注释。
 */
const MAJORS: CardDefinition[] = [
    { id: 0, name: "The Fool", icon: Feather, element: "Air", upright: "New beginnings, adventure, innocence, freedom", reversed: "Recklessness, overreach, immaturity" },
    { id: 1, name: "The Magician", icon: Sparkles, element: "Air", upright: "Will, skill, focus, manifestation", reversed: "Manipulation, scattered power, untapped talent" },
    { id: 2, name: "The High Priestess", icon: BookOpen, element: "Water", upright: "Intuition, the unconscious, mystery, inner voice", reversed: "Ignored instinct, secrets, confusion" },
    { id: 3, name: "The Empress", icon: Flower2, element: "Earth", upright: "Abundance, nurture, creation, the body", reversed: "Creative block, over-giving, neglect" },
    { id: 4, name: "The Emperor", icon: Crown, element: "Fire", upright: "Authority, structure, boundaries, protection", reversed: "Rigidity, control, stubbornness" },
    { id: 5, name: "The Hierophant", icon: KeyRound, element: "Earth", upright: "Tradition, teaching, belief, belonging", reversed: "Dogma, rebellion, empty ritual" },
    { id: 6, name: "The Lovers", icon: Heart, element: "Air", upright: "Love, union, alignment, a real choice", reversed: "Disharmony, split values, avoidance" },
    { id: 7, name: "The Chariot", icon: Shield, element: "Water", upright: "Willpower, momentum, victory, direction", reversed: "Drift, force, loss of control" },
    { id: 8, name: "Strength", icon: Flame, element: "Fire", upright: "Courage, patience, gentle power, compassion", reversed: "Self-doubt, burnout, raw impulse" },
    { id: 9, name: "The Hermit", icon: Lamp, element: "Earth", upright: "Solitude, reflection, searching, guidance", reversed: "Isolation, withdrawal, refusing to look" },
    { id: 10, name: "Wheel of Fortune", icon: RefreshCw, element: "Fire", upright: "Cycles, turning points, fate, movement", reversed: "Resistance, bad timing, repeating loops" },
    { id: 11, name: "Justice", icon: Scale, element: "Air", upright: "Fairness, truth, cause and effect, accountability", reversed: "Imbalance, bias, avoiding the truth" },
    { id: 12, name: "The Hanged Man", icon: Anchor, element: "Water", upright: "Surrender, pause, a new angle, sacrifice", reversed: "Stagnation, delay, needless waiting" },
    { id: 13, name: "Death", icon: Skull, element: "Water", upright: "Endings, transformation, clearing, rebirth", reversed: "Refusing an ending, holding on, limbo" },
    { id: 14, name: "Temperance", icon: Hourglass, element: "Fire", upright: "Balance, moderation, patience, blending", reversed: "Excess, impatience, extremes" },
    { id: 15, name: "The Devil", icon: Link2, element: "Earth", upright: "Attachment, appetite, powerlessness, shadow", reversed: "Breaking free, reclaiming power, clarity" },
    { id: 16, name: "The Tower", icon: Zap, element: "Fire", upright: "Upheaval, revelation, collapse, awakening", reversed: "Averted crisis, fear of change, a slow crack" },
    { id: 17, name: "The Star", icon: Star, element: "Air", upright: "Hope, healing, inspiration, calm", reversed: "Discouragement, lost faith, dimmed light" },
    { id: 18, name: "The Moon", icon: Moon, element: "Water", upright: "Illusion, fear, dreams, the unclear", reversed: "Fears surfacing, fog lifting, truth emerging" },
    { id: 19, name: "The Sun", icon: Sun, element: "Fire", upright: "Joy, success, vitality, clarity", reversed: "A passing cloud, low energy, delay" },
    { id: 20, name: "Judgement", icon: Bell, element: "Fire", upright: "Reckoning, awakening, forgiveness, a call", reversed: "Self-doubt, ignoring the call, regret" },
    { id: 21, name: "The World", icon: Globe, element: "Earth", upright: "Completion, wholeness, arrival, travel", reversed: "Unfinished, no closure, almost there" },
];

/**
 * 小阿卡纳 56 张牌的独立正逆位牌义。
 *
 * 与大阿卡纳保持同一语体：克制、凝练的英文短语，不写冗长说教，
 * 让用户在无 AI Key 时抽到每一张小牌也能读到准确、有辨识度的讯息。
 */
const MINOR_MEANINGS: Record<string, Record<string, [string, string]>> = {
    Wands: {
        Ace: ["Spark of inspiration, raw potential, bold start", "Hesitation, creative delay, unlit spark"],
        "2": ["Planning, distant horizons, weighing the leap", "Fear of the unknown, playing too safe, stalled plans"],
        "3": ["Expansion, foresight, waiting for ships to come in", "Delays, narrow vision, obstacles abroad"],
        "4": ["Celebration, homecoming, stability, shared joy", "Unsettled home, postponed milestone, tension"],
        "5": ["Friction, competition, clashing energies, debate", "Avoiding conflict, inner tension, compromise"],
        "6": ["Public recognition, momentum, well-earned victory", "Private doubt, hollow praise, delayed credit"],
        "7": ["Standing your ground, resilience, holding the line", "Exhaustion, giving in, feeling outnumbered"],
        "8": ["Swift movement, sudden news, clear runway", "Haste, mixed signals, frustrating slowdown"],
        "9": ["Grit, guardedness, one last push before rest", "Burnout, paranoia, refusing help"],
        "10": ["Heavy load, responsibility, carrying too much", "Dropping burdens, delegation, overdue relief"],
        Page: ["Curious spark, eager news, restless exploration", "Scattered focus, hasty promises, false starts"],
        Knight: ["Audacious pursuit, passion, fearless momentum", "Impulsiveness, impatience, burning out fast"],
        Queen: ["Warmth, magnetic confidence, creative independence", "Jealousy, dimmed radiance, overbearing heat"],
        King: ["Visionary leadership, bold direction, entrepreneurial fire", "Domineering will, haste, unyielding ego"],
    },
    Cups: {
        Ace: ["Open heart, emotional renewal, quiet grace", "Guarded feelings, drained well, withheld affection"],
        "2": ["Mutual resonance, partnership, honest connection", "Misalignment, broken trust, emotional distance"],
        "3": ["Friendship, toast, lightness, shared celebration", "Overindulgence, gossip, third-party friction"],
        "4": ["Contemplation, numbness, overlooking what is offered", "Waking up, renewed interest, stepping out of apathy"],
        "5": ["Grief, regret, focusing on what spilled", "Acceptance, turning toward what remains, healing"],
        "6": ["Nostalgia, tenderness, revisiting simpler roots", "Stuck in the past, idealizing memory, outgrowing home"],
        "7": ["Daydreams, too many options, alluring mirages", "Clarity, narrowing down, choosing what is real"],
        "8": ["Walking away, outgrowing a chapter, quiet search", "Lingering too long, fear of leaving, aimless drift"],
        "9": ["Contentment, quiet pride, a wish fulfilled", "Hollow satisfaction, greed, seeking outside validation"],
        "10": ["Harmony, emotional home, lasting belonging", "Unspoken strain, fractured peace, misaligned ideals"],
        Page: ["Gentle curiosity, poetic message, tender intuition", "Emotional fragility, escapism, unspoken mood"],
        Knight: ["Romantic quest, charm, following the heart's pull", "Moodiness, unrealistic expectations, fleeting promise"],
        Queen: ["Deep empathy, calm intuition, emotional sanctuary", "Absorption, martyrdom, blurred emotional boundaries"],
        King: ["Emotional maturity, steady counsel, quiet diplomacy", "Repression, cold detachment, silent manipulation"],
    },
    Swords: {
        Ace: ["Piercing clarity, decisive truth, sharp breakthrough", "Clouded judgment, second-guessing, blunt words"],
        "2": ["Stalemate, guarded peace, postponing a hard choice", "Information surfacing, breaking the deadlock, overwhelm"],
        "3": ["Heartbreak, sharp truth, necessary release of pain", "Lingering sorrow, forgiveness beginning, holding resentment"],
        "4": ["Rest, quiet recovery, stepping back from noise", "Restlessness, burnout, refusing to pause"],
        "5": ["Hollow victory, tension, winning at too high a cost", "De-escalation, walking away, making amends"],
        "6": ["Transition, calmer waters, leaving turbulence behind", "Unfinished baggage, reluctant departure, rough crossing"],
        "7": ["Strategy, quiet workaround, acting alone", "Coming clean, exposed shortcuts, self-deception"],
        "8": ["Self-imposed bind, anxious loops, feeling trapped", "Loosening the blindfold, reclaiming agency, new perspective"],
        "9": ["Sleepless worry, catastrophic thoughts, night anxiety", "Dawn breaking, perspective returning, asking for support"],
        "10": ["Rock bottom, final closure, nowhere left to fall", "Slow recovery, resisting the end, surviving the worst"],
        Page: ["Sharp curiosity, candid observation, eager intellect", "Hasty judgment, sharp tongue, scattered rumors"],
        Knight: ["Relentless drive, direct speech, cutting through delay", "Reckless speed, tunnel vision, needless confrontation"],
        Queen: ["Clear boundaries, discernment, unsentimental honesty", "Bitterness, icy distance, over-criticism"],
        King: ["Objective authority, ethical clarity, disciplined mind", "Cold rigidity, misuse of logic, harsh verdict"],
    },
    Pentacles: {
        Ace: ["Tangible seed, material opportunity, steady ground", "Missed opening, poor timing, shaky footing"],
        "2": ["Juggling, flexible rhythm, balancing priorities", "Dropped balls, overcommitment, financial wobble"],
        "3": ["Craftsmanship, collaboration, building with care", "Misaligned effort, cutting corners, working in silos"],
        "4": ["Security, thrift, holding tightly to what you have", "Scarcity mindset, loosening grip, fear of loss"],
        "5": ["Hardship, feeling left out in the cold, lean season", "Recovery, finding shelter, accepting offered help"],
        "6": ["Generosity, fair exchange, balanced support", "Strings attached, one-sided giving, debt"],
        "7": ["Patience, slow growth, pausing to assess the harvest", "Impatience, sunk cost, questioning the return"],
        "8": ["Devotion to craft, repetition, quiet mastery", "Perfectionism, tedium, rushing the details"],
        "9": ["Self-sufficiency, earned comfort, poised independence", "Overwork, gilded cage, living for appearances"],
        "10": ["Legacy, lasting wealth, multi-generational roots", "Fleeting gain, family friction, unstable foundation"],
        Page: ["Diligent study, practical plan, grounded ambition", "Procrastination, lack of follow-through, short-sightedness"],
        Knight: ["Methodical persistence, reliability, steady progress", "Stubborn rut, boredom, resisting adjustment"],
        Queen: ["Grounded abundance, practical care, quiet resourcefulness", "Smothering concern, work-life imbalance, neglected self"],
        King: ["Material mastery, dependable stewardship, lasting enterprise", "Greed, stubborn materialism, fear of risk"],
    },
};

export const generateDeck = (): { majors: CardDefinition[], full: CardDefinition[] } => {
    const suits = [
        { name: "Wands", element: "Fire", icon: Wand2 },
        { name: "Cups", element: "Water", icon: Heart },
        { name: "Swords", element: "Air", icon: Sword },
        { name: "Pentacles", element: "Earth", icon: Coins }
    ];
    const ranks = ["Ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "Page", "Knight", "Queen", "King"];

    let minors: CardDefinition[] = [];
    let idCounter = 22;

    suits.forEach(suit => {
        ranks.forEach(rank => {
            const pair = MINOR_MEANINGS[suit.name]?.[rank];
            const upright = pair ? pair[0] : `${rank} of ${suit.name}, moving with you`;
            const reversed = pair ? pair[1] : `${rank} of ${suit.name}, held back or overdone`;

            minors.push({
                id: idCounter++,
                name: `${rank} of ${suit.name}`,
                icon: suit.icon,
                element: suit.element,
                type: 'Minor',
                suit: suit.name,
                rank: rank,
                upright,
                reversed
            });
        });
    });

    return { majors: MAJORS, full: [...MAJORS, ...minors] };
};

export const SPREADS: Spread[] = [
    { 
        id: 'single', 
        name: 'Daily Guidance', 
        enName: 'Daily', 
        icon: Circle, 
        description: 'One card for the core theme of today.', 
        cardCount: 1, 
        positions: [{ id: 0, name: "Guidance", desc: "The core energy right now" }], 
        layout: 'single' 
    },
    { 
        id: 'triangle', 
        name: 'The Triangle', 
        enName: 'Three Card', 
        icon: Layout, 
        description: 'The flow of past, present, and future.', 
        cardCount: 3, 
        positions: [
            { id: 0, name: "Past", desc: "Roots and background" }, 
            { id: 1, name: "Present", desc: "Where things stand now" }, 
            { id: 2, name: "Future", desc: "Likely trajectory ahead" }
        ], 
        layout: 'row' 
    },
    {
        id: 'sacred_triad',
        name: 'Mind · Body · Spirit',
        enName: 'Sacred Triad',
        icon: Triangle,
        description: 'Material reality, emotional state, and inner growth.',
        cardCount: 3,
        positions: [
            { id: 0, name: "Body", desc: "Material reality, health, and finances" },
            { id: 1, name: "Mind", desc: "Emotions, bonds, and state of heart" },
            { id: 2, name: "Spirit", desc: "Inner lesson and deeper cause" }
        ],
        layout: 'triad'
    },
    {
        id: 'relationship',
        name: 'Relationship',
        enName: 'Relationship',
        icon: Users,
        description: 'Both sides of a bond, its present state, and where it moves.',
        cardCount: 4,
        positions: [
            { id: 0, name: "You", desc: "Your stance inside the bond" },
            { id: 1, name: "Them", desc: "Their stance and energy" },
            { id: 2, name: "Current Bond", desc: "Core dynamic between you" },
            { id: 3, name: "Trajectory", desc: "How the relationship evolves" }
        ],
        layout: 'quad'
    },
    {
        id: 'decision',
        name: 'Decision',
        enName: 'Decision',
        icon: GitFork,
        description: 'Compare two paths side by side with clear counsel.',
        cardCount: 4,
        positions: [
            { id: 0, name: "Core Dilemma", desc: "The real tension behind the choice" },
            { id: 1, name: "Path A", desc: "Likely outcome of choosing A" },
            { id: 2, name: "Path B", desc: "Likely outcome of choosing B" },
            { id: 3, name: "Advice", desc: "Grounded guidance for deciding" }
        ],
        layout: 'fork'
    },
    {
        id: 'celtic_cross',
        name: 'Celtic Cross',
        enName: 'Celtic Cross',
        icon: Compass,
        description: 'Classical 10-card Rider-Waite spread for deep, complex questions.',
        cardCount: 10,
        positions: [
            { id: 0, name: "Present", desc: "Core of the situation right now" },
            { id: 1, name: "Crossing", desc: "What opposes or reinforces the core" },
            { id: 2, name: "Subconscious", desc: "Hidden root or underlying aim" },
            { id: 3, name: "Recent Past", desc: "What recently shaped the present" },
            { id: 4, name: "Best Potential", desc: "Highest possible development" },
            { id: 5, name: "Near Future", desc: "What approaches in the short term" },
            { id: 6, name: "Self Attitude", desc: "How you approach this matter" },
            { id: 7, name: "Environment", desc: "External people and influences" },
            { id: 8, name: "Hopes & Fears", desc: "Inner expectations and anxieties" },
            { id: 9, name: "Final Outcome", desc: "Overall culmination of the spread" }
        ],
        layout: 'celtic'
    }
];

export const DECKS = generateDeck();
