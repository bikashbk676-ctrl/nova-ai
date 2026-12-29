/** Animated stick-figure demonstrations: each moves between two poses. */
const stand = 'M50 30V62 M50 62L40 92 M50 62L60 92 M50 38L36 58 M50 38L64 58';
const POSES = {
  march: ['M50 30V62 M50 62L34 70L38 84 M50 62L58 92 M50 38L40 56 M50 38L66 46', 'M50 30V62 M50 62L42 92 M50 62L66 70L62 84 M50 38L34 46 M50 38L60 56', 50, 20],
  arms: ['M50 30V62 M50 62L40 92 M50 62L60 92 M50 38L22 32 M50 38L78 32', 'M50 30V62 M50 62L40 92 M50 62L60 92 M50 38L22 46 M50 38L78 46', 50, 20],
  side: [stand, 'M58 32Q48 46 50 62 M50 62L40 92 M50 62L60 92 M55 39L44 54 M55 39L42 12', 50, 20, 60, 22],
  squat: ['M50 40L42 66 M42 66L62 68L60 92 M42 66L58 70L54 92 M48 46L66 56 M48 46L68 52', stand, 52, 30, 50, 20],
  wall: ['M46 32L34 62 M34 62L24 92 M34 62L30 92 M44 40L62 44L82 40 M44 40L60 50L82 46', 'M62 32L42 62 M42 62L24 92 M42 62L30 92 M59 40L62 56L82 40 M59 40L60 62L82 46', 48, 22, 65, 22],
  calf: [stand, 'M50 24V56 M50 56L44 84L40 90 M50 56L56 84L60 90 M50 32L36 52 M50 32L64 52', 50, 20, 50, 14],
  fold: [stand, 'M70 56Q60 44 48 60 M48 60L42 92 M48 60L56 92 M65 52L68 76 M65 52L60 76', 50, 20, 75, 64],
  breathe: ['M50 30V62 M50 62L40 92 M50 62L60 92 M50 38L38 60 M50 38L62 60', 'M50 29V62 M50 62L40 92 M50 62L60 92 M50 37L26 48 M50 37L74 48', 50, 19],
};

export default function Figure({ name, moving = true }) {
  const [a, b, ax, ay, bx = ax, by = ay] = POSES[name] || POSES.breathe;
  const anim = (attribute, from, to) => moving && <animate attributeName={attribute} values={`${from};${to};${from}`} dur={name === 'breathe' ? '8s' : '2.4s'} repeatCount="indefinite" />;
  return (
    <svg className="figure" viewBox="0 0 100 100" role="img" aria-label={`Demonstration: ${name}`}>
      {name === 'wall' && <path d="M84 16V94" stroke="var(--purple)" />}
      {name === 'squat' && <path d="M30 68H46 M32 68V92 M32 68V46" stroke="var(--purple)" />}
      <path d="M10 94H90" stroke="var(--line)" />
      <circle cx={ax} cy={ay} r="8">{anim('cx', ax, bx)}{anim('cy', ay, by)}</circle>
      <path d={a}>{anim('d', a, b)}</path>
    </svg>
  );
}
