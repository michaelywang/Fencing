import { WEAPONS, WEAPON_LABEL, type Weapon } from "@/lib/weapons";
import { Fencer } from "./Fencer";
import { Figure } from "./Figure";

const BLUE = "var(--color-gl-blue)";
const RED = "var(--color-gl-red)";
const LINE = "#475569";

export function DualMeet() {
  return (
    <Figure
      id="d-dual"
      title="A dual meet: 27 bouts"
      desc="Three grids, one each for foil, épée and saber. In every grid three GL fencers, A, B and C, each meet three opponents, 1, 2 and 3. That is nine bouts per weapon and 27 in all. A bar of 27 boxes below marks the 14th bout win, which wins the meet."
      viewBox="0 0 360 250"
      caption="Each box is one bout. Letters are GL fencers and numbers are opponents."
    >
      {WEAPONS.map((w, i) => {
        const x = 8 + i * 119;
        return (
          <g key={w} transform={`translate(${x} 0)`}>
            <text x={62} y={16} textAnchor="middle" fontSize={16} fontWeight={700} fill={`var(--color-${w}-ink)`}>
              {WEAPON_LABEL[w]}
            </text>
            {[1, 2, 3].map((n) => (
              <text key={n} x={34 + (n - 1) * 29} y={37} textAnchor="middle" fontSize={14} fontWeight={600}>
                {n}
              </text>
            ))}
            {["A", "B", "C"].map((l, r) => (
              <g key={l}>
                <text x={8} y={61 + r * 29} textAnchor="middle" fontSize={14} fontWeight={600}>
                  {l}
                </text>
                {[0, 1, 2].map((c) => (
                  <rect key={c} x={21 + c * 29} y={43 + r * 29} width={26} height={26} rx={4} fill={`var(--color-${w}-soft)`} stroke={`var(--color-${w})`} strokeWidth={1.5} />
                ))}
              </g>
            ))}
            <text x={62} y={148} textAnchor="middle" fontSize={14}>
              9 bouts
            </text>
          </g>
        );
      })}
      {Array.from({ length: 27 }, (_, i) => (
        <rect key={i} x={12 + i * 12.5} y={196} width={10.5} height={20} rx={2} fill={i < 14 ? BLUE : "#fff"} stroke={i < 14 ? BLUE : LINE} strokeWidth={1} />
      ))}
      <path d={`M${12 + 13 * 12.5 + 5} 192v-10`} stroke={RED} strokeWidth={3} />
      <text x={180} y={176} textAnchor="middle" fontSize={15} fontWeight={700} fill={RED}>
        14 bout wins take the meet
      </text>
      <text x={12} y={236} fontSize={14}>
        1
      </text>
      <text x={348} y={236} textAnchor="end" fontSize={14}>
        27 bouts
      </text>
    </Figure>
  );
}

const TARGET_TEXT: Record<Weapon, string> = { foil: "Torso only", epee: "Whole body", saber: "Above the waist" };

/** A fencer from the front, drawn in parts so each weapon can shade its own target. */
function Body({ weapon }: { weapon: Weapon }) {
  const on = {
    head: weapon !== "foil",
    arms: weapon !== "foil",
    hands: weapon === "epee",
    legs: weapon === "epee",
  };
  const f = (hit: boolean) => ({ fill: hit ? `url(#hatch-${weapon})` : "#fff", stroke: hit ? `var(--color-${weapon})` : "#64748b", strokeWidth: 2, strokeLinejoin: "round" as const });
  return (
    <>
      <line x1={92} y1={98} x2={105} y2={30} stroke="#334155" strokeWidth={2.5} strokeLinecap="round" />
      <path d="M42 126 L34 196 L30 214 L50 214 L55 150 L60 214 L80 214 L76 196 L68 126 Z" {...f(on.legs)} />
      <path d="M36 54 L22 62 L14 96 L24 99 L31 78 L38 74 Z" {...f(on.arms)} />
      <path d="M74 54 L88 62 L96 90 L87 95 L79 78 L72 74 Z" {...f(on.arms)} />
      <circle cx={18} cy={104} r={7} {...f(on.hands)} />
      <circle cx={92} cy={98} r={7} {...f(on.hands)} />
      <ellipse cx={55} cy={33} rx={14} ry={17} {...f(on.head)} />
      {weapon === "saber" ? <path d="M36 54 L74 54 L70 120 L40 120 Z" {...f(true)} /> : <path d="M36 54 L74 54 L69 122 L55 142 L41 122 Z" {...f(true)} />}
    </>
  );
}

