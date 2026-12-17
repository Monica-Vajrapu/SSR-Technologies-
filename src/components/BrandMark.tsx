export const SSR_LOGO_URL =
  '/assets/aistudio/WhatsApp_Image_2026-11-26_at_2.56.40_PM_8230ffa2.jpeg';

interface BrandMarkProps {
  height?: number;
  inverted?: boolean;
  className?: string;
}

export function BrandMark({
  height = 38,
  inverted = false,
  className = '',
}: BrandMarkProps) {
  if (inverted) {
    return (
      <span
        className={`inline-flex items-center bg-white rounded-md px-2 py-1 shrink-0 ${className}`}
      >
        <img
          src={SSR_LOGO_URL}
          alt="SSR Technologies"
          referrerPolicy="no-referrer"
          style={{ height: `${height}px` }}
          className="w-auto object-contain block"
        />
      </span>
    );
  }

  return (
    <img
      src={SSR_LOGO_URL}
      alt="SSR Technologies"
      referrerPolicy="no-referrer"
      style={{ height: `${height}px` }}
      className={`w-auto object-contain block shrink-0 ${className}`}
    />
  );
}
