
import React, { useEffect, useRef } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

interface SliderInputProps {
  id: string;
  label: string;
  description: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
}

export const SliderInput: React.FC<SliderInputProps> = ({
  id,
  label,
  description,
  value,
  min,
  max,
  step,
  onChange,
}) => {
  const labelRef = useRef<HTMLLabelElement>(null);

  useEffect(() => {
    if (labelRef.current) {
      katex.render(label, labelRef.current, {
        throwOnError: false,
        displayMode: false,
      });
    }
  }, [label]);

  const handleSliderChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange(parseFloat(event.target.value));
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const numValue = parseFloat(event.target.value);
    if (!isNaN(numValue) && numValue >= min && numValue <= max) {
      onChange(numValue);
    } else if (event.target.value === "") {
        // Allow clearing input, could set to min or a default
        onChange(min);
    }
  };

  return (
    <div className="mb-4">
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center">
          <label htmlFor={id} ref={labelRef} className="block text-sm font-medium text-gray-300"></label>
          <span className="text-gray-400 ml-2">({description})</span>
        </div>
        <span className="text-teal-400 font-semibold">{value.toFixed(step.toString().includes('.') ? step.toString().split('.')[1].length : 2)}</span>
      </div>
      <div className="flex items-center space-x-3">
        <input
          type="range"
          id={id}
          name={id}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleSliderChange}
          className="w-full h-2 bg-gray-600 rounded-lg appearance-none cursor-pointer accent-teal-500"
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={handleInputChange}
          className="w-24 px-2 py-1 bg-gray-700 border border-gray-600 rounded-md text-sm text-right focus:ring-teal-500 focus:border-teal-500"
        />
      </div>
    </div>
  );
};
