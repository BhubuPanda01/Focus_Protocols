import { RewardItem, ScratchCard } from '../shared/types';

export const DEFAULT_REWARDS: RewardItem[] = [
  // Digital Entertainment (11)
  {
    id: 'rew-dig-1',
    title: 'Instagram Guilt-Free Hour',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: 'Honour-based 1 hour of guilt-free Instagram browsing and reels.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-2',
    title: 'YouTube Entertainment Session',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: 'Watch non-study YouTube videos, vlogs, or comedy for 1 full hour.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-3',
    title: 'WhatsApp Personal Catch-Up',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: '1 hour of relaxed personal chatting with friends and family.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-4',
    title: 'Feature Movie Night',
    category: 'Digital Entertainment',
    durationMinutes: 150,
    description: 'Watch a full movie of your choice with snacks and zero guilt.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-5',
    title: 'Favourite Web-Series Episode',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: 'Watch 1–2 episodes of your favourite series.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-6',
    title: 'Documentary / Cinema Deep Dive',
    category: 'Digital Entertainment',
    durationMinutes: 90,
    description: 'Enjoy a captivating nature, history, or sports documentary.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-7',
    title: 'Guilt-Free Social Media Evening',
    category: 'Digital Entertainment',
    durationMinutes: 75,
    description: 'Browse your favourite feeds and memes without watching the clock.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-8',
    title: 'Stand-Up Comedy Special',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: 'Laugh out loud with a full stand-up comedy special.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-9',
    title: 'Casual Gaming Session',
    category: 'Digital Entertainment',
    durationMinutes: 90,
    description: 'Play your favourite video or mobile game for 90 minutes.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-10',
    title: 'Podcast & Chill Hour',
    category: 'Digital Entertainment',
    durationMinutes: 60,
    description: 'Listen to a non-academic storytelling or entertainment podcast.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-dig-11',
    title: 'Music Video & Nostalgia Playlist',
    category: 'Digital Entertainment',
    durationMinutes: 45,
    description: 'Curate and watch your favourite music videos and live performances.',
    enabled: true,
    isCustom: false,
  },

  // Creativity (11)
  {
    id: 'rew-cre-1',
    title: 'Mindful Colouring Hour',
    category: 'Creativity',
    durationMinutes: 60,
    description: 'Spend 1 calm hour colouring mandalas, illustrations, or sketchbooks.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-2',
    title: 'Make a Small Lippan Art Piece',
    category: 'Creativity',
    durationMinutes: 90,
    description: 'Create a traditional mud-and-mirror Lippan art decor piece.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-3',
    title: 'Resin Art Creation',
    category: 'Creativity',
    durationMinutes: 90,
    description: 'Craft a resin bookmark, coaster, or pendant.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-4',
    title: 'New Creative DIY Project',
    category: 'Creativity',
    durationMinutes: 90,
    description: 'Build or customize a fun hands-on DIY desk or room project.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-5',
    title: 'Acrylic or Watercolour Painting',
    category: 'Creativity',
    durationMinutes: 75,
    description: 'Paint freely on canvas or watercolour paper with zero expectations.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-6',
    title: 'Explore a New Craft Idea',
    category: 'Creativity',
    durationMinutes: 60,
    description: 'Try origami, clay sculpting, macramé, or paper quilling.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-7',
    title: 'Calligraphy & Brush Lettering',
    category: 'Creativity',
    durationMinutes: 60,
    description: 'Practice artistic lettering or create an inspiring desk quote.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-8',
    title: 'Creative Photography Walk',
    category: 'Creativity',
    durationMinutes: 60,
    description: 'Take your phone or camera out to capture golden-hour photos.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-9',
    title: 'Cook or Bake a New Recipe',
    category: 'Creativity',
    durationMinutes: 90,
    description: 'Experiment in the kitchen with a dessert or comfort dish.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-10',
    title: 'Personal Journaling & Scrapbook',
    category: 'Creativity',
    durationMinutes: 45,
    description: 'Reflect creatively with photos, tickets, or free-form writing.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-cre-11',
    title: 'Sketching & Doodling Session',
    category: 'Creativity',
    durationMinutes: 60,
    description: 'Fill a page with freehand sketches or urban doodles.',
    enabled: true,
    isCustom: false,
  },

  // Personal Enjoyment (11)
  {
    id: 'rew-per-1',
    title: 'Order Your Favourite Meal',
    category: 'Personal Enjoyment',
    durationMinutes: 60,
    description: 'Order or savour your absolute favourite comfort meal.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-2',
    title: 'Visit a Favourite Café',
    category: 'Personal Enjoyment',
    durationMinutes: 90,
    description: 'Step out for coffee, tea, and quiet café ambience.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-3',
    title: 'Budget-Friendly Shopping Treat',
    category: 'Personal Enjoyment',
    durationMinutes: 120,
    description: 'Pick something nice for yourself within your predefined budget.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-4',
    title: 'Guilt-Free Afternoon Outing',
    category: 'Personal Enjoyment',
    durationMinutes: 180,
    description: 'Spend an afternoon outdoors—park, bookstore, or city stroll.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-5',
    title: 'Long Scenic Walk',
    category: 'Personal Enjoyment',
    durationMinutes: 60,
    description: 'Take an unhurried walk in nature or your favourite neighbourhood.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-6',
    title: 'Completely Free Evening',
    category: 'Personal Enjoyment',
    durationMinutes: 240,
    description: 'Zero study obligations for an entire evening—pure freedom.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-7',
    title: 'Bookstore & Fiction Browse',
    category: 'Personal Enjoyment',
    durationMinutes: 90,
    description: 'Read a chapter of fiction or browse a local bookstore.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-8',
    title: 'Dinner or Hangout with Friends',
    category: 'Personal Enjoyment',
    durationMinutes: 150,
    description: 'Meet up with close friends or family for dinner and laughs.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-9',
    title: 'Ice Cream / Dessert Run',
    category: 'Personal Enjoyment',
    durationMinutes: 45,
    description: 'Treat yourself to your favourite gelato, pastry, or mithai.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-10',
    title: 'Sunrise or Sunset Viewpoint',
    category: 'Personal Enjoyment',
    durationMinutes: 60,
    description: 'Watch the sunrise or sunset from a terrace, lake, or park.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-per-11',
    title: 'Upgrade Your Study Desk',
    category: 'Personal Enjoyment',
    durationMinutes: 60,
    description: 'Reorganize or add a small aesthetic item to your workspace.',
    enabled: true,
    isCustom: false,
  },

  // Relaxation (11)
  {
    id: 'rew-rel-1',
    title: 'Guilt-Free Deep Rest Session',
    category: 'Relaxation',
    durationMinutes: 90,
    description: 'Lie down, nap, or simply do nothing for 90 peaceful minutes.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-2',
    title: 'Immersive Music Listening',
    category: 'Relaxation',
    durationMinutes: 60,
    description: 'Put on headphones, close your eyes, and listen to your favourite album.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-3',
    title: 'Relaxing Self-Care Ritual',
    category: 'Relaxation',
    durationMinutes: 60,
    description: 'Skincare, warm shower, herbal tea, and slow breathing.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-4',
    title: 'Comfort Movie Rewatch',
    category: 'Relaxation',
    durationMinutes: 120,
    description: 'Rewatch an all-time comfort film wrapped in a blanket.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-5',
    title: 'Slow Morning Tea / Coffee Ritual',
    category: 'Relaxation',
    durationMinutes: 45,
    description: 'Sip tea or coffee slowly on the balcony without checking your phone.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-6',
    title: 'Yoga Nidra & Full-Body Stretch',
    category: 'Relaxation',
    durationMinutes: 45,
    description: 'Guided deep relaxation and gentle stretching for shoulders and back.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-7',
    title: 'Rain / Ambient Soundscape Nap',
    category: 'Relaxation',
    durationMinutes: 60,
    description: 'Power rest with calming rain or forest ambience.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-8',
    title: 'Warm Bath & Aromatherapy',
    category: 'Relaxation',
    durationMinutes: 45,
    description: 'Unwind completely with warm water and calming scents.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-9',
    title: 'Stargazing / Night Breeze Break',
    category: 'Relaxation',
    durationMinutes: 30,
    description: 'Step outside under the night sky and let your mind wander.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-10',
    title: 'Digital Detox Lounge Hour',
    category: 'Relaxation',
    durationMinutes: 60,
    description: 'Phone on DND, cosy lighting, and pure offline calm.',
    enabled: true,
    isCustom: false,
  },
  {
    id: 'rew-rel-11',
    title: 'Sleep-In Morning Pass',
    category: 'Relaxation',
    durationMinutes: 90,
    description: 'Turn off the early alarm once and wake up naturally.',
    enabled: true,
    isCustom: false,
  },
];

