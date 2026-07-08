
import { useMemo } from 'react';
import type { ParametersState, TrajectoryPoint, TimePoint, PlotDomain, OdeConfig, PlotlyData } from '../types';
import { COLORS } from '../constants';

// ODE model: dx/dt and dy/dt
const odeModel = (
  x: number,
  y: number,
  params: ParametersState,
  ahl: number = 0,
  isSdgMode: boolean = false
): [number, number] => {
  const { alphaX, alphaY, Kdx, Kdy, nx, ny, dx, dy, Ix, Iy } = params;

  // Ensure Kdx and Kdy are not zero to avoid division by zero.
  const safeKdy = Math.max(Kdy, 1e-9);
  const safeKdx = Math.max(Kdx, 1e-9);

  if (isSdgMode) {
    // AHL (Z) によって活性化され、y (LacI) によって抑制されるプロモーター
    const Kz = 30.0;
    const nZ = 2.0;
    const Z_term = Math.pow(ahl / Kz, nZ);
    const y_term = Math.pow(y / safeKdy, ny);
    
    const dxdt = (alphaX * Z_term / (1 + y_term + Z_term)) - dx * x + Ix;
    const dydt = (alphaY / (1 + Math.pow(x / safeKdx, nx))) - dy * y + Iy;
    return [dxdt, dydt];
  } else {
    const dxdt = (alphaX / (1 + Math.pow(y / safeKdy, ny))) - dx * x + Ix;
    const dydt = (alphaY / (1 + Math.pow(x / safeKdx, nx))) - dy * y + Iy;
    return [dxdt, dydt];
  }
};

