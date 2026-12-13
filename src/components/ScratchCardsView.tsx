import React, { useEffect, useState } from 'react';
import { Edit2, Gift, Plus, Trash2 } from 'lucide-react';
import { RewardCategory, RewardItem, ScratchCard } from '../shared/types';
import { formatHoursMinutesFromMinutes } from '../utils/format';
import { ScratchCardCanvas } from './ScratchCardCanvas';

interface ScratchCardsViewProps {
  soundEnabled: boolean;
  milestoneHours: number;
  hoursRemainingToNextReward: number;
  onRefresh: () => Promise<void>;
}

const CATEGORIES: RewardCategory[] = [
  'Digital Entertainment',
  'Creativity',
  'Personal Enjoyment',
  'Relaxation',
];

export const ScratchCardsView: React.FC<ScratchCardsViewProps> = ({
  soundEnabled,
  milestoneHours,
  hoursRemainingToNextReward,
  onRefresh,
}) => {
  const [cards, setCards] = useState<ScratchCard[]>([]);
  const [rewards, setRewards] = useState<RewardItem[]>([]);
  const [filterCat, setFilterCat] = useState<RewardCategory | 'ALL'>('ALL');

  // Add / Edit custom reward state
  const [editing, setEditing] = useState<RewardItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<RewardCategory>('Personal Enjoyment');
  const [formDuration, setFormDuration] = useState(60);
  const [formDesc, setFormDesc] = useState('');
  const [showForm, setShowForm] = useState(false);

  const loadData = async () => {
    const [c, r] = await Promise.all([
      window.missionAPI.getScratchCards(),
      window.missionAPI.getRewards(),
    ]);
    setCards(c);
    setRewards(r);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleScratched = async (cardId: string) => {
    await window.missionAPI.scratchCard(cardId);
    await Promise.all([loadData(), onRefresh()]);
  };

  const handleRedeem = async (cardId: string) => {
    await window.missionAPI.redeemCard(cardId);
    await Promise.all([loadData(), onRefresh()]);
  };

  const openNewForm = () => {
    setEditing(null);
    setFormTitle('');
    setFormCategory('Personal Enjoyment');
    setFormDuration(60);
    setFormDesc('');
    setShowForm(true);
  };

  const openEditForm = (r: RewardItem) => {
    setEditing(r);
    setFormTitle(r.title);
    setFormCategory(r.category);
    setFormDuration(r.durationMinutes);
    setFormDesc(r.description);
    setShowForm(true);
  };

  const handleSaveReward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;
    const item: RewardItem = editing
      ? {
          ...editing,
          title: formTitle.trim(),
          category: formCategory,
          durationMinutes: Math.max(5, Number(formDuration) || 30),
          description: formDesc.trim(),
        }
      : {
          id: `rew-custom-${Date.now()}`,
          title: formTitle.trim(),
          category: formCategory,
          durationMinutes: Math.max(5, Number(formDuration) || 30),
          description: formDesc.trim() || 'Custom personal reward.',
          enabled: true,
          isCustom: true,
        };

    await window.missionAPI.saveReward(item);
    setShowForm(false);
    await loadData();
  };

  const toggleRewardEnabled = async (r: RewardItem) => {
    await window.missionAPI.saveReward({ ...r, enabled: !r.enabled });
    await loadData();
  };

  const handleDeleteCustom = async (id: string) => {
    await window.missionAPI.deleteCustomReward(id);
    await loadData();
  };

  const sealedCards = cards.filter((c) => !c.scratchedAtMs);
  const revealedCards = cards.filter((c) => Boolean(c.scratchedAtMs));
  const filteredRewards =
    filterCat === 'ALL' ? rewards : rewards.filter((r) => r.category === filterCat);

  return (
    <div className="space-y-8">
      {/* Sealed & Unlocked Scratch Cards */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Scratch Card Vault</h2>
            <p className="text-xs text-[#8A94A6] mt-0.5">
              Every {milestoneHours} accumulated study hours unlocks 1 sealed reward card.{' '}
              <span className="text-white font-mono">
                {hoursRemainingToNextReward.toFixed(1)}h
              </span>{' '}
              remaining to next card.
            </p>
          </div>
          <div className="text-xs text-[#8A94A6] bg-[#11141C] border border-[#222836] rounded-xl px-3.5 py-2">
            Honour-based reward system · External apps are not blocked
          </div>
        </div>

        {cards.length === 0 ? (
          <div className="bg-[#11141C] border border-[#222836] rounded-2xl p-10 text-center space-y-2">
            <Gift className="w-8 h-8 text-[#9D8DF1] mx-auto opacity-80" />
            <div className="text-sm font-medium text-white">No Scratch Cards Unlocked Yet</div>
            <p className="text-xs text-[#8A94A6] max-w-md mx-auto">
              Complete {milestoneHours} hours of focused study to unlock your first sealed scratch
              card from {rewards.filter((r) => r.enabled).length} active rewards.
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {sealedCards.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-medium uppercase tracking-wider text-[#9D8DF1]">
                  Sealed Cards ({sealedCards.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {sealedCards.map((card) => (
                    <ScratchCardCanvas
                      key={card.id}
                      card={card}
                      soundEnabled={soundEnabled}
                      onScratched={handleScratched}
                      onRedeem={handleRedeem}
                    />
                  ))}
                </div>
              </div>
            )}

            {revealedCards.length > 0 && (
              <div className="space-y-3">
                <div className="text-xs font-medium uppercase tracking-wider text-[#8A94A6]">
                  Reward History ({revealedCards.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {revealedCards.map((card) => (
                    <ScratchCardCanvas
                      key={card.id}
                      card={card}
                      soundEnabled={soundEnabled}
                      onScratched={handleScratched}
                      onRedeem={handleRedeem}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Reward Pool Manager */}
      <section className="bg-[#11141C] border border-[#222836] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Reward Pool ({rewards.length} Total · {rewards.filter((r) => r.enabled).length} Active)
            </h3>
            <p className="text-xs text-[#8A94A6] mt-0.5">
              Customize durations, disable rewards you dislike, or add your own personal rewards.
            </p>
          </div>
          <button
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#9D8DF1] hover:bg-[#8B7AE8] text-[#0B0D12] text-xs font-semibold transition-colors shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Custom Reward
          </button>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterCat('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterCat === 'ALL'
                ? 'bg-[#9D8DF1]/20 text-[#9D8DF1] border border-[#9D8DF1]/40'
                : 'bg-[#171B26] text-[#8A94A6] border border-[#222836] hover:text-white'
            }`}
          >
            All ({rewards.length})
          </button>
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCat(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                filterCat === cat
                  ? 'bg-[#9D8DF1]/20 text-[#9D8DF1] border border-[#9D8DF1]/40'
                  : 'bg-[#171B26] text-[#8A94A6] border border-[#222836] hover:text-white'
              }`}
            >
              {cat} ({rewards.filter((r) => r.category === cat).length})
            </button>
          ))}
        </div>

        {/* Add / Edit Modal Form */}
        {showForm && (
          <form
            onSubmit={handleSaveReward}
            className="bg-[#171B26] border border-[#2A3142] rounded-xl p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-white">
              {editing ? 'Edit Reward' : 'New Custom Reward'}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Reward title"
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                className="bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              />
              <select
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as RewardCategory)}
                className="bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={5}
                  max={480}
                  value={formDuration}
                  onChange={(e) => setFormDuration(Number(e.target.value))}
                  className="w-24 bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs font-mono text-white focus:outline-none focus:border-[#9D8DF1]"
                />
                <span className="text-xs text-[#8A94A6]">minutes</span>
              </div>
            </div>
            <input
              type="text"
              placeholder="Short description"
              value={formDesc}
              onChange={(e) => setFormDesc(e.target.value)}
              className="w-full bg-[#0B0D12] border border-[#2A3142] rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#9D8DF1]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3 py-1.5 rounded-lg text-xs text-[#8A94A6] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[#9D8DF1] text-[#0B0D12] text-xs font-semibold"
              >
                Save Reward
              </button>
            </div>
          </form>
        )}

        {/* Reward List */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
          {filteredRewards.map((r) => (
            <div
              key={r.id}
              className={`flex items-center justify-between gap-3 rounded-xl px-4 py-3 border transition-opacity ${
                r.enabled
                  ? 'bg-[#171B26]/70 border-[#222836]'
                  : 'bg-[#0B0D12]/50 border-[#1A1F2B] opacity-55'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-white truncate">{r.title}</span>
                  {r.isCustom && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#9D8DF1]/15 text-[#9D8DF1]">
                      Custom
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[#8A94A6] mt-0.5">
                  {r.category} · {formatHoursMinutesFromMinutes(r.durationMinutes)}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => openEditForm(r)}
                  className="p-1.5 rounded-lg text-[#8A94A6] hover:text-white hover:bg-[#222836]"
                  title="Edit"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                </button>
                {r.isCustom && (
                  <button
                    onClick={() => handleDeleteCustom(r.id)}
                    className="p-1.5 rounded-lg text-[#8A94A6] hover:text-[#F87171] hover:bg-[#222836]"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={() => toggleRewardEnabled(r)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                    r.enabled
                      ? 'bg-[#34D399]/10 border-[#34D399]/30 text-[#34D399]'
                      : 'bg-[#171B26] border-[#2A3142] text-[#8A94A6]'
                  }`}
                >
                  {r.enabled ? 'Active' : 'Disabled'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
