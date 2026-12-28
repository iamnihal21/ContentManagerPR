export type CredentialProblem = { message: string; fields: string[] };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Returns the first problem with the form, or null. Sign-in only checks presence so older passwords still work. */
export function validateCredentials(mode: "login" | "signup" | "forgot", email: string, password = "", confirm = ""): CredentialProblem | null {
  if (!email) return { message: "Enter your email address.", fields: ["email"] };
  if (!emailPattern.test(email)) return { message: "Enter a valid email address, like you@company.com.", fields: ["email"] };
  if (mode === "forgot") return null;
  if (!password) return { message: "Enter your password.", fields: ["password"] };
  if (mode === "login") return null;
  return validateNewPassword(password, confirm);
}

export function validateNewPassword(password: string, confirm: string): CredentialProblem | null {
  if (password.length < 8) return { message: "Password must be at least 8 characters.", fields: ["password"] };
  if (password.length > 72) return { message: "Password must be at most 72 characters.", fields: ["password"] };
  if (!/[a-z]/i.test(password) || !/\d/.test(password)) return { message: "Password needs at least one letter and one number.", fields: ["password"] };
  if (!confirm) return { message: "Confirm your password.", fields: ["confirm"] };
  if (password !== confirm) return { message: "Passwords do not match.", fields: ["confirm"] };
  return null;
}

/** Turns Supabase auth errors into plain messages. */
export function authErrorMessage(message: string) {
  if (/invalid login credentials/i.test(message)) return "Wrong email or password.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Wait a few minutes and try again.";
  if (/already registered/i.test(message)) return "An account with this email already exists. Sign in instead.";
  if (/error sending|smtp/i.test(message)) return "We could not send the email right now. Please try again later or contact support.";
  if (/weak|pwned/i.test(message)) return "This password is too weak or has appeared in a data breach. Choose a different one.";
  if (/same.*password|different from the old/i.test(message)) return "Choose a password different from your current one.";
  if (/fetch|network/i.test(message)) return "Network error. Check your connection and try again.";
  return message || "Something went wrong. Please try again.";
}
