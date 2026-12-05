import { useEffect, useRef, useState } from "react";

/**
 * Keeps the last `length` values of `value`, adding one each time `stamp` changes
 * (pass the poll's lastOk so each successful sample is recorded exactly once).
 */
export function useSeries(value, stamp, length = 60) {
  const ref = useRef({ stamp: 0, values: [] });
  const [series, setSeries] = useState([]);
  useEffect(() => {
    if (!stamp || value == null || ref.current.stamp === stamp) return;
    ref.current = { stamp, values: [...ref.current.values, value].slice(-length) };
    setSeries(ref.current.values);
  }, [stamp, value, length]);
  return series;
}
