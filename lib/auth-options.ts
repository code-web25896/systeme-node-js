import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { PrismaAdapter } from '@next-auth/prisma-adapter';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db } from '@/lib/db';

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(db),
  session: { strategy: 'jwt', maxAge: 60 * 60 * 8 },
  pages: { signIn: '/connexion' },
  providers: [CredentialsProvider({
    name: 'Email et mot de passe',
    credentials: { email: { label: 'E-mail', type: 'email' }, password: { label: 'Mot de passe', type: 'password' } },
    async authorize(raw) {
      const parsed = credentialsSchema.safeParse(raw);
      if (!parsed.success) return null;
      if (Buffer.byteLength(parsed.data.password, 'utf8') > 72) return null;
      if (process.env.NODE_ENV === 'development' && process.env.AIB_DEMO_MODE === 'true') {
        const email = process.env.AIB_DEMO_EMAIL?.trim().toLowerCase();
        const password = process.env.AIB_DEMO_PASSWORD;
        if (email && password && parsed.data.email.toLowerCase() === email && parsed.data.password === password) {
          return { id: 'aib-local-demo-admin', name: 'Hanen AIB · Démo', email };
        }
        return null;
      }
      const user = await db.user.findUnique({ where: { email: parsed.data.email.toLowerCase() } });
      if (!user?.active || !user.passwordHash) return null;
      const matches = await bcrypt.compare(parsed.data.password, user.passwordHash);
      if (!matches) return null;
      return { id: user.id, name: `${user.firstName} ${user.lastName}`, email: user.email };
    },
  })],
  callbacks: {
    async jwt({ token, user }) {
      if (user?.id) token.sub = user.id;
      if (process.env.NODE_ENV === 'development' && token.sub === 'aib-local-demo-admin') return token;
      if (token.sub) {
        const active = await db.user.findUnique({ where: { id: token.sub }, select: { active: true } });
        if (!active?.active) return {};
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
        if (process.env.NODE_ENV === 'development' && token.sub === 'aib-local-demo-admin') {
          session.user.roles = ['SUPER_ADMIN'];
          return session;
        }
        const account = await db.user.findUnique({
          where: { id: token.sub },
          select: { active: true, roles: { select: { role: { select: { key: true } } } } },
        });
        if (!account?.active) throw new Error('Session inactive');
        session.user.roles = account.roles.map(({ role }) => role.key);
      }
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
  useSecureCookies: process.env.NODE_ENV === 'production',
};
