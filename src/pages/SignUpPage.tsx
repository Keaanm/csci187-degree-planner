import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import AuthCard from '@/components/auth/AuthCard';
import Field from '@/components/auth/Field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { useSignUp } from '@/api/queries';

// Date.getMonth() counts from 0, so September is 8.
const SEPTEMBER = 8;
const START_YEAR_CHOICES = 9;
const MIN_PASSWORD_LENGTH = 8;

// Fall quarters a student could have started in: the coming fall, for incoming students,
// and the ones before it, START_YEAR_CHOICES in all. Fall starts in September, so until
// then the coming fall is this year's, not next year's.
function startYearChoices(today: Date = new Date()): number[] {
  const comingFall = today.getMonth() >= SEPTEMBER ? today.getFullYear() + 1 : today.getFullYear();
  return Array.from({ length: START_YEAR_CHOICES }, (_, i) => comingFall - i);
}

export default function SignUpPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [startYear, setStartYear] = useState('');
  // Every field's problem is pointed out on submit, all at once, before asking the server.
  const [submitted, setSubmitted] = useState(false);
  const signUp = useSignUp();
  const { state } = useLocation();
  const problems = {
    email: !email.trim() ? 'Enter your email' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Enter an email like name@scu.edu' : '',
    password: password.length < MIN_PASSWORD_LENGTH ? `Use at least ${MIN_PASSWORD_LENGTH} characters` : '',
    startYear: !startYear ? 'Choose the quarter you started at SCU' : '',
  };
  const shown = (problem: string) => (submitted ? problem : '');

  const submit = () => {
    setSubmitted(true);
    if (Object.values(problems).some(Boolean)) return;
    signUp.mutate({ email, password, startYear: Number(startYear) });
  };

  return (
    <AuthCard
      title="Create an account"
      description="Your plan is saved to your account, so it's there whenever you log in."
      submitLabel="Create account"
      pending={signUp.isPending}
      error={signUp.error?.message ?? ''}
      onSubmit={submit}
      footer={
        <span>
          Already have an account?{' '}
          <Link to="/login" state={state} className="font-medium text-foreground underline underline-offset-4">
            Log in
          </Link>
        </span>
      }
    >
      <Field label="Email" error={shown(problems.email)}>
        <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Password" hint={`At least ${MIN_PASSWORD_LENGTH} characters.`} error={shown(problems.password)}>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      <Field label="First quarter at SCU" hint="Year 1 of your plan starts this fall." error={shown(problems.startYear)}>
        <NativeSelect
          value={startYear}
          onChange={(e) => setStartYear(e.target.value)}
        >
          <NativeSelectOption value="" disabled>
            Choose…
          </NativeSelectOption>
          {startYearChoices().map((year) => (
            <NativeSelectOption key={year} value={year}>
              Fall {year}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </AuthCard>
  );
}
