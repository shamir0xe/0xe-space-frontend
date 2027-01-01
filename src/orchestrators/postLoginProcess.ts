import { UserAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import User from "@/models/user";

/**
 * Restores the session from the token cookie, if any, by fetching the user, and renews the cookie.
 * @param setUser - Function to update the user state.
 * @param token - Optional token; read from the cookie when omitted.
 */
const postLoginProcess = async (
  setUser: (user: User) => void,
  token: string | null = null,
): Promise<void> => {
  token = token ?? CookiesFacade.readToken();
  if (!token) {
    return;
  }
  try {
    const fetchedUser = await UserAPI.me();
    // Renew the cookie on every visit, so it only expires when the app goes
    // unused. Not if the user logged out (or in again) while this was loading.
    if (CookiesFacade.readToken() === token) CookiesFacade.saveToken(token);
    setUser({ ...fetchedUser, token });
  } catch (error) {
    return Promise.reject(
      `Error occurred while trying to login the user: ${error}`,
    );
  }
};

export default postLoginProcess;
