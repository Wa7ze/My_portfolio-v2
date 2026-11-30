/*
 * The finished product (STORY.md "The finished product"): ONE shared landing page drawn in a fixed
 * design box and scaled into whatever screen shows it, so the developer's monitors (Section 4) and the
 * client's screen (Section 5) always show the identical design. The Section 3 mockup is the same
 * layout as a grey wireframe, so the viewer sees the mockup become the product.
 * No real words: text is drawn as text lines (also keeps RTL mirroring safe).
 */

/** The design box (= the client's / the main dev monitor's screen size). */
export const PRODUCT = { w: 216, h: 134 } as const;

/** One layout grid for both the wireframe and the finished page. */
const L = {
  nav: { h: 16 },
  text: { x: 12, y: 27 },
  button: { x: 12, y: 64, w: 46, h: 12 },
  image: { x: 110, y: 23, w: 94, h: 56 },
  cards: { y: 87, h: 40, x: 12, gap: 6, n: 3 },
} as const;
const cardW = (PRODUCT.w - L.cards.x * 2 - L.cards.gap * (L.cards.n - 1)) / L.cards.n;
const cardX = (i: number) => L.cards.x + i * (cardW + L.cards.gap);

function Frame({ w, h, children, kind }: { w: number; h: number; children: React.ReactNode; kind: string }) {
  return (
    <svg
      data-product={kind}
      width={w}
      height={h}
      viewBox={`0 0 ${PRODUCT.w} ${PRODUCT.h}`}
      preserveAspectRatio="xMidYMid slice"
    >
      {children}
    </svg>
  );
}

/**
 * The polished landing page. `uid` keeps its clip-path ids unique per instance (the checks compare
 * instances with the uid stripped).
 */
