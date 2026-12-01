import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Move,
  RotateCcw,
  RotateCw,
  Sun,
} from 'lucide-react';
import { DEVICE_SHORT_LABELS } from '../optics/presets';
import { OpticalDeviceType, PresetId } from '../optics/types';

interface BottomControlDockProps {
  deviceType: OpticalDeviceType;
  activePreset: PresetId | null;
  showAnnotations: boolean;
  whiteDispersion: boolean;
  isTopDown: boolean;
  interactionMode: 'move' | 'rotate';
  onSelectDevice: (type: OpticalDeviceType) => void;
  onSelectPreset: (id: PresetId) => void;
  onToggleAnnotations: () => void;
  onToggleDispersion: () => void;
  onToggleTopDown: () => void;
  onChangeInteractionMode: (mode: 'move' | 'rotate') => void;
  onReset: () => void;
}

const DEVICE_ORDER: OpticalDeviceType[] = [
  'prism',
  'converging',
  'diverging',
  'plano-convex',
  'plano-concave',
];

const PRESET_LIST: { id: PresetId; label: string }[] = [
  { id: 'hinh-4-4', label: 'Hình 4.4' },
  { id: 'song-song', label: '3 tia song song' },
  { id: 'hinh-5-8', label: 'Hình 5.8 (Tâm O)' },
];

export const BottomControlDock: React.FC<BottomControlDockProps> = ({
  deviceType,
  activePreset,
  showAnnotations,
  whiteDispersion,
  isTopDown,
  interactionMode,
  onSelectDevice,
  onSelectPreset,
  onToggleAnnotations,
  onToggleDispersion,
  onToggleTopDown,
  onChangeInteractionMode,
  onReset,
}) => {
  const [hidden, setHidden] = useState(false);

  return (
    <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(1020px,96vw)] pointer-events-none">
      {/* Collapse / Expand toggle tab */}
      <button
        type="button"
        onClick={() => setHidden((v) => !v)}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-slate-950/92 border border-slate-700/80 shadow-md text-[12px] font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
      >
        {hidden ? (
          <>
            <ChevronUp className="w-4 h-4" />
            <span>Hiện bảng điều khiển</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-4 h-4" />
            <span>Ẩn bảng</span>
          </>
        )}
      </button>

      {!hidden && (
        <nav
          aria-label="Thanh điều khiển thí nghiệm"
          className="pointer-events-auto w-full rounded-2xl bg-slate-950/92 border border-slate-700/80 shadow-2xl px-3 py-2.5 sm:px-4 sm:py-2.5 flex flex-col gap-2"
        >
          {/* Row 1: Optical Device Selector + Textbook Presets */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
            {/* Optical Device Segmented Control */}
            <div
              role="group"
              aria-label="Chọn dụng cụ quang học"
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0"
            >
              {DEVICE_ORDER.map((type) => {
                const active = deviceType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => onSelectDevice(type)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'bg-slate-700 text-white shadow-xs'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {DEVICE_SHORT_LABELS[type]}
                  </button>
                );
              })}
            </div>

            <div className="h-5 w-px bg-slate-700 shrink-0 hidden sm:block" aria-hidden="true" />

            {/* Quick Textbook Scenarios */}
            <div
              role="group"
              aria-label="Kịch bản nhanh SGK"
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-800 shrink-0"
            >
              {PRESET_LIST.map((preset) => {
                const active = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onSelectPreset(preset.id)}
                    className={`px-3 py-1.5 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                      active
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'text-sky-200 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Toggles & Camera View Actions */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar pt-1.5 border-t border-slate-800">
            <div className="flex items-center gap-2 shrink-0">
              {/* Move / Rotate 360 Segmented Toggle */}
              <div
                role="group"
                aria-label="Chế độ thao tác dụng cụ"
                className="flex items-center gap-1 p-1 rounded-xl bg-slate-900 border border-slate-700 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => onChangeInteractionMode('move')}
                  aria-pressed={interactionMode === 'move'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    interactionMode === 'move'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <Move className="w-3.5 h-3.5" />
                  <span>Di chuyển</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangeInteractionMode('rotate')}
                  aria-pressed={interactionMode === 'rotate'}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    interactionMode === 'rotate'
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Xoay 360°</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onToggleAnnotations}
                aria-pressed={showAnnotations}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  showAnnotations
                    ? 'bg-white text-slate-950 border-white'
                    : 'bg-slate-900 text-slate-100 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <Compass className="w-4 h-4" />
                <span>Pháp tuyến / Tiêu điểm</span>
              </button>

              {deviceType === 'prism' && (
                <button
                  type="button"
                  onClick={onToggleDispersion}
                  aria-pressed={whiteDispersion}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                    whiteDispersion
                      ? 'bg-gradient-to-r from-rose-600 via-amber-500 to-indigo-600 text-white border-transparent'
                      : 'bg-slate-900 text-slate-100 border-slate-700 hover:bg-slate-800'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span>Tán sắc trắng</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleTopDown}
                aria-pressed={isTopDown}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 ${
                  isTopDown
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-slate-900 text-slate-100 border-slate-700 hover:bg-slate-800'
                }`}
              >
                <Eye className="w-4 h-4" />
                <span>{isTopDown ? 'Góc nhìn 3D' : 'Góc nhìn từ trên'}</span>
              </button>

              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-semibold bg-slate-900 text-slate-100 border border-slate-700 hover:bg-rose-950/70 hover:text-rose-200 hover:border-rose-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Đặt lại</span>
              </button>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
};
