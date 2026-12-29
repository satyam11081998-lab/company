/** An open aperture around a pupil. The red segment echoes the MECE mark. */
export default function IrisMark() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true" className="h-8 w-8 shrink-0">
      {[0, 60, 120, 180, 240, 300].map((angle, i) => (
        <path key={angle} transform={'rotate(' + angle + ' 18 18)'}
          d="M5 10.4A15 15 0 0 1 18 3L25 15.2L17.8 10.4Z"
          fill={i === 1 ? '#E32645' : 'currentColor'} opacity={i === 1 ? 1 : 1 - i * 0.075} />
      ))}
      <circle cx="18" cy="18" r="4" fill="currentColor" />
    </svg>
  );
}
