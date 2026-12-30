export default function BrandMark({ className = 'h-9 w-9' }) {
  return (
    <img
      src="/logo-sena.png"
      alt="Logo SENA"
      className={`${className} object-contain`}
    />
  );
}
