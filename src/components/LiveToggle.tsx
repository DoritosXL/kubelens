interface Props {
  on: boolean;
  onChange: (on: boolean) => void;
  outline: string;
}

/**
 * Live traffic switch, sitting on the cluster's frame. Live: green, the waves
 * ripple out. Paused: red, the waves go quiet and nothing moves in the scene.
 */
export function LiveToggle({ on, onChange, outline }: Props) {
  return (
    <div className="kl-live-notch">
      <button
        type="button"
        className="kl-live stark-chalk"
        data-on={on}
        data-explain="live"
        aria-pressed={on}
        aria-label={on ? 'Live traffic: on. Pause to stop the moving requests.' : 'Live traffic: paused. Turn on to simulate moving requests.'}
        style={{ outline, outlineOffset: 3 }}
        onClick={() => onChange(!on)}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
          <path className="kl-live__wave kl-live__wave--outer" d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8" />
          <path className="kl-live__wave kl-live__wave--inner" d="M8.8 8.8a4.5 4.5 0 0 0 0 6.4M15.2 8.8a4.5 4.5 0 0 1 0 6.4" />
          <circle className="kl-live__core" cx="12" cy="12" r="2.4" />
        </svg>
      </button>
    </div>
  );
}
