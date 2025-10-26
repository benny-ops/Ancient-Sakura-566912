// Middleware is not needed for this app
// Authentication is handled at the page and API route level
export { auth as middleware } from "@/auth";

export const config = {
  matcher: [],
};