export function Targets() {
  return (
    <Figure
      id="d-targets"
      title="Where a touch counts"
      desc="Three fencers from the front with the target shaded. Foil: only the torso is shaded. Épée: the whole body is shaded, from head to feet. Saber: the head, arms and torso above the waist are shaded, but not the hands."
      viewBox="0 0 360 278"
      caption="Striped parts are the target. White parts are not."
    >
      <defs>
        {WEAPONS.map((w) => (
          <pattern key={w} id={`hatch-${w}`} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width={6} height={6} fill={`var(--color-${w}-soft)`} />
            <rect width={3.2} height={6} fill={`var(--color-${w})`} />
          </pattern>
        ))}
      </defs>
      {WEAPONS.map((w, i) => (
        <g key={w} transform={`translate(${6 + i * 119} 0)`}>
          <Body weapon={w} />
          <text x={55} y={242} textAnchor="middle" fontSize={18} fontWeight={700} fill={`var(--color-${w}-ink)`}>
            {WEAPON_LABEL[w]}
          </text>
          <text x={55} y={264} textAnchor="middle" fontSize={14}>
            {TARGET_TEXT[w]}
          </text>
        </g>
      ))}
    </Figure>
  );
}

export function StatePath() {
  const steps = [
    ["Round 1", "16 teams"],
    ["Round 2", "8 teams"],
    ["Round 3", "4 teams"],
    ["Sectional final", "2 teams"],
  ];
  return (
    <Figure
      id="d-state"
      title="The path to the state title"
      desc="Two columns, North and South. In each, 16 teams qualify. Round 1 has 16 teams, round 2 has 8, round 3 has 4 and the sectional final has 2. The winner of each section goes to the state final."
      viewBox="0 0 360 356"
      caption="Girls and boys each have their own bracket. The dates are in the text."
    >
      {["North", "South"].map((s, c) => {
        const x = c === 0 ? 12 : 188;
        return (
          <g key={s} transform={`translate(${x} 0)`}>
            <text x={80} y={18} textAnchor="middle" fontSize={18} fontWeight={700} fill={BLUE}>
              {s}
            </text>
            {steps.map(([a, b], i) => (
              <g key={a} transform={`translate(${i * 7} ${30 + i * 62})`}>
                <rect width={160 - i * 14} height={46} rx={6} fill="var(--color-gl-blue-soft)" stroke={BLUE} strokeWidth={1.5} />
                <text x={80 - i * 7} y={19} textAnchor="middle" fontSize={15} fontWeight={700}>
                  {a}
                </text>
                <text x={80 - i * 7} y={37} textAnchor="middle" fontSize={14}>
                  {b}
                </text>
                {i < 3 ? <path d={`M${80 - i * 7} 48v10m-5 -5l5 5l5 -5`} fill="none" stroke={LINE} strokeWidth={2} /> : null}
              </g>
            ))}
            <path d={c === 0 ? "M80 264v20h56v8m-5 -5l5 5l5 -5" : "M80 264v20h-56v8m-5 -5l5 5l5 -5"} fill="none" stroke={LINE} strokeWidth={2} />
          </g>
        );
      })}
      <rect x={70} y={296} width={220} height={52} rx={6} fill={RED} />
      <text x={180} y={318} textAnchor="middle" fontSize={17} fontWeight={700} fill="#fff">
        State final
      </text>
      <text x={180} y={338} textAnchor="middle" fontSize={14} fill="#fff">
        North winner v South winner
      </text>
    </Figure>
  );
}

/** A shoe print seen from above, pointing right (front) or down the page (back foot turned out). */
function Foot({ x, y, turned, ghost, n }: { x: number; y: number; turned?: boolean; ghost?: boolean; n?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x={turned ? -7 : -15} y={turned ? -15 : -7} width={turned ? 14 : 30} height={turned ? 30 : 14} rx={7} fill={ghost ? "#fff" : BLUE} stroke={ghost ? "#64748b" : BLUE} strokeWidth={1.5} strokeDasharray={ghost ? "3 3" : undefined} />
      {n ? (
        <text y={5} textAnchor="middle" fontSize={14} fontWeight={700} fill="#fff">
          {n}
        </text>
      ) : null}
    </g>
  );
}

