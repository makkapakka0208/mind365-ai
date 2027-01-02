export const MOOD_CHOICES = [
  { face: "happy", label: "开心", score: 8 },
  { face: "calm", label: "平静", score: 6 },
  { face: "low", label: "低落", score: 2 },
] as const;

export type Mood = typeof MOOD_CHOICES[number]["face"];

export function moodFaceForScore(score: number): Mood {
  if (score >= 8) return "happy";
  if (score >= 4) return "calm";
  return "low";
}

// Facial features follow the three icons in the reading nook.
function MoodFace({ face }: { face: Mood }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      {face !== "low" && (
        <g className="home-mood-blush" stroke="none" opacity={face === "calm" ? .7 : 1}>
          <ellipse cx="6.6" cy="14" rx="1.9" ry="1.2" />
          <ellipse cx="17.4" cy="14" rx="1.9" ry="1.2" />
        </g>
      )}
      {face !== "calm" && (
        <g fill="currentColor" stroke="none">
          <circle cx="8.5" cy={face === "happy" ? 10.6 : 10.8} r="1.3" />
          <circle cx="15.5" cy={face === "happy" ? 10.6 : 10.8} r="1.3" />
        </g>
      )}
      {face === "happy" && <path d="M9.4 13.4q2.6 2.8 5.2 0" />}
      {face === "calm" && <path d="M7.4 10.8h2.2M14.4 10.8h2.2M10.4 14.2q1.6.9 3.2 0" />}
      {face === "low" && (
        <>
          <path d="M10 15.4q2-1.4 4 0" />
          <path className="home-mood-tear" d="M16 12.9c.5.8.9 1.3.9 1.8a.9.9 0 0 1-1.8 0c0-.5.4-1 .9-1.8z" stroke="none" />
        </>
      )}
    </svg>
  );
}

export function MoodChoices({ selected, onSelect, disabled = false }: {
  selected: Mood | null;
  onSelect: (choice: typeof MOOD_CHOICES[number]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="glass-mood-faces">
      {MOOD_CHOICES.map((choice) => (
        <button
          aria-label={choice.label}
          aria-pressed={selected === choice.face}
          disabled={disabled}
          key={choice.face}
          onClick={() => onSelect(choice)}
          type="button"
        >
          <MoodFace face={choice.face} />
        </button>
      ))}
    </div>
  );
}
