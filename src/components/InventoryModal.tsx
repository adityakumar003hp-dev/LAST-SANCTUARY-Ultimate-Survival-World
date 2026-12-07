import React, { useState } from 'react';
import { InventorySlot, ItemDefinition } from '../types/game';
import { X, Package, Trash2, ArrowDownToLine } from 'lucide-react';
import { soundEngine } from '../utils/audio';

interface InventoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  inventory: (InventorySlot | null)[];
  hotbar: (InventorySlot | null)[];
  onUseItem: (slotIndex: number, isHotbar: boolean) => void;
  onDropItem: (slotIndex: number, isHotbar: boolean) => void;
  onMoveToHotbar: (invIndex: number, hotbarIndex: number) => void;
  equippedArmorId?: string;
  equippedMaskId?: string;
  onOpenBlueprints?: () => void;
}

const USABLE_DIRECTLY_IDS = new Set([
  'flashlight_battery',
  'charcoal_filter',
  'scrap_armor_vest',
  'thermal_coat',
  'gas_mask',
  'molotov_cocktail',
  'noise_flare',
  'pipe_bomb',
]);

export const InventoryModal: React.FC<InventoryModalProps> = ({
  isOpen,
  onClose,
  inventory,
  hotbar,
  onUseItem,
  onDropItem,
  onMoveToHotbar,
  equippedArmorId,
  equippedMaskId,
  onOpenBlueprints,
}) => {
  const [selectedItem, setSelectedItem] = useState<{
    slot: InventorySlot;
    index: number;
    isHotbar: boolean;
  } | null>(null);

  if (!isOpen) return null;

  // Calculate total carry weight
  const totalWeight = [...inventory, ...hotbar].reduce((acc, slot) => {
    if (slot) return acc + slot.item.weight * slot.count;
    return acc;
  }, 0);
  const maxCarryWeight = 60.0;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#04060a]/82 backdrop-blur-md p-4">
      <div className="flex h-[82vh] w-full max-w-4xl flex-col rounded-2xl lsr-obsidian-glass lsr-corner-accent shadow-2xl text-[#f5f3ef] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Package className="h-5 w-5 text-[#e6be70]" />
            <h2 className="text-lg font-display font-bold tracking-[0.05em]">Survivor Backpack &amp; Equipment</h2>
          </div>
          <div className="flex items-center gap-3">
            {onOpenBlueprints && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBlueprints();
                }}
                className="rounded-lg lsr-btn-obsidian px-3 py-1.5 text-xs font-semibold text-[#e6be70] cursor-pointer whitespace-nowrap"
              >
                Salvage &amp; Mods
              </button>
            )}
            <div className="text-xs font-mono text-[#949ba8] tabular-nums">
              Weight: <span className="text-[#e6be70] font-bold">{totalWeight.toFixed(1)}</span> / {maxCarryWeight} kg
            </div>
            <button
              onClick={onClose}
              className="rounded-xl p-1.5 bg-white/[0.04] border border-white/10 hover:border-[#d4a353]/50 transition-colors text-[#949ba8] hover:text-[#f5f3ef] cursor-pointer"
              aria-label="Close Backpack"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Content split (responsive for mobile) */}
        <div className="flex flex-col md:flex-row flex-1 overflow-y-auto md:overflow-hidden">
          {/* Left Grid: Hotbar & Main Backpack */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 border-b md:border-b-0 md:border-r border-white/10 flex flex-col gap-4 sm:gap-6">
            {/* Quick-Access Hotbar */}
            <div>
              <span className="text-[11px] font-mono uppercase font-bold text-[#e6be70] tracking-[0.18em] block mb-2.5">
                Equipped Hotbar Slots [1–8]
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                {hotbar.map((slot, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      if (slot) setSelectedItem({ slot, index: idx, isHotbar: true });
                    }}
                    className={`relative flex h-16 w-full sm:w-16 flex-col items-center justify-center rounded-xl border p-1 transition-all cursor-pointer ${
                      selectedItem?.isHotbar && selectedItem?.index === idx
                        ? 'border-[#e6be70] bg-[#d4a353]/18 shadow-[0_0_16px_rgba(212,163,83,0.28)]'
                        : 'border-white/10 bg-white/[0.03] hover:border-[#d4a353]/45 hover:bg-white/[0.06]'
                    }`}
                  >
                    <span className="absolute top-1 left-1.5 text-[9px] font-mono text-[#949ba8] font-bold tabular-nums">
                      {idx + 1}
                    </span>
                    {slot ? (
                      <>
                        <span className="text-[11px] font-semibold text-[#f5f3ef] text-center truncate w-full px-1">
                          {slot.item.name}
                        </span>
                        {slot.count > 1 && (
                          <span className="absolute bottom-1 right-1.5 font-mono text-[10px] font-bold text-[#e6be70] tabular-nums">
                            x{slot.count}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-white/20 text-xs">—</span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Main Backpack Grid */}
            <div className="flex-1">
              <span className="text-[11px] font-mono uppercase font-bold text-[#949ba8] tracking-[0.18em] block mb-2.5">
                Backpack Storage
              </span>
              <div className="grid grid-cols-4 sm:grid-cols-6 gap-2.5">
                {inventory.map((slot, idx) => (
                  <button
                    key={idx}
                    onClick={() => {
                      if (slot) setSelectedItem({ slot, index: idx, isHotbar: false });
                    }}
                    className={`relative flex h-16 w-full flex-col items-center justify-center rounded-xl border p-1 transition-all cursor-pointer ${
                      !selectedItem?.isHotbar && selectedItem?.index === idx
                        ? 'border-[#e6be70] bg-[#d4a353]/18 shadow-[0_0_16px_rgba(212,163,83,0.28)]'
                        : 'border-white/10 bg-white/[0.03] hover:border-[#d4a353]/45 hover:bg-white/[0.06]'
                    }`}
                  >
                    {slot ? (
                      <>
                        <span className="text-[11px] font-semibold text-[#f5f3ef] text-center truncate w-full px-1">
                          {slot.item.name}
                        </span>
                        {slot.count > 1 && (
                          <span className="absolute bottom-1 right-1.5 font-mono text-[10px] font-bold text-[#e6be70] tabular-nums">
                            x{slot.count}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-white/20 text-xs">—</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Inspection Panel (Responsive on mobile) */}
          <div className="w-full md:w-80 p-4 sm:p-6 flex flex-col justify-between bg-white/[0.02] shrink-0">
            {selectedItem ? (
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-display font-bold text-[#f5f3ef]">{selectedItem.slot.item.name}</h3>
                  <span className="text-[10px] uppercase font-mono font-bold text-[#e6be70]">
                    {selectedItem.slot.item.category}
                  </span>
                </div>
                {(selectedItem.slot.item.id === equippedArmorId || selectedItem.slot.item.id === equippedMaskId) && (
                  <div className="mt-1 text-[11px] font-mono font-semibold text-emerald-400">
                    Currently Equipped
                  </div>
                )}
                <p className="mt-2 text-xs text-[#949ba8] leading-relaxed">
                  {selectedItem.slot.item.description}
                </p>

                {/* Stats */}
                <div className="mt-4 flex flex-col gap-1.5 rounded-xl bg-white/[0.03] p-3.5 text-xs border border-white/10 font-mono tabular-nums">
                  <div className="flex justify-between text-[#949ba8] font-sans">
                    <span>Stack Quantity</span>
                    <span className="font-mono text-[#f5f3ef]">{selectedItem.slot.count}</span>
                  </div>
                  <div className="flex justify-between text-[#949ba8] font-sans">
                    <span>Weight per unit</span>
                    <span className="font-mono text-[#f5f3ef]">{selectedItem.slot.item.weight} kg</span>
                  </div>
                  {selectedItem.slot.item.hungerRestore && (
                    <div className="flex justify-between text-orange-300 font-sans">
                      <span>Restores Hunger</span>
                      <span className="font-mono font-bold">+{selectedItem.slot.item.hungerRestore}%</span>
                    </div>
                  )}
                  {selectedItem.slot.item.thirstRestore && (
                    <div className="flex justify-between text-sky-300 font-sans">
                      <span>Restores Thirst</span>
                      <span className="font-mono font-bold">+{selectedItem.slot.item.thirstRestore}%</span>
                    </div>
                  )}
                  {selectedItem.slot.item.healthRestore && (
                    <div className="flex justify-between text-rose-300 font-sans">
                      <span>Restores Health</span>
                      <span className="font-mono font-bold">+{selectedItem.slot.item.healthRestore} HP</span>
                    </div>
                  )}
                  {selectedItem.slot.item.damage && (
                    <div className="flex justify-between text-[#e6be70] font-sans">
                      <span>Base Damage</span>
                      <span className="font-mono font-bold">{selectedItem.slot.item.damage}</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-6 flex flex-col gap-2">
                  {(selectedItem.slot.item.category === 'consumable' ||
                    selectedItem.slot.item.category === 'medical' ||
                    USABLE_DIRECTLY_IDS.has(selectedItem.slot.item.id)) && (
                    <button
                      onClick={() => {
                        onUseItem(selectedItem.index, selectedItem.isHotbar);
                        soundEngine.playUIClick();
                        setSelectedItem(null);
                      }}
                      className="w-full rounded-xl lsr-cta-gold py-2.5 text-xs font-display font-bold uppercase tracking-wider transition-all cursor-pointer shadow-md whitespace-nowrap"
                    >
                      {selectedItem.slot.item.id === 'scrap_armor_vest' ||
                      selectedItem.slot.item.id === 'thermal_coat' ||
                      selectedItem.slot.item.id === 'gas_mask'
                        ? selectedItem.slot.item.id === equippedArmorId || selectedItem.slot.item.id === equippedMaskId
                          ? 'Unequip Gear'
                          : 'Equip Gear'
                        : selectedItem.slot.item.id === 'molotov_cocktail' ||
                          selectedItem.slot.item.id === 'noise_flare' ||
                          selectedItem.slot.item.id === 'pipe_bomb'
                        ? 'Throw Tactical Item'
                        : 'Consume / Apply'}
                    </button>
                  )}

                  {!selectedItem.isHotbar && (
                    <button
                      onClick={() => {
                        onMoveToHotbar(selectedItem.index, 0);
                        soundEngine.playUIClick();
                        setSelectedItem(null);
                      }}
                      className="flex items-center justify-center gap-1.5 w-full rounded-xl lsr-btn-obsidian py-2 text-xs font-semibold transition-all cursor-pointer"
                    >
                      <ArrowDownToLine className="h-3.5 w-3.5 text-[#e6be70]" />
                      <span>Equip to Hotbar</span>
                    </button>
                  )}

                  <button
                    onClick={() => {
                      onDropItem(selectedItem.index, selectedItem.isHotbar);
                      soundEngine.playUIClick();
                      setSelectedItem(null);
                    }}
                    className="flex items-center justify-center gap-1.5 w-full rounded-xl border border-rose-500/35 bg-rose-950/25 hover:bg-rose-950/45 py-2 text-xs font-semibold text-rose-200 transition-all cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Discard Item</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-center text-xs text-[#949ba8]">
                Click any item in your backpack or hotbar to inspect properties, consume, equip, or throw.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
