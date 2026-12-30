import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';

interface Props {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  className?: string;
}

export const BarcodeCanvas: React.FC<Props> = ({
  value,
  height = 54,
  width = 1.8,
  displayValue = true,
  className = '',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (!svgRef.current || !value.trim()) return;
    try {
      JsBarcode(svgRef.current, value.trim(), {
        format: 'CODE128',
        width,
        height,
        displayValue,
        fontSize: 13,
        margin: 6,
        background: '#ffffff',
        lineColor: '#111827',
      });
    } catch {
      // ignore invalid characters
    }
  }, [value, height, width, displayValue]);

  if (!value.trim()) return null;

  return <svg ref={svgRef} className={`max-w-full bg-white rounded ${className}`} />;
};
