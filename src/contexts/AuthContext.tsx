import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { ADMIN_EMAIL } from '../lib/format';
import { auth } from '../lib/firebase';
import {
  supabaseLoginCustomer,
  supabaseRegisterCustomer,
  type SupabaseCustomerUser,
} from '../lib/supabaseClient';

export type AccountMode = 'guest' | 'customer' | 'admin';

interface AuthContextValue {
  /** Firebase user (used strictly for Admin authentication & legacy verification) */
  user: User | null;
  /** Supabase customer account (stored in Supabase public.user_accounts) */
  customerUser: SupabaseCustomerUser | null;
  /** Short-lived Bearer session token held in JS memory only (never stored in localStorage) */
  customerToken: string | null;
  /** Current active mode: guest (no login), customer (Supabase), or admin (Firebase) */
  accountMode: AccountMode;
  authReady: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  displayLabel: string | undefined;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  /** Sign in registered customer via Supabase */
  signInCustomer: (email: string, password: string) => Promise<SupabaseCustomerUser | null>;
  /** Register new customer account via Supabase */
  registerCustomer: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<SupabaseCustomerUser | null>;
  /** Sign in Admin (votandatkenz@gmail.com) via Firebase Auth */
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  sendResetPassword: (email: string) => Promise<boolean>;
  continueAsGuest: () => void;
  logout: () => Promise<void>;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseAuthError(error: unknown, fallback: string): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Địa chỉ email không hợp lệ.';
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-credential':
      return 'Email hoặc mật khẩu quản trị không đúng.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.';
    default:
      return fallback;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [customerUser, setCustomerUser] = useState<SupabaseCustomerUser | null>(null);
  const [customerToken, setCustomerToken] = useState<string | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      // Only keep Firebase sessions for Admin role; old customer Firebase sessions are signed out cleanly
      if (
        currentUser &&
        currentUser.email &&
        currentUser.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
      ) {
        void signOut(auth).catch(() => {});
        setUser(null);
      } else {
        setUser(currentUser);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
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
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { data, error } = await supabaseLoginCustomer({ email, password });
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
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const { data, error } = await supabaseRegisterCustomer(params);
      if (error || !data) {
        setAuthError(error || 'Không thể tạo tài khoản lúc này.');
        return null;
      }
      setCustomerUser(data.user);
      setCustomerToken(data.token);
      setAuthNotice('Đã tạo tài khoản trên Supabase! Các đơn mua của bạn sẽ được lưu tại đây.');
      return data.user;
    } finally {
      setSigningIn(false);
    }
  }

  async function signInWithEmail(email: string, password: string): Promise<User | null> {
    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail !== ADMIN_EMAIL.toLowerCase()) {
      setAuthError('Mục này chỉ dành cho tài khoản quản trị viên (Admin). Khách hàng vui lòng đăng nhập ở tab Khách hàng.');
      return null;
    }
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      await cred.user.getIdToken(true);
      setCustomerUser(null);
      setCustomerToken(null);
      setUser(cred.user);
      setAuthNotice('Đăng nhập Quản trị viên thành công!');
      return cred.user;
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Không thể đăng nhập quản trị viên lúc này.'));
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function sendResetPassword(email: string): Promise<boolean> {
    const clean = email.trim();
    if (!clean) {
      setAuthError('Vui lòng nhập email quản trị viên.');
      return false;
    }
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, clean);
      setAuthNotice('Đã gửi liên kết đặt lại mật khẩu tới email quản trị.');
      return true;
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Không thể gửi email đặt lại mật khẩu.'));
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
    if (auth.currentUser) {
      await signOut(auth).catch(() => {});
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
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