export function FinishedProduct({ w, h, uid }: { w: number; h: number; uid: string }) {
  const { image: im } = L;
  return (
    <Frame w={w} h={h} kind="finished">
      <defs>
        <clipPath id={`${uid}-img`}>
          <rect x={im.x} y={im.y} width={im.w} height={im.h} rx={6} />
        </clipPath>
        {[0, 1, 2].map((i) => (
          <clipPath key={i} id={`${uid}-card-${i}`}>
            <rect x={cardX(i)} y={L.cards.y} width={cardW} height={L.cards.h} rx={4} />
          </clipPath>
        ))}
      </defs>
      {/* Background: deep navy → violet, with soft glow blobs. */}
      <rect width={PRODUCT.w} height={PRODUCT.h} fill="url(#story-prod-bg)" />
      <ellipse cx={160} cy={40} rx={80} ry={50} fill="url(#story-glow-amber)" opacity={0.45} />
      <ellipse cx={30} cy={110} rx={70} ry={40} fill="url(#story-glow-cyan)" opacity={0.3} />

      {/* Navbar: glass bar, logo mark + word line, 3 links, a CTA pill. */}
      <rect width={PRODUCT.w} height={L.nav.h} className="fill-night-950" fillOpacity={0.55} />
      <rect y={L.nav.h - 0.5} width={PRODUCT.w} height={0.5} className="fill-ink" fillOpacity={0.15} />
      <rect x={10} y={4} width={8} height={8} rx={2.5} fill="url(#story-prod-btn)" />
      <rect x={12.5} y={6.5} width={3} height={3} rx={1} className="fill-night-950" fillOpacity={0.6} />
      <rect x={21} y={6.5} width={18} height={3} rx={1.5} className="fill-ink" />
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={92 + i * 22}
          y={7}
          width={16}
          height={2}
          rx={1}
          className="fill-ink-2"
          fillOpacity={0.8}
        />
      ))}
      <rect x={170} y={4} width={34} height={8} rx={4} className="fill-cyan" />
      <rect x={177} y={7} width={20} height={2} rx={1} className="fill-night-950" />

      {/* Hero text: eyebrow, 2 headline lines (the second in the accent gradient), 2 lines of body. */}
      <rect x={L.text.x} y={L.text.y - 5} width={26} height={2} rx={1} className="fill-amber" />
      <rect x={L.text.x} y={L.text.y} width={84} height={7} rx={2} className="fill-ink" />
      <rect x={L.text.x} y={L.text.y + 10} width={62} height={7} rx={2} fill="url(#story-prod-accent)" />
      <rect
        x={L.text.x}
        y={L.text.y + 22}
        width={86}
        height={2.4}
        rx={1.2}
        className="fill-ink-2"
        fillOpacity={0.75}
      />
      <rect
        x={L.text.x}
        y={L.text.y + 27}
        width={70}
        height={2.4}
        rx={1.2}
        className="fill-ink-2"
        fillOpacity={0.75}
      />
      {/* Primary button (shadow, gradient, shine, label) + a ghost button. */}
      <ellipse
        cx={L.button.x + L.button.w / 2}
        cy={L.button.y + L.button.h + 1.5}
        rx={L.button.w / 2}
        ry={2.4}
        className="fill-orange"
        fillOpacity={0.35}
      />
      <rect
        x={L.button.x}
        y={L.button.y}
        width={L.button.w}
        height={L.button.h}
        rx={6}
        fill="url(#story-prod-btn)"
      />
      <rect
        x={L.button.x + 3}
        y={L.button.y + 1.5}
        width={L.button.w - 6}
        height={3}
        rx={1.5}
        className="fill-ink"
        fillOpacity={0.35}
      />
      <rect
        x={L.button.x + 10}
        y={L.button.y + 5}
        width={L.button.w - 20}
        height={2.5}
        rx={1.2}
        className="fill-night-950"
      />
      <rect
        x={L.button.x + L.button.w + 6}
        y={L.button.y}
        width={34}
        height={L.button.h}
        rx={6}
        className="stroke-ink"
        strokeOpacity={0.5}
        strokeWidth={1}
        fill="none"
      />
      <rect
        x={L.button.x + L.button.w + 13}
        y={L.button.y + 5}
        width={20}
        height={2.2}
        rx={1.1}
        className="fill-ink"
        fillOpacity={0.8}
      />

      {/* Hero image: an illustrated sunset (sky, sun, mountain layers, lake shine). */}
      <g clipPath={`url(#${uid}-img)`}>
        <rect x={im.x} y={im.y} width={im.w} height={im.h} fill="url(#story-prod-sky)" />
        <circle cx={im.x + 62} cy={im.y + 30} r={11} className="fill-amber-soft" />
        <circle cx={im.x + 62} cy={im.y + 30} r={18} className="fill-amber-soft" fillOpacity={0.25} />
        <path
          d={`M${im.x} ${im.y + 42} L${im.x + 22} ${im.y + 22} L${im.x + 40} ${im.y + 38} L${im.x + 58} ${im.y + 26} L${im.x + 80} ${im.y + 44} L${im.x + im.w} ${im.y + 34} L${im.x + im.w} ${im.y + im.h} L${im.x} ${im.y + im.h} Z`}
          className="fill-story-product-violet"
        />
        <path
          d={`M${im.x} ${im.y + 46} L${im.x + 30} ${im.y + 34} L${im.x + 54} ${im.y + 44} L${im.x + 76} ${im.y + 36} L${im.x + im.w} ${im.y + 46} L${im.x + im.w} ${im.y + im.h} L${im.x} ${im.y + im.h} Z`}
          className="fill-story-product-bg"
        />
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={im.x + 50 + i * 3 - i * i * 2}
            y={im.y + 48 + i * 2.5}
            width={24 - i * 6}
            height={1}
            rx={0.5}
            className="fill-amber-soft"
            fillOpacity={0.7 - i * 0.15}
          />
        ))}
      </g>
      <rect
        x={im.x}
        y={im.y}
        width={im.w}
        height={im.h}
        rx={6}
        className="stroke-ink"
        strokeOpacity={0.2}
        strokeWidth={0.8}
        fill="none"
      />

      {/* Cards: shadow, panel, gradient image with an icon, title line, 2 text lines. */}
      {[0, 1, 2].map((i) => {
        const x = cardX(i);
        const y = L.cards.y;
        const icon = [
          <circle key="c" cx={x + cardW / 2} cy={y + 9} r={4.5} className="fill-ink" fillOpacity={0.9} />,
          <path
            key="t"
            d={`M${x + cardW / 2 - 5} ${y + 13} L${x + cardW / 2} ${y + 4} L${x + cardW / 2 + 5} ${y + 13} Z`}
            className="fill-ink"
            fillOpacity={0.9}
          />,
          <rect
            key="s"
            x={x + cardW / 2 - 4.5}
            y={y + 4.5}
            width={9}
            height={9}
            rx={2.5}
            className="fill-ink"
            fillOpacity={0.9}
          />,
        ][i];
        return (
          <g key={i}>
            <rect
              x={x + 1}
              y={y + 2}
              width={cardW}
              height={L.cards.h}
              rx={4}
              className="fill-night-950"
              fillOpacity={0.5}
            />
            <g clipPath={`url(#${uid}-card-${i})`}>
              <rect x={x} y={y} width={cardW} height={L.cards.h} className="fill-night-800" />
              <rect x={x} y={y} width={cardW} height={18} fill={`url(#story-prod-card-${i})`} />
            </g>
            {icon}
            <rect x={x + 5} y={y + 23} width={cardW * 0.55} height={3} rx={1.5} className="fill-ink" />
            <rect x={x + 5} y={y + 29} width={cardW - 10} height={2} rx={1} className="fill-ink-3" />
            <rect x={x + 5} y={y + 33} width={cardW * 0.6} height={2} rx={1} className="fill-ink-3" />
          </g>
        );
      })}
    </Frame>
  );
}

