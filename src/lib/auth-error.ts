import { isAuthRetryableFetchError } from '@supabase/supabase-js'

export const CONNECTION_ERROR = 'Could not connect. Please try again.'

/** Supabase returns network failures as errors instead of throwing them. */
export const describeAuthError = (error: { message: string }) =>
  isAuthRetryableFetchError(error) ? CONNECTION_ERROR : error.message
