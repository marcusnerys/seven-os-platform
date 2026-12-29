import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Button, Input } from '../components/UI';
import { Logo } from '../components/Logo';
import { supabase } from '../lib/supabase';
import { conviteGuardado } from '../lib/permissoes';

// Quem veio por convite volta do e-mail de confirmação com o código no link:
// o e-mail costuma abrir em outro navegador, sem o código guardado.
const linkDeVolta = () => `${window.location.origin}/${conviteGuardado() ? `?convite=${conviteGuardado()}` : ''}`;
import { Eye, EyeOff } from 'lucide-react';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'email' | 'register' | 'forgot'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    setNeedsConfirmation(false);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      // Sem separar este caso, quem ainda não clicou no link de confirmação
      // recebe "senha incorreta" e fica tentando redefinir uma senha que está
      // certa. O código vem como email_not_confirmed.
      if (error.code === 'email_not_confirmed' || error.message.toLowerCase().includes('not confirmed')) {
        setNeedsConfirmation(true);
        setError('Sua conta ainda não foi confirmada. Procure o e-mail que enviamos (veja também o spam).');
      } else if (error.status === 429 || error.code === 'over_request_rate_limit') {
        setError('Muitas tentativas seguidas. Espere alguns minutos e tente de novo.');
      } else if (!error.status || error.name === 'AuthRetryableFetchError') {
        // Sem conexão caía em "senha incorreta", e a pessoa ia redefinir uma
        // senha que estava certa.
        setError('Sem conexão com o servidor. Verifique a internet e tente de novo.');
      } else {
        setError('E-mail ou senha incorretos.');
      }
    }
    setLoading(false);
  };

  const handleResendConfirmation = async () => {
    setLoading(true);
    setError('');
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email,
      options: { emailRedirectTo: linkDeVolta() },
    });
    if (error) {
      setError('Não foi possível reenviar agora. Tente de novo em alguns minutos.');
    } else {
      setNeedsConfirmation(false);
      setSuccess(`Reenviamos o link de confirmação para ${email}.`);
    }
    setLoading(false);
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // Sem isto o link de confirmação aponta para a Site URL do projeto,
      // que pode não ser o endereço onde o app está publicado.
      options: { emailRedirectTo: linkDeVolta() },
    });

    if (error) {
      setError(error.message.includes('already registered') ? 'Este e-mail já está em uso.' : 'Erro ao criar conta. Tente novamente.');
    } else if (data.user && data.user.identities?.length === 0) {
      // O Supabase responde sucesso com identities vazio quando o e-mail já
      // está cadastrado, para não revelar quais endereços existem. Sem tratar
      // esse caso, a tela ficava muda e parecia que o e-mail não fora enviado.
      setError('Este e-mail já está em uso.');
    } else if (data.session) {
      setSuccess('Conta criada com sucesso!');
    } else {
      setSuccess(`Enviamos um link de confirmação para ${email}. Confira a caixa de entrada e o spam.`);
    }

    setLoading(false);
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/`,
    });
    if (error) {
      setError('Erro ao enviar e-mail. Verifique o endereço.');
    } else {
      setSuccess('E-mail de recuperação enviado!');
    }
    setLoading(false);
  };

  return (
    <div className="h-full w-full bg-ios-bg flex flex-col items-center p-6 overflow-x-hidden overflow-y-auto">
      <div className="w-full max-w-[360px] my-auto shrink-0 flex flex-col gap-8">
        <div className="self-start"><Logo size="md" /></div>
        <div className="flex flex-col gap-5">
          <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={mode}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                className="flex flex-col gap-5"
              >
                <h1 className="text-[28px] leading-[1.29] font-bold text-ios-text-primary">
                  {mode === 'email' ? 'Entre na sua conta' : mode === 'register' ? 'Crie sua conta' : 'Recupere sua senha'}
                </h1>

                <form onSubmit={mode === 'email' ? handleEmailLogin : mode === 'register' ? handleRegister : handleForgotPassword} className="flex flex-col gap-4">
                  <div className="space-y-1">
                    <label className="text-[14px] font-medium text-ios-text-secondary" htmlFor="login-email">E-mail</label>
                    <Input 
                      id="login-email"
                      type="email"
                      autoComplete="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  {mode !== 'forgot' && (
                    <div className="space-y-1">
                      <label className="text-[14px] font-medium text-ios-text-secondary" htmlFor="login-senha">Senha</label>
                      <div className="relative">
                        <Input
                          id="login-senha"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                          placeholder={mode === 'register' ? 'Pelo menos 6 caracteres' : ''}
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(p => !p)}
                          aria-label={showPassword ? 'Esconder a senha' : 'Mostrar a senha'}
                          className="absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 flex items-center justify-center text-ios-text-secondary"
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {error && <p className="text-[15px] leading-[1.33] text-perigo" role="alert">{error}</p>}
                  {needsConfirmation && (
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      className="min-h-11 text-[15px] font-semibold text-ios-gold text-left"
                    >
                      Reenviar link de confirmação
                    </button>
                  )}
                  {success && <p className="text-[15px] leading-[1.33] text-entrou" role="status">{success}</p>}

                  <Button type="submit" loading={loading} className="w-full min-h-14 py-1.5 mt-2">
                    {mode === 'email' ? 'Entrar' : mode === 'register' ? 'Criar conta' : 'Mandar link por e-mail'}
                  </Button>

                  {mode === 'email' && (
                    <button 
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="min-h-11 self-start text-[15px] text-ios-text-secondary font-medium"
                    >
                      Esqueceu a senha?
                    </button>
                  )}
                </form>
              </motion.div>
          </AnimatePresence>

          <p className="text-[15px] text-ios-text-secondary">
            {mode === 'email' ? 'Ainda não tem conta?' : mode === 'register' ? 'Já tem conta?' : 'Lembrou a senha?'}{' '}
            <button
              type="button"
              onClick={() => { setMode(mode === 'email' ? 'register' : 'email'); setError(''); setSuccess(''); setNeedsConfirmation(false); }}
              className="min-h-11 px-1 text-ios-gold font-semibold"
            >
              {mode === 'email' ? 'Criar conta' : 'Entrar'}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
