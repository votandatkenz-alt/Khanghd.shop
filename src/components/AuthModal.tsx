import { useState } from 'react';
import { LogIn, Mail, RefreshCw, ShieldCheck, UserPlus, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useThemeLanguage } from '../contexts/ThemeLanguageContext';

interface AuthPanelProps {
  onSuccess?: () => void;
  compact?: boolean;
}

export function AuthPanel({ onSuccess, compact = false }: AuthPanelProps) {
  const {
    user,
    signingIn,
    authError,
    authNotice,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    sendVerificationEmail,
    sendResetPassword,
    refreshAuthUser,
    clearAuthError,
    clearAuthNotice,
  } = useAuth();
  const { t } = useThemeLanguage();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  if (user && !user.emailVerified) {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-center space-y-3">
        <div className="w-11 h-11 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
          <Mail className="w-5 h-5" />
        </div>
        <h3 className="font-display text-base font-bold text-amber-950">
          {t('Xác minh email để đồng bộ ví', 'Verify your email to sync your wallet')}
        </h3>
        <p className="text-xs text-amber-900 leading-relaxed">
          {t(
            `Chúng tôi đã gửi liên kết xác minh tới ${user.email}. Bấm vào liên kết đó rồi nhấn "Tôi đã xác minh" bên dưới để kích hoạt ví và đồng bộ với database.`,
            `We sent a verification link to ${user.email}. Open the link, then click "I have verified" below to activate and sync your wallet.`
          )}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void refreshAuthUser()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#1E6B43] text-white text-xs font-semibold hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${signingIn ? 'animate-spin' : ''}`} />
            <span>{t('Tôi đã xác minh', 'I have verified')}</span>
          </button>
          <button
            type="button"
            disabled={signingIn}
            onClick={() => void sendVerificationEmail()}
            className="px-4 py-2 rounded-lg border border-amber-400 bg-white text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
          >
            {t('Gửi lại email', 'Resend email')}
          </button>
        </div>
        {(localError || authError) && (
          <p className="text-xs text-[#B42318] font-medium">{localError || authError}</p>
        )}
        {authNotice && <p className="text-xs text-[#1E6B43] font-medium">{authNotice}</p>}
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    clearAuthError();
    clearAuthNotice();

    if (mode === 'register') {
      if (displayName.trim().length < 2) {
        setLocalError(t('Tên hiển thị cần ít nhất 2 ký tự.', 'Display name must be at least 2 characters.'));
        return;
      }
      if (password.length < 6) {
        setLocalError(t('Mật khẩu cần tối thiểu 6 ký tự.', 'Password must be at least 6 characters.'));
        return;
      }
      if (password !== confirmPassword) {
        setLocalError(t('Mật khẩu nhập lại chưa khớp.', 'Passwords do not match.'));
        return;
      }
      const created = await registerWithEmail({ displayName, email, password });
      if (created && created.emailVerified && onSuccess) onSuccess();
    } else {
      const signed = await signInWithEmail(email, password);
      if (signed && signed.emailVerified && onSuccess) onSuccess();
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'max-w-md mx-auto space-y-4'}>
      <div className="text-center space-y-1.5">
        <div className="w-11 h-11 rounded-2xl bg-[#E8F3EC] text-[#1E6B43] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <h3 className="font-display text-lg font-bold text-[#18241C]">
          {mode === 'login'
            ? t('Đăng nhập tài khoản', 'Sign in to your account')
            : t('Đăng ký tài khoản mới', 'Create a new account')}
        </h3>
        <p className="text-xs text-[#526056]">
          {t(
            'Tự động đồng bộ ví số dư, lịch sử nạp tiền và đơn hàng với database.',
            'Automatically syncs your wallet balance, top-ups, and orders with the database.'
          )}
        </p>
      </div>

      {/* Mode toggle */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFF2EC] gap-1">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setLocalError(null);
            clearAuthError();
            clearAuthNotice();
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'login'
              ? 'bg-white text-[#18241C] shadow-xs'
              : 'text-[#526056] hover:text-[#18241C]'
          }`}
        >
          <LogIn className="w-3.5 h-3.5" />
          <span>{t('Đăng nhập', 'Sign in')}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setLocalError(null);
            clearAuthError();
            clearAuthNotice();
          }}
          className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
            mode === 'register'
              ? 'bg-white text-[#18241C] shadow-xs'
              : 'text-[#526056] hover:text-[#18241C]'
          }`}
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>{t('Đăng ký', 'Register')}</span>
        </button>
      </div>

      {/* Email / Password Form */}
      <form onSubmit={handleSubmit} className="space-y-3 text-left">
        {mode === 'register' && (
          <label className="block">
            <span className="block text-xs font-semibold text-[#18241C] mb-1">
              {t('Tên hiển thị', 'Display name')}
            </span>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('Ví dụ: Minh Hayday', 'e.g. Alex Farm')}
              className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
            />
          </label>
        )}

        <label className="block">
          <span className="block text-xs font-semibold text-[#18241C] mb-1">Email</span>
          <input
            type="email"
            required
            maxLength={160}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@gmail.com"
            className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-[#18241C]">
              {t('Mật khẩu', 'Password')}
            </span>
            {mode === 'login' && (
              <button
                type="button"
                onClick={() => void sendResetPassword(email)}
                className="text-[11px] font-semibold text-[#1E6B43] hover:underline cursor-pointer"
              >
                {t('Quên mật khẩu?', 'Forgot password?')}
              </button>
            )}
          </div>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={t('Tối thiểu 6 ký tự', 'Minimum 6 characters')}
            className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
          />
        </label>

        {mode === 'register' && (
          <label className="block">
            <span className="block text-xs font-semibold text-[#18241C] mb-1">
              {t('Nhập lại mật khẩu', 'Confirm password')}
            </span>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder={t('Nhập lại mật khẩu', 'Re-enter password')}
              className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
            />
          </label>
        )}

        {(localError || authError) && (
          <p className="text-xs text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
            {localError || authError}
          </p>
        )}
        {authNotice && (
          <p className="text-xs text-[#145333] bg-[#E8F3EC] border border-[#1E6B43]/30 rounded-lg px-3 py-2">
            {authNotice}
          </p>
        )}

        <button
          type="submit"
          disabled={signingIn}
          className="w-full py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {signingIn
            ? t('Đang xử lý...', 'Processing...')
            : mode === 'login'
            ? t('Đăng nhập', 'Sign in')
            : t('Tạo tài khoản', 'Create account')}
        </button>
      </form>

      <div className="relative flex items-center gap-3 py-1">
        <div className="h-px flex-1 bg-[#E2E6DF]" />
        <span className="text-[11px] font-medium text-[#78857C]">
          {t('hoặc nhanh hơn với', 'or continue with')}
        </span>
        <div className="h-px flex-1 bg-[#E2E6DF]" />
      </div>

      <button
        type="button"
        disabled={signingIn}
        onClick={() => {
          void signInWithGoogle().then((u) => {
            if (u && onSuccess) onSuccess();
          });
        }}
        className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg hover:bg-[#F7F8F5] disabled:opacity-60 transition-colors cursor-pointer"
      >
        <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </svg>
        <span>
          {signingIn
            ? t('Đang kết nối Google...', 'Connecting Google...')
            : t('Đăng nhập nhanh bằng Google', 'Continue with Google')}
        </span>
      </button>
    </div>
  );
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
}

export function AuthModal({ open, onClose }: AuthModalProps) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 bg-[#18241C]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-white rounded-2xl border border-[#E2E6DF] p-6 max-h-[90vh] overflow-y-auto"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng"
          className="absolute top-4 right-4 p-1.5 text-[#526056] hover:bg-[#EFF2EC] rounded-lg cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
        <AuthPanel onSuccess={onClose} compact />
      </div>
    </div>
  );
}