/** The Section 3 mockup: the same layout as a grey wireframe (boxes, outlines, placeholder X). */
export function ProductWireframe({ w, h }: { w: number; h: number }) {
  const { image: im } = L;
  const box = {
    className: 'fill-night-700 stroke-ink-3',
    fillOpacity: 0.55,
    strokeOpacity: 0.5,
    strokeWidth: 0.8,
  } as const;
  const line = { className: 'fill-ink-3', fillOpacity: 0.55 } as const;
  return (
    <Frame w={w} h={h} kind="wireframe">
      <rect width={PRODUCT.w} height={PRODUCT.h} className="fill-night-900" />
      <rect width={PRODUCT.w} height={L.nav.h} {...box} />
      <rect x={10} y={4} width={8} height={8} rx={2} {...box} />
      <rect x={21} y={6.5} width={18} height={3} rx={1.5} {...line} />
      {[0, 1, 2].map((i) => (
        <rect key={i} x={92 + i * 22} y={7} width={16} height={2} rx={1} {...line} />
      ))}
      <rect x={170} y={4} width={34} height={8} rx={4} {...box} />
      <rect x={L.text.x} y={L.text.y} width={84} height={7} rx={2} {...line} />
      <rect x={L.text.x} y={L.text.y + 10} width={62} height={7} rx={2} {...line} />
      <rect x={L.text.x} y={L.text.y + 22} width={86} height={2.4} rx={1.2} {...line} />
      <rect x={L.text.x} y={L.text.y + 27} width={70} height={2.4} rx={1.2} {...line} />
      <rect x={L.button.x} y={L.button.y} width={L.button.w} height={L.button.h} rx={6} {...box} />
      <rect x={im.x} y={im.y} width={im.w} height={im.h} rx={6} {...box} />
      <path
        d={`M${im.x + 6} ${im.y + 6} L${im.x + im.w - 6} ${im.y + im.h - 6} M${im.x + im.w - 6} ${im.y + 6} L${im.x + 6} ${im.y + im.h - 6}`}
        className="stroke-ink-3"
        strokeOpacity={0.5}
        strokeWidth={0.8}
      />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={cardX(i)} y={L.cards.y} width={cardW} height={L.cards.h} rx={4} {...box} />
          <rect x={cardX(i)} y={L.cards.y} width={cardW} height={18} rx={4} {...box} />
          <rect x={cardX(i) + 5} y={L.cards.y + 23} width={cardW * 0.55} height={3} rx={1.5} {...line} />
          <rect x={cardX(i) + 5} y={L.cards.y + 29} width={cardW - 10} height={2} rx={1} {...line} />
        </g>
      ))}
    </Frame>
  );
}
