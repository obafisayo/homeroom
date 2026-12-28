const BLUE = "#35669C";
const INK = "#14213D";

/** The thing being measured, drawn from the numbers in the question. */
export function SciencePicture({ topic, ask }: { topic: string; ask: string }) {
  const [a, b] = (ask.match(/\d+/g) ?? []).map(Number);
  const parts = Array.from({ length: b }, (_, index) => index);
  const label = { fill: INK, fontSize: 17, textAnchor: "middle" as const };
  const frame = (says: string, drawing: React.ReactNode) => (
    <svg viewBox="0 0 600 130" role="img" aria-label={says} className="w-full max-w-[600px]">
      {drawing}
    </svg>
  );
  if (topic === "speed") {
    const hour = 560 / b;
    return frame(
      `A road of ${a} miles, marked into ${b} hours`,
      <>
        <text x="300" y="26" {...label}>
          {a} miles in all
        </text>
        <path d="M20 40h560M20 34v12M580 34v12" stroke={INK} strokeWidth="2" />
        <rect x="20" y="58" width="560" height="26" fill={BLUE} />
        <path d="M24 71h552" stroke="#fff" strokeWidth="2" strokeDasharray="12 9" />
        {parts.map((i) => (
          <path key={i} d={`M${20 + (i + 1) * hour} 52v38`} stroke={INK} strokeWidth="2.5" />
        ))}
        <text x="300" y="114" {...label}>
          {b} equal hours
        </text>
      </>,
    );
  }
  if (topic === "density")
    return frame(
      `A block of ${a} grams, made of ${b} cubes of one cubic centimeter`,
      <>
        {parts.map((i) => (
          <rect
            key={i}
            x={300 - (b * 44) / 2 + i * 44}
            y="42"
            width="42"
            height="42"
            fill={BLUE}
            stroke={INK}
            strokeWidth="2"
          />
        ))}
        <text x="300" y="26" {...label}>
          {a} grams in all
        </text>
        <text x="300" y="114" {...label}>
          {b} cubic centimeters
        </text>
      </>,
    );
  return frame(
    `A cart of ${a} kilograms, speeding up at ${b} meters per second squared`,
    <>
      <path d="M10 104h580" stroke={INK} strokeWidth="2" />
      <rect x="60" y="34" width="170" height="52" fill={BLUE} />
      <text x="145" y="67" {...label} fill="#fff">
        {a} kg
      </text>
      <circle cx="95" cy="92" r="12" fill={INK} />
      <circle cx="195" cy="92" r="12" fill={INK} />
      <path
        d={`M240 60H${270 + b * 20}m-14-11 14 11-14 11`}
        stroke={INK}
        strokeWidth="5"
        fill="none"
        strokeLinejoin="round"
      />
      <text x={280 + b * 20} y="66" {...label} textAnchor="start">
        {b} m/s²
      </text>
    </>,
  );
}
