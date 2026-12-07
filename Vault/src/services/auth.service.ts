import { isSupabaseConfigured, supabase } from './supabase';
import { UserProfile } from '../types';

function ensureConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file.'
    );
  }
}

export async function signUpWithEmail(params: {
  fullName: string;
  email: string;
  password: string;
}) {
  ensureConfigured();
  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      data: {
        full_name: params.fullName.trim(),
      },
    },
  });

  if (error) {
    if (error.message.toLowerCase().includes('already registered')) {
      throw new Error('An account with this email address already exists.');
    }
    throw new Error(error.message);
  }

  return data;
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}) {
  ensureConfigured();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: params.email.trim(),
    password: params.password,
  });

  if (error) {
    if (error.message.toLowerCase().includes('invalid login credentials')) {
      throw new Error('Invalid email address or password.');
    }
    if (error.message.toLowerCase().includes('email not confirmed')) {
      throw new Error('Please verify your email address before signing in.');
    }
    throw new Error(error.message);
  }

  return data;
}

export async function signOut(): Promise<void> {
  if (!isSupabaseConfigured) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export async function sendPasswordResetEmail(email: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function updateAccountPassword(newPassword: string): Promise<void> {
  ensureConfigured();
  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchUserProfile(userId: string): Promise<UserProfile | null> {
  ensureConfigured();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  return data as UserProfile | null;
}

export async function updateUserProfile(
  userId: string,
  fullName: string
): Promise<UserProfile> {
  ensureConfigured();
  const trimmed = fullName.trim();

  const { data, error } = await supabase
    .from('profiles')
    .upsert(
      {
        id: userId,
        full_name: trimmed,
      },
      { onConflict: 'id' }
    )
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  await supabase.auth.updateUser({
    data: { full_name: trimmed },
  });

  return data as UserProfile;
}
