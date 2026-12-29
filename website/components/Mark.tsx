/** The course mark: solid code around a dashed model. */
export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg className="mark" width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect x="1.5" y="1.5" width="25" height="25" rx="7" />
      <circle cx="14" cy="14" r="6" />
    </svg>
  );
}

export function EnvelopeDiagram() {
  return (
    <svg
      className="envelope"
      viewBox="0 0 720 500"
      role="img"
      aria-label="A solid frame of code around a dashed model. Many outputs are possible; only the valid one leaves the frame."
    >
      <rect className="e-solid" x="90" y="3" width="500" height="494" rx="44" />
      <circle className="e-model" cx="310" cy="250" r="150" />
      <path
        className="e-maybe"
        d="M172 250C260 250 330 90 520 90M172 250C270 250 350 170 520 170M172 250C270 250 350 330 520 330M172 250C260 250 330 410 520 410"
      />
      <path className="e-stop" d="M536 74v32M536 154v32M536 314v32M536 394v32" />
      <path className="e-line" d="M2 250H717M701 234l16 16-16 16" />
      <rect className="e-port" x="72" y="232" width="36" height="36" rx="8" />
      <rect className="e-port" x="572" y="232" width="36" height="36" rx="8" />
      <text className="e-code" x="122" y="54">Your code</text>
      <text className="e-label" x="310" y="440" textAnchor="middle">Model</text>
    </svg>
  );
}
