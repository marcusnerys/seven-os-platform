import React from 'react';
import { cn } from '../lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Logo({ className, size = 'md' }: LogoProps) {
  const sizes = {
    // zoom, não scale: scale encolhe só o desenho e o espaço ocupado continua
    // do tamanho original, o que empurrava o título da tela para fora.
    sm: "[zoom:0.5]",
    md: "[zoom:0.75]",
    lg: "",
  };

  return (
    <div className={cn("flex flex-col items-start select-none w-fit max-w-full", sizes[size], className)} id="brand-logo">
      <div className="flex flex-wrap items-baseline font-brush leading-none">
        <span className="text-ios-text-primary text-5xl">Les#</span>
        <span className="text-ios-gold text-5xl">@not</span>
      </div>
      {/* No tamanho pequeno a assinatura tinha 5px de altura: ninguém lia. */}
      {size !== 'sm' && <><div className="w-full h-[1px] bg-ios-gold my-2 opacity-80" />
      <div className="font-futuristic text-[11px] uppercase tracking-[0.2em] text-ios-gold opacity-80">
        Automatize. Organize. Prospere.
      </div></>}
    </div>
  );
}