// 4th Order Runge-Kutta (RK4) solver
const rk4Solver = (
  initial: TrajectoryPoint,
  params: ParametersState,
  tMax: number,
  dt: number
): TimePoint[] => {
  const P = params;
  let x = initial.x;
  let y = initial.y;
  let t = 0;
  const results: TimePoint[] = [{ t, x, y }];

  while (t < tMax) {
    const [k1x, k1y] = odeModel(x, y, P);
    const [k2x, k2y] = odeModel(x + 0.5 * dt * k1x, y + 0.5 * dt * k1y, P);
    const [k3x, k3y] = odeModel(x + 0.5 * dt * k2x, y + 0.5 * dt * k2y, P);
    const [k4x, k4y] = odeModel(x + dt * k3x, y + dt * k3y, P);

    x += (dt / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
    y += (dt / 6) * (k1y + 2 * k2y + 2 * k3y + k4y);
    t += dt;
    
    // Ensure x and y stay within reasonable bounds if needed, e.g., non-negative
    x = Math.max(0, x);
    y = Math.max(0, y);

    results.push({ t, x, y });
    if (t + dt > tMax && t < tMax) { // ensure last step reaches tMax if dt doesn't align perfectly
        dt = tMax - t; 
    }
  }
  return results;
};

// Box-Muller transform for standard normal random variables
const boxMullerRandom = (): number => {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
};

// Euler-Maruyama SDE Solver
const eulerMaruyamaSolver = (
  initial: TrajectoryPoint,
  params: ParametersState,
  tMax: number,
  dt: number,
  noiseIntensity: number
): TimePoint[] => {
  const P = params;
  let x = initial.x;
  let y = initial.y;
  let t = 0;
  const results: TimePoint[] = [{ t, x, y }];

  while (t < tMax) {
    const [dxdt, dydt] = odeModel(x, y, P);
    
    const dWx = boxMullerRandom();
    const dWy = boxMullerRandom();

    x += dxdt * dt + noiseIntensity * Math.sqrt(dt) * dWx;
    y += dydt * dt + noiseIntensity * Math.sqrt(dt) * dWy;
    t += dt;

    x = Math.max(0, x);
    y = Math.max(0, y);

    results.push({ t, x, y });
    if (t + dt > tMax && t < tMax) {
      dt = tMax - t; 
    }
  }
  return results;
};

// coupled population solver for SDG Mode (SDE Euler-Maruyama)
const sdgSolver = (
  initial: TrajectoryPoint,
  params: ParametersState,
  tMax: number,
  dt: number,
  noiseIntensity: number,
  cellCount: number,
  cellDensity: number,
  ahlDegradation: number,
  luxIStrength: number
): { cells: TimePoint[][]; ahl: number[] } => {
  const P = params;
  const N = cellCount;
  
  // 各細胞の初期配置に微小ノイズを加える
  const cells: TimePoint[][] = Array.from({ length: N }, () => {
    const noiseX = (Math.random() - 0.5) * 0.2;
    const noiseY = (Math.random() - 0.5) * 0.2;
    return [{ t: 0, x: Math.max(0, initial.x + noiseX), y: Math.max(0, initial.y + noiseY) }];
  });
  
  // AHLの初期値は0
  let Z = 0;
  const ahlHistory: number[] = [Z];
  
  let t = 0;
  const steps = Math.ceil(tMax / dt);
  
  for (let step = 0; step < steps; step++) {
    const currentCells = cells.map(cell => cell[cell.length - 1]);
    
    // 集団の平均y（LacI/LuxI）を計算してAHL合成率に反映
    const avgY = currentCells.reduce((sum, cell) => sum + cell.y, 0) / N;
    
    // AHLの時間発展: dZ/dt = cellDensity * luxIStrength * avgY - ahlDegradation * Z
    const dZdt = cellDensity * luxIStrength * avgY - ahlDegradation * Z;
    Z += dZdt * dt;
    Z = Math.max(0, Z);
    ahlHistory.push(Z);
    
    t += dt;
    
    // 各細胞の状態を更新 (SDE Euler-Maruyama)
    for (let i = 0; i < N; i++) {
      const cell = currentCells[i];
      const [dxdt, dydt] = odeModel(cell.x, cell.y, P, Z, true);
      
      const dWx = boxMullerRandom();
      const dWy = boxMullerRandom();
      
      const nextX = Math.max(0, cell.x + dxdt * dt + noiseIntensity * Math.sqrt(dt) * dWx);
      const nextY = Math.max(0, cell.y + dydt * dt + noiseIntensity * Math.sqrt(dt) * dWy);
      
      cells[i].push({ t, x: nextX, y: nextY });
    }
  }
  
  return { cells, ahl: ahlHistory };
};

interface OdeSolverProps {
  parameters: ParametersState;
  plotDomain: PlotDomain;
  odeConfig: OdeConfig;
  trajectoryStartPoint: TrajectoryPoint | null;
  updateTrigger?: number; // 新しいプロップとして追加
  isFluctuationMode?: boolean; // 追加
  noiseIntensity?: number; // 追加
  cellCount?: number; // 追加
  isSdgMode?: boolean; // 追加
  sdgCellDensity?: number; // 追加
  sdgAhlDegradation?: number; // 追加
  sdgLuxIStrength?: number; // 追加
  currentTimeStep?: number; // 追加
}

export const useOdeSolver = ({
  parameters,
  plotDomain,
  odeConfig,
  trajectoryStartPoint,
  updateTrigger = 0, // デフォルト値を追加
  isFluctuationMode = false, // 追加
  noiseIntensity = 2.0, // 追加
  cellCount = 20, // 追加
  isSdgMode = false, // 追加
  sdgCellDensity = 5.0, // 追加
  sdgAhlDegradation = 1.0, // 追加
  sdgLuxIStrength = 1.0, // 追加
  currentTimeStep = 0, // 追加
}: OdeSolverProps) => {

  const { xMin, xMax, yMin, yMax, tMax } = plotDomain;
  const { dt, vectorFieldGridDensity, nullclineGridDensity, fixedPointThreshold } = odeConfig;

  // SDGシミュレーションおよび通常のシミュレーションの実行
  const simulationResult = useMemo(() => {
    if (!trajectoryStartPoint) return null;
    if (isSdgMode) {
      return sdgSolver(
        trajectoryStartPoint,
        parameters,
        tMax,
        dt,
        noiseIntensity,
        cellCount,
        sdgCellDensity,
        sdgAhlDegradation,
        sdgLuxIStrength
      );
    } else if (isFluctuationMode) {
      const paths: TimePoint[][] = [];
      for (let i = 0; i < cellCount; i++) {
        paths.push(eulerMaruyamaSolver(trajectoryStartPoint, parameters, tMax, dt, noiseIntensity));
      }
      return { cells: paths, ahl: [] };
    } else {
      return { cells: [rk4Solver(trajectoryStartPoint, parameters, tMax, dt)], ahl: [] };
    }
  }, [
    trajectoryStartPoint,
    parameters,
    tMax,
    dt,
    updateTrigger,
    isSdgMode,
    isFluctuationMode,
    noiseIntensity,
    cellCount,
    sdgCellDensity,
    sdgAhlDegradation,
    sdgLuxIStrength,
  ]);

  const trajectories = simulationResult ? simulationResult.cells : null;
  const ahlHistory = simulationResult ? simulationResult.ahl : null;

  // 現在の時間ステップに対応するAHL濃度
  const currentAhl = useMemo(() => {
    if (!isSdgMode || !ahlHistory || ahlHistory.length === 0) return 0;
    const step = Math.min(currentTimeStep, ahlHistory.length - 1);
    return ahlHistory[step];
  }, [isSdgMode, ahlHistory, currentTimeStep]);

  const gridPoints = useMemo(() => {
    const xPoints: number[] = [];
    const yPoints: number[] = [];
    for (let i = 0; i <= nullclineGridDensity; i++) {
      xPoints.push(xMin + (i / nullclineGridDensity) * (xMax - xMin));
      yPoints.push(yMin + (i / nullclineGridDensity) * (yMax - yMin));
    }
    return { xPoints, yPoints };
  }, [xMin, xMax, yMin, yMax, nullclineGridDensity]);


  const derivativesGrid = useMemo(() => {
    const dxDtGrid: number[][] = [];
    const dyDtGrid: number[][] = [];
    const fixedPts: TrajectoryPoint[] = [];

    gridPoints.yPoints.forEach((yVal: number) => {
      const dxRow: number[] = [];
      const dyRow: number[] = [];
      gridPoints.xPoints.forEach((xVal: number) => {
        const [dxdt, dydt] = odeModel(xVal, yVal, parameters, currentAhl, isSdgMode);
        dxRow.push(dxdt);
        dyRow.push(dydt);
        if (Math.abs(dxdt) < fixedPointThreshold && Math.abs(dydt) < fixedPointThreshold) {
          fixedPts.push({ x: xVal, y: yVal });
        }
      });
      dxDtGrid.push(dxRow);
      dyDtGrid.push(dyRow);
    });
    return { dxDtGrid, dyDtGrid, fixedPts };
  }, [gridPoints, parameters, fixedPointThreshold, currentAhl, isSdgMode]);


  const vectorFieldData = useMemo<PlotlyData[] | null>(() => {
    const xVec: (number | null)[] = [];
    const yVec: (number | null)[] = [];
    // 矢印のサイズを調整するパラメータ
    const scaleFactor = Math.min(xMax - xMin, yMax - yMin) / vectorFieldGridDensity / 5;
    const arrowheadLength = scaleFactor * 0.3; // 矢頭の長さを本体の30%に
    const arrowheadAngle = Math.PI / 6; // 矢頭の開き角度 (30度)

    for (let i = 0; i < vectorFieldGridDensity; i++) {
      for (let j = 0; j < vectorFieldGridDensity; j++) {
        const x0 = xMin + (i / (vectorFieldGridDensity - 1)) * (xMax - xMin);
        const y0 = yMin + (j / (vectorFieldGridDensity - 1)) * (yMax - yMin);
        const [dx_dt, dy_dt] = odeModel(x0, y0, parameters, currentAhl, isSdgMode);
        
        const norm = Math.sqrt(dx_dt * dx_dt + dy_dt * dy_dt);
        if (norm === 0) continue; // ベクトルが0なら何も描画しない

        const arrowBodyLength = scaleFactor; // 矢印の本体の長さを固定にする
        
        const x1 = x0 + arrowBodyLength * (dx_dt / norm);
        const y1 = y0 + arrowBodyLength * (dy_dt / norm);

        // 1. 矢印の本体を描画
        xVec.push(x0, x1, null);
        yVec.push(y0, y1, null);

        // 2. 矢頭を計算して描画
        const angle = Math.atan2(dy_dt, dx_dt);
        
        // 矢頭の片側
        const x_head1 = x1 - arrowheadLength * Math.cos(angle - arrowheadAngle);
        const y_head1 = y1 - arrowheadLength * Math.sin(angle - arrowheadAngle);
        xVec.push(x1, x_head1, null);
        yVec.push(y1, y_head1, null);

        // 矢頭のもう片側
        const x_head2 = x1 - arrowheadLength * Math.cos(angle + arrowheadAngle);
        const y_head2 = y1 - arrowheadLength * Math.sin(angle + arrowheadAngle);
        xVec.push(x1, x_head2, null);
        yVec.push(y1, y_head2, null);
      }
    }
    return [{
      type: 'scattergl',
      x: xVec,
      y: yVec,
      mode: 'lines',
      name: 'Vector Field',
      line: { color: COLORS.vectorField, width: 1 },
      hoverinfo: 'none',
      showlegend: false,
    }];
  }, [parameters, xMin, xMax, yMin, yMax, vectorFieldGridDensity, currentAhl, isSdgMode]);

  const xNullclineData = useMemo<PlotlyData | null>(() => {
    return {
      type: 'contour',
      x: gridPoints.xPoints,
      y: gridPoints.yPoints,
      z: derivativesGrid.dxDtGrid,
      name: 'x-nullcline (dx/dt=0)',
      contours: {
        coloring: 'lines',
        showlines: true,
        type: 'constraint',
        operation: '=',
        value: 0,
      },
      line: { color: COLORS.xNullcline, width: 2 },
      showscale: false, // Do not show color scale for contour lines
      hoverinfo: 'name',
    };
  }, [gridPoints, derivativesGrid.dxDtGrid, parameters, updateTrigger]); // updateTrigger を追加

  const yNullclineData = useMemo<PlotlyData | null>(() => {
    return {
      type: 'contour',
      x: gridPoints.xPoints,
      y: gridPoints.yPoints,
      z: derivativesGrid.dyDtGrid,
      name: 'y-nullcline (dy/dt=0)',
      contours: {
        coloring: 'lines',
        showlines: true,
        type: 'constraint',
        operation: '=',
        value: 0,
      },
      line: { color: COLORS.yNullcline, width: 2 },
      showscale: false,
      hoverinfo: 'name',
    };
  }, [gridPoints, derivativesGrid.dyDtGrid, parameters, updateTrigger]); // updateTrigger を追加

  const fixedPointsData = useMemo<PlotlyData | null>(() => {
    if (derivativesGrid.fixedPts.length === 0) return null;
    return {
      type: 'scattergl',
      x: derivativesGrid.fixedPts.map(p => p.x),
      y: derivativesGrid.fixedPts.map(p => p.y),
      mode: 'markers',
      name: 'Fixed Points',
      marker: { color: COLORS.fixedPoint, size: 8, symbol: 'cross' },
      hoverinfo: 'text',
      text: derivativesGrid.fixedPts.map(p => `Fixed Point<br>x: ${p.x.toFixed(2)}, y: ${p.y.toFixed(2)}`),
    };
  }, [derivativesGrid.fixedPts, updateTrigger]); // updateTrigger を追加


  const trajectoryData = useMemo<PlotlyData[] | null>(() => {
    if (!trajectories) return null;

    if (isSdgMode) {
      const data: PlotlyData[] = [];
      // 1. 各細胞の履歴軌跡（極めて細く薄い線）
      trajectories.forEach((path, idx) => {
        data.push({
          type: 'scattergl',
          x: path.map(p => p.x),
          y: path.map(p => p.y),
          mode: 'lines',
          name: `Cell ${idx + 1} Path`,
          line: { color: COLORS.trajectory, width: 0.5 },
          opacity: 0.2,
          hoverinfo: 'skip',
          showlegend: false,
          legendgroup: 'Trajectories',
        });
      });
      
      // 2. 現在の時間ステップにおける細胞の位置（強調されたドット）
      const currentPoints = trajectories.map(path => {
        const step = Math.min(currentTimeStep, path.length - 1);
        return path[step];
      });
      
      data.push({
        type: 'scattergl',
        x: currentPoints.map(p => p.x),
        y: currentPoints.map(p => p.y),
        mode: 'markers',
        name: 'Cells (Current)',
        marker: { 
          color: '#00FF00', 
          size: 8, 
          symbol: 'circle', 
          line: { color: '#FFFFFF', width: 1 } 
        },
        hoverinfo: 'text',
        text: currentPoints.map((p, idx) => `Cell ${idx + 1}<br>x: ${p.x.toFixed(2)}<br>y: ${p.y.toFixed(2)}`),
        legendgroup: 'Cells',
        showlegend: true,
      });
      
      return data;
    } else if (isFluctuationMode) {
      return trajectories.map((path, idx) => ({
        type: 'scattergl',
        x: path.map(p => p.x),
        y: path.map(p => p.y),
        mode: 'lines',
        name: `Cell ${idx + 1}`,
        line: { color: COLORS.trajectory, width: 1 },
        opacity: 0.4,
        hoverinfo: 'skip',
        showlegend: false,
        legendgroup: 'Trajectory',
      }));
    } else {
      // 決定論的モード: 軌跡の「速度」をカラーマップで視覚化
      const path = trajectories[0];
      
      const speeds = path.map(p => {
        const [dxdt, dydt] = odeModel(p.x, p.y, parameters);
        return Math.sqrt(dxdt * dxdt + dydt * dydt);
      });

      // マーカーの間隔（点は重なりすぎないように2ステップ＝0.10秒おきに間引く）
      const subsampleInterval = 2;
      const subsampledX: number[] = [];
      const subsampledY: number[] = [];
      const subsampledSpeeds: number[] = [];
      const subsampledTexts: string[] = [];

      for (let i = 0; i < path.length; i += subsampleInterval) {
        subsampledX.push(path[i].x);
        subsampledY.push(path[i].y);
        subsampledSpeeds.push(speeds[i]);
        subsampledTexts.push(
          `t: ${path[i].t.toFixed(1)}s<br>x: ${path[i].x.toFixed(2)}<br>y: ${path[i].y.toFixed(2)}<br>速度: ${speeds[i].toFixed(2)}`
        );
      }

      return [
        // 1. 軌跡の「線」自体
        {
          type: 'scattergl',
          x: path.map(p => p.x),
          y: path.map(p => p.y),
          mode: 'lines',
          name: 'Trajectory (Path)',
          line: { color: COLORS.trajectory, width: 2 },
          hoverinfo: 'skip',
          legendgroup: 'Trajectory',
          showlegend: true,
        },
        // 2. 速度を表現する「ドットマーカー」
        {
          type: 'scattergl',
          x: subsampledX,
          y: subsampledY,
          mode: 'markers',
          name: 'Speed (Markers)',
          marker: {
            size: 6,
            color: subsampledSpeeds,
            colorscale: 'Viridis', // 黄色＝高速、紫＝低速（安定点付近）
            showscale: true,
            colorbar: {
              title: {
                text: '速度',
                font: { color: '#E2E8F0' }
              },
              thickness: 12,
              len: 0.5,
              y: 0.5,
              yanchor: 'middle',
              tickfont: { color: '#CBD5E0' }
            }
          },
          text: subsampledTexts,
          hoverinfo: 'text',
          legendgroup: 'Trajectory',
          showlegend: true,
        }
      ];
    }
  }, [trajectories, isFluctuationMode, isSdgMode, currentTimeStep, parameters]);

  const timeCourseData = useMemo<PlotlyData[] | null>(() => {
    if (!trajectories) return null;
    const data: PlotlyData[] = [];
    
    // 1. 各細胞のx(t)とy(t)
    trajectories.forEach((path, idx) => {
      data.push({
        type: 'scattergl',
        x: path.map(p => p.t),
        y: path.map(p => p.x),
        mode: 'lines',
        name: 'x(t)',
        line: { color: COLORS.xTimeCourse, width: (isFluctuationMode || isSdgMode) ? 1 : 2 },
        opacity: (isFluctuationMode || isSdgMode) ? 0.2 : 1.0,
        legendgroup: 'x(t)',
        showlegend: idx === 0,
      });
      data.push({
        type: 'scattergl',
        x: path.map(p => p.t),
        y: path.map(p => p.y),
        mode: 'lines',
        name: 'y(t)',
        line: { color: COLORS.yTimeCourse, width: (isFluctuationMode || isSdgMode) ? 1 : 2 },
        opacity: (isFluctuationMode || isSdgMode) ? 0.2 : 1.0,
        legendgroup: 'y(t)',
        showlegend: idx === 0,
      });
    });

    // 2. SDGモードの場合、AHLの Z(t) を追加 (右側2軸目)
    if (isSdgMode && ahlHistory && ahlHistory.length > 0) {
      const times = Array.from({ length: ahlHistory.length }, (_, i) => i * dt);
      data.push({
        type: 'scattergl',
        x: times,
        y: ahlHistory,
        mode: 'lines',
        name: 'AHL Z(t)',
        line: { color: COLORS.ahl, width: 3 },
        yaxis: 'y2',
        legendgroup: 'AHL',
        showlegend: true,
      });
    }

    return data;
  }, [trajectories, isFluctuationMode, isSdgMode, ahlHistory, dt]);

  return {
    vectorFieldData,
    xNullclineData,
    yNullclineData,
    fixedPointsData,
    trajectoryData,
    timeCourseData,
    ahlHistory,
  };
};
