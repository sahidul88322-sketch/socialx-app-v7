import { useEffect, useState } from 'react';
import { getInitials } from '../lib/validation';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  storyRing?: boolean;
  online?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-24 h-24 sm:w-28 sm:h-28 text-2xl',
};

const DOT_SIZE_MAP = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-[1.5px]',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-5 h-5 border-[3px]',
};

export function Avatar({
  src,
  name,
  size = 'md',
  ring = false,
  storyRing = false,
  online = false,
  className = '',
}: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  const showImg = Boolean(src) && !failed;
  const hasRing = ring || storyRing;
  const ringClass = hasRing
    ? 'ring-[2.5px] ring-[#1877F2] ring-offset-2 ring-offset-white'
    : '';

  return (
    <div className="relative inline-flex items-center justify-center align-middle leading-none shrink-0">
      <div
        className={`${SIZE_MAP[size]} ${ringClass} aspect-square rounded-full overflow-hidden shrink-0 flex items-center justify-center font-bold bg-[#EAF2FE] text-[#1877F2] select-none ${className}`}
      >
        {showImg ? (
          <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="block w-full h-full object-cover object-top"
          />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {online && (
        <span
          aria-label="Online"
          className={`absolute bottom-0 right-0 ${DOT_SIZE_MAP[size]} rounded-full bg-[#31A24C] border-white`}
        />
      )}
    </div>
  );
}

