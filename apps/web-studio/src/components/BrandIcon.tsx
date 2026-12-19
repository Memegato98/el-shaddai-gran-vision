import React from 'react';

export type BrandIconName =
  | '01-transmision'
  | '02-proyector'
  | '03-biblia'
  | '04-himnario'
  | '05-lower-thirds'
  | '06-mezclador'
  | '07-camara-ip'
  | '08-transiciones'
  | '09-red-fps'
  | '10-escenas'
  | '11-buscador'
  | '12-ajustes';

interface BrandIconProps {
  name: BrandIconName;
  className?: string;
  alt?: string;
}

export const BrandIcon: React.FC<BrandIconProps> = ({
  name,
  className = 'h-5 w-5',
  alt = '',
}) => (
  <img
    src={`./brand/icons/${name}.svg`}
    alt={alt}
    className={`shrink-0 select-none ${className}`}
    draggable={false}
  />
);

interface BrandLogoProps {
  variant?: 'isotipo' | 'horizontal-dark' | 'horizontal-light';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'isotipo',
  className = 'h-10 w-10',
}) => (
  <img
    src={`./brand/logos/logo-el-shaddai-${variant}.svg`}
    alt="El Shaddai Gran Visión"
    className={`shrink-0 select-none ${className}`}
    draggable={false}
  />
);
