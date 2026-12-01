import { useCallback, useMemo, useState } from 'react';
import { BottomControlDock } from './components/BottomControlDock';
import { OpticsCanvas } from './components/OpticsCanvas';
import { TopInfoCard } from './components/TopInfoCard';
import { getPresetConfig } from './optics/presets';
import { simulateOptics } from './optics/raytracer';
import { LaserState, OpticalDeviceType, OpticState, PresetId } from './optics/types';

export default function App() {
  const initialPreset = useMemo(() => getPresetConfig('song-song'), []);

  const [laser, setLaser] = useState<LaserState>(initialPreset.laser);
  const [optic, setOptic] = useState<OpticState>(initialPreset.optic);
  const [activePreset, setActivePreset] = useState<PresetId | null>('song-song');
  const [showAnnotations, setShowAnnotations] = useState<boolean>(false);
  const [whiteDispersion, setWhiteDispersion] = useState<boolean>(false);
  const [isTopDown, setIsTopDown] = useState<boolean>(false);
  const [interactionMode, setInteractionMode] = useState<'move' | 'rotate'>('move');

  const simulation = useMemo(
    () =>
      simulateOptics(laser, optic, {
        showAnnotations,
        whiteDispersion,
      }),
    [laser, optic, showAnnotations, whiteDispersion],
  );

  const handleLaserChange = useCallback((next: LaserState) => {
    setLaser(next);
    setActivePreset(null);
  }, []);

  const handleOpticChange = useCallback((next: OpticState) => {
    setOptic(next);
    setActivePreset(null);
  }, []);

  const handleSelectDevice = useCallback((type: OpticalDeviceType) => {
    setOptic((prev) => ({
      ...prev,
      type,
      angle: 0,
    }));
    if (type !== 'prism') {
      setWhiteDispersion(false);
    }
    setActivePreset(null);
  }, []);

  const handleSelectPreset = useCallback((id: PresetId) => {
    const cfg = getPresetConfig(id);
    setLaser(cfg.laser);
    setOptic(cfg.optic);
    setWhiteDispersion(cfg.whiteDispersion);
    setActivePreset(id);
  }, []);

  const handleIorChange = useCallback((ior: number) => {
    setOptic((prev) => ({ ...prev, ior }));
  }, []);

  const handleLaserAngleChange = useCallback((angle: number) => {
    setLaser((prev) => ({ ...prev, angle }));
    setActivePreset(null);
  }, []);

  const handleOpticAngleChange = useCallback((angle: number) => {
    setOptic((prev) => ({ ...prev, angle }));
    setActivePreset(null);
  }, []);

  const handleReset = useCallback(() => {
    const cfg = getPresetConfig('song-song');
    setLaser(cfg.laser);
    setOptic(cfg.optic);
    setShowAnnotations(false);
    setWhiteDispersion(false);
    setIsTopDown(false);
    setInteractionMode('move');
    setActivePreset('song-song');
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#05070B]">
      <OpticsCanvas
        laser={laser}
        optic={optic}
        simulation={simulation}
        showAnnotations={showAnnotations}
        isTopDown={isTopDown}
        interactionMode={interactionMode}
        onLaserChange={handleLaserChange}
        onOpticChange={handleOpticChange}
      />

      <TopInfoCard
        laser={laser}
        optic={optic}
        simulation={simulation}
        onIorChange={handleIorChange}
        onLaserAngleChange={handleLaserAngleChange}
        onOpticAngleChange={handleOpticAngleChange}
      />

      <BottomControlDock
        deviceType={optic.type}
        activePreset={activePreset}
        showAnnotations={showAnnotations}
        whiteDispersion={whiteDispersion}
        isTopDown={isTopDown}
        interactionMode={interactionMode}
        onSelectDevice={handleSelectDevice}
        onSelectPreset={handleSelectPreset}
        onToggleAnnotations={() => setShowAnnotations((v) => !v)}
        onToggleDispersion={() => setWhiteDispersion((v) => !v)}
        onToggleTopDown={() => setIsTopDown((v) => !v)}
        onChangeInteractionMode={setInteractionMode}
        onReset={handleReset}
      />
    </main>
  );
}
