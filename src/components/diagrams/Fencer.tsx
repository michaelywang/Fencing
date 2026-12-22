/** A simple fencer seen from the side. The origin is on the floor, under the head in en garde. */
const POSES = {
  garde: { head: [1, -80], neck: [0, -68], hip: [-2, -38], front: "16,-21 17,0 25,0", back: "-17,-22 -20,0", arm: "11,-52 24,-57", tip: [62, -63], rear: "-13,-58 -20,-72" },
  extend: { head: [3, -80], neck: [2, -68], hip: [-1, -38], front: "17,-21 18,0 26,0", back: "-17,-22 -20,0", arm: "16,-63 32,-62", tip: [74, -60], rear: "-12,-58 -20,-68" },
  parry: { head: [-1, -80], neck: [-1, -68], hip: [-3, -38], front: "15,-21 16,0 24,0", back: "-18,-22 -21,0", arm: "8,-52 17,-58", tip: [35, -92], rear: "-14,-58 -21,-72" },
  lunge: { head: [22, -72], neck: [17, -61], hip: [6, -32], front: "40,-28 42,0 50,0", back: "-14,-15 -34,0", arm: "32,-60 47,-59", tip: [89, -57], rear: "2,-50 -12,-40" },
} as const;
export type Pose = keyof typeof POSES;

export function Fencer({ x, y, pose, facing = "right", color }: { x: number; y: number; pose: Pose; facing?: "right" | "left"; color: string }) {
  const p = POSES[pose];
  const hand = p.arm.split(" ").at(-1)!.split(",").map(Number);
  const line = { fill: "none", stroke: color, strokeWidth: 7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <g transform={`translate(${x} ${y}) scale(${facing === "left" ? -1 : 1} 1)`}>
      <line x1={hand[0]} y1={hand[1]} x2={p.tip[0]} y2={p.tip[1]} stroke="#334155" strokeWidth={2.2} strokeLinecap="round" />
      <polyline points={`${p.neck} ${p.rear}`} {...line} strokeWidth={5} />
      <polyline points={`${p.hip} ${p.back}`} {...line} />
      <polyline points={`${p.hip} ${p.front}`} {...line} />
      <line x1={p.neck[0]} y1={p.neck[1]} x2={p.hip[0]} y2={p.hip[1]} {...line} strokeWidth={13} />
      <polyline points={`${p.neck} ${p.arm}`} {...line} strokeWidth={6} />
      <circle cx={p.head[0]} cy={p.head[1]} r={9.5} fill={color} />
      <path d={`M${p.head[0] + 2} ${p.head[1] - 6}v12M${p.head[0] + 6} ${p.head[1] - 5}v10`} stroke="#fff" strokeWidth={1.4} />
      <circle cx={hand[0]} cy={hand[1]} r={4.5} fill="#334155" />
    </g>
  );
}
