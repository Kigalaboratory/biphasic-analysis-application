import React, { useState, useEffect, useCallback, useRef } from 'react';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import { ParameterControls } from './components/ParameterControls';
import { PhasePlanePlot } from './components/PhasePlanePlot';
import { TimeCoursePlot } from './components/TimeCoursePlot';
import { useOdeSolver } from './hooks/useOdeSolver';
import type { ParametersState, TrajectoryPoint } from './types';
import { INITIAL_PARAMETERS, PLOT_DOMAIN, ODE_CONFIG } from './constants';

const App: React.FC = () => {
  const [parameters, setParameters] = useState<ParametersState>(INITIAL_PARAMETERS);
  const [trajectoryStartPoint, setTrajectoryStartPoint] = useState<TrajectoryPoint | null>(null);
  const [isRealtimeUpdateEnabled, setIsRealtimeUpdateEnabled] = useState<boolean>(true); // 追加
  const [updateTrigger, setUpdateTrigger] = useState<number>(0); // 追加
  const [isFluctuationMode, setIsFluctuationMode] = useState<boolean>(false); // 追加
  const [noiseIntensity, setNoiseIntensity] = useState<number>(2.0); // 追加
  const [cellCount, setCellCount] = useState<number>(20); // 追加
  const [isSdgMode, setIsSdgMode] = useState<boolean>(false); // 追加
  const [sdgCellDensity, setSdgCellDensity] = useState<number>(2.0); // 追加
  const [sdgAhlDegradation, setSdgAhlDegradation] = useState<number>(1.0); // 追加
  const [sdgLuxIStrength, setSdgLuxIStrength] = useState<number>(1.0); // 追加
  const [currentTimeStep, setCurrentTimeStep] = useState<number>(0); // 追加
  const [isPlaying, setIsPlaying] = useState<boolean>(false); // 追加
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(5); // 追加: 再生速度 (デフォルト5x)

  // SDGモードのアニメーション再生
  useEffect(() => {
    let intervalId: NodeJS.Timeout;
    if (isPlaying && isSdgMode) {
      const totalSteps = Math.ceil(PLOT_DOMAIN.tMax / ODE_CONFIG.dt);
      intervalId = setInterval(() => {
        setCurrentTimeStep((prev) => {
          if (prev >= totalSteps) {
            return 0; // ループ再生
          }
          return Math.min(totalSteps, prev + playbackSpeed);
        });
      }, 50); // 50msごとにステップ更新
    }
    return () => {
      if (intervalId) clearInterval(intervalId);
    };
  }, [isPlaying, isSdgMode, playbackSpeed]);

  // モード切り替え時や、クリックされたときに時間ステップをリセット
  useEffect(() => {
    setCurrentTimeStep(0);
    setIsPlaying(false);
  }, [isSdgMode, trajectoryStartPoint]);

  // SDGモードの切り替えハンドラー。Hill係数を自動で調整する
  const handleToggleSdgMode = useCallback((enabled: boolean) => {
    setIsSdgMode(enabled);
    setParameters(prev => ({
      ...prev,
      nx: enabled ? 4.0 : 8.0,
      ny: enabled ? 4.0 : 8.0,
    }));
    setUpdateTrigger(prev => prev + 1); // グラフの再描画をトリガー
  }, []);

  const handleParametersChange = useCallback((newParams: ParametersState) => {
    // リアルタイム更新が有効な場合のみ、Appのparameters stateを更新
    if (isRealtimeUpdateEnabled) {
      setParameters(newParams);
    }
  }, [isRealtimeUpdateEnabled]); // isRealtimeUpdateEnabled を依存配列に追加

  const handleResetParameters = useCallback(() => {
    setParameters(INITIAL_PARAMETERS);
    setTrajectoryStartPoint(null);
    setUpdateTrigger(prev => prev + 1); // リセット時も更新をトリガー
  }, []);

  const handleManualUpdate = useCallback((paramsToUpdate: ParametersState) => { // 追加
    setParameters(paramsToUpdate); // ParameterControlsから渡された最新のパラメータで更新
    setUpdateTrigger(prev => prev + 1); // useOdeSolverを再トリガー
  }, []);

  const handlePhasePlaneClick = useCallback((point: TrajectoryPoint) => {
    setTrajectoryStartPoint(point);
  }, []);

  const {
    vectorFieldData,
    xNullclineData,
    yNullclineData,
    fixedPointsData,
    trajectoryData,
    timeCourseData,
    ahlHistory,
  } = useOdeSolver({
    parameters,
    plotDomain: PLOT_DOMAIN,
    odeConfig: ODE_CONFIG,
    trajectoryStartPoint,
    updateTrigger, // 新しいプロップとして追加
    isFluctuationMode, // 追加
    noiseIntensity, // 追加
    cellCount, // 追加
    isSdgMode, // 追加
    sdgCellDensity, // 追加
    sdgAhlDegradation, // 追加
    sdgLuxIStrength, // 追加
    currentTimeStep, // 追加
  });

  const formulaRef1 = useRef<HTMLDivElement>(null);
  const formulaRef2 = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (formulaRef1.current) {
      katex.render(
        "\\frac{dx}{dt} = \\frac{\\alpha_x}{1 + (y/K_{dy})^{n_y}} - d_x x + I_x",
        formulaRef1.current,
        {
          throwOnError: false,
          displayMode: false, // For inline math
        }
      );
    }
    if (formulaRef2.current) {
      katex.render(
        "\\frac{dy}{dt} = \\frac{\\alpha_y}{1 + (x/K_{dx})^{n_x}} - d_y y + I_y",
        formulaRef2.current,
        {
          throwOnError: false,
          displayMode: false, // For inline math
        }
      );
    }
  }, []);


  return (
    <div className="flex flex-col h-screen bg-gray-900 text-gray-100 font-sans">
      <header className="bg-gray-800 p-4 shadow-lg">
        <div className="flex items-center justify-between flex-wrap">
          <div className="flex items-center">
            <h1 className="text-3xl font-bold text-teal-400">Phaseplane System Analyzer</h1>
            <div className="flex text-gray-300 text-xl mt-2 ml-4 space-x-4">
              <div ref={formulaRef1}></div>
              <div ref={formulaRef2}></div>
            </div>
          </div>
          <div className="flex items-center space-x-4">
            <a href="https://github.com/nishipippi/biphasic-analysis-application" target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-teal-400">
              <svg className="w-8 h-8" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"/>
              </svg>
            </a>
            <a href="https://nishipippi.github.io/" target="_blank" rel="noopener noreferrer" className="text-gray-300 hover:text-teal-400">
              <svg className="w-8 h-8" viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg">
                <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/>
              </svg>
            </a>
          </div>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden p-4 space-x-4">
        <div className="w-1/4 overflow-y-auto bg-gray-800 rounded-lg shadow-md border border-gray-700 p-2 space-y-6">
          <ParameterControls
            parameters={parameters}
            onParametersChange={handleParametersChange}
            onReset={handleResetParameters}
            initialParameters={INITIAL_PARAMETERS}
            isRealtimeUpdateEnabled={isRealtimeUpdateEnabled}
            onToggleRealtimeUpdate={setIsRealtimeUpdateEnabled}
            onManualUpdate={handleManualUpdate}
            isFluctuationMode={isFluctuationMode}
            onToggleFluctuationMode={setIsFluctuationMode}
            noiseIntensity={noiseIntensity}
            onChangeNoiseIntensity={setNoiseIntensity}
            cellCount={cellCount}
            onChangeCellCount={setCellCount}
            isSdgMode={isSdgMode} // 追加
            onToggleSdgMode={handleToggleSdgMode} // 追加
            sdgCellDensity={sdgCellDensity} // 追加
            onChangeSdgCellDensity={setSdgCellDensity} // 追加
            sdgAhlDegradation={sdgAhlDegradation} // 追加
            onChangeSdgAhlDegradation={setSdgAhlDegradation} // 追加
            sdgLuxIStrength={sdgLuxIStrength} // 追加
            onChangeSdgLuxIStrength={setSdgLuxIStrength} // 追加
          />
        </div>
        
        <div className="w-1/3 flex flex-col space-y-4">
          <div className="flex-1 bg-gray-800 p-2 rounded-lg shadow-inner min-h-0 flex items-center justify-center">
            <PhasePlanePlot
              vectorFieldData={vectorFieldData}
              xNullclineData={xNullclineData}
              yNullclineData={yNullclineData}
              fixedPointsData={fixedPointsData}
              trajectoryData={trajectoryData}
              onClick={handlePhasePlaneClick}
              xDomain={[PLOT_DOMAIN.xMin, PLOT_DOMAIN.xMax]}
              yDomain={[PLOT_DOMAIN.yMin, PLOT_DOMAIN.yMax]}
            />
          </div>

          {/* SDG再生コントロールパネル */}
          {isSdgMode && trajectoryStartPoint && (
            <div className="bg-gray-800 p-3 rounded-lg shadow-md border border-gray-700 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3">
                  <button
                    onClick={() => setIsPlaying(!isPlaying)}
                    className="px-4 py-2 bg-teal-500 hover:bg-teal-600 active:bg-teal-700 text-white font-bold rounded-lg transition-colors flex items-center space-x-2"
                  >
                    {isPlaying ? (
                      <>
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>
                        <span>一時停止</span>
                      </>
                    ) : (
                      <>
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                        <span>再生</span>
                      </>
                    )}
                  </button>
                  
                  {/* 再生速度調整用ドロップダウン */}
                  <div className="flex items-center space-x-1.5 bg-gray-750 px-2 py-1 rounded border border-gray-700">
                    <span className="text-xs text-gray-400">速度:</span>
                    <select
                      value={playbackSpeed}
                      onChange={(e) => setPlaybackSpeed(parseInt(e.target.value))}
                      className="bg-gray-800 text-gray-200 text-xs rounded border border-gray-650 focus:outline-none focus:border-teal-500 cursor-pointer"
                    >
                      <option value={1}>1x</option>
                      <option value={2}>2x</option>
                      <option value={5}>5x (標準)</option>
                      <option value={10}>10x</option>
                      <option value={20}>20x</option>
                    </select>
                  </div>
                </div>
                
                <div className="flex flex-col items-end text-xs text-gray-300 space-y-0.5">
                  <div>
                    時間: <span className="text-teal-400 font-semibold">{(currentTimeStep * ODE_CONFIG.dt).toFixed(2)}s</span> / {PLOT_DOMAIN.tMax.toFixed(1)}s
                  </div>
                  <div>
                    AHL (Z): <span className="text-purple-400 font-semibold">{(ahlHistory?.[currentTimeStep] || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>
              
              <div className="flex items-center space-x-3">
                <input
                  type="range"
                  min={0}
                  max={Math.ceil(PLOT_DOMAIN.tMax / ODE_CONFIG.dt)}
                  value={currentTimeStep}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setCurrentTimeStep(parseInt(e.target.value));
                  }}
                  className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-teal-500"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 bg-gray-800 p-2 rounded-lg shadow-inner min-h-0 flex flex-col items-center justify-center">
          <TimeCoursePlot
            timeCourseData={timeCourseData}
            tMax={PLOT_DOMAIN.tMax}
          />
        </div>
      </div>
    </div>
  );
};

export default App;
