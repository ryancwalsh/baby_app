import { type AslSign } from '@/hooks/use-asl-order';

/**
 * Simple animated drawings of four signs, seen from the front as if the signer were facing you: a dim outline of a person, and the hands in amber. SVG's own animation is used rather than video or GIFs, so they need no files or network and stay sharp at any size.
 *
 * The figure's right hand, the dominant one, is on the left of the picture, as it is when someone faces you.
 */

const HAND_STROKE_WIDTH = 5;

function Figure({ eyes }: { readonly eyes?: React.ReactNode }) {
  return (
    <g className="text-faint" fill="none" stroke="currentColor" strokeWidth={3}>
      <circle cx={100} cy={50} r={24} />
      <path d="M38 200 C38 132 60 106 100 106 C140 106 162 132 162 200" />
      {eyes ?? (
        <g fill="currentColor" stroke="none">
          <circle cx={91} cy={47} r={2.5} />
          <circle cx={109} cy={47} r={2.5} />
        </g>
      )}
    </g>
  );
}

/**
 * Fingers spread, drawn around the middle of the palm.
 */
function OpenHand() {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={HAND_STROKE_WIDTH}>
      <rect fill="currentColor" fillOpacity={0.35} height={22} rx={7} width={26} x={-13} y={-6} />
      <path d="M-10 -6 L-15 -24 M-4 -6 L-5 -30 M3 -6 L4 -31 M10 -6 L14 -26 M13 6 L25 -2" />
    </g>
  );
}

/**
 * Fingertips gathered together, the shape an open hand closes into.
 */
function FlatOHand() {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={HAND_STROKE_WIDTH}>
      <rect fill="currentColor" fillOpacity={0.35} height={22} rx={7} width={24} x={-12} y={-6} />
      <path d="M-9 -6 Q-6 -20 0 -24 M9 -6 Q6 -20 0 -24 M-3 -6 L0 -22 M3 -6 L0 -22" />
    </g>
  );
}

/**
 * Curved like the letter C, opening to the right of the picture until it is flipped.
 */
function CHand() {
  return <path d="M10 -17 A18 18 0 1 0 10 17" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={HAND_STROKE_WIDTH + 2} />;
}

/**
 * Flat, palm down, seen from the front: the back of the hand and the fingertips pointing away.
 */
function FlatHandPalmDown() {
  return (
    <g fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth={HAND_STROKE_WIDTH - 1}>
      <ellipse cx={0} cy={0} fill="currentColor" fillOpacity={0.35} rx={22} ry={9} />
      <path d="M-12 -2 L-12 2 M-4 -3 L-4 3 M4 -3 L4 3 M12 -2 L12 2" />
    </g>
  );
}

function Outside() {
  return (
    <>
      <Figure />
      <g className="text-accent">
        <g transform="translate(114 150) scale(-1 1)">
          <CHand />
        </g>
        <g transform="translate(108 150)">
          <g>
            <animateTransform attributeName="transform" dur="1.6s" keyTimes="0;0.2;0.7;1" repeatCount="indefinite" type="translate" values="0 0;0 0;-36 -48;-36 -48" />
            <g>
              <animate attributeName="opacity" dur="1.6s" keyTimes="0;0.3;0.6;1" repeatCount="indefinite" values="1;1;0;0" />
              <OpenHand />
            </g>
            <g opacity={0}>
              <animate attributeName="opacity" dur="1.6s" keyTimes="0;0.3;0.6;1" repeatCount="indefinite" values="0;0;1;1" />
              <FlatOHand />
            </g>
          </g>
        </g>
      </g>
    </>
  );
}

function Walk() {
  return (
    <>
      <Figure />
      <g className="text-accent">
        <g transform="translate(72 150)">
          <g>
            <animateTransform attributeName="transform" dur="1.2s" repeatCount="indefinite" type="translate" values="0 0;0 -16;0 0" />
            <FlatHandPalmDown />
          </g>
        </g>
        <g transform="translate(128 150)">
          <g>
            <animateTransform attributeName="transform" dur="1.2s" repeatCount="indefinite" type="translate" values="0 -16;0 0;0 -16" />
            <FlatHandPalmDown />
          </g>
        </g>
      </g>
    </>
  );
}

function Sleepy() {
  return (
    <>
      <Figure
        eyes={
          <g>
            <g fill="currentColor" stroke="none">
              <animate attributeName="opacity" dur="2s" keyTimes="0;0.35;0.55;1" repeatCount="indefinite" values="1;1;0;0" />
              <circle cx={91} cy={47} r={2.5} />
              <circle cx={109} cy={47} r={2.5} />
            </g>
            <path d="M86 48 Q91 51 96 48 M104 48 Q109 51 114 48" opacity={0}>
              <animate attributeName="opacity" dur="2s" keyTimes="0;0.35;0.55;1" repeatCount="indefinite" values="0;0;1;1" />
            </path>
          </g>
        }
      />
      <g className="text-accent" opacity={0.85}>
        <g transform="translate(100 46)">
          <g>
            <animateTransform attributeName="transform" dur="2s" keyTimes="0;0.15;0.65;1" repeatCount="indefinite" type="translate" values="0 0;0 0;0 18;0 18" />
            <g>
              <animate attributeName="opacity" dur="2s" keyTimes="0;0.3;0.6;1" repeatCount="indefinite" values="1;1;0;0" />
              <OpenHand />
            </g>
            <g opacity={0}>
              <animate attributeName="opacity" dur="2s" keyTimes="0;0.3;0.6;1" repeatCount="indefinite" values="0;0;1;1" />
              <g transform="scale(1 -0.6)">
                <OpenHand />
              </g>
            </g>
          </g>
        </g>
      </g>
    </>
  );
}

function Hungry() {
  return (
    <>
      <Figure />
      <g className="text-accent">
        <g transform="translate(96 122)">
          <g>
            <animateTransform attributeName="transform" dur="1.8s" keyTimes="0;0.2;0.7;1" repeatCount="indefinite" type="translate" values="0 0;0 0;0 50;0 50" />
            <CHand />
          </g>
        </g>
      </g>
    </>
  );
}

export const ASL_DRAWINGS: Record<AslSign, { description: string; Drawing: () => React.ReactNode; label: string }> = {
  hungry: {
    description: 'One hand curved like a C, palm toward the chest, slides from the top of the chest down to the stomach.',
    Drawing: Hungry,
    label: 'Hungry',
  },
  outside: {
    description: 'The other hand makes a C. The open hand starts inside it and pulls up and out, closing its fingertips together. Usually done twice.',
    Drawing: Outside,
    label: 'Outside',
  },
  sleepy: {
    description: 'An open hand in front of the face, fingers drooping down as the eyes get heavy. Repeat it slowly.',
    Drawing: Sleepy,
    label: 'Sleepy',
  },
  walk: {
    description: 'Both hands flat, palms down, take turns stepping forward like two feet walking.',
    Drawing: Walk,
    label: 'Walk',
  },
};
