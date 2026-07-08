
import React, { useState, useEffect } from 'react'; // useState, useEffect をインポート
import type { ParametersState, Parameter } from '../types';
import { PARAMETER_DEFINITIONS } from '../constants';
import { SliderInput } from './SliderInput';

interface ParameterControlsProps {
  parameters: ParametersState;
  initialParameters: ParametersState;
  onParametersChange: (newParams: ParametersState) => void;
  onReset: () => void;
  isRealtimeUpdateEnabled: boolean;
  onToggleRealtimeUpdate: (enabled: boolean) => void;
  onManualUpdate: (params: ParametersState) => void;
  isFluctuationMode: boolean; // 追加
  onToggleFluctuationMode: (enabled: boolean) => void; // 追加
  noiseIntensity: number; // 追加
  onChangeNoiseIntensity: (val: number) => void; // 追加
  cellCount: number; // 追加
  onChangeCellCount: (val: number) => void; // 追加
  isSdgMode: boolean; // 追加
  onToggleSdgMode: (enabled: boolean) => void; // 追加
  sdgCellDensity: number; // 追加
  onChangeSdgCellDensity: (val: number) => void; // 追加
  sdgAhlDegradation: number; // 追加
  onChangeSdgAhlDegradation: (val: number) => void; // 追加
  sdgLuxIStrength: number; // 追加
  onChangeSdgLuxIStrength: (val: number) => void; // 追加
}

