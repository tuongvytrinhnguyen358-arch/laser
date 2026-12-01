import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { DEVICE_LABELS } from '../optics/presets';
import { LaserState, OpticState, SimulationResult } from '../optics/types';

interface TopInfoCardProps {
  laser: LaserState;
  optic: OpticState;
  simulation: SimulationResult;
  onIorChange: (ior: number) => void;
  onLaserAngleChange: (angleRad: number) => void;
  onOpticAngleChange: (angleRad: number) => void;
}

function radToDeg360(rad: number): number {
  const deg = Math.round((rad * 180) / Math.PI);
  return ((deg % 360) + 360) % 360;
}

function degToRad(deg: number): number {
  const normalized = ((deg % 360) + 360) % 360;
  return (normalized * Math.PI) / 180;
}

export const TopInfoCard: React.FC<TopInfoCardProps> = ({
  laser,
  optic,
  simulation,
  onIorChange,
  onLaserAngleChange,
  onOpticAngleChange,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  const metrics = simulation.metrics;
  const laserDeg = radToDeg360(laser.angle);
  const opticDeg = radToDeg360(optic.angle);

  return (
    <aside
      aria-label="Thông số thí nghiệm"
      className="fixed top-3 left-3 sm:top-4 sm:left-4 z-20 w-[calc(100vw-24px)] max-w-[356px] rounded-xl bg-slate-950/92 border border-slate-700/80 shadow-xl text-white"
    >
      {/* Header row */}
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <div className="min-w-0">
          <h1 className="text-[14px] font-bold tracking-tight text-white truncate">
            Quang học Phẳng 3D · KHTN 9
          </h1>
          {collapsed && (
            <p className="text-[12px] text-slate-300 truncate">
              {DEVICE_LABELS[optic.type]} · n = {optic.ior.toFixed(2)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          aria-expanded={!collapsed}
          aria-label={collapsed ? 'Mở rộng bảng thông số' : 'Thu gọn bảng thông số'}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-[12px] font-semibold text-slate-200 hover:text-white hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <span>{collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="px-4 pb-3.5 pt-0.5 space-y-2.5 border-t border-slate-800">
          {/* Device name */}
          <div className="pt-2">
            <div className="text-[12px] font-medium text-slate-300">Thiết bị quang học</div>
            <div className="text-[14px] font-bold text-white leading-snug">
              {DEVICE_LABELS[optic.type]}
            </div>
          </div>

          {/* Refractive index slider */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[13px]">
              <label htmlFor="ior-slider" className="font-semibold text-slate-100">
                Chiết suất <span className="italic font-serif">n</span>
              </label>
              <span className="font-mono-tabular font-bold text-rose-400">
                {optic.ior.toFixed(2)}
              </span>
            </div>
            <input
              id="ior-slider"
              type="range"
              min={1.33}
              max={2.0}
              step={0.01}
              value={optic.ior}
              onChange={(e) => onIorChange(parseFloat(e.target.value))}
              className="optics-slider w-full cursor-pointer"
            />
            <div className="flex justify-between text-[11px] font-mono-tabular text-slate-300">
              <span>1.33 (Nước)</span>
              <span>1.50 (Thủy tinh)</span>
              <span>2.00</span>
            </div>
          </div>

          {/* 360-degree angle sliders & quick step buttons */}
          <div className="grid grid-cols-2 gap-3 pt-1.5 border-t border-slate-800">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <label htmlFor="laser-angle" className="font-semibold text-slate-200">
                  Góc đèn
                </label>
                <span className="font-mono-tabular font-bold text-sky-300">{laserDeg}°</span>
              </div>
              <input
                id="laser-angle"
                type="range"
                min={0}
                max={359}
                step={1}
                value={laserDeg}
                onChange={(e) => onLaserAngleChange(degToRad(parseFloat(e.target.value)))}
                className="optics-slider w-full cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onLaserAngleChange(degToRad(laserDeg - 15))}
                  className="flex-1 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-200 transition-colors"
                >
                  -15°
                </button>
                <button
                  type="button"
                  onClick={() => onLaserAngleChange(0)}
                  className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-300 transition-colors"
                >
                  0°
                </button>
                <button
                  type="button"
                  onClick={() => onLaserAngleChange(degToRad(laserDeg + 15))}
                  className="flex-1 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-200 transition-colors"
                >
                  +15°
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <label htmlFor="optic-angle" className="font-semibold text-slate-200">
                  Góc kính
                </label>
                <span className="font-mono-tabular font-bold text-sky-300">{opticDeg}°</span>
              </div>
              <input
                id="optic-angle"
                type="range"
                min={0}
                max={359}
                step={1}
                value={opticDeg}
                onChange={(e) => onOpticAngleChange(degToRad(parseFloat(e.target.value)))}
                className="optics-slider w-full cursor-pointer"
              />
              <div className="flex items-center justify-between gap-1">
                <button
                  type="button"
                  onClick={() => onOpticAngleChange(degToRad(opticDeg - 15))}
                  className="flex-1 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-200 transition-colors"
                >
                  -15°
                </button>
                <button
                  type="button"
                  onClick={() => onOpticAngleChange(0)}
                  className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-300 transition-colors"
                >
                  0°
                </button>
                <button
                  type="button"
                  onClick={() => onOpticAngleChange(degToRad(opticDeg + 15))}
                  className="flex-1 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[11px] font-mono-tabular font-semibold text-slate-200 transition-colors"
                >
                  +15°
                </button>
              </div>
            </div>
          </div>

          {/* Live Physics Metrics */}
          <div className="pt-1.5 border-t border-slate-800">
            {metrics.kind === 'prism' ? (
              metrics.hasHit ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-mono-tabular text-slate-100">
                  <span>
                    i₁ = <strong className="text-sky-300">{metrics.i1Deg?.toFixed(1)}°</strong>
                  </span>
                  <span aria-hidden="true" className="text-slate-500">·</span>
                  {metrics.totalInternalReflection ? (
                    <span className="font-sans font-bold text-amber-300">
                      Phản xạ toàn phần
                    </span>
                  ) : (
                    <>
                      <span>
                        i₂ = <strong className="text-rose-300">{metrics.i2Deg?.toFixed(1)}°</strong>
                      </span>
                      <span aria-hidden="true" className="text-slate-500">·</span>
                      <span>
                        Góc lệch D = <strong className="text-white">{metrics.deviationDeg?.toFixed(1)}°</strong>
                      </span>
                    </>
                  )}
                </div>
              ) : (
                <div className="text-[13px] text-slate-300">
                  Chưa có tia sáng chiếu vào lăng kính
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] font-mono-tabular text-slate-100">
                <span>
                  Tiêu cự <span className="italic font-sans">f</span> ={' '}
                  <strong className={metrics.isConverging ? 'text-sky-300' : 'text-pink-300'}>
                    {metrics.focalLengthCm > 0 ? '+' : ''}
                    {metrics.focalLengthCm.toFixed(1)} cm
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-500">·</span>
                <span className="font-sans text-slate-200">
                  {metrics.isConverging ? 'Tiêu điểm thật F\'' : 'Tiêu điểm ảo F\''}
                </span>
              </div>
            )}
          </div>

          {/* 1-line concise conclusion */}
          <p className="text-[13px] leading-relaxed text-slate-100 bg-slate-900 rounded-lg px-3 py-2 border border-slate-700/80">
            {simulation.conclusion}
          </p>

          {/* Subtle direct manipulation hint */}
          <p className="text-[12px] text-slate-300 leading-snug">
            Kéo thân để dời · Kéo vòng tròn ngoài hoặc bật &quot;Xoay 360°&quot; để xoay · Bấm công tắc đỏ.
          </p>
        </div>
      )}
    </aside>
  );
};