const Arrow = ({ x1, x2, y }: { x1: number; x2: number; y: number }) => {
  const d = x2 > x1 ? -6 : 6;
  return <path d={`M${x1} ${y}H${x2}m${d} -5l${-d} 5l${d} 5`} fill="none" stroke={RED} strokeWidth={2.5} />;
};

export function Strip() {
  const rows: Array<{ label: string; back: [number, number]; front: [number, number]; order: [number, number] }> = [
    { label: "Advance", back: [125, 165], front: [207, 247], order: [2, 1] },
    { label: "Retreat", back: [165, 125], front: [247, 207], order: [1, 2] },
    { label: "Lunge", back: [125, 125], front: [207, 310], order: [0, 1] },
    { label: "Recovery", back: [125, 125], front: [310, 207], order: [0, 1] },
  ];
  return (
    <>
      <Figure id="d-strip" title="The strip" desc="A long, narrow strip, 14 meters from end to end, with a center line. Two fencers stand en garde on either side of the center, facing each other." viewBox="0 0 360 170" caption="Both fencers start on their own side of the center line.">
        <Fencer x={118} y={118} pose="garde" color={BLUE} />
        <Fencer x={242} y={118} pose="garde" facing="left" color={RED} />
        <path d="M10 120H350L342 138H18Z" fill="#e2e8f0" stroke={LINE} strokeWidth={1.5} />
        <path d="M180 120v18" stroke={LINE} strokeWidth={3} />
        <text x={180} y={24} textAnchor="middle" fontSize={14}>
          center line
        </text>
        <path d="M180 30v84" stroke={LINE} strokeDasharray="3 4" />
        <path d="M18 152H342M18 146v12M342 146v12" stroke={LINE} strokeWidth={1.5} />
        <rect x={136} y={142} width={88} height={20} fill="#fff" />
        <text x={180} y={157} textAnchor="middle" fontSize={15} fontWeight={700}>
          14 meters
        </text>
      </Figure>
      <Figure
        id="d-foot"
        title="Footwork from above"
        desc="Footprints for four moves, moving to the right toward the opponent. Advance: the front foot moves forward first, then the back foot. Retreat: the back foot moves back first, then the front foot. Lunge: only the front foot kicks forward. Recovery: the front foot comes back to en garde."
        viewBox="0 0 360 264"
        caption="The opponent is to the right. Dashed prints show where a foot started. The numbers show which foot moves first."
      >
        {rows.map((r, i) => {
          const y = 32 + i * 66;
          return (
            <g key={r.label}>
              {i ? <path d={`M8 ${y - 33}H352`} stroke="#cbd5e1" /> : null}
              <text x={8} y={y + 5} fontSize={16} fontWeight={700}>
                {r.label}
              </text>
              {r.back[0] !== r.back[1] ? <Foot x={r.back[0]} y={y} turned ghost /> : null}
              {r.front[0] !== r.front[1] ? <Foot x={r.front[0]} y={y} ghost /> : null}
              <Foot x={r.back[1]} y={y} turned n={r.order[0]} />
              <Foot x={r.front[1]} y={y} n={r.order[1]} />
              {r.back[0] !== r.back[1] ? <Arrow x1={r.back[0]} x2={r.back[1]} y={y + 22} /> : null}
              <Arrow x1={r.front[0]} x2={r.front[1]} y={y + 22} />
            </g>
          );
        })}
      </Figure>
      <Figure id="d-lunge" title="En garde and lunge" desc="Two side views of a fencer. In en garde the knees are bent and the weapon points at the opponent. In the lunge the arm is straight, the front knee is bent far forward and the back leg is straight." viewBox="0 0 360 140">
        <path d="M10 112H350" stroke={LINE} strokeWidth={2} />
        <Fencer x={62} y={108} pose="garde" color={BLUE} />
        <Fencer x={226} y={108} pose="lunge" color={BLUE} />
        <text x={70} y={132} textAnchor="middle" fontSize={15} fontWeight={700}>
          En garde
        </text>
        <text x={240} y={132} textAnchor="middle" fontSize={15} fontWeight={700}>
          Lunge
        </text>
      </Figure>
    </>
  );
}

