import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ADMIN_EMAIL } from '../lib/format';
import {
  supabaseLoginCustomer,
  supabaseRegisterCustomer,
  type SupabaseCustomerUser,
} from '../lib/supabaseClient';
import { getSupabaseBrowserClient } from '../lib/supabaseSdk';

export type AccountMode = 'guest' | 'customer' | 'admin';

interface AuthContextValue {
  /** Active Supabase customer/admin profile */
  customerUser: SupabaseCustomerUser | null;
  /** Active Bearer session token held in JS memory only */
  customerToken: string | null;
  /** Current active mode: guest, customer (Supabase Auth), or admin */
  accountMode: AccountMode;
  authReady: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  displayLabel: string | undefined;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  /** Sign in customer via Supabase Auth (or /api/supabase/auth fallback) */
  signInCustomer: (email: string, password: string) => Promise<SupabaseCustomerUser | null>;
  /** Register new customer via Supabase Auth (or /api/supabase/auth fallback) */
  registerCustomer: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<SupabaseCustomerUser | null>;
  /** Sign in Admin (votandatkenz@gmail.com) via Supabase Auth */
  signInWithEmail: (email: string, password: string) => Promise<SupabaseCustomerUser | null>;
  sendResetPassword: (email: string) => Promise<boolean>;
  continueAsGuest: () => void;
  logout: () => Promise<void>;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapAuthError(error: unknown, fallback: string): string {
  const msg = error instanceof Error ? error.message : '';
  if (/invalid login credentials/i.test(msg)) return 'Email hoặc mật khẩu không đúng.';
  if (/user already registered|already exists/i.test(msg)) {
    return 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.';
  }
  if (/email not confirmed/i.test(msg)) {
    return 'Vui lòng xác nhận email trong hộp thư trước khi đăng nhập.';
  }
  if (/too many requests|rate limit/i.test(msg)) {
    return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.';
  }
  if (/invalid email/i.test(msg)) {
    return 'Địa chỉ email không hợp lệ.';
  }
  return msg || fallback;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [customerUser, setCustomerUser] = useState<SupabaseCustomerUser | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const sb = getSupabaseBrowserClient();
    if (!sb) {
      setAuthReady(true);
      return;
    }
    let active = true;

    const hydrateSession = async (
      sbUser: { id: string; email?: string; user_metadata?: Record<string, unknown> } | null,
      token: string | null
    ) => {
      if (!active) return;
      if (!sbUser || !sbUser.email) {
        setCustomerUser(null);
        setCustomerToken(null);
        return;
      }
      const emailLower = sbUser.email.toLowerCase();
      let role: 'customer' | 'admin' =
        emailLower === ADMIN_EMAIL.toLowerCase() ? 'admin' : 'customer';
      let displayName = String(
        sbUser.user_metadata?.display_name ||
          sbUser.user_metadata?.full_name ||
          emailLower.split('@')[0] ||
          ''
      );
      try {
        const { data: profile } = await sb
          .from('profiles')
          .select('display_name,role')
          .eq('id', sbUser.id)
          .maybeSingle();
        if (profile) {
          if (profile.role === 'admin') role = 'admin';
          if (typeof profile.display_name === 'string' && profile.display_name.trim()) {
            displayName = profile.display_name.trim();
          }
        }
      } catch {
        // Ignore profile fetch errors on initial bootstrap
      }
      if (!active) return;
      setCustomerUser({
        id: sbUser.id,
        email: emailLower,
        displayName,
        role,
      });
      setCustomerToken(token);
    };

    void sb.auth.getSession().then(({ data }) => {
      void hydrateSession(data.session?.user ?? null, data.session?.access_token ?? null).finally(
        () => {
          if (active) setAuthReady(true);
        }
      );
    });

    const { data: sub } = sb.auth.onAuthStateChange((_event, session) => {
      void hydrateSession(session?.user ?? null, session?.access_token ?? null);
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const isAdmin = Boolean(
    customerUser &&
      (customerUser.role === 'admin' ||
        customerUser.email.toLowerCase() === ADMIN_EMAIL.toLowerCase())
  );

  const accountMode: AccountMode = isAdmin ? 'admin' : customerUser ? 'customer' : 'guest';
  const isSignedIn = isAdmin || Boolean(customerUser);
  const displayLabel = isAdmin
    ? 'Admin'
    : customerUser?.displayName || customerUser?.email.split('@')[0] || undefined;

  async function signInCustomer(
    email: string,
    password: string
  ): Promise<SupabaseCustomerUser | null> {
    const cleanEmail = email.trim().toLowerCase();
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const sb = getSupabaseBrowserClient();
      if (sb) {
        const { data, error } = await sb.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error || !data.user) {
          setAuthError(mapAuthError(error, 'Không thể đăng nhập lúc này.'));
          return null;
        }
        const role: 'customer' | 'admin' =
          cleanEmail === ADMIN_EMAIL.toLowerCase() ? 'admin' : 'customer';
        const mapped: SupabaseCustomerUser = {
          id: data.user.id,
          email: cleanEmail,
          displayName: String(
            data.user.user_metadata?.display_name || cleanEmail.split('@')[0] || ''
          ),
          role,
        };
        setCustomerUser(mapped);
        setCustomerToken(data.session?.access_token ?? null);
        setAuthNotice('Đăng nhập thành công!');
        return mapped;
      }

      const { data, error } = await supabaseLoginCustomer({ email: cleanEmail, password });
      if (error || !data) {
        setAuthError(error || 'Không thể đăng nhập lúc này.');
        return null;
      }
      setCustomerUser(data.user);
      setCustomerToken(data.token);
      setAuthNotice('Đăng nhập thành công! Bạn có thể xem toàn bộ đơn hàng đã mua.');
      return data.user;
    } finally {
      setSigningIn(false);
    }
  }

  async function registerCustomer(params: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<SupabaseCustomerUser | null> {
    const cleanEmail = params.email.trim().toLowerCase();
    const cleanName = params.displayName.trim();
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const sb = getSupabaseBrowserClient();
      if (sb) {
        const { data, error } = await sb.auth.signUp({
          email: cleanEmail,
          password: params.password,
          options: { data: { display_name: cleanName } },
        });
        if (error || !data.user) {
          setAuthError(mapAuthError(error, 'Không thể tạo tài khoản lúc này.'));
          return null;
        }
        const mapped: SupabaseCustomerUser = {
          id: data.user.id,
          email: cleanEmail,
          displayName: cleanName || cleanEmail.split('@')[0],
          role: 'customer',
        };
        if (data.session?.access_token) {
          setCustomerUser(mapped);
          setCustomerToken(data.session.access_token);
          setAuthNotice('Đã tạo tài khoản thành công!');
        } else {
          setAuthNotice(
            'Đã đăng ký! Vui lòng kiểm tra email để xác nhận tài khoản trước khi đăng nhập.'
          );
        }
        return mapped;
      }

      const { data, error } = await supabaseRegisterCustomer(params);
      if (error || !data) {
        setAuthError(error || 'Không thể tạo tài khoản lúc này.');
        return null;
      }
      setCustomerUser(data.user);
      setCustomerToken(data.token);
      setAuthNotice('Đã tạo tài khoản thành công! Các đơn mua của bạn sẽ được lưu tại đây.');
      return data.user;
    } finally {
      setSigningIn(false);
    }
  }

  async function signInWithEmail(
    email: string,
    password: string
  ): Promise<SupabaseCustomerUser | null> {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== ADMIN_EMAIL.toLowerCase()) {
      setAuthError(
        'Mục này chỉ dành cho tài khoản quản trị viên (Admin). Khách hàng vui lòng đăng nhập ở tab Khách hàng.'
      );
      return null;
    }
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const sb = getSupabaseBrowserClient();
      if (!sb) {
        setAuthError('Chưa cấu hình kết nối Supabase trên môi trường này.');
        return null;
      }
      const { data, error } = await sb.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (error || !data.user) {
        setAuthError(mapAuthError(error, 'Không thể đăng nhập quản trị viên lúc này.'));
        return null;
      }
      const adminProfile: SupabaseCustomerUser = {
        id: data.user.id,
        email: cleanEmail,
        displayName: 'Admin',
        role: 'admin',
      };
      setCustomerUser(adminProfile);
      setCustomerToken(data.session?.access_token ?? null);
      setAuthNotice('Đăng nhập Quản trị viên thành công!');
      return adminProfile;
    } catch (error) {
      setAuthError(mapAuthError(error, 'Không thể đăng nhập quản trị viên lúc này.'));
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function sendResetPassword(email: string): Promise<boolean> {
    const clean = email.trim().toLowerCase();
    if (!clean) {
      setAuthError('Vui lòng nhập email.');
      return false;
    }
    setAuthError(null);
    setAuthNotice(null);
    try {
      const sb = getSupabaseBrowserClient();
      if (!sb) {
        setAuthError('Chưa cấu hình kết nối Supabase.');
        return false;
      }
      const { error } = await sb.auth.resetPasswordForEmail(clean);
      if (error) {
        setAuthError(mapAuthError(error, 'Không thể gửi email đặt lại mật khẩu.'));
        return false;
      }
      setAuthNotice('Đã gửi liên kết đặt lại mật khẩu tới email của bạn.');
      return true;
    } catch (error) {
      setAuthError(mapAuthError(error, 'Không thể gửi email đặt lại mật khẩu.'));
      return false;
    }
  }

  function continueAsGuest(): void {
    setAuthError(null);
    setAuthNotice(null);
  }

  async function logout(): Promise<void> {
    setAuthError(null);
    setAuthNotice(null);
    setCustomerUser(null);
    setCustomerToken(null);
    const sb = getSupabaseBrowserClient();
    if (sb) {
      await sb.auth.signOut().catch(() => {});
    }
  }

  return (
    <AuthContext.Provider
      value={{
        customerUser,
        customerToken,
        accountMode,
        authReady,
        isAdmin,
        isSignedIn,
        displayLabel,
        signingIn,
        authError,
        authNotice,
        signInCustomer,
        registerCustomer,
        signInWithEmail,
        sendResetPassword,
        continueAsGuest,
        logout,
        clearAuthError: () => setAuthError(null),
        clearAuthNotice: () => setAuthNotice(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
