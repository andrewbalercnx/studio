/**
 * Firebase Auth errors in plain words, one map for signing in, signing up and checking the password
 * again ("Forgot your PIN?"). Wrong email and wrong password read the same on purpose.
 */
export function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-login-credentials':
      return 'The email or password is incorrect. Check them, or use "Forgot password?" to set a new one.';
    case 'auth/invalid-email':
      return 'That email address doesn’t look right. Check it and try again.';
    case 'auth/email-already-in-use':
      return 'There is already an account with this email. Sign in instead, or use "Forgot password?".';
    case 'auth/weak-password':
      return 'Choose a longer password: at least 6 characters.';
    case 'auth/missing-password':
      return 'Enter a password.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes, or use "Forgot password?".';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact us.';
    case 'auth/network-request-failed':
      return 'We could not reach the server. Check your connection and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
