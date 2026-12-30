import React from 'react';

export const DEFAULT_APP_LOGO = '/assets/aistudio/8dab1f66-de0d-4c62-95cf-b24de4f543c1_eb2ac305.jpg';

interface MayaLogoProps {
  logoData?: string | null;
  size?: 'sm' | 'md' | 'lg';
  inverted?: boolean;
}

export const MayaLogo: React.FC<MayaLogoProps> = ({ logoData, size = 'md' }) => {
  const dim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-20 h-20' : 'w-11 h-11';
  const radius = size === 'lg' ? 'rounded-2xl' : 'rounded-xl';

  return (
    <img
      src={logoData || DEFAULT_APP_LOGO}
      alt="Maya Billing App Logo"
      referrerPolicy="no-referrer"
      className={`${dim} ${radius} object-cover bg-white shadow-sm shrink-0 border border-white/40`}
    />
  );
};
