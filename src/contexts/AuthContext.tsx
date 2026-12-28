import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ADMIN_EMAIL } from '../lib/format';
import { auth, googleProvider } from '../lib/firebase';
import { ensureWallet } from '../lib/firestoreStore';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  signingIn: boolean;
  authError: string | null;
  authNotice: string | null;
  signInWithGoogle: () => Promise<User | null>;
  signInWithEmail: (email: string, password: string) => Promise<User | null>;
  registerWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<User | null>;
  sendVerificationEmail: () => Promise<boolean>;
  sendResetPassword: (email: string) => Promise<boolean>;
  refreshAuthUser: () => Promise<User | null>;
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
    case 'auth/email-already-in-use':
      return 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.';
    case 'auth/weak-password':
      return 'Mật khẩu quá yếu. Vui lòng nhập tối thiểu 6 ký tự.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email hoặc mật khẩu không đúng.';
    case 'auth/too-many-requests':
      return 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau ít phút.';
    case 'auth/operation-not-allowed':
      return 'Đăng nhập Email/Mật khẩu chưa được bật trên Firebase Console. Vui lòng dùng Google hoặc bật Email/Password trong Authentication → Sign-in method.';
    case 'auth/popup-closed-by-user':
      return '';
    default:
      return fallback;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const syncWalletIfVerified = useCallback(async (currentUser: User | null) => {
    if (!currentUser || !currentUser.emailVerified) return;
    try {
      await ensureWallet();
    } catch {
      // Wallet sync retries automatically when opening WalletModal
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (currentUser && currentUser.emailVerified) {
        void syncWalletIfVerified(currentUser);
      }
    });
    return unsubscribe;
  }, [syncWalletIfVerified]);

  const isAdmin = Boolean(
    user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  async function signInWithGoogle(): Promise<User | null> {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncWalletIfVerified(cred.user);
      return cred.user;
    } catch (error) {
      const mapped = mapFirebaseAuthError(
        error,
        'Đăng nhập chưa hoàn tất. Vui lòng thử lại hoặc cho phép cửa sổ bật lên.'
      );
      if (mapped) setAuthError(mapped);
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function signInWithEmail(email: string, password: string): Promise<User | null> {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      await cred.user.getIdToken(true);
      if (cred.user.emailVerified) {
        await syncWalletIfVerified(cred.user);
        setAuthNotice('Đăng nhập thành công! Tài khoản đã đồng bộ với hệ thống.');
      } else {
        setAuthNotice(
          'Đăng nhập thành công! Vui lòng mở email để xác minh tài khoản trước khi tạo đơn hoặc nạp tiền.'
        );
      }
      return cred.user;
    } catch (error) {
      const mapped = mapFirebaseAuthError(error, 'Không thể đăng nhập lúc này. Vui lòng thử lại.');
      if (mapped) setAuthError(mapped);
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function registerWithEmail(params: {
    displayName: string;
    email: string;
    password: string;
  }): Promise<User | null> {
    setSigningIn(true);
    setAuthError(null);
    setAuthNotice(null);
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        params.email.trim(),
        params.password
      );
      const cleanName = params.displayName.trim().slice(0, 80);
      if (cleanName) {
        await updateProfile(cred.user, { displayName: cleanName });
      }
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Non-blocking email send
      }
      setUser(auth.currentUser);
      setAuthNotice(
        'Đã tạo tài khoản! Vui lòng kiểm tra hộp thư email để bấm link xác minh, sau đó nhấn "Tôi đã xác minh" để đồng bộ ví với database.'
      );
      return cred.user;
    } catch (error) {
      const mapped = mapFirebaseAuthError(error, 'Không thể đăng ký tài khoản lúc này.');
      if (mapped) setAuthError(mapped);
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function sendVerificationEmail(): Promise<boolean> {
    if (!auth.currentUser) return false;
    setAuthError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setAuthNotice('Đã gửi lại email xác minh. Bạn kiểm tra cả mục Thư rác (Spam) nhé.');
      return true;
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Không thể gửi email xác minh lúc này.'));
      return false;
    }
  }

  async function sendResetPassword(email: string): Promise<boolean> {
    const clean = email.trim();
    if (!clean) {
      setAuthError('Vui lòng nhập email đã đăng ký để đặt lại mật khẩu.');
      return false;
    }
    setAuthError(null);
    setAuthNotice(null);
    try {
      await sendPasswordResetEmail(auth, clean);
      setAuthNotice('Đã gửi liên kết đặt lại mật khẩu tới email của bạn.');
      return true;
    } catch (error) {
      setAuthError(mapFirebaseAuthError(error, 'Không thể gửi email đặt lại mật khẩu.'));
      return false;
    }
  }

  async function refreshAuthUser(): Promise<User | null> {
    if (!auth.currentUser) return null;
    setSigningIn(true);
    setAuthError(null);
    try {
      await reload(auth.currentUser);
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      if (refreshed.emailVerified) {
        await syncWalletIfVerified(refreshed);
        setAuthNotice('Email đã xác minh! Ví và tài khoản của bạn đã được đồng bộ với database.');
      } else {
        setAuthNotice('Email chưa được xác minh. Vui lòng bấm vào link trong email rồi thử lại.');
      }
      return refreshed;
    } catch {
      setAuthError('Không thể làm mới trạng thái xác minh lúc này.');
      return null;
    } finally {
      setSigningIn(false);
    }
  }

  async function logout(): Promise<void> {
    setAuthError(null);
    setAuthNotice(null);
    await signOut(auth);
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        isAdmin,
        signingIn,
        authError,
        authNotice,
        signInWithGoogle,
        signInWithEmail,
        registerWithEmail,
        sendVerificationEmail,
        sendResetPassword,
        refreshAuthUser,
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
