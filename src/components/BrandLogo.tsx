import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = true,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const boxDim =
    size === 'sm'
      ? 'h-8 w-8 rounded-lg'
      : size === 'lg'
      ? 'h-12 w-12 rounded-xl'
      : 'h-9 w-9 rounded-xl';

  const textSize =
    size === 'sm'
      ? 'text-sm'
      : size === 'lg'
      ? 'text-2xl'
      : 'text-base';

  return (
    <div className={`inline-flex items-center gap-2.5 shrink-0 select-none ${className}`}>
      <div
        className={`${boxDim} relative overflow-hidden bg-white border border-[#283E63]/15 dark:border-[#7CE0BD]/30 shadow-2xs shrink-0 flex items-center justify-center`}
      >
        {!imgFailed ? (
          <img
            src="/assets/aistudio/1796302838723_4fe5b375.jpg"
            alt="Family Finance"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-center scale-[1.45]"
          />
        ) : (
          <svg
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="h-4/5 w-4/5"
            aria-hidden="true"
          >
            <path d="M25 9.5H28.5V14.5L25 11.5V9.5Z" fill="#7CE0BD" />
            <path
              d="M7.5 19L20 8.5L32.5 19"
              stroke="#283E63"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M11 16.5V29C11 30.1046 11.8954 31 13 31H27C28.1046 31 29 30.1046 29 29V16.5"
              stroke="#283E63"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <ellipse cx="20" cy="20" rx="6" ry="2.2" stroke="#283E63" strokeWidth="2.2" fill="#FFFFFF" />
            <path d="M14 23.5C14 24.7 16.7 25.7 20 25.7C23.3 25.7 26 24.7 26 23.5" stroke="#7CE0BD" strokeWidth="2.2" />
            <path d="M14 27C14 28.2 16.7 29.2 20 29.2C23.3 29.2 26 28.2 26 27" stroke="#283E63" strokeWidth="2.2" />
          </svg>
        )}
      </div>

      {showText && (
        <span
          className={`font-display font-semibold tracking-tight whitespace-nowrap ${textSize}`}
        >
          <span className="text-[#283E63] dark:text-white">Family</span>{' '}
          <span className="text-[#158060] dark:text-[#7CE0BD]">Finance</span>
        </span>
      )}
    </div>
  );
};
