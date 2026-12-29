import { memo, useEffect, useRef, useState } from 'react';
import { ResponsiveContainer as RechartsResponsiveContainer } from 'recharts';

// Drop-in replacement for recharts' ResponsiveContainer.
//
// Charts that are off screen (scrolled away, or on a hidden tab) keep showing their
// last drawing and are NOT re-rendered when filters change; they update as soon as
// they come within ~400px of the viewport. Redrawing every chart on a page on every
// filter change was the main cause of filter lag on chart-heavy pages (CPO Trends).
// Off screen, the comparison says "unchanged", so React keeps the last drawing.
const Chart = memo(
  function Chart({ visible, ...props }) {
    return visible ? <RechartsResponsiveContainer width="100%" height="100%" {...props} /> : null;
  },
  (_previous, next) => !next.visible,
);

export function ResponsiveContainer({ width = '100%', height = '100%', minHeight, minWidth, aspect, className, style, ...rest }) {
  const boxRef = useRef(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');

  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver((entries) => setVisible(entries[0].isIntersecting), { rootMargin: '400px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={boxRef}
      className={className}
      style={{
        width,
        height: aspect ? undefined : height,
        minHeight,
        minWidth,
        aspectRatio: aspect || undefined,
        ...style,
      }}
    >
      <Chart visible={visible} aspect={aspect} {...rest} />
    </div>
  );
}
