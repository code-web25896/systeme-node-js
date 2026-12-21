import { withAuth } from 'next-auth/middleware';

export default withAuth({
  pages: { signIn: '/connexion' },
  callbacks: { authorized: ({ token }) => Boolean(token?.sub) },
});

export const config = {
  matcher: ['/((?!connexion|api/auth|_next/static|_next/image|favicon.ico|verify).*)'],
};
