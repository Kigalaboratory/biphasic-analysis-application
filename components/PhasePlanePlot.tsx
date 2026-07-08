
import React, { useRef, useEffect } from 'react';
import Plotly from 'plotly.js-dist-min'; // Using dist-min for smaller bundle
import type { PlotlyData, PlotlyLayout, TrajectoryPoint } from '../types';
// import { COLORS } from '../constants'; // COLORS is not used in this file directly in the provided snippet

interface PhasePlanePlotProps {
  vectorFieldData: PlotlyData[] | null;
  xNullclineData: PlotlyData | null;
  yNullclineData: PlotlyData | null;
  fixedPointsData: PlotlyData | null;
  trajectoryData: PlotlyData[] | PlotlyData | null;
  onClick: (point: TrajectoryPoint) => void;
  xDomain: [number, number];
  yDomain: [number, number];
}

export const PhasePlanePlot: React.FC<PhasePlanePlotProps> = ({
  vectorFieldData,
  xNullclineData,
  yNullclineData,
  fixedPointsData,
  trajectoryData,
  onClick,
  xDomain,
  yDomain,
}) => {
  const plotRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (plotRef.current) {
      const data: PlotlyData[] = [];
      if (vectorFieldData) data.push(...vectorFieldData);
      if (xNullclineData) data.push(xNullclineData);
      if (yNullclineData) data.push(yNullclineData);
      if (fixedPointsData) data.push(fixedPointsData);
      if (trajectoryData) {
        if (Array.isArray(trajectoryData)) {
          data.push(...trajectoryData);
        } else {
          data.push(trajectoryData);
        }
      }

      const layout: Partial<PlotlyLayout> = {
        xaxis: { 
          title: { text: 'x', font: { color: '#CBD5E0' } }, 
          range: xDomain, 
          zeroline: true, 
          gridcolor: '#4A5568', 
          linecolor: '#CBD5E0', 
          tickfont: { color: '#CBD5E0' },
          fixedrange: true, // Prevents zoom/pan by default
          constrain: 'domain', // 追加: 軸の範囲を[0,5]に固定し、はみ出た部分は余白にする
        },
        yaxis: { 
          title: { text: 'y', font: { color: '#CBD5E0' } }, 
          range: yDomain, 
          zeroline: true, 
          gridcolor: '#4A5568', 
          linecolor: '#CBD5E0',
          tickfont: { color: '#CBD5E0' },
          fixedrange: true,
          scaleanchor: 'x', // 追加: x軸のスケールに固定
          scaleratio: 1,    // 追加: 比率を1:1に固定
          constrain: 'domain', // 追加: 軸の範囲を固定
        },
        title: { // 追加
          text: 'Phase Plane - クリックで経時変化を表示',
          font: { color: '#E2E8F0', size: 20 },
          x: 0.05, // グラフの左端から5%の位置
          xanchor: 'left',
          y: 0.95, // グラフの上端から5%の位置
          yanchor: 'top'
        },
        showlegend: true,
        legend: {
          bgcolor: 'rgba(42,52,65,0.8)',
          font: { color: '#E2E8F0' },
          orientation: 'h',
          yanchor: 'top', // 変更
          y: 0.98, // 変更
          xanchor: 'right',
          x: 1
        },
        margin: { l: 50, r: 20, b: 50, t: 50, pad: 4 }, // t: 30 から 50 に変更
        paper_bgcolor: '#1A202C',
        plot_bgcolor: '#2D3748',
        autosize: true,
      };

      Plotly.react(plotRef.current, data, layout, {responsive: true});

      // Handle click events for trajectories
      (plotRef.current as any).on('plotly_click', (eventData: any) => {
        if (eventData.points.length > 0) {
          const point = eventData.points[0];
          const x = typeof point.x === 'number' ? point.x : parseFloat(String(point.x));
          const y = typeof point.y === 'number' ? point.y : parseFloat(String(point.y));
          if (!isNaN(x) && !isNaN(y)) {
             onClick({ x, y });
          }
        }
      });

      // 画面サイズの変更を検知してPlotlyを再描画（正方形サイズの再計算）
      const resizeObserver = new ResizeObserver(() => {
        if (plotRef.current) {
          Plotly.Plots.resize(plotRef.current);
        }
      });
      resizeObserver.observe(plotRef.current);

      // Cleanup Plotly event listener and ResizeObserver
      return () => {
        resizeObserver.disconnect();
        if (plotRef.current) {
          Plotly.purge(plotRef.current);
        }
      };
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vectorFieldData, xNullclineData, yNullclineData, fixedPointsData, trajectoryData, xDomain, yDomain]); // onClick is stable due to useCallback

  return <div ref={plotRef} className="w-full h-full min-h-[300px]"></div>;
};
