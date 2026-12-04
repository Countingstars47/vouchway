import { useEffect, useState } from "react";
import { ApiError, apiRequest, TOKEN_KEY } from "../api.js";

export function getToken() {
  return window.sessionStorage.getItem(TOKEN_KEY);
}

export function logout() {
  window.sessionStorage.removeItem(TOKEN_KEY);
  window.location.replace("/login");
}

// Calls the API with the signed-in user's token. A 401 (expired or missing session)
// sends the user back to the login page, the same as the dashboard does.
export async function authRequest(path, options = {}) {
  try {
    return await apiRequest(path, { ...options, token: getToken() });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) logout();
    throw error;
  }
}

// Loads the signed-in user from /auth/me, or redirects to /login.
export function useSessionUser() {
  const [user, setUser] = useState(null);

  useEffect(() => {
    let active = true;
    if (!getToken()) {
      window.location.replace("/login");
      return undefined;
    }

    authRequest("/auth/me")
      .then((result) => {
        if (active && result?.user) setUser(result.user);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 403) logout();
      });

    return () => {
      active = false;
    };
  }, []);

  return user;
}
