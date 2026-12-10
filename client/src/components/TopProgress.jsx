import { useEffect, useRef, useState } from 'react';
import { onLoadingChange } from '../lib/loading';

/**
 * Thin gold bar at the very top of the screen while the app waits on the server or a page download.
 * Appears only if the wait passes 200 ms (no flicker on fast requests); creeps towards 90 %,
 * then completes and fades out.
 */
export function TopProgress() {
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timers = useRef({});

  useEffect(() => {
    const t = timers.current;
    const clear = () => {
      clearTimeout(t.show);
      clearInterval(t.creep);
      clearTimeout(t.hide);
    };
    const off = onLoadingChange((loading) => {
      clear();
      if (loading) {
        t.show = setTimeout(() => {
          setVisible(true);
          setWidth(12);
          t.creep = setInterval(() => setWidth((w) => (w < 90 ? w + (90 - w) * 0.08 : w)), 200);
        }, 200);
      } else {
        setWidth((w) => (w > 0 ? 100 : 0));
        t.hide = setTimeout(() => {
          setVisible(false);
          setWidth(0);
        }, 350);
      }
    });
    return () => {
      off();
      clear();
    };
  }, []);

  return (
    <div aria-hidden="true" className={`pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
      <div className="h-full bg-gradient-to-r from-gold-400 via-gold-300 to-maroon-500 shadow-[0_0_8px_rgba(201,162,74,.7)] transition-[width] duration-200 ease-out" style={{ width: `${width}%` }} />
    </div>
  );
}
