import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { query } from "@/lib/db";
import bcrypt from "bcryptjs";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
        action: { label: "Action", type: "text" },
        name: { label: "Name", type: "text" },
      },
      authorize: async (credentials) => {
        const email = credentials?.email as string;
        const password = credentials?.password as string;
        const action = credentials?.action as string;
        const name = credentials?.name as string;

        if (!email || !password) {
          throw new Error("Email and password are required");
        }

        // Handle registration
        if (action === "register") {
          // Check if user already exists
          const existingUser = await query(
            "SELECT * FROM users WHERE email = $1",
            [email]
          );

          if (existingUser.rows.length > 0) {
            throw new Error("User already exists");
          }

          // Hash password
          const hashedPassword = await bcrypt.hash(password, 10);

          // Create new user
          const result = await query(
            "INSERT INTO users (email, password, name) VALUES ($1, $2, $3) RETURNING id, email, name",
            [email, hashedPassword, name || email.split("@")[0]]
          );

          const user = result.rows[0];
          return {
            id: user.id.toString(),
            email: user.email,
            name: user.name,
          };
        }

        // Handle login
        const result = await query(
          "SELECT * FROM users WHERE email = $1",
          [email]
        );

        if (result.rows.length === 0) {
          throw new Error("Invalid email or password");
        }

        const user = result.rows[0];
        const isValidPassword = await bcrypt.compare(password, user.password);

        if (!isValidPassword) {
          throw new Error("Invalid email or password");
        }

        return {
          id: user.id.toString(),
          email: user.email,
          name: user.name,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
      }
      return session;
    },
  },
  pages: {
    signIn: "/",
  },
  session: {
    strategy: "jwt",
  },
});
