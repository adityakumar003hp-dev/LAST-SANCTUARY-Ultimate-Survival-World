import React, { useState } from 'react';
import { STRUCTURES } from '../data/structures';
import { ITEMS } from '../data/items';
import { StructureCategory, StructureDefinition, InventorySlot } from '../types/game';
import { Shield, Hammer, Wrench, X, Check, Flame, Castle, Lightbulb, Droplets, Archive } from 'lucide-react';

interface BuildMenuProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: (InventorySlot | null)[];
  onSelectStructure: (def: StructureDefinition) => void;
}

export const BuildMenu: React.FC<BuildMenuProps> = ({
  isOpen,
  onClose,
  inventory,
  onSelectStructure,
}) => {
  const [activeCategory, setActiveCategory] = useState<StructureCategory>('defense');

  if (!isOpen) return null;

  // Helper to count items in inventory
  const getItemCount = (itemId: string): number => {
    return inventory.reduce((total, slot) => {
      if (slot && slot.item.id === itemId) {
        return total + slot.count;
      }
      return total;
    }, 0);
  };

  const structuresList = Object.values(STRUCTURES).filter(
    (s) => s.category === activeCategory
  );

  const getCategoryIcon = (cat: StructureCategory) => {
    switch (cat) {
      case 'defense': return <Shield className="h-4 w-4" />;
      case 'structure': return <Hammer className="h-4 w-4" />;
      case 'utility': return <Wrench className="h-4 w-4" />;
      case 'furniture': return <Archive className="h-4 w-4" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/82 backdrop-blur-md p-4">
      <div className="flex h-[82vh] w-full max-w-4xl flex-col rounded-2xl lsr-obsidian-glass lsr-corner-accent shadow-2xl text-[#f5f3ef] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Hammer className="h-5 w-5 text-[#e6be70]" />
            <h2 className="text-lg font-display font-bold tracking-[0.05em]">Sanctuary Architecture Catalog</h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 bg-white/[0.04] border border-white/10 hover:border-[#d4a353]/50 transition-colors text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
            aria-label="Close Architecture Catalog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-2 border-b border-white/10 bg-white/[0.02] px-6 py-2.5 overflow-x-auto">
          {(['defense', 'structure', 'utility', 'furniture'] as StructureCategory[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                activeCategory === cat
                  ? 'lsr-cta-gold text-neutral-950 shadow-md'
                  : 'text-[#949ba8] hover:bg-white/[0.05] hover:text-[#f5f3ef]'
              }`}
            >
              {getCategoryIcon(cat)}
              <span>{cat}</span>
            </button>
          ))}
        </div>

        {/* Structures Grid */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {structuresList.map((struct) => {
            // Check affordability
            const canAfford = struct.cost.every(
              (req) => getItemCount(req.itemId) >= req.count
            );

            return (
              <div
                key={struct.id}
                className="flex flex-col justify-between rounded-xl border border-white/10 bg-white/[0.03] p-4 transition-all hover:border-[#d4a353]/45 hover:bg-white/[0.05]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-[#f5f3ef]">{struct.name}</h3>
                    <span className="text-[10px] font-mono font-semibold text-[#e6be70] tabular-nums shrink-0">
                      {struct.maxHealth} HP
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#949ba8] line-clamp-2 leading-relaxed">
                    {struct.description}
                  </p>
                </div>

                {/* Resource Requirements Checklist */}
                <div className="mt-4 pt-3 border-t border-white/10">
                  <span className="text-[10px] font-mono uppercase font-bold text-[#949ba8] tracking-wider block mb-1.5">
                    Required Materials
                  </span>
                  <div className="flex flex-wrap gap-1.5 mb-3">
                    {struct.cost.map((req) => {
                      const owned = getItemCount(req.itemId);
                      const met = owned >= req.count;
                      const itemDef = ITEMS[req.itemId];
                      return (
                        <div
                          key={req.itemId}
                          className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-mono tabular-nums border ${
                            met
                              ? 'border-emerald-700/50 bg-emerald-950/35 text-emerald-300'
                              : 'border-rose-700/50 bg-rose-950/35 text-rose-300'
                          }`}
                        >
                          <span>{itemDef ? itemDef.name.split(' ')[0] : req.itemId}</span>
                          <span className="font-bold">
                            {owned}/{req.count}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    disabled={!canAfford}
                    onClick={() => {
                      onSelectStructure(struct);
                      onClose();
                    }}
                    className={`w-full rounded-xl py-2 text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      canAfford
                        ? 'lsr-cta-gold text-neutral-950 shadow-md'
                        : 'bg-white/[0.04] border border-white/10 text-[#949ba8]/60 cursor-not-allowed'
                    }`}
                  >
                    {canAfford ? 'Arm Placement Ghost' : 'Insufficient Resources'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="border-t border-white/10 px-6 py-3 text-xs text-[#949ba8] flex items-center justify-between bg-white/[0.02]">
          <span>Tip: Press [R] in-world to rotate structures by 45°. Press [Esc] to cancel placement.</span>
          <span className="font-mono text-[#e6be70] tabular-nums">Blueprints: {Object.keys(STRUCTURES).length}</span>
        </div>
      </div>
    </div>
  );
};
