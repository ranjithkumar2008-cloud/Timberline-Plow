import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundEngine } from './audio/soundEngine';
import { HudOverlay, TouchControlState } from './components/HudOverlay';
import { OutcomeModal, PauseModal } from './components/Modals';
import { TitleOverlay } from './components/TitleOverlay';
import { LEVELS } from './game/levels';
import { createRoundState, DEFAULT_UPGRADES, makeWeatherState, purchaseUpgrade } from './game/simulation';
import {
  CareerSave,
  loadCareerSave,
  resetCareerSave,
  writeCareerSave,
} from './game/storage';
import {
  GameOutcome,
  GamePhase,
  HudSnapshot,
  SimState,
  UpgradeKey,
  UpgradeLevels,
  WeatherKind,
} from './game/types';
import { WorldRenderer } from './scene/WorldRenderer';

function makeHudFromSim(sim: SimState): HudSnapshot {
  return {
    round: sim.round,
    levelName: sim.level.name,
    clearedPct: sim.clearedPct,
    targetPct: sim.targetPct,
    timeRemaining: sim.timeRemaining,
    score: sim.score,
    bestScore: sim.bestScore,
    snowBucks: sim.snowBucks,
    roundBucksEarned: sim.roundBucksEarned,
    multiplier: sim.multiplier,
    comboTimerRatio: 0,
    isDrifting: false,
    isBoosting: false,
    boostEnergy: sim.plow.boostEnergy,
    peakCombo: sim.peakCombo,
    blocksCleared: sim.blocksCleared,
    curbsCompleted: 0,
    curbsTotal: sim.priorityProgress.length,
    toastText: null,
    toastKey: 0,
    weatherKind: sim.weather.kind,
    weatherLabel: sim.weather.label,
    weatherSpeedPct: Math.round(sim.weather.speedMultiplier * 100),
    weatherVisibilityPct: Math.round(sim.weather.visibility * 100),
  };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const worldRef = useRef<WorldRenderer | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);

  const urlParams = new URLSearchParams(window.location.search);
  const demoEnd = urlParams.get('demo_end');
  const weatherOverride = urlParams.get('weather') as WeatherKind | null;
  const isDemoMode = demoEnd === 'victory' || demoEnd === 'defeat';

  const initialCareerRef = useRef<CareerSave>(loadCareerSave());
  const initialDistrict = Math.min(LEVELS.length, Math.max(1, initialCareerRef.current.highestDistrict));

  const initialSimRef = useRef<SimState>(
    (() => {
      const save = initialCareerRef.current;
      const sim = createRoundState({
        round: isDemoMode ? 1 : initialDistrict,
        score: demoEnd ? 4850 : 0,
        bestScore: Math.max(save.bestScore, demoEnd ? 4850 : 0),
        snowBucks: demoEnd === 'victory' ? 240 : save.snowBucks,
        blocksCleared: demoEnd === 'victory' ? 1 : save.blocksCleared,
        upgrades: isDemoMode ? { ...DEFAULT_UPGRADES } : { ...save.upgrades },
      });
      if (weatherOverride === 'flurry' || weatherOverride === 'squall' || weatherOverride === 'whiteout') {
        sim.weather = makeWeatherState(weatherOverride, 12, 1);
      }
      if (demoEnd === 'victory') {
        sim.clearedPct = 82;
        sim.peakCombo = 4;
        sim.outcome = 'victory';
      } else if (demoEnd === 'defeat') {
        sim.clearedPct = 54;
        sim.timeRemaining = 0;
        sim.outcome = 'defeat';
      }
      return sim;
    })(),
  );

  const [career, setCareer] = useState<CareerSave>(initialCareerRef.current);
  const [selectedDistrict, setSelectedDistrict] = useState<number>(initialDistrict);
  const [phase, setPhase] = useState<GamePhase>(() => {
    if (isDemoMode) return 'gameover';
    return urlParams.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [outcome, setOutcome] = useState<GameOutcome>(() => {
    if (demoEnd === 'victory') return 'victory';
    if (demoEnd === 'defeat') return 'defeat';
    return 'none';
  });
  const [upgrades, setUpgrades] = useState<UpgradeLevels>(
    isDemoMode ? { ...DEFAULT_UPGRADES } : { ...initialCareerRef.current.upgrades },
  );
  const [muted, setMuted] = useState(false);
  const [hud, setHud] = useState<HudSnapshot>(() => makeHudFromSim(initialSimRef.current));

  const careerRef = useRef<CareerSave>(career);
  const selectedDistrictRef = useRef<number>(selectedDistrict);
  const phaseRef = useRef<GamePhase>(phase);
  const upgradesRef = useRef<UpgradeLevels>(upgrades);
  const simRef = useRef<SimState>(initialSimRef.current);

  useEffect(() => {
    careerRef.current = career;
  }, [career]);

  useEffect(() => {
    selectedDistrictRef.current = selectedDistrict;
  }, [selectedDistrict]);

  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    document.body.dataset.outcome = outcome;
    worldRef.current?.setPhase(phase);
  }, [phase, outcome]);

  useEffect(() => {
    upgradesRef.current = upgrades;
    worldRef.current?.updateUpgrades(upgrades);
  }, [upgrades]);

  const handleSelectDistrict = useCallback((district: number) => {
    const save = careerRef.current;
    const clamped = Math.max(1, Math.min(LEVELS.length, Math.min(district, save.highestDistrict)));
    selectedDistrictRef.current = clamped;
    setSelectedDistrict(clamped);

    const previewSim = createRoundState({
      round: clamped,
      score: 0,
      bestScore: save.bestScore,
      snowBucks: save.snowBucks,
      blocksCleared: save.blocksCleared,
      upgrades: upgradesRef.current,
    });
    simRef.current = previewSim;
    worldRef.current?.resetSimState(previewSim);
    setHud(makeHudFromSim(previewSim));
  }, []);

  const startCampaignShift = useCallback(() => {
    soundRef.current?.unlock();
    const save = careerRef.current;
    const roundToPlay = selectedDistrictRef.current;
    const nextSim = createRoundState({
      round: roundToPlay,
      score: 0,
      bestScore: save.bestScore,
      snowBucks: save.snowBucks,
      blocksCleared: save.blocksCleared,
      upgrades: upgradesRef.current,
    });
    simRef.current = nextSim;
    worldRef.current?.updateUpgrades(upgradesRef.current);
    worldRef.current?.resetSimState(nextSim);
    setHud(makeHudFromSim(nextSim));
    setOutcome('none');
    setPhase('playing');
  }, []);

  const startNextRound = useCallback(() => {
    soundRef.current?.unlock();
    const cur = simRef.current;
    const nextRound = cur.round + 1;
    const cappedDistrict = Math.min(LEVELS.length, nextRound);
    selectedDistrictRef.current = cappedDistrict;
    setSelectedDistrict(cappedDistrict);

    const nextSim = createRoundState({
      round: nextRound,
      score: cur.score,
      bestScore: cur.bestScore,
      snowBucks: cur.snowBucks,
      blocksCleared: cur.blocksCleared,
      upgrades: upgradesRef.current,
    });
    simRef.current = nextSim;
    worldRef.current?.resetSimState(nextSim);
    setHud(makeHudFromSim(nextSim));
    setOutcome('none');
    setPhase('playing');
  }, []);

  const restartCurrentBlock = useCallback(() => {
    soundRef.current?.unlock();
    const cur = simRef.current;
    const nextSim = createRoundState({
      round: cur.round,
      score: cur.round === 1 ? 0 : cur.score,
      bestScore: cur.bestScore,
      snowBucks: cur.snowBucks,
      blocksCleared: cur.blocksCleared,
      upgrades: upgradesRef.current,
    });
    simRef.current = nextSim;
    worldRef.current?.resetSimState(nextSim);
    setHud(makeHudFromSim(nextSim));
    setOutcome('none');
    setPhase('playing');
  }, []);

  const returnToTitle = useCallback(() => {
    const save = careerRef.current;
    const nextBest = Math.max(save.bestScore, simRef.current.bestScore);
    const updatedSave: CareerSave = {
      ...save,
      bestScore: nextBest,
      snowBucks: isDemoMode ? save.snowBucks : simRef.current.snowBucks,
      upgrades: isDemoMode ? save.upgrades : { ...upgradesRef.current },
    };
    if (!isDemoMode) {
      writeCareerSave(updatedSave);
      careerRef.current = updatedSave;
      setCareer(updatedSave);
    }

    const district = Math.min(LEVELS.length, Math.max(1, updatedSave.highestDistrict));
    selectedDistrictRef.current = district;
    setSelectedDistrict(district);
    setUpgrades({ ...updatedSave.upgrades });
    upgradesRef.current = { ...updatedSave.upgrades };

    const nextSim = createRoundState({
      round: district,
      score: 0,
      bestScore: updatedSave.bestScore,
      snowBucks: updatedSave.snowBucks,
      blocksCleared: updatedSave.blocksCleared,
      upgrades: updatedSave.upgrades,
    });
    simRef.current = nextSim;
    worldRef.current?.updateUpgrades(updatedSave.upgrades);
    worldRef.current?.resetSimState(nextSim);
    setHud(makeHudFromSim(nextSim));
    setOutcome('none');
    setPhase('title');
  }, [isDemoMode]);

  const handleResetCareer = useCallback(() => {
    const freshSave = resetCareerSave(true);
    careerRef.current = freshSave;
    setCareer(freshSave);
    selectedDistrictRef.current = 1;
    setSelectedDistrict(1);
    upgradesRef.current = { ...freshSave.upgrades };
    setUpgrades({ ...freshSave.upgrades });

    const nextSim = createRoundState({
      round: 1,
      score: 0,
      bestScore: freshSave.bestScore,
      snowBucks: 0,
      blocksCleared: 0,
      upgrades: freshSave.upgrades,
    });
    simRef.current = nextSim;
    worldRef.current?.updateUpgrades(freshSave.upgrades);
    worldRef.current?.resetSimState(nextSim);
    setHud(makeHudFromSim(nextSim));
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!soundRef.current) return;
    soundRef.current.unlock();
    const nextMuted = soundRef.current.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleTouchInput = useCallback((next: TouchControlState) => {
    worldRef.current?.setTouchInput(next);
  }, []);

  const handleBuyUpgrade = useCallback(
    (key: UpgradeKey) => {
      soundRef.current?.unlock();
      const curSim = simRef.current;
      const res = purchaseUpgrade(upgradesRef.current, curSim.snowBucks, key);
      if (!res.purchased) return;

      curSim.snowBucks = res.snowBucks;
      upgradesRef.current = res.upgrades;
      setUpgrades(res.upgrades);
      worldRef.current?.updateUpgrades(res.upgrades);
      soundRef.current?.playUpgrade();
      setHud((prev) => ({ ...prev, snowBucks: res.snowBucks }));

      if (!isDemoMode) {
        const nextSave: CareerSave = {
          ...careerRef.current,
          snowBucks: res.snowBucks,
          upgrades: { ...res.upgrades },
        };
        writeCareerSave(nextSave);
        careerRef.current = nextSave;
        setCareer(nextSave);
      }
    },
    [isDemoMode],
  );

  // Mount isolated Three.js canvas once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new SoundEngine();
    soundRef.current = sound;

    const world = new WorldRenderer(mount, simRef.current, upgradesRef.current, sound, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        setMuted(sound.isMuted());
      },
      onPhaseRequest: (requestedPhase) => {
        setPhase(requestedPhase);
      },
      onRestartRequest: () => {
        restartCurrentBlock();
      },
      onOutcome: (endedSim) => {
        const prevSave = careerRef.current;
        const unlockedDistrict =
          endedSim.outcome === 'victory'
            ? Math.max(prevSave.highestDistrict, endedSim.round + 1)
            : prevSave.highestDistrict;
        const nextSave: CareerSave = {
          bestScore: Math.max(prevSave.bestScore, endedSim.bestScore),
          highestDistrict: unlockedDistrict,
          snowBucks: endedSim.snowBucks,
          blocksCleared: endedSim.blocksCleared,
          upgrades: { ...upgradesRef.current },
        };
        if (!isDemoMode) {
          writeCareerSave(nextSave);
          careerRef.current = nextSave;
          setCareer(nextSave);
        }

        setHud((prev) => ({
          ...prev,
          clearedPct: endedSim.clearedPct,
          score: endedSim.score,
          bestScore: nextSave.bestScore,
          snowBucks: endedSim.snowBucks,
          roundBucksEarned: endedSim.roundBucksEarned,
          peakCombo: endedSim.peakCombo,
          blocksCleared: endedSim.blocksCleared,
        }));
        setOutcome(endedSim.outcome);
        setPhase('gameover');
      },
    });
    worldRef.current = world;
    world.setPhase(phaseRef.current);

    return () => {
      world.dispose();
      sound.dispose();
      worldRef.current = null;
      soundRef.current = null;
    };
  }, [isDemoMode, restartCurrentBlock]);

  // Title Enter/Space start handshake
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (phaseRef.current === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startCampaignShift();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [startCampaignShift]);

  const upgradeTotal =
    career.upgrades.bladeWidth +
    career.upgrades.engineBoost +
    career.upgrades.heatedTires +
    career.upgrades.saltMelter;
  const hasCareerProgress =
    career.highestDistrict > 1 ||
    career.snowBucks > 0 ||
    career.blocksCleared > 0 ||
    upgradeTotal > 0;

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#182232]">
      {/* Isolated WebGL canvas mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {phase === 'title' && (
        <TitleOverlay
          bestScore={career.bestScore}
          highestDistrict={career.highestDistrict}
          selectedDistrict={selectedDistrict}
          careerBucks={career.snowBucks}
          blocksCleared={career.blocksCleared}
          hasCareerProgress={hasCareerProgress}
          muted={muted}
          onSelectDistrict={handleSelectDistrict}
          onStart={startCampaignShift}
          onResetCareer={handleResetCareer}
          onToggleMute={handleToggleMute}
        />
      )}

      {(phase === 'playing' || phase === 'paused') && (
        <HudOverlay
          hud={hud}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={() => setPhase('paused')}
          onRestart={restartCurrentBlock}
          onTouchInput={handleTouchInput}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          hud={hud}
          onResume={() => setPhase('playing')}
          onRestart={restartCurrentBlock}
          onTitle={returnToTitle}
        />
      )}

      {phase === 'gameover' && (
        <OutcomeModal
          outcome={outcome}
          hud={hud}
          upgrades={upgrades}
          onBuyUpgrade={handleBuyUpgrade}
          onNextOrRetry={outcome === 'victory' ? startNextRound : restartCurrentBlock}
          onTitle={returnToTitle}
        />
      )}
    </main>
  );
}
