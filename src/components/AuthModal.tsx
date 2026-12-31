import { useEffect, useRef, useState } from 'react';
import { LogIn, ShieldCheck, UserCheck, UserPlus, UserRound, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useThemeLanguage } from '../contexts/ThemeLanguageContext';

interface AuthPanelProps {
  onSuccess?: () => void;
  compact?: boolean;
}

export function AuthPanel({ onSuccess, compact = false }: AuthPanelProps) {
  const {
    user,
    customerUser,
    isAdmin,
    signingIn,
    authError,
    authNotice,
    signInCustomer,
    registerCustomer,
    signInWithEmail,
    sendResetPassword,
    continueAsGuest,
    logout,
    clearAuthError,
    clearAuthNotice,
  } = useAuth();
  const { t } = useThemeLanguage();

  const [mode, setMode] = useState<'login' | 'register' | 'admin'>(() => {
    if (typeof window === 'undefined') return 'login';
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      return 'admin';
    }
    return 'login';
  });
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setMode('admin');
        setLocalError(null);
        clearAuthError();
        clearAuthNotice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, [clearAuthError, clearAuthNotice]);

  const handleSecretIconTap = () => {
    tapCountRef.current += 1;
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }
    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setMode('admin');
      setLocalError(null);
      clearAuthError();
      clearAuthNotice();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
    }, 3000);
  };

  if (isAdmin && (customerUser || user)) {
    return (
      <div className="rounded-2xl border border-[#DCE7DF] bg-[#F4FBF6] p-5 text-center space-y-3">
        <div className="w-11 h-11 rounded-full bg-[#E8F3EC] text-[#1E6B43] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#18241C]">
            Quản trị viên (Admin)
          </h3>
          <p className="text-xs text-[#526056] break-all">{customerUser?.email || user?.email}</p>
        </div>
        <p className="text-xs text-[#145333] leading-relaxed">
          Bạn đang đăng nhập bằng quyền Quản trị viên. Có thể quản lý acc kho, đơn hàng khách và đồng bộ Supabase.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              void logout().then(() => {
                if (onSuccess) onSuccess();
              });
            }}
            className="px-4 py-2 rounded-lg border border-[#FCA5A5] bg-white text-[#B42318] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
          >
            {t('Đăng xuất', 'Sign out')}
          </button>
        </div>
      </div>
    );
  }

  if (customerUser) {
    return (
      <div className="rounded-2xl border border-[#DCE7DF] bg-[#F4FBF6] p-5 text-center space-y-3">
        <div className="w-11 h-11 rounded-full bg-[#E8F3EC] text-[#1E6B43] flex items-center justify-center mx-auto">
          <UserCheck className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-display text-base font-bold text-[#18241C]">
            {customerUser.displayName || customerUser.email.split('@')[0]}
          </h3>
          <p className="text-xs text-[#526056] break-all">{customerUser.email}</p>
        </div>
        <p className="text-xs text-[#145333] leading-relaxed">
          Tài khoản lưu trên Supabase. Mọi đơn hàng bạn đặt khi đang đăng nhập sẽ được lưu và theo dõi trong mục <strong>Đơn hàng của tôi</strong>.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              void logout().then(() => {
                if (onSuccess) onSuccess();
              });
            }}
            className="px-4 py-2 rounded-lg border border-[#FCA5A5] bg-white text-[#B42318] text-xs font-semibold hover:bg-[#FEF2F2] cursor-pointer"
          >
            {t('Đăng xuất', 'Sign out')}
          </button>
        </div>
      </div>
    );
  }

  const switchMode = (next: 'login' | 'register' | 'admin') => {
    setMode(next);
    setLocalError(null);
    clearAuthError();
    clearAuthNotice();
  };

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
      const created = await registerCustomer({ displayName, email, password });
      if (created && onSuccess) onSuccess();
    } else if (mode === 'admin') {
      const signed = await signInWithEmail(email, password);
      if (signed && onSuccess) onSuccess();
    } else {
      const signed = await signInCustomer(email, password);
      if (signed && onSuccess) onSuccess();
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'max-w-md mx-auto space-y-4'}>
      <div className="text-center space-y-1.5">
        <button
          type="button"
          onClick={handleSecretIconTap}
          tabIndex={-1}
          aria-label="Biểu tượng tài khoản"
          className="w-11 h-11 rounded-2xl bg-[#E8F3EC] text-[#1E6B43] flex items-center justify-center mx-auto cursor-default select-none"
        >
          {mode === 'admin' ? <ShieldCheck className="w-5 h-5" /> : <UserRound className="w-5 h-5" />}
        </button>
        <h3 className="font-display text-lg font-bold text-[#18241C]">
          {mode === 'login'
            ? t('Đăng nhập khách hàng', 'Customer sign in')
            : mode === 'register'
            ? t('Tạo tài khoản mới', 'Create account')
            : 'Đăng nhập Quản trị viên'}
        </h3>
        <p className="text-xs text-[#526056] leading-relaxed">
          {mode === 'admin'
            ? 'Chỉ dành cho email quản trị viên của shop.'
            : 'Tạo tài khoản để lưu và theo dõi tất cả đơn hàng đã mua. Không muốn tạo? Chọn Chế độ khách bên dưới.'}
        </p>
      </div>

      {/* Guest mode shortcut */}
      <button
        type="button"
        onClick={() => {
          continueAsGuest();
          if (onSuccess) onSuccess();
        }}
        className="w-full py-2.5 px-3 rounded-xl border border-[#CBE0D1] bg-[#F4FBF6] text-[#145333] text-xs font-bold hover:bg-[#E8F3EC] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
      >
        <UserRound className="w-4 h-4 text-[#1E6B43]" />
        <span>Tiếp tục với chế độ khách (không cần tài khoản)</span>
      </button>

      {/* Mode toggle (Admin tab hidden from public storefront) */}
      {mode !== 'admin' && (
        <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFF2EC] gap-1">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white text-[#18241C] shadow-xs'
                : 'text-[#526056] hover:text-[#18241C]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Đăng nhập</span>
          </button>
          <button
            type="button"
            onClick={() => switchMode('register')}
            className={`inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white text-[#18241C] shadow-xs'
                : 'text-[#526056] hover:text-[#18241C]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Tạo TK</span>
          </button>
        </div>
      )}

      {/* Form */}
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
              placeholder="Ví dụ: Minh Hayday"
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
            placeholder={mode === 'admin' ? 'Email quản trị viên' : 'you@gmail.com'}
            className="w-full px-3 py-2 text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
          />
        </label>

        <label className="block">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-semibold text-[#18241C]">
              {t('Mật khẩu', 'Password')}
            </span>
            {mode === 'admin' && (
              <button
                type="button"
                onClick={() => void sendResetPassword(email)}
                className="text-[11px] font-semibold text-[#1E6B43] hover:underline cursor-pointer"
              >
                Quên mật khẩu?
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
            ? 'Đăng nhập'
            : mode === 'register'
            ? 'Tạo tài khoản'
            : 'Đăng nhập Admin'}
        </button>

        {mode === 'admin' ? (
          <div className="text-center pt-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="text-xs font-semibold text-[#526056] hover:text-[#18241C] hover:underline cursor-pointer"
            >
              ← Quay lại đăng nhập khách hàng
            </button>
          </div>
        ) : (
          <p className="text-[11px] text-center text-[#526056] leading-relaxed">
            Khách không có tài khoản vẫn xem dịch vụ, mua qua Zalo/FB và tra cứu mã đơn do admin tạo bằng nút <strong>Tra đơn hàng</strong>.
          </p>
        )}
      </form>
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
