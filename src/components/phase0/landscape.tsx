import type { Setting } from './story-setting';
import './landscape.css';

// Each plane moves independently inside its own scene. Controls stay outside it.
export function Landscape({
  place = 'dusk',
  setting,
  story,
  meadow,
}: {
  place?: string;
  setting?: Setting;
  story?: boolean;
  meadow?: boolean;
}) {
  return (
    <div
      className="paper-sky"
      data-place={place}
      data-meadow={meadow}
      data-setting={setting}
      aria-hidden="true"
    >
      <i className="plane paper-cloud" />
      <i className="plane paper-cloud cloud-right" />
      {!setting && (meadow || story) ? (
        <i className="plane woodland" />
      ) : (
        <i className="plane peaks" />
      )}
      {meadow && <i className="plane meadow-ridge" />}
      <i className="plane sprig">
        <b />
        <b />
        <b />
      </i>
      {setting && (
        <>
          <span className="plane painted-distance">
            <img key={setting} src={'/phase0/' + setting + '.webp'} alt="" />
          </span>
          <span className="plane story-landmark">
            <img key={setting} src={'/phase0/' + setting + '.webp'} alt="" />
          </span>
        </>
      )}
      {(story || meadow) && <i className="plane valley-edge" />}
      <i className="plane hill far" />
      <i className="plane hill middle" />
      {setting || meadow ? <StoryTrail /> : <i className="plane hill near" />}
      {(story || meadow) && <i className="plane story-ferns" />}
    </div>
  );
}

// A single cut-paper strip crosses both hills. Its path leads back to the landmark.
function StoryTrail() {
  return (
    <svg className="plane story-trail" viewBox="0 0 1000 100" preserveAspectRatio="none" focusable="false">
      <path fill="var(--meadow)" d="M0 28 Q110 2 242 31 T557 40 Q810 5 1000 38 V100 H0Z" />
      <path
        fill="#fff4c9"
        d="M162 18 C260 17 263 48 435 47 S656 61 573 100 H328 C586 56 562 60 423 54 S227 20 162 20Z"
      />
      <path
        fill="var(--bank)"
        stroke="#ffffff80"
        strokeWidth="1.5"
        d="M-5 35 Q128 30 260 69 Q295 80 420 84 L341 110 H-5Z M1005 33 Q877 21 748 62 Q669 84 581 86 L542 110 H1005Z"
      />
      <path
        fill="none"
        stroke="#fff9cf"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="1 15 2 7"
        d="M78 56 Q151 51 226 78 M802 65 Q875 39 956 52"
      />
    </svg>
  );
}
