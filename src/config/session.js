/**
 * Session settings for Atrium.
 */

export const sessionSecret = process.env.ATRIUM_SESSION_SECRET;

if (!sessionSecret || sessionSecret.length < 32) {
  throw new Error(
    "ATRIUM_SESSION_SECRET must be at least 32 characters.");
}
export const sessionOptions = {
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: false
}
};
