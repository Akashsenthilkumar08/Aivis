import { initializeApp } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import {
  getAuth,
  GoogleAuthProvider,
  GithubAuthProvider,
  OAuthProvider,
  signInWithPopup,
  signOut,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBanv10gOHkTBlylH5d1MwDm5YskRzkFZk",
  authDomain: "akash-14574.firebaseapp.com",
  databaseURL: "https://akash-14574-default-rtdb.firebaseio.com",
  projectId: "akash-14574",
  storageBucket: "akash-14574.firebasestorage.app",
  messagingSenderId: "1058558884003",
  appId: "1:1058558884003:web:963b0a86a39c29505f2716",
  measurementId: "G-WB5BJDFR79",
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

if (typeof window !== "undefined") {
  isSupported()
    .then((supported) => {
      if (supported) getAnalytics(app);
    })
    .catch(() => {});
}

const googleProvider = new GoogleAuthProvider();
const githubProvider = new GithubAuthProvider();
const microsoftProvider = new OAuthProvider("microsoft.com");

export type SocialProvider = "Google" | "GitHub" | "Microsoft";

export async function signInWithSocialProvider(provider: SocialProvider) {
  const selectedProvider =
    provider === "Google"
      ? googleProvider
      : provider === "GitHub"
      ? githubProvider
      : microsoftProvider;

  const result = await signInWithPopup(auth, selectedProvider);
  const fbUser = result.user;
  const email = fbUser.email || `${provider.toLowerCase()}@aivis.ai`;
  const name =
    fbUser.displayName ||
    email.split("@")[0]?.replace(/[._-]+/g, " ").trim() ||
    `${provider} User`;

  return { name, email };
}

export async function firebaseSignOut() {
  try {
    await signOut(auth);
  } catch {
    // ignore signOut errors
  }
}