/**
 * Selects a reward from the enabled pool while avoiding recently unlocked rewards.
 */
export function selectNextReward(
  allRewards: RewardItem[],
  previousCards: ScratchCard[],
  rng: () => number = Math.random
): RewardItem {
  const enabled = allRewards.filter((r) => r.enabled);
  const pool = enabled.length > 0 ? enabled : allRewards;

  if (pool.length === 1) {
    return pool[0];
  }

  // Avoid repeating any reward from the most recent min(pool.length - 1, 10) cards
  const recentWindow = Math.min(pool.length - 1, 10);
  const recentIds = new Set(
    [...previousCards]
      .sort((a, b) => b.milestoneNumber - a.milestoneNumber)
      .slice(0, recentWindow)
      .map((c) => c.rewardId)
  );

  const freshPool = pool.filter((r) => !recentIds.has(r.id));
  const candidates = freshPool.length > 0 ? freshPool : pool;

  const idx = Math.floor(rng() * candidates.length);
  return candidates[Math.min(idx, candidates.length - 1)];
}

export function computeEarnedMilestonesCount(
  totalFocusedMs: number,
  milestoneHours: number
): number {
  const safeMilestoneHours = Math.max(1, milestoneHours);
  const milestoneMs = safeMilestoneHours * 3600000;
  // Use tiny epsilon only if exact floating point, but with integer ms division it's exact
  return Math.floor(Math.max(0, totalFocusedMs) / milestoneMs);
}
