import React, { useEffect, useRef } from 'react';
import { useReducedMotion, useSpring } from 'motion/react';

interface RollingNumberProps {
  value: number;
  decimals?: number;
  className?: string;
}

/**
 * 60fps spring-interpolated numeric readout that writes directly to a text node
 * without React re-renders per frame, snapping immediately under reduced motion.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  decimals = 1,
  className = '',
}) => {
  const prefersReduced = useReducedMotion();
  const safeValue = Number.isFinite(value) ? value : 0;
  const spring = useSpring(safeValue, {
    stiffness: 260,
    damping: 28,
    mass: 0.7,
  });
  const spanRef = useRef<HTMLSpanElement>(null);

  const formatNum = (n: number) => {
    if (decimals === 0) return String(Math.round(n));
    const fixed = n.toFixed(decimals);
    return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
  };

  useEffect(() => {
    if (prefersReduced) {
      spring.jump(safeValue);
      if (spanRef.current) {
        spanRef.current.textContent = formatNum(safeValue);
      }
      return;
    }
    spring.set(safeValue);
  }, [safeValue, prefersReduced, spring]);

  useEffect(() => {
    const unsubscribe = spring.on('change', (latest) => {
      if (spanRef.current) {
        spanRef.current.textContent = formatNum(latest);
      }
    });
    return unsubscribe;
  }, [spring, decimals]);

  return (
    <span ref={spanRef} className={`tabular-nums ${className}`.trim()}>
      {formatNum(safeValue)}
    </span>
  );
};
