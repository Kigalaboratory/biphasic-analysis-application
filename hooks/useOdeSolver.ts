
import { useMemo } from 'react';
import type { ParametersState, TrajectoryPoint, TimePoint, PlotDomain, OdeConfig, PlotlyData } from '../types';
import { COLORS } from '../constants';

// ODE model: dx/dt and dy/dt
const odeModel = (x: number, y: number, params: ParametersState): [number, number] => {
  const { alphaX, alphaY, Kdx, Kdy, nx, ny, dx, dy, Ix, Iy } = params;

  // Ensure Kdx and Kdy are not zero to avoid division by zero.
  // The constants already define min Kdx/Kdy as 0.1, so this check is mostly for safety.
  const safeKdy = Math.max(Kdy, 1e-9);
  const safeKdx = Math.max(Kdx, 1e-9);

  const dxdt = (alphaX / (1 + Math.pow(y / safeKdy, ny))) - dx * x + Ix;
  const dydt = (alphaY / (1 + Math.pow(x / safeKdx, nx))) - dy * y + Iy;
  
  return [dxdt, dydt];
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

interface OdeSolverProps {
  parameters: ParametersState;
  plotDomain: PlotDomain;
  odeConfig: OdeConfig;
  trajectoryStartPoint: TrajectoryPoint | null;
  updateTrigger?: number; // 新しいプロップとして追加
  isFluctuationMode?: boolean; // 追加
  noiseIntensity?: number; // 追加
  cellCount?: number; // 追加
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
}: OdeSolverProps) => {

  const { xMin, xMax, yMin, yMax, tMax } = plotDomain;
  const { dt, vectorFieldGridDensity, nullclineGridDensity, fixedPointThreshold } = odeConfig;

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
        const [dxdt, dydt] = odeModel(xVal, yVal, parameters);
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
  }, [gridPoints, parameters, fixedPointThreshold]);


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
        const [dx_dt, dy_dt] = odeModel(x0, y0, parameters);
        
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
  }, [parameters, xMin, xMax, yMin, yMax, vectorFieldGridDensity]);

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


  const trajectories = useMemo(() => {
    if (!trajectoryStartPoint) return null;
    if (isFluctuationMode) {
      const paths: TimePoint[][] = [];
      for (let i = 0; i < cellCount; i++) {
        paths.push(eulerMaruyamaSolver(trajectoryStartPoint, parameters, tMax, dt, noiseIntensity));
      }
      return paths;
    } else {
      return [rk4Solver(trajectoryStartPoint, parameters, tMax, dt)];
    }
  }, [trajectoryStartPoint, parameters, tMax, dt, updateTrigger, isFluctuationMode, noiseIntensity, cellCount]);

  const trajectoryData = useMemo<PlotlyData[] | null>(() => {
    if (!trajectories) return null;

    if (isFluctuationMode) {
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
  }, [trajectories, isFluctuationMode, parameters]);

  const timeCourseData = useMemo<PlotlyData[] | null>(() => {
    if (!trajectories) return null;
    const data: PlotlyData[] = [];
    trajectories.forEach((path, idx) => {
      data.push({
        type: 'scattergl',
        x: path.map(p => p.t),
        y: path.map(p => p.x),
        mode: 'lines',
        name: 'x(t)',
        line: { color: COLORS.xTimeCourse, width: isFluctuationMode ? 1 : 2 },
        opacity: isFluctuationMode ? 0.3 : 1.0,
        legendgroup: 'x(t)',
        showlegend: idx === 0,
      });
      data.push({
        type: 'scattergl',
        x: path.map(p => p.t),
        y: path.map(p => p.y),
        mode: 'lines',
        name: 'y(t)',
        line: { color: COLORS.yTimeCourse, width: isFluctuationMode ? 1 : 2 },
        opacity: isFluctuationMode ? 0.3 : 1.0,
        legendgroup: 'y(t)',
        showlegend: idx === 0,
      });
    });
    return data;
  }, [trajectories, isFluctuationMode]);

  return {
    vectorFieldData,
    xNullclineData,
    yNullclineData,
    fixedPointsData,
    trajectoryData,
    timeCourseData,
  };
};
