import LoginForm from './LoginForm';

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ mode?: string | string[] }>;
}) {
  const mode = (await searchParams).mode === 'signup' ? 'signup' : 'signin';
  return <LoginForm key={mode} initialMode={mode} />;
}
