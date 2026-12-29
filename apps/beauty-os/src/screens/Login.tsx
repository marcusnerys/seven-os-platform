import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GlassCard, Button, Input } from '../components/UI';
import { Logo } from '../components/Logo';
import { supabase } from '../lib/supabase';
import { conviteGuardado } from '../lib/permissoes';

// Quem veio por convite volta do e-mail de confirmação com o código no link:
// o e-mail costuma abrir em outro navegador, sem o código guardado.
const linkDeVolta = () => `${window.location.origin}/${conviteGuardado() ? `?convite=${conviteGuardado()}` : ''}`;
import { LogIn, UserPlus, Key, ArrowLeft, Mail, Lock, Eye, EyeOff } from 'lucide-react';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<'selection' | 'email' | 'register' | 'forgot'>('selection');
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
    <div className="h-full w-full bg-ios-bg flex flex-col items-center p-6 sm:p-8 relative overflow-x-hidden overflow-y-auto">
      {/* Background Glow */}
      <div className="fixed top-[-20%] left-[-20%] w-[140%] h-[140%] bg-[radial-gradient(circle_at_center,rgba(230,192,139,0.08)_0%,transparent_70%)] pointer-events-none" />
      
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-[340px] my-auto shrink-0 flex flex-col items-center gap-10 z-10"
      >
        <div className="flex flex-col items-center gap-4">
          <Logo size="lg" />
          <div className="text-center">
            <h1 className="text-[28px] font-bold text-ios-text-primary tracking-tightest leading-tight">LESHANOT</h1>
            <p className="text-ios-gold font-bold tracking-[4px] text-[10px] uppercase mt-1">OS</p>
          </div>
        </div>

        <GlassCard className="w-full p-6 flex flex-col gap-6 bg-white/[0.03] border-white/10 rounded-[32px]">
          <AnimatePresence mode="wait">
            {mode === 'selection' && (
              <motion.div
                key="selection"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="flex flex-col gap-4"
              >
                <div className="text-center space-y-2 mb-2">
                  <h2 className="text-[20px] font-bold text-ios-text-primary">Bem-vindo(a) de volta</h2>
                  <p className="text-[14px] text-ios-text-secondary px-2">Escolha como deseja acessar sua plataforma.</p>
                </div>

                <Button
                  onClick={() => setMode('email')}
                  className="w-full min-h-14 py-1.5"
                  disabled={loading}
                >
                  <Mail size={20} />
                  <span>Entrar com E-mail</span>
                </Button>

                <p className="text-[11px] text-ios-text-secondary text-center mt-2">
                  Não tem conta? <button onClick={() => setMode('register')} className="text-ios-gold font-bold">Cadastre-se</button>
                </p>
              </motion.div>
            )}

            {(mode === 'email' || mode === 'register' || mode === 'forgot') && (
              <motion.div
                key={mode}
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="flex flex-col gap-4"
              >
                <button 
                  onClick={() => { setMode('selection'); setError(''); setSuccess(''); }}
                  className="flex items-center gap-2 text-ios-text-secondary hover:text-ios-text-primary transition-colors mb-2 w-fit"
                >
                  <ArrowLeft size={16} />
                  <span className="text-[13px] font-medium">Voltar</span>
                </button>

                <div className="text-center mb-2">
                  <h2 className="text-[20px] font-bold text-ios-text-primary capitalize">
                    {mode === 'email' ? 'Entrar' : mode === 'register' ? 'Criar Conta' : 'Recuperar Senha'}
                  </h2>
                </div>

                <form onSubmit={mode === 'email' ? handleEmailLogin : mode === 'register' ? handleRegister : handleForgotPassword} className="flex flex-col gap-4">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-ios-text-secondary uppercase px-1">E-mail</label>
                    <Input 
                      type="email"
                      placeholder="seu@email.com"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      required
                    />
                  </div>

                  {mode !== 'forgot' && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-bold text-ios-text-secondary uppercase px-1">Senha</label>
                      <div className="relative">
                        <Input
                          type={showPassword ? 'text' : 'password'}
                          placeholder="••••••••"
                          value={password}
                          onChange={e => setPassword(e.target.value)}
                          required
                          minLength={6}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(p => !p)}
                          className="absolute right-4 top-1/2 -translate-y-1/2 text-ios-text-secondary hover:text-ios-text-primary transition-colors"
                          tabIndex={-1}
                        >
                          {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                      </div>
                    </div>
                  )}

                  {error && <p className="text-[12px] text-red-400 px-1">{error}</p>}
                  {needsConfirmation && (
                    <button
                      type="button"
                      onClick={handleResendConfirmation}
                      className="text-[12px] font-bold text-ios-gold text-left px-1 underline underline-offset-2"
                    >
                      Reenviar link de confirmação
                    </button>
                  )}
                  {success && <p className="text-[12px] text-ios-cyan px-1">{success}</p>}

                  <Button type="submit" loading={loading} className="w-full min-h-14 py-1.5 mt-2">
                    {mode === 'email' ? 'Entrar' : mode === 'register' ? 'Registrar' : 'Enviar Link'}
                  </Button>

                  {mode === 'email' && (
                    <button 
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-[11px] text-ios-gold font-medium text-center"
                    >
                      Esqueceu a senha?
                    </button>
                  )}
                </form>
              </motion.div>
            )}
          </AnimatePresence>

          <p className="text-[10px] text-ios-text-secondary text-center leading-relaxed mt-2 opacity-60">
            Luxo, Elegância e Tecnologia
          </p>
        </GlassCard>
      </motion.div>
    </div>
  );
}
