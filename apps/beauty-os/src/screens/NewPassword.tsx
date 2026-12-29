import React, { useState } from 'react';
import { Button, Input } from '../components/UI';
import { Logo } from '../components/Logo';
import { Eye, EyeOff } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { useStore } from '../lib/store';

const MINIMO_CARACTERES = 8;

/**
 * Tela que aparece quando a pessoa chega pelo link de "esqueci minha senha".
 *
 * O link do Supabase já autentica e devolve a pessoa ao app. Sem esta tela ela
 * caía direto no Dashboard, nunca definia a senha nova, e na próxima vez
 * estava trancada de novo.
 */
export default function NewPassword() {
  const setIsRecoveringPassword = useStore(state => state.setIsRecoveringPassword);
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState('');
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro('');

    if (senha.length < MINIMO_CARACTERES) {
      setErro(`A senha precisa de pelo menos ${MINIMO_CARACTERES} caracteres.`);
      return;
    }
    if (senha !== confirmacao) {
      setErro('As duas senhas não são iguais.');
      return;
    }

    setSalvando(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setSalvando(false);

    if (error) {
      setErro(
        error.code === 'same_password' ? 'Essa já é a sua senha atual. Escolha outra.'
        : error.message.toLowerCase().includes('expired') || error.message.toLowerCase().includes('invalid')
          ? 'Este link expirou. Peça um novo em "Esqueceu a senha?".'
          : 'Não foi possível salvar a senha. Tente novamente.'
      );
      return;
    }

    // Some a tela e a pessoa segue para o app, já com a senha nova valendo.
    setIsRecoveringPassword(false);
  };

  return (
    <div className="h-[100dvh] w-full bg-ios-bg flex flex-col p-6 overflow-x-hidden overflow-y-auto">
      <div className="w-full max-w-[360px] m-auto shrink-0 flex flex-col gap-8">
          <Logo size="md" />
          <div>
            <h1 className="text-[28px] leading-[1.18] font-bold tracking-tight text-ios-text-primary">Escolha uma nova senha</h1>
            <p className="text-[16px] text-ios-text-secondary mt-2">Ela substitui a anterior e já vale agora.</p>
          </div>

          <form onSubmit={salvar} className="flex flex-col gap-4">
            <div className="space-y-1">
              <label className="text-[13px] font-medium text-ios-text-secondary px-1">Nova senha</label>
              <div className="relative">
                <Input
                  type={mostrar ? 'text' : 'password'}
                  placeholder="••••••••"
                  className="pr-12" autoComplete="new-password" aria-label="Nova senha"
                  value={senha}
                  onChange={e => setSenha(e.target.value)}
                />
                <button
                  type="button"
                  onClick={() => setMostrar(v => !v)}
                  className="absolute right-0 top-1/2 -translate-y-1/2 w-12 h-12 flex items-center justify-center text-ios-text-secondary z-10"
                  aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {mostrar ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[13px] font-medium text-ios-text-secondary px-1">Repita a senha</label>
              <div className="relative">
                <Input
                  type={mostrar ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="new-password" aria-label="Repita a senha"
                  value={confirmacao}
                  onChange={e => setConfirmacao(e.target.value)}
                />
              </div>
            </div>

            {erro && <p role="alert" className="text-[14px] text-perigo px-1">{erro}</p>}

            <Button type="submit" loading={salvando} className="w-full min-h-14 py-1.5 mt-2" disabled={!senha || !confirmacao}>
              Salvar nova senha
            </Button>
          </form>
      </div>
    </div>
  );
}
