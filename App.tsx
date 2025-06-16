import React, { useState, useEffect, useCallback, useRef } from 'react';
import 'katex/dist/katex.min.css';
import katex from 'katex';
import { ParameterControls } from './components/ParameterControls';
import { PhasePlanePlot } from './components/PhasePlanePlot';
import { TimeCoursePlot } from './components/TimeCoursePlot';
import { Spinner } from './components/Spinner';
import { useOdeSolver } from './hooks/useOdeSolver';
import type { ParametersState, TrajectoryPoint } from './types';
import { INITIAL_PARAMETERS, PLOT_DOMAIN, ODE_CONFIG } from './constants';

const App: React.FC = () => {
  const [parameters, setParameters] = useState<ParametersState>(INITIAL_PARAMETERS);
  const [trajectoryStartPoint, setTrajectoryStartPoint] = useState<TrajectoryPoint | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true); // Start true for initial calculation
  const [isRealtimeUpdateEnabled, setIsRealtimeUpdateEnabled] = useState<boolean>(true); // 追加
  const [updateTrigger, setUpdateTrigger] = useState<number>(0); // 追加

  const handleParametersChange = useCallback((newParams: ParametersState) => {
    // リアルタイム更新が有効な場合のみ、Appのparameters stateを更新
    if (isRealtimeUpdateEnabled) {
      setIsLoading(true);
      setParameters(newParams);
    }
  }, [isRealtimeUpdateEnabled]); // isRealtimeUpdateEnabled を依存配列に追加

  const handleResetParameters = useCallback(() => {
    setIsLoading(true);
    setParameters(INITIAL_PARAMETERS);
    setTrajectoryStartPoint(null);
    setUpdateTrigger(prev => prev + 1); // リセット時も更新をトリガー
  }, []);

  const handleManualUpdate = useCallback((paramsToUpdate: ParametersState) => { // 追加
    setIsLoading(true);
    setParameters(paramsToUpdate); // ParameterControlsから渡された最新のパラメータで更新
    setUpdateTrigger(prev => prev + 1); // useOdeSolverを再トリガー
  }, []);

  const handlePhasePlaneClick = useCallback((point: TrajectoryPoint) => {
    setIsLoading(true);
    setTrajectoryStartPoint(point);
  }, []);

  const {
    vectorFieldData,
    xNullclineData,
    yNullclineData,
    fixedPointsData,
    trajectoryData,
    timeCourseData,
  } = useOdeSolver({
    parameters,
    plotDomain: PLOT_DOMAIN,
    odeConfig: ODE_CONFIG,
    trajectoryStartPoint,
    updateTrigger, // 新しいプロップとして追加
  });
  
  useEffect(() => {
    // This effect runs after the state updates and useOdeSolver has (re)computed.
    // It's a way to turn off the loading indicator after computations are reflected.
    if (isLoading) {
      // Give a brief moment for React to render changes before hiding spinner
      const timer = setTimeout(() => {
        setIsLoading(false);
      }, 50); // Adjust timeout as needed, or use a more sophisticated loading pattern
      return () => clearTimeout(timer);
    }
  }, [isLoading, vectorFieldData, xNullclineData, yNullclineData, fixedPointsData, trajectoryData, timeCourseData]); // Depend on data to ensure it's updated

  // Initial load
  useEffect(() => {
    setIsLoading(true); // Ensure loading is true for the very first calculation
    // Data calculation is triggered by useOdeSolver based on initial states
    // The general useEffect above will handle turning off isLoading.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

      {isLoading && <Spinner />}

      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel: Controls */}
        <div className="w-1/3 p-4 overflow-y-auto bg-gray-800 shadow-md border-r border-gray-700 space-y-6">
          <ParameterControls
            parameters={parameters}
            onParametersChange={handleParametersChange}
            onReset={handleResetParameters}
            initialParameters={INITIAL_PARAMETERS}
            isRealtimeUpdateEnabled={isRealtimeUpdateEnabled} // 新しいプロップ
            onToggleRealtimeUpdate={setIsRealtimeUpdateEnabled} // 新しいプロップ
            onManualUpdate={handleManualUpdate} // 新しいプロップ
          />
        </div>

        {/* Right Panel: Visualizations */}
        <div className="w-2/3 flex flex-col p-4 space-y-4 overflow-hidden">
          <div className="flex-1 bg-gray-800 p-2 rounded-lg shadow-inner min-h-0"> {/* min-h-0 is crucial for flex item to shrink */}
            {/* <h2 className="text-xl font-semibold mb-2 text-center text-teal-300">Phase Plane</h2> */}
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
          <div className="flex-1 bg-gray-800 p-2 rounded-lg shadow-inner min-h-0">
            {/* <h2 className="text-xl font-semibold mb-2 text-center text-teal-300">Time-Course</h2> */}
            <TimeCoursePlot
              timeCourseData={timeCourseData}
              tMax={PLOT_DOMAIN.tMax}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default App;