const Num = ({ x, y, n, color }: { x: number; y: number; n: number; color: string }) => (
  <g>
    <circle cx={x} cy={y} r={16} fill={color} stroke="#fff" strokeWidth={2} />
    <text x={x} y={y + 7} textAnchor="middle" fontSize={20} fontWeight={700} fill="#fff">
      {n}
    </text>
  </g>
);

/** Back view of a right-handed fencer. */
const BackView = () => (
  <>
    <ellipse cx={80} cy={42} rx={20} ry={24} fill="#fff" stroke="#64748b" strokeWidth={2} />
    <path d="M40 74 Q80 60 120 74 L112 186 H48 Z" fill="#fff" stroke="#64748b" strokeWidth={2} />
    <path d="M120 76 L146 110 L134 122 L114 100" fill="#fff" stroke="#64748b" strokeWidth={2} strokeLinejoin="round" />
    <path d="M40 76 L20 118 L32 126 L47 100" fill="#fff" stroke="#64748b" strokeWidth={2} strokeLinejoin="round" />
  </>
);

export function Parries() {
  return (
    <Figure
      id="d-parries"
      title="Parries by number"
      desc="Two right-handed fencers seen from behind. Foil and épée: 4 guards high on the left, 6 high on the right, 7 low on the left and 8 low on the right. Saber: 3 guards the right side, 4 guards the left side and 5 guards the head."
      viewBox="0 0 360 248"
      caption="Seen from behind a right-handed fencer, the way the fencer sees it. For a left-hander, swap left and right."
    >
      <g transform="translate(8 0)">
        <BackView />
        <path d="M80 74V184M46 130H114" stroke={LINE} strokeDasharray="4 4" />
        <Num x={62} y={102} n={4} color="var(--color-foil-ink)" />
        <Num x={98} y={102} n={6} color="var(--color-foil-ink)" />
        <Num x={62} y={158} n={7} color="var(--color-foil-ink)" />
        <Num x={98} y={158} n={8} color="var(--color-foil-ink)" />
        <text x={80} y={212} textAnchor="middle" fontSize={16} fontWeight={700}>
          Foil and épée
        </text>
        <text x={80} y={232} textAnchor="middle" fontSize={14}>
          4, 6 high · 7, 8 low
        </text>
      </g>
      <g transform="translate(192 0)">
        <BackView />
        <path d="M44 14H116M34 128V182M126 128V182" stroke="var(--color-saber)" strokeWidth={5} strokeLinecap="round" />
        <Num x={80} y={20} n={5} color="var(--color-saber-ink)" />
        <Num x={34} y={155} n={4} color="var(--color-saber-ink)" />
        <Num x={126} y={155} n={3} color="var(--color-saber-ink)" />
        <text x={80} y={212} textAnchor="middle" fontSize={16} fontWeight={700}>
          Saber
        </text>
        <text x={80} y={232} textAnchor="middle" fontSize={14}>
          3, 4 sides · 5 head
        </text>
      </g>
    </Figure>
  );
}

export function Cards() {
  const cards = [
    { name: "Yellow", means: "Warning", fill: "#facc15", ink: "#1c1917", stroke: "#a16207" },
    { name: "Red", means: "Touch to opponent", fill: "#b91c1c", ink: "#fff", stroke: "#7f1d1d" },
    { name: "Black", means: "Fencer is out", fill: "#111827", ink: "#fff", stroke: "#111827" },
  ];
  return (
    <Figure id="d-cards" title="The three cards" desc="Three penalty cards. Yellow is a warning. Red gives the opponent a touch. Black removes the fencer." viewBox="0 0 360 186">
      {cards.map((c, i) => {
        const words = c.means === "Touch to opponent" ? ["Touch to", "opponent"] : c.means === "Fencer is out" ? ["Fencer", "is out"] : [c.means];
        return (
          <g key={c.name} transform={`translate(${60 + i * 120} 0)`}>
            <rect x={-42} y={8} width={84} height={118} rx={8} fill={c.fill} stroke={c.stroke} strokeWidth={2} />
            <text y={74} textAnchor="middle" fontSize={20} fontWeight={700} fill={c.ink}>
              {c.name}
            </text>
            {words.map((w, n) => (
              <text key={w} y={150 + n * 19} textAnchor="middle" fontSize={15} fontWeight={600}>
                {w}
              </text>
            ))}
          </g>
        );
      })}
    </Figure>
  );
}