export const ParameterControls: React.FC<ParameterControlsProps> = ({
  parameters,
  initialParameters,
  onParametersChange,
  onReset,
  isRealtimeUpdateEnabled,
  onToggleRealtimeUpdate,
  onManualUpdate,
  isFluctuationMode,
  onToggleFluctuationMode,
  noiseIntensity,
  onChangeNoiseIntensity,
  cellCount,
  onChangeCellCount,
  isSdgMode,
  onToggleSdgMode,
  sdgCellDensity,
  onChangeSdgCellDensity,
  sdgAhlDegradation,
  onChangeSdgAhlDegradation,
  sdgLuxIStrength,
  onChangeSdgLuxIStrength,
}) => {
  const [localParameters, setLocalParameters] = useState<ParametersState>(parameters); // 追加

  // parameters プロップが変更されたときに localParameters を同期
  useEffect(() => {
    setLocalParameters(parameters);
  }, [parameters]);

  // Check if current parameters are different from initial parameters (for Reset button)
  const hasParametersChanged = Object.keys(localParameters).some(
    (key) => localParameters[key as keyof ParametersState] !== initialParameters[key as keyof ParametersState]
  );

  // Check if local parameters are different from App's parameters (for Update button)
  const hasUnsavedChanges = Object.keys(localParameters).some( // 追加
    (key) => localParameters[key as keyof ParametersState] !== parameters[key as keyof ParametersState]
  );

  const handleChange = (paramId: keyof ParametersState, value: number) => {
    const newLocalParams = {
      ...localParameters,
      [paramId]: value,
    };
    setLocalParameters(newLocalParams); // ローカルstateを更新

    if (isRealtimeUpdateEnabled) {
      onParametersChange(newLocalParams); // リアルタイム更新が有効なら親に伝播
    }
  };

  const handleUpdateClick = () => { // 追加
    onManualUpdate(localParameters); // 手動更新ボタンが押されたら親にローカルstateを伝播
  };

  return (
    <div className="space-y-6 p-1 rounded-lg bg-gray-800">
      <h2 className="text-xl font-semibold text-center text-teal-300 mb-4 border-b border-gray-700 pb-2">
        Model Parameters
      </h2>

      {/* リアルタイム更新トグルスイッチ */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-gray-300 text-lg">リアルタイム更新</span>
        <label htmlFor="realtime-toggle" className="flex items-center cursor-pointer">
          <div className={"relative " + (isRealtimeUpdateEnabled ? 'is-checked' : '')}>
            <input
              type="checkbox"
              id="realtime-toggle"
              className="sr-only"
              checked={isRealtimeUpdateEnabled}
              onChange={(e) => onToggleRealtimeUpdate(e.target.checked)}
            />
            <div className="block bg-gray-600 w-14 h-8 rounded-full"></div>
            <div className="dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition"></div>
          </div>
        </label>
      </div>

      {/* ゆらぎモードトグルスイッチ */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-gray-300 text-lg">ゆらぎモード (SDE)</span>
        <label htmlFor="fluctuation-toggle" className="flex items-center cursor-pointer">
          <div className={"relative " + (isFluctuationMode ? 'is-checked' : '')}>
            <input
              type="checkbox"
              id="fluctuation-toggle"
              className="sr-only"
              checked={isFluctuationMode}
              onChange={(e) => onToggleFluctuationMode(e.target.checked)}
            />
            <div className="block bg-gray-600 w-14 h-8 rounded-full"></div>
            <div className="dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition"></div>
          </div>
        </label>
      </div>

      {/* ゆらぎモード時のパラメータスライダー */}
      {isFluctuationMode && (
        <div className="space-y-4 p-3 bg-gray-900/50 rounded-lg border border-gray-700">
          <h3 className="text-sm font-semibold text-teal-400">ゆらぎの設定</h3>
          <SliderInput
            id="noiseIntensity"
            label="ゆらぎの強さ (\sigma)"
            description="ノイズの大きさ"
            value={noiseIntensity}
            min={0}
            max={20}
            step={0.1}
            onChange={onChangeNoiseIntensity}
          />
          <SliderInput
            id="cellCount"
            label="シミュレーション細胞数"
            description="同時に描画する細胞の数"
            value={cellCount}
            min={1}
            max={50}
            step={1}
            onChange={onChangeCellCount}
          />
        </div>
      )}

      {/* Diversity Generatorトグルスイッチ */}
      <div className="flex items-center justify-between mb-4">
        <span className="text-gray-300 text-lg">Diversity Generator (SDG)</span>
        <label htmlFor="sdg-toggle" className="flex items-center cursor-pointer">
          <div className={"relative " + (isSdgMode ? 'is-checked' : '')}>
            <input
              type="checkbox"
              id="sdg-toggle"
              className="sr-only"
              checked={isSdgMode}
              onChange={(e) => onToggleSdgMode(e.target.checked)}
            />
            <div className="block bg-gray-600 w-14 h-8 rounded-full"></div>
            <div className="dot absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition"></div>
          </div>
        </label>
      </div>

      {/* SDGモード時のパラメータスライダー */}
      {isSdgMode && (
        <div className="space-y-4 p-3 bg-gray-900/50 rounded-lg border border-gray-700">
          <h3 className="text-sm font-semibold text-teal-400">集団シグナリングの設定</h3>
          <SliderInput
            id="sdgCellDensity"
            label="\rho"
            description="細胞密度 (結合強度)"
            value={sdgCellDensity}
            min={0.1}
            max={20.0}
            step={0.1}
            onChange={onChangeSdgCellDensity}
          />
          <SliderInput
            id="sdgAhlDegradation"
            label="d_Z"
            description="AHL分解速度"
            value={sdgAhlDegradation}
            min={0.1}
            max={5.0}
            step={0.1}
            onChange={onChangeSdgAhlDegradation}
          />
          <SliderInput
            id="sdgLuxIStrength"
            label="\alpha_{luxI}"
            description="AHL合成活性"
            value={sdgLuxIStrength}
            min={0.1}
            max={5.0}
            step={0.1}
            onChange={onChangeSdgLuxIStrength}
          />
        </div>
      )}

      {PARAMETER_DEFINITIONS.map((paramDef: Parameter) => (
        <SliderInput
          key={paramDef.id}
          id={paramDef.id}
          label={paramDef.name}
          description={paramDef.description}
          value={localParameters[paramDef.id]} // localParameters を使用
          min={paramDef.min}
          max={paramDef.max}
          step={paramDef.step}
          onChange={(value) => handleChange(paramDef.id, value)}
        />
      ))}

      {/* 更新ボタン */}
      {!isRealtimeUpdateEnabled && ( // リアルタイム更新がオフの場合のみ表示
        <button
          onClick={handleUpdateClick}
          disabled={!hasUnsavedChanges} // 未保存の変更がある場合のみ有効
          className={`w-full mt-4 py-2 px-4 font-semibold rounded-lg shadow-md focus:outline-none focus:ring-2 focus:ring-opacity-75 transition duration-150 ease-in-out ${
            hasUnsavedChanges
              ? 'bg-blue-600 hover:bg-blue-700 text-white focus:ring-blue-500'
              : 'bg-gray-600 text-gray-400 cursor-not-allowed'
          }`}
        >
          更新
        </button>
      )}

      <button
        onClick={onReset}
        disabled={!hasParametersChanged}
        className={`w-full mt-6 py-2 px-4 font-semibold rounded-lg shadow-md focus:outline-none focus:ring-2 focus:ring-opacity-75 transition duration-150 ease-in-out ${
          hasParametersChanged
            ? 'bg-red-600 hover:bg-red-700 text-white focus:ring-red-500'
            : 'bg-gray-600 text-gray-400 cursor-not-allowed'
        }`}
      >
        Reset Parameters
      </button>
    </div>
  );
};
