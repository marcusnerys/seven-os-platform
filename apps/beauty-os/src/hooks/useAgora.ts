import { useEffect, useState } from 'react';
import { dataLocal } from '../lib/utils';

/** Dia e minuto atuais, conferidos a cada meio minuto e quando a tela volta. */
export function useAgora(): { hoje: string; minutos: number } {
  const ler = () => {
    const d = new Date();
    return { hoje: dataLocal(d), minutos: d.getHours() * 60 + d.getMinutes() };
  };
  const [agora, setAgora] = useState(ler);
  useEffect(() => {
    const conferir = () => setAgora(antes => {
      const novo = ler();
      return novo.hoje === antes.hoje && novo.minutos === antes.minutos ? antes : novo;
    });
    const relogio = setInterval(conferir, 30000);
    document.addEventListener('visibilitychange', conferir);
    return () => {
      clearInterval(relogio);
      document.removeEventListener('visibilitychange', conferir);
    };
  }, []);
  return agora;
}
