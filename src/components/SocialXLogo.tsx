interface SocialXLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  inverted?: boolean;
}

export function SocialXLogo({
  size = 'md',
  showWordmark = true,
  inverted = false,
}: SocialXLogoProps) {
  const boxSize = size === 'sm' ? 'w-10 h-10' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-[21px]' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5 select-none shrink-0">
      <span
        className={`${boxSize} rounded-full overflow-hidden flex items-center justify-center shrink-0 bg-black shadow-xs ring-1 ${
          inverted ? 'ring-white/30' : 'ring-[#1877F2]/30'
        }`}
      >
        <img
          src="/assets/aistudio/file_000000005ce4920885e887aad16d973d_7fd1f599.png"
          alt="SocialX logo"
          className="w-full h-full object-cover"
        />
      </span>
      {showWordmark && (
        <span
          className={`${textSize} font-extrabold tracking-tight whitespace-nowrap shrink-0 ${
            inverted ? 'text-white' : 'text-[#050505]'
          }`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Social<span className={inverted ? 'text-white' : 'text-[#1877F2]'}>X</span>
        </span>
      )}
    </span>
  );
}
