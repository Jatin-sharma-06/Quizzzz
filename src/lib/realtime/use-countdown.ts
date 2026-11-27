"use client";

import { useEffect, useState } from "react";

/**
 * Seconds left until a SERVER deadline (epoch ms). `offset` = serverNow - clientNow measured when the phase
 * arrived, so a wrong device clock cannot distort the countdown. Display only: the server enforces the deadline.
 */
export function useCountdown(deadline: number, offset: number): number {
  const calc = () => Math.max(0, Math.ceil((deadline - (Date.now() + offset)) / 1000));
  const [left, setLeft] = useState(calc);
  useEffect(() => {
    setLeft(calc());
    const t = setInterval(() => setLeft(calc()), 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, offset]);
  return left;
}
