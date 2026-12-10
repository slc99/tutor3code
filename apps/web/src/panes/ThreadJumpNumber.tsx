/** The key that opens a sidebar row, always in view. Stock shows it while the Cmd key is held. */
export function ThreadJumpNumber({ label }: { label: string | null | undefined }) {
  return label == null ? null : (
    <span
      aria-hidden
      data-thread-jump-number
      className="ml-auto shrink-0 ps-1 text-secondary-label text-xs tabular-nums"
    >
      {label}
    </span>
  );
}
