interface AetherLogoProps {
  className?: string;
}

export function AetherLogoMark({ className = 'h-6 w-6' }: AetherLogoProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M16 3L28.5 27H23.2L16 12.6L8.8 27H3.5L16 3Z"
        fill="currentColor"
      />
      <path
        d="M16 17.5L20.8 27H11.2L16 17.5Z"
        fill="#2563EB"
      />
    </svg>
  );
}
