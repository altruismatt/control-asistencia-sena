export default function BrandMark({ className = 'h-9 w-9' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="40" height="40" rx="10" fill="#047857" />
      <rect x="9" y="10" width="14" height="2.6" rx="1.3" fill="#A7F3D0" />
      <rect x="9" y="16.5" width="10" height="2.6" rx="1.3" fill="#A7F3D0" />
      <rect x="9" y="23" width="8" height="2.6" rx="1.3" fill="#A7F3D0" />
      <path
        d="M19.5 26.5L23.5 30.5L32 20.5"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
